export type OpenState = "open" | "closed" | "not_yet_open" | "season_over" | "unknown";

export interface Count {
  open: number;
  total: number;
}

/** What we know about how much of a resort is open, from the resort's own published data. */
export interface ResortStatus {
  resortId: string;
  state: OpenState;
  lifts?: Count | null;
  trails?: Count | null;
  /** Percent of terrain open, when the resort reports it (or trails open / total). */
  terrainPct?: number | null;
  baseDepthIn?: number | null;
  /** ISO dates (YYYY-MM-DD) for this season, when published. */
  openingDate?: string | null;
  closingDate?: string | null;
  /** One or two plain sentences from the resort's report. */
  summary?: string | null;
  /** When the resort published the data (ISO), if stated. */
  reportedAt?: string | null;
  /** When powpow read it (ISO). */
  checkedAt: string;
  /** "feed" = resort's structured data read directly; "gemini" = Gemini read the resort's page; "gemini-search" = Gemini searched the web. */
  method: "feed" | "gemini" | "gemini-search";
  sources: { title: string; url: string }[];
}
