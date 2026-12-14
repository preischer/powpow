import { getDb } from "../db";
import { getResort, type Resort } from "../resorts";
import { STATUS_SOURCES } from "./sources";
import { fetchVailStatus } from "./vail";
import { fetchPowdrStatus } from "./powdr";
import { geminiConfigured, readPageWithGemini, searchWithGemini } from "./gemini";
import type { ResortStatus } from "./types";
import { isOvernightReset, recordDay } from "./history";

export type { ResortStatus } from "./types";
export { geminiConfigured } from "./gemini";
export { STATUS_SOURCES } from "./sources";

/** Cached per resort in Firestore so every visitor (and every server instance) shares one read. */
const COLLECTION = "resortStatus";
const FRESH_MS = { feed: 60 * 60_000, gemini: 3 * 60 * 60_000, failed: 60 * 60_000 };
const LEASE_MS = 5 * 60_000;

export interface StatusEntry {
  status: ResortStatus | null;
  error: string | null;
  /** Gemini isn't set up and the resort has no structured feed. */
  needsGemini: boolean;
}

interface CacheDoc {
  status: ResortStatus | null;
  error: string | null;
  checkedAt: number;
  refreshingAt?: number;
}

function isFresh(d: CacheDoc | undefined) {
  if (!d) return false;
  const age = Date.now() - d.checkedAt;
  if (!d.status) return age < FRESH_MS.failed;
  return age < (d.status.method === "feed" ? FRESH_MS.feed : FRESH_MS.gemini);
}

export function canReadStatus(resortId: string) {
  const kind = STATUS_SOURCES[resortId]?.kind;
  return kind === "vail" || kind === "powdr" || geminiConfigured();
}

const hasNumbers = (s: ResortStatus) => s.terrainPct != null || !!s.lifts || !!s.trails;

/** Read the resort's status from its source right now (no cache). */
export async function readStatus(resort: Resort): Promise<ResortStatus> {
  const src = STATUS_SOURCES[resort.id];
  if (src?.kind === "vail") return fetchVailStatus(resort.id, src.url);
  if (src?.kind === "powdr") return fetchPowdrStatus(resort.id, src.api);
  if (!geminiConfigured()) throw new Error("GEMINI_API_KEY is not set");
  if (src?.kind === "page") {
    const fromPage = await readPageWithGemini(resort, src.url);
    if (fromPage && hasNumbers(fromPage)) return fromPage;
    // The page said little (often it fills in its numbers in the browser): see if the web has more.
    const fromSearch = await searchWithGemini(resort).catch(() => null);
    if (fromSearch && hasNumbers(fromSearch)) return { ...fromSearch, snow: fromSearch.snow ?? fromPage?.snow ?? null };
    if (fromPage) return fromPage;
    if (fromSearch) return fromSearch;
  }
  return searchWithGemini(resort);
}

/** Refresh one resort, unless another request is already doing it. */
export async function refreshStatus(resortId: string): Promise<void> {
  const resort = getResort(resortId);
  if (!resort || !canReadStatus(resortId)) return;
  const ref = getDb().collection(COLLECTION).doc(resortId);
  const won = await getDb().runTransaction(async (tx) => {
    const d = (await tx.get(ref)).data() as CacheDoc | undefined;
    if (isFresh(d) || (d?.refreshingAt && Date.now() - d.refreshingAt < LEASE_MS)) return false;
    tx.set(ref, { refreshingAt: Date.now() }, { merge: true });
    return true;
  });
  if (!won) return;
  let doc: CacheDoc;
  try {
    const next = await readStatus(resort);
    const prev = ((await ref.get()).data() as CacheDoc | undefined)?.status;
    if (isOvernightReset(resort, next, prev)) {
      // Keep yesterday's numbers until the lifts start; check again in an hour.
      await ref.set({ status: prev, error: null, checkedAt: Date.now() - (prev!.method === "feed" ? 0 : FRESH_MS.gemini - FRESH_MS.failed), refreshingAt: 0 });
      return;
    }
    doc = { status: next, error: null, checkedAt: Date.now(), refreshingAt: 0 };
    await recordDay(resort, next).catch(() => {});
  } catch (e) {
    const prev = (await ref.get()).data() as CacheDoc | undefined;
    // Keep the last good reading, but remember the failure so we don't retry every request.
    doc = { status: prev?.status ?? null, error: (e as Error).message, checkedAt: Date.now(), refreshingAt: 0 };
  }
  await ref.set(doc);
}

async function pool<T>(items: T[], size: number, fn: (t: T) => Promise<void>) {
  const queue = [...items];
  await Promise.all(Array.from({ length: Math.min(size, queue.length) }, async () => {
    for (let t = queue.shift(); t !== undefined; t = queue.shift()) await fn(t).catch(() => {});
  }));
}

export interface Statuses {
  byResort: Record<string, StatusEntry>;
  /** Resorts whose reading is missing or old; the page asks /api/status to refresh them. */
  stale: string[];
}

/** Refresh these resorts (a few at a time) and wait for them. Used by /api/status. */
export async function refreshStatuses(resortIds: string[]) {
  await pool(resortIds.filter((id) => getResort(id)), 4, refreshStatus);
}

/**
 * Cached statuses for these resorts. Pages never wait on Gemini: they render what's cached,
 * then the browser asks /api/status to refresh stale ones and reloads the data.
 */
export async function getStatuses(resortIds: string[]): Promise<Statuses> {
  const out: Record<string, StatusEntry> = {};
  if (!resortIds.length) return { byResort: out, stale: [] };
  const db = getDb();
  let snaps: FirebaseFirestore.DocumentSnapshot[] = [];
  try {
    snaps = await db.getAll(...resortIds.map((id) => db.collection(COLLECTION).doc(id)));
  } catch (e) {
    for (const id of resortIds) out[id] = { status: null, error: `cache unavailable (${(e as Error).message})`, needsGemini: false };
    return { byResort: out, stale: [] };
  }
  const stale: string[] = [];
  resortIds.forEach((id, i) => {
    const d = snaps[i]?.data() as CacheDoc | undefined;
    out[id] = { status: d?.status ?? null, error: d?.error ?? null, needsGemini: !canReadStatus(id) };
    if (canReadStatus(id) && !isFresh(d)) stale.push(id);
  });
  return { byResort: out, stale };
}
