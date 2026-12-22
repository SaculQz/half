"use client";
export default function ErrorPage({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <div className="max-w-xl rounded-2xl border border-line bg-panel p-6">
      <h1 className="!text-2xl">This page could not load its data</h1>
      <p className="mt-2 text-soft">The database did not respond, or the first data update has not run yet. Forecasts already on record are safe.</p>
      {error.digest && <p className="num mt-2 text-[14px] text-dim">Reference {error.digest}</p>}
      <button type="button" onClick={reset} className="mt-5 rounded-full bg-blue px-6 py-3 font-bold text-[#050817] hover:brightness-110">Try again</button>
    </div>
  );
}
