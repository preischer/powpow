const DAY = 86400_000;

function parseDate(d: string): Date {
  // Treat bare dates as local calendar dates (noon avoids DST edge cases).
  return /^\d{4}-\d{2}-\d{2}$/.test(d) ? new Date(d + "T12:00:00") : new Date(d);
}

export function fmtDate(d: string | null | undefined, opts: Intl.DateTimeFormatOptions = { weekday: "short", month: "short", day: "numeric" }): string {
  if (!d) return "";
  return parseDate(d).toLocaleDateString("en-US", opts);
}

export function fmtDateTime(d: string | null | undefined): string {
  if (!d) return "";
  return parseDate(d).toLocaleString("en-US", { weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
}

export function fmtRange(a: string | null | undefined, b: string | null | undefined): string {
  if (a && b) return `${fmtDate(a, { month: "short", day: "numeric" })} – ${fmtDate(b, { month: "short", day: "numeric" })}`;
  return fmtDate(a || b || null, { month: "short", day: "numeric" });
}

/** Whole days from today (local) until the given date; negative if past. */
export function daysUntil(d: string, now = new Date()): number {
  const target = parseDate(d);
  const t0 = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const t1 = new Date(target.getFullYear(), target.getMonth(), target.getDate()).getTime();
  return Math.round((t1 - t0) / DAY);
}

export function inches(n: number | null | undefined): string {
  if (n == null) return "–";
  return `${n % 1 === 0 ? n.toFixed(0) : n.toFixed(1)}″`;
}

export function weekdayLetter(date: string): string {
  return parseDate(date).toLocaleDateString("en-US", { weekday: "short" }).slice(0, 2);
}
