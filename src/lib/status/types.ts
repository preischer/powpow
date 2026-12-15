export type OpenState = "open" | "closed" | "not_yet_open" | "season_over" | "unknown";

export interface Count {
  open: number;
  total: number;
}

export type Difficulty = "green" | "blue" | "black" | "double" | "park" | "other";

/** One run, when the resort publishes run-by-run status (Vail Resorts feed). */
export interface Run {
  name: string;
  area: string;
  difficulty: Difficulty;
  open: boolean;
  groomed?: boolean;
}

export interface LiftInfo {
  name: string;
  area: string;
  open: boolean;
}

export interface AreaCount extends Count {
  name: string;
}

/** New snow as the resort reports it (measured at its snow stake), inches. */
export interface ReportedSnow {
  h24In?: number | null;
  h48In?: number | null;
  d7In?: number | null;
  seasonIn?: number | null;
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
  /** New snow from the resort's own snow report. */
  snow?: ReportedSnow | null;
  /** ISO dates (YYYY-MM-DD) for this season, when published. */
  openingDate?: string | null;
  closingDate?: string | null;
  /** Run-by-run and lift-by-lift detail, when published. */
  runs?: Run[] | null;
  liftList?: LiftInfo[] | null;
  /** Open/total runs per area (from runs, or as the resort's page lists them). */
  areas?: AreaCount[] | null;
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
