import Link from "next/link";
import { Freshness } from "@/components/freshness";
import { Slate } from "@/components/slate";
import { getGames, getMeta, getTeamMap, getTracker } from "@/lib/data";
import { pct } from "@/lib/format";

export const revalidate = 300;

export default async function MatchupsPage() {
  const [{ games }, teams, meta, { live, backtest }] = await Promise.all([getGames(), getTeamMap(), getMeta(), getTracker()]);
  const n = live.summary.n;
  return (
    <div className="space-y-8">
      <Slate games={games} teams={teams} now={new Date().toISOString()} />
      <div className="grid gap-3 sm:grid-cols-2">
        <Link href="/tracker" className="flex items-center gap-4 rounded-2xl bg-linear-to-r from-[#17347f] to-[#43298f] p-4 transition-transform active:scale-[.99] sm:p-5"><span className="score text-4xl">{pct(n > 9 ? live.summary.accuracy : backtest.overall.accuracy)}</span>
          <span className="min-w-0 flex-1"><span className="block font-extrabold">Pick history</span><span className="block text-[15px] text-white/80">{n > 9 ? `of ${n} recorded picks were right` : `right in tests on ${backtest.overall.n.toLocaleString("en-US")} past games`}</span></span><span aria-hidden className="text-2xl text-white/60">›</span></Link>
        <Link href="/trade" className="flex items-center gap-4 rounded-2xl border border-line bg-panel p-4 transition-transform active:scale-[.99] hover:bg-raised sm:p-5"><svg width="36" height="36" viewBox="0 0 24 24" fill="none" stroke="#ffbf4d" strokeWidth="2.200" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M4 8h14l-4-4M20 16H6l4 4" /></svg>
          <span className="min-w-0 flex-1"><span className="block font-extrabold">Trade Lab</span><span className="block text-[15px] text-soft">Build a trade and grade each side</span></span><span aria-hidden className="text-2xl text-dim">›</span></Link>
      </div>
      <Freshness meta={meta} />
    </div>
  );
}
