"use client";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

/** Asks the server to re-read stale lift reports once, then reloads the page data. */
export function StatusRefresher({ ids }: { ids: string[] }) {
  const router = useRouter();
  const [busy, setBusy] = useState(ids.length > 0);
  const key = ids.join(",");
  useEffect(() => {
    if (!key) return;
    let cancelled = false;
    fetch("/api/status", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ids: key.split(",") }) })
      .then(() => { if (!cancelled) router.refresh(); })
      .catch(() => {})
      .finally(() => { if (!cancelled) setBusy(false); });
    return () => { cancelled = true; };
  }, [key, router]);
  return busy ? <span className="text-xs text-slate-500">Checking lift reports…</span> : null;
}
