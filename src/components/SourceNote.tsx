export function SourceError({ source, error }: { source: string; error: string }) {
  return (
    <div className="rounded-md border border-amber-300 bg-amber-50 px-3 py-2 text-sm text-amber-900 dark:border-amber-700 dark:bg-amber-950 dark:text-amber-200">
      ⚠ Couldn&apos;t load {source} right now ({error}). Nothing is shown in its place: powpow never fills in made-up weather.
    </div>
  );
}
