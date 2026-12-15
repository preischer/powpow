import { airbnbSearchUrl } from "@/lib/airbnb";
import type { Resort } from "@/lib/resorts";

/** Opens Airbnb search near each candidate resort, prefilled with the trip's dates and head count. */
export function AirbnbSearch({ resorts, checkin, checkout, adults }: { resorts: Resort[]; checkin: string | null; checkout: string | null; adults: number }) {
  if (!resorts.length) return null;
  return (
    <div className="flex flex-wrap items-center gap-2 text-sm">
      <span className="muted">Search Airbnb near</span>
      {resorts.map((r) => (
        <a key={r.id} href={airbnbSearchUrl(r, { checkin, checkout, adults })} target="_blank" rel="noreferrer" className="chip hover:underline">
          {r.name} ↗
        </a>
      ))}
      <span className="text-xs text-slate-500">
        {checkin ? "trip dates" : "no dates yet"} · {adults} {adults === 1 ? "guest" : "guests"}
      </span>
    </div>
  );
}

/** Listing photo + Airbnb summary line from the link's preview tags. */
export function ListingPreview({ imageUrl, summary, url }: { imageUrl: string | null; summary: string | null; url: string }) {
  if (!imageUrl && !summary) return null;
  return (
    <a href={url} target="_blank" rel="noreferrer" className="flex items-center gap-3">
      {imageUrl && (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={imageUrl} alt="" referrerPolicy="no-referrer" loading="lazy" className="h-16 w-24 shrink-0 rounded-md object-cover" />
      )}
      {summary && <span className="text-xs text-slate-600 dark:text-slate-300">{summary}</span>}
    </a>
  );
}
