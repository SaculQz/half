import Link from "next/link";
import { Freshness } from "@/components/freshness";
import { Slate } from "@/components/slate";
import { TeamLogo } from "@/components/team-logo";
import { getGames, getMeta, getTeamMap, getTracker } from "@/lib/data";
import { deepColor } from "@/lib/color";
import { pct, signed } from "@/lib/format";

export const revalidate = 300;

export default async function GamesPage() {
  const [{ games }, teams, meta, tracker] = await Promise.all([getGames(), getTeamMap(), getMeta(), getTracker()]);
  const { live, backtest } = tracker;
  const strong = backtest.tiers.at(-1)!;
  const best = Object.values(teams).filter((t) => t.ranks.net).sort((a, b) => a.ranks.net - b.ranks.net).slice(0, 8);
  return (
    <div className="space-y-12">
      <Slate games={games} teams={teams} now={new Date().toISOString()} />

      <section>
        <div className="mb-4 flex items-end justify-between gap-4"><div><h2>Best teams right now</h2><p className="mt-1 text-[15px] text-dim">By net rating: points better than opponents per 100 possessions</p></div>
          <Link href="/teams" className="link shrink-0 text-[15px] font-semibold">All 30 teams</Link></div>
        <ol className="rail -mx-4 flex gap-3 px-4 sm:mx-0 sm:px-0">
          {best.map((t, i) => (
            <li key={t.id} className="flex-1">
              <Link href={`/teams/${t.slug}`} className="relative block h-36 min-w-[7.75rem] overflow-hidden rounded-2xl p-3 transition-transform hover:-translate-y-1" style={{ background: `linear-gradient(160deg, ${deepColor(t)}, var(--color-panel))` }}>
                <TeamLogo team={t} size={104} className="absolute -right-6 -bottom-5 opacity-90" />
                <span className="score text-lg text-white/70">{i + 1}</span>
                <span className="score mt-1 block text-2xl">{signed(t.values.net)}</span>
                <span className="block text-[15px] font-semibold">{t.name}</span>
              </Link>
            </li>
          ))}
        </ol>
      </section>

      <section className="overflow-hidden rounded-2xl bg-linear-to-r from-[#17347f] to-[#43298f]">
        <div className="grid gap-px md:grid-cols-[1.2fr_1fr_1fr]">
          <div className="p-6"><h2>Every pick stays on the record</h2>
            <p className="mt-2 text-soft">{live.summary.n > 0
              ? <>{live.summary.correct} of {live.summary.n} recorded picks have been right so far ({pct(live.summary.accuracy)}).</>
              : <>{live.rows.length} picks are locked to the record and waiting for results.</>} None can be edited or added after tip-off.</p>
            <Link href="/tracker" className="mt-4 inline-block rounded-full bg-white px-5 py-2.5 font-bold text-[#10143a] transition-transform hover:scale-[1.03]">See prediction history</Link></div>
          <div className="flex flex-col justify-center px-6 pb-6 md:py-6"><span className="score text-6xl">{pct(backtest.overall.accuracy)}</span><p className="mt-2 text-soft">of winners picked in a backtest of {backtest.overall.n.toLocaleString("en-US")} games</p></div>
          <div className="flex flex-col justify-center px-6 pb-6 md:py-6"><span className="score text-6xl">{pct(strong.accuracy)}</span><p className="mt-2 text-soft">when the model was at least 75% sure</p></div>
        </div>
      </section>
      <Freshness meta={meta} />
    </div>
  );
}
