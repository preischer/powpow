export class SourceError extends Error {
  constructor(public source: string, message: string) {
    super(`${source}: ${message}`);
  }
}

/** Identify ourselves to public APIs (NWS requires a User-Agent). Override with POWPOW_USER_AGENT. */
export const USER_AGENT = process.env.POWPOW_USER_AGENT || "powpow-ski-trip-planner (open source; github.com/preischer/powpow)";

export async function fetchJson<T>(source: string, url: string, revalidateSeconds: number, init: RequestInit = {}): Promise<T> {
  let res: Response;
  try {
    res = await fetch(url, {
      ...init,
      headers: { "User-Agent": USER_AGENT, Accept: "application/json", ...(init.headers || {}) },
      signal: AbortSignal.timeout(15_000),
      next: { revalidate: revalidateSeconds },
    } as RequestInit);
  } catch (e) {
    throw new SourceError(source, `request failed (${(e as Error).message})`);
  }
  if (!res.ok) {
    // Open-Meteo and NWS put a readable reason in the JSON body (e.g. "Daily API request limit exceeded").
    let reason = "";
    try {
      const body = (await res.json()) as { reason?: string; detail?: string; title?: string };
      reason = body.reason || body.detail || body.title || "";
    } catch {}
    const hint = res.status === 429 ? " (rate limited)" : "";
    throw new SourceError(source, `HTTP ${res.status}${hint}${reason ? `: ${reason}` : ""}`);
  }
  return (await res.json()) as T;
}

export type Result<T> = { ok: true; data: T } | { ok: false; error: string };

export async function settle<T>(p: Promise<T>): Promise<Result<T>> {
  try {
    return { ok: true, data: await p };
  } catch (e) {
    return { ok: false, error: (e as Error).message };
  }
}
