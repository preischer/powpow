import type { Metadata } from "next";
import { adminConfigured, isAdmin } from "@/lib/admin";
import { RESORTS } from "@/lib/resorts";
import { geminiConfigured, getStatuses, usesGemini } from "@/lib/status";
import { GEMINI_MODEL } from "@/lib/status/gemini";
import { refreshLiftReportsAction, signInAction, signOutAction } from "./actions";
import { SubmitButton } from "./SubmitButton";

export const metadata: Metadata = { title: "powpow · admin", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";
// 28 resorts, 4 at a time, up to ~90 s each in the worst case.
export const maxDuration = 600;

function ago(iso: string | undefined) {
  if (!iso) return "never";
  const h = (Date.now() - new Date(iso).getTime()) / 3_600_000;
  return h < 1 ? `${Math.max(1, Math.round(h * 60))} min ago` : h < 48 ? `${Math.round(h)} h ago` : `${Math.round(h / 24)} days ago`;
}

export default async function Admin({ searchParams }: { searchParams: Promise<{ wrong?: string; refreshed?: string }> }) {
  const q = await searchParams;
  if (!adminConfigured()) {
    return (
      <div className="card mx-auto max-w-xl">
        <h1 className="h2">Admin</h1>
        <p className="muted mt-2 text-sm">Admin sign-in isn&apos;t set up: add a POWPOW_ADMIN_PASSWORD secret (12+ characters) to the App Hosting backend.</p>
      </div>
    );
  }
  if (!(await isAdmin())) {
    return (
      <form action={signInAction} className="card mx-auto max-w-sm space-y-3">
        <h1 className="h2">Admin sign-in</h1>
        {q.wrong && <p className="text-sm text-red-700">Wrong password.</p>}
        <div>
          <label className="label" htmlFor="password">Password</label>
          <input className="input" id="password" name="password" type="password" autoComplete="current-password" required />
        </div>
        <SubmitButton pending="Checking…">Sign in</SubmitButton>
      </form>
    );
  }
  const ids = RESORTS.filter((r) => usesGemini(r.id)).map((r) => r.id);
  const { byResort } = await getStatuses(ids);
  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div className="flex items-baseline justify-between">
        <h1 className="text-3xl font-black tracking-tight">Admin</h1>
        <form action={signOutAction}><button className="text-sm underline" type="submit">Sign out</button></form>
      </div>
      <section className="card space-y-3">
        <h2 className="h2">Lift reports read by Gemini</h2>
        <p className="muted text-sm">
          These {ids.length} resorts have no free feed, so Gemini ({GEMINI_MODEL}) reads their reports. Visitors never trigger it: readings only change when you press the button.
          A full refresh is roughly {ids.length}–{ids.length * 2} Gemini calls (about $1). Resorts read in the last 15 minutes are skipped.
        </p>
        {!geminiConfigured() && <p className="text-sm text-red-700">GEMINI_API_KEY isn&apos;t set, so nothing can be read.</p>}
        {q.refreshed && <p className="text-sm text-green-800">Refreshed.</p>}
        <form action={refreshLiftReportsAction}>
          <SubmitButton pending="Reading lift reports… (a few minutes)">Refresh lift reports now</SubmitButton>
        </form>
        <table className="w-full text-sm">
          <thead><tr className="text-left text-slate-500"><th className="py-1">Resort</th><th>Last read</th><th>Status</th></tr></thead>
          <tbody>
            {ids.map((id) => {
              const e = byResort[id];
              return (
                <tr key={id} className="border-t border-slate-200">
                  <td className="py-1">{RESORTS.find((r) => r.id === id)!.name}</td>
                  <td>{ago(e?.status?.checkedAt)}</td>
                  <td className="text-slate-600">{e?.error ? `failed: ${e.error.slice(0, 80)}` : e?.status ? (e.status.terrainPct != null ? `${e.status.terrainPct}% open` : e.status.state.replace(/_/g, " ")) : "no reading"}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </section>
    </div>
  );
}
