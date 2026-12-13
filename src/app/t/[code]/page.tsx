import Link from "next/link";
import { notFound } from "next/navigation";
import { loadTrip } from "@/lib/trips";
import { currentMember } from "@/lib/session";
import { getResort } from "@/lib/resorts";
import { getRadar } from "@/lib/weather";
import { getStatuses } from "@/lib/status";
import { fmtRange } from "@/lib/format";
import { AutoRefresh } from "@/components/AutoRefresh";
import { CopyButton } from "@/components/CopyButton";
import { joinAsAction, switchUserAction } from "./actions";
import { Hidden } from "./ui";
import { Overview } from "./Overview";
import { Polls } from "./Polls";
import { Bookings } from "./Bookings";
import { Travel } from "./Travel";
import { Crew } from "./Crew";
import { Money } from "./Money";

export const dynamic = "force-dynamic";

const TABS = [
  ["plan", "Plan"],
  ["polls", "Polls"],
  ["bookings", "Bookings"],
  ["travel", "Travel"],
  ["crew", "Crew & gear"],
  ["money", "Money"],
] as const;
type Tab = (typeof TABS)[number][0];

export default async function TripPage({ params, searchParams }: { params: Promise<{ code: string }>; searchParams: Promise<{ tab?: string }> }) {
  const { code } = await params;
  const sp = await searchParams;
  const tab: Tab = TABS.find(([t]) => t === sp.tab)?.[0] ?? "plan";
  const bundle = await loadTrip(code);
  if (!bundle) notFound();
  const me = await currentMember(bundle.trip.id);
  const { trip, members } = bundle;

  if (!me) {
    return (
      <div className="mx-auto max-w-lg">
        <h1 className="text-3xl font-black tracking-tight">{trip.name}</h1>
        <p className="muted mt-1">You&apos;ve been invited to plan this trip. Who are you?</p>
        <div className="card mt-6 space-y-4">
          {members.length > 0 && (
            <div className="flex flex-wrap gap-2">
              {members.map((m) => (
                <form key={m.id} action={joinAsAction}>
                  <Hidden code={code} memberId={m.id} />
                  <button className="btn-secondary">I&apos;m {m.name}</button>
                </form>
              ))}
            </div>
          )}
          <form action={joinAsAction} className="space-y-2 border-t border-slate-200 pt-4 dark:border-slate-800">
            <Hidden code={code} memberId="" />
            <div className="label">I&apos;m new here</div>
            <div className="flex gap-2">
              <input className="input" name="name" placeholder="Your name" required />
              <input className="input" name="homeCity" placeholder="Coming from" />
              <button className="btn whitespace-nowrap">Join trip</button>
            </div>
          </form>
        </div>
      </div>
    );
  }

  const resorts = trip.resortIds.map(getResort).filter((r) => !!r);
  // Polls may reference resorts that aren't candidates any more; fetch their outlook too.
  const pollResortIds = new Set(bundle.polls.flatMap((p) => p.options.map((o) => o.resortId).filter((x): x is string => !!x)));
  const radarResorts = [...resorts, ...[...pollResortIds].filter((id) => !trip.resortIds.includes(id)).map(getResort).filter((r) => !!r)];
  const [radar, statuses] = await Promise.all([
    tab === "plan" || tab === "polls" ? getRadar(radarResorts) : { rows: [], error: null },
    tab === "plan" ? getStatuses(trip.resortIds) : { byResort: {}, stale: [] },
  ]);

  return (
    <div className="space-y-5">
      <AutoRefresh />
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-3xl font-black tracking-tight">{trip.name}</h1>
          <p className="muted">
            {trip.startDate ? fmtRange(trip.startDate, trip.endDate) : "Dates TBD"} · {members.length} {members.length === 1 ? "person" : "people"}
            {resorts.length > 0 && ` · ${resorts.map((r) => r.name).join(", ")}`}
          </p>
        </div>
        <div className="flex items-center gap-2 text-sm">
          <CopyButton text={`/t/${code}`} label="Copy invite link" />
          <form action={switchUserAction}>
            <Hidden code={code} />
            <button className="btn-ghost" title="Switch person">You&apos;re {me.name} · switch</button>
          </form>
        </div>
      </div>

      <nav className="flex gap-1 overflow-x-auto border-b border-slate-200 dark:border-slate-800">
        {TABS.map(([t, label]) => (
          <Link
            key={t}
            href={t === "plan" ? `/t/${code}` : `/t/${code}?tab=${t}`}
            className={`-mb-px border-b-2 px-3 py-2 text-sm whitespace-nowrap ${tab === t ? "border-sky-600 font-semibold text-sky-700 dark:text-sky-400" : "border-transparent text-slate-500 hover:text-slate-800 dark:hover:text-slate-200"}`}
          >
            {label}
          </Link>
        ))}
      </nav>

      {tab === "plan" && <Overview code={code} bundle={bundle} me={me} radar={radar} statuses={statuses} />}
      {tab === "polls" && <Polls code={code} bundle={bundle} me={me} radar={radar} />}
      {tab === "bookings" && <Bookings code={code} bundle={bundle} />}
      {tab === "travel" && <Travel code={code} bundle={bundle} me={me} />}
      {tab === "crew" && <Crew code={code} bundle={bundle} me={me} />}
      {tab === "money" && <Money code={code} bundle={bundle} me={me} />}
    </div>
  );
}
