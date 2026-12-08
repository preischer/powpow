import dns from "node:dns/promises";
import net from "node:net";

export interface LinkPreview {
  title: string | null; // listing name, e.g. "Perfect Location! Spacious condo, pool and hot tub"
  summary: string | null; // e.g. "Condo in Breckenridge · ★4.75 · 2 bedrooms · 3 beds · 2 baths"
  imageUrl: string | null;
}

const UA = "Mozilla/5.0 (compatible; powpow-link-preview/1.0)";
const MAX_BYTES = 1_500_000;

function isPrivateIp(ip: string): boolean {
  if (net.isIPv4(ip)) {
    const [a, b] = ip.split(".").map(Number);
    return a === 10 || a === 127 || a === 0 || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || (a === 100 && b >= 64 && b <= 127) || a >= 224;
  }
  const v = ip.toLowerCase();
  if (v.startsWith("::ffff:")) return isPrivateIp(v.slice(7));
  return v === "::1" || v === "::" || v.startsWith("fc") || v.startsWith("fd") || v.startsWith("fe80");
}

/** Only fetch public http(s) URLs: no localhost, private networks or odd ports (SSRF guard). */
export async function assertPublicUrl(raw: string): Promise<URL> {
  const u = new URL(raw);
  if (u.protocol !== "https:" && u.protocol !== "http:") throw new Error("Only http(s) links");
  if (u.port && u.port !== "80" && u.port !== "443") throw new Error("Unsupported port");
  if (u.username || u.password) throw new Error("Credentials in URL");
  const host = u.hostname.replace(/^\[|\]$/g, "");
  if (/^localhost$|\.(localhost|local|internal)$/i.test(host)) throw new Error("Private host");
  if (net.isIP(host)) {
    if (isPrivateIp(host)) throw new Error("Private address");
    return u;
  }
  let addrs: { address: string }[];
  try {
    addrs = await dns.lookup(host, { all: true });
  } catch (e) {
    // Behind an egress proxy (e.g. cloud sandboxes) local DNS may not resolve; the proxy does, and it is the
    // only way out, so there's no private network to reach. Without a proxy, an unresolvable host is an error.
    if (process.env.HTTPS_PROXY || process.env.https_proxy) return u;
    throw e;
  }
  if (!addrs.length || addrs.some((a) => isPrivateIp(a.address))) throw new Error("Private address");
  return u;
}

const ENTITIES: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', "#39": "'", apos: "'", nbsp: " " };
export function decodeEntities(s: string): string {
  return s.replace(/&(#x[0-9a-f]+|#\d+|[a-z0-9]+);/gi, (m, e: string) => {
    const k = e.toLowerCase();
    if (k.startsWith("#x")) return String.fromCodePoint(parseInt(k.slice(2), 16));
    if (k.startsWith("#") && k !== "#39") return String.fromCodePoint(parseInt(k.slice(1), 10));
    return ENTITIES[k] ?? m;
  });
}

function meta(html: string, key: string): string | null {
  // <meta property="og:title" content="..."> in either attribute order
  const re1 = new RegExp(`<meta[^>]+(?:property|name)=["']${key}["'][^>]*content=["']([^"']*)["']`, "i");
  const re2 = new RegExp(`<meta[^>]+content=["']([^"']*)["'][^>]*(?:property|name)=["']${key}["']`, "i");
  const m = re1.exec(html) ?? re2.exec(html);
  return m ? decodeEntities(m[1]).trim() || null : null;
}

/** Pull title/summary/photo from a page's public preview (Open Graph) tags. */
export function parsePreview(html: string, pageUrl: string): LinkPreview {
  const ogTitle = meta(html, "og:title");
  const ogDesc = meta(html, "og:description");
  const titleTag = /<title[^>]*>([^<]*)<\/title>/i.exec(html)?.[1];
  let image = meta(html, "og:image") ?? meta(html, "twitter:image");
  if (image) {
    try {
      image = new URL(image, pageUrl).toString();
      if (!/^https?:/.test(image)) image = null;
    } catch {
      image = null;
    }
  }
  const host = new URL(pageUrl).hostname;
  if (/(^|\.)airbnb\./.test(host) && ogTitle && ogDesc) {
    // Airbnb: og:title is "Condo in Breckenridge · ★4.75 · 2 bedrooms · 3 beds · 2 baths", og:description is the listing name.
    return { title: ogDesc.slice(0, 200), summary: ogTitle.slice(0, 200), imageUrl: image };
  }
  return { title: (ogTitle ?? (titleTag ? decodeEntities(titleTag).trim() : null))?.slice(0, 200) || null, summary: ogDesc?.slice(0, 300) ?? null, imageUrl: image };
}

/** "2 bedrooms · 3 beds · 2 baths" out of an Airbnb summary, for the beds field. */
export function bedsFromSummary(summary: string | null): string {
  if (!summary) return "";
  const parts = summary.split("·").map((s) => s.trim()).filter((s) => /\b(bedrooms?|beds?|baths?|studio)\b/i.test(s));
  return parts.join(" · ");
}

async function readCapped(res: Response): Promise<string> {
  if (!res.body) return "";
  const reader = res.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  while (total < MAX_BYTES) {
    const { done, value } = await reader.read();
    if (done) break;
    chunks.push(value);
    total += value.byteLength;
    // og tags live in <head>; stop once we're past it
    if (new TextDecoder().decode(value).includes("</head>")) break;
  }
  reader.cancel().catch(() => {});
  return new TextDecoder().decode(Buffer.concat(chunks));
}

/** Never throws: a blocked or slow site just gives an empty preview. */
export async function fetchLinkPreview(raw: string): Promise<LinkPreview> {
  const empty = { title: null, summary: null, imageUrl: null };
  try {
    let url = await assertPublicUrl(raw);
    for (let hop = 0; hop < 4; hop++) {
      const res = await fetch(url, { redirect: "manual", headers: { "User-Agent": UA, Accept: "text/html" }, signal: AbortSignal.timeout(8000), cache: "no-store" });
      if (res.status >= 300 && res.status < 400 && res.headers.get("location")) {
        url = await assertPublicUrl(new URL(res.headers.get("location")!, url).toString());
        continue;
      }
      if (!res.ok || !(res.headers.get("content-type") ?? "").includes("html")) return empty;
      return parsePreview(await readCapped(res), url.toString());
    }
  } catch {
    // fall through
  }
  return empty;
}
