/**
 * Match a resort's run/lift names (from its status feed) to OpenStreetMap names (for the map).
 * Names differ in small ways: "Riva Ridge" vs "Riva Ridge (Upper)", "Lionshead Gondola #19" vs "Eagle Bahn Gondola".
 */
const STOP = new Set(["the", "run", "trail", "to", "and", "of", "express", "superchair", "chair", "lift", "lower", "upper", "middle", "mid", "east", "west", "north", "south"]);

export function normName(s: string) {
  return s
    .toLowerCase()
    .normalize("NFD").replace(/[̀-ͯ]/g, "")
    .replace(/#\s*\d+[a-z]?/g, " ") // lift numbers "#38"
    .replace(/\(.*?\)/g, " ")
    .replace(/&/g, " and ")
    .replace(/['’.]/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

const tokens = (s: string) => normName(s).split(" ").filter((t) => t && !STOP.has(t));

/** Index OSM features by name; returns a lookup from a feed name to OSM feature indices. */
export function nameMatcher(osmNames: string[]) {
  const exact = new Map<string, number[]>();
  const byTokens = osmNames.map((n) => new Set(tokens(n)));
  osmNames.forEach((n, i) => {
    const k = normName(n);
    if (!k) return;
    exact.set(k, [...(exact.get(k) ?? []), i]);
  });
  return (feedName: string): number[] => {
    const k = normName(feedName);
    if (!k) return [];
    const hit = exact.get(k);
    if (hit) return hit;
    // Token match: every meaningful word of the shorter name appears in the other.
    const ft = tokens(feedName);
    if (!ft.length) return [];
    const out: number[] = [];
    byTokens.forEach((ot, i) => {
      if (!ot.size) return;
      const [small, big] = ft.length <= ot.size ? [ft, ot] : [[...ot], new Set(ft)];
      if (small.every((t) => big.has(t))) out.push(i);
    });
    return out;
  };
}
