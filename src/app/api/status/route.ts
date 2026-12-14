import { NextResponse } from "next/server";
import { getResort } from "@/lib/resorts";
import { getStatuses, refreshStatuses } from "@/lib/status";

export const dynamic = "force-dynamic";
export const maxDuration = 120;

/**
 * POST /api/status { ids: string[] } refreshes stale free-feed resort statuses (Vail, POWDR) and returns them.
 * Never calls Gemini: that is the admin's refresh button at /admin.
 * Safe to call often: each resort is re-read at most once per freshness window (Firestore lease).
 */
export async function POST(req: Request) {
  let ids: string[] = [];
  try {
    const body = (await req.json()) as { ids?: unknown };
    if (Array.isArray(body.ids)) ids = body.ids.filter((x): x is string => typeof x === "string" && !!getResort(x)).slice(0, 40);
  } catch {}
  if (!ids.length) return NextResponse.json({ error: "no resorts" }, { status: 400 });
  const before = await getStatuses(ids);
  await refreshStatuses(before.stale);
  const after = await getStatuses(ids);
  return NextResponse.json(after, { headers: { "Cache-Control": "no-store" } });
}
