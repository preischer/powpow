import type { ResortStatus } from "./types";

export type OutlookLevel = "good" | "partial" | "limited" | "closed" | "unknown";

export interface Outlook {
  level: OutlookLevel;
  /** Short label, e.g. "Mostly open" */
  label: string;
  /** One sentence explaining why. */
  detail: string;
}

const DAY = 86_400_000;
const days = (a: string, b: Date) => Math.round((Date.parse(a) - b.getTime()) / DAY);
const fmt = (iso: string) => new Date(iso + "T12:00:00Z").toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" });

function levelFor(pct: number): OutlookLevel {
  return pct >= 70 ? "good" : pct >= 30 ? "partial" : "limited";
}

/**
 * How much of the resort is likely to be open on the trip dates. Deliberately simple and explained:
 * season dates beat everything; within ~10 days, today's terrain is the best guide; further out we
 * say what's open now and what usually happens, without inventing a number.
 */
export function tripOutlook(s: ResortStatus | null | undefined, start: string | null | undefined, end: string | null | undefined, opts: { now?: Date; southern?: boolean } = {}): Outlook {
  const now = opts.now ?? new Date();
  if (!s) return { level: "unknown", label: "No report yet", detail: "We haven't been able to read this resort's lift report." };
  const pct = s.terrainPct ?? (s.lifts ? Math.round((s.lifts.open / s.lifts.total) * 100) : null);
  const nowText = pct != null ? `${pct}% open now` : s.state === "open" ? "open now" : null;

  if (start && s.openingDate && Date.parse(start) < Date.parse(s.openingDate)) {
    return { level: "closed", label: "Not open yet", detail: `The season starts ${fmt(s.openingDate)}, after your trip begins.` };
  }
  if (end && s.closingDate && Date.parse(end) > Date.parse(s.closingDate) + DAY) {
    const lastDay = start && Date.parse(start) > Date.parse(s.closingDate);
    return { level: lastDay ? "closed" : "partial", label: lastDay ? "Season over" : "Closes mid-trip", detail: `Planned closing day is ${fmt(s.closingDate)}.` };
  }
  if (s.state === "season_over") return { level: "closed", label: "Season over", detail: "The resort reports the season has ended." };

  if (!start) {
    return pct != null
      ? { level: levelFor(pct), label: nowText!, detail: "Set trip dates to get an outlook for them." }
      : { level: "unknown", label: s.state === "not_yet_open" ? "Not open yet" : "Status unclear", detail: s.summary ?? "The report doesn't say how much is open." };
  }

  const until = days(start, now);
  if (s.state === "not_yet_open") {
    const opens = s.openingDate ? `opens ${fmt(s.openingDate)}` : "opening date not announced";
    return { level: "limited", label: "Early season", detail: `Not open yet (${opens}). Expect limited terrain at first; it grows as snow builds.` };
  }
  if (until <= 10) {
    if (pct == null) return { level: s.state === "open" ? "partial" : "unknown", label: nowText ?? "Status unclear", detail: s.summary ?? "The report doesn't give a terrain number." };
    return { level: levelFor(pct), label: pct >= 70 ? "Mostly open" : pct >= 30 ? "Partly open" : "Limited terrain", detail: `Your trip is ${until <= 0 ? "underway" : `${until} days out`}; ${pct}% of terrain is open today.` };
  }
  if (pct != null && pct >= 70) return { level: "good", label: "Mostly open", detail: `${pct}% is open already, so most terrain should be open on your dates.` };
  const month = new Date(start + "T12:00:00Z").getUTCMonth(); // 0 = Jan
  const midSeason = opts.southern ? month >= 6 && month <= 8 : month <= 2; // Jul–Sep south, Jan–Mar north
  return {
    level: "unknown",
    label: nowText ? `${nowText}` : "Check closer in",
    detail: midSeason
      ? `Trip is ${until} days out. Most resorts are fully open by mid-season, but it depends on snow from here; we'll update as it gets closer.`
      : `Trip is ${until} days out; terrain depends on snow from here. We'll update as it gets closer.`,
  };
}

/** The resort's own new-snow numbers, if the reading is recent enough to still mean "last 24 hours". */
export function freshReportedSnow(s: ResortStatus | null | undefined, now = Date.now()) {
  if (!s?.snow) return null;
  const at = Date.parse(s.reportedAt ?? "") || Date.parse(s.checkedAt);
  return Number.isFinite(at) && now - at < 36 * 3_600_000 ? s.snow : null;
}
