import Link from "next/link";
import { Freshness } from "@/components/freshness";
import { Slate } from "@/components/slate";
import { getGames, getMeta, getTeamMap, getTracker } from "@/lib/data";
import { pct, stamp } from "@/lib/format";

export const revalidate = 300;

export default async function GamesPage() {
  const [{ games }, teams, meta, tracker] = await Promise.all([getGames(), getTeamMap(), getMeta(), getTracker()]);
  const live = tracker.live;
  const strong = tracker.backtest.tiers.at(-1)!;
  return (
    <div className="space-y-10">
      <div className="flex flex-wrap items-end justify-between gap-x-10 gap-y-3">
        <div>
          <h1>Who wins, and how sure we are</h1>
          <p className="mt-2 max-w-xl text-soft">Win probabilities for every NBA game. Open a game to see what is driving its number.</p>
        </div>
        <Freshness meta={meta} />
      </div>
      <Slate games={games} teams={teams} now={new Date().toISOString()} />
      <section className="grid gap-x-10 gap-y-6 border-t border-line pt-6 md:grid-cols-2">
        <div>
          <h2>On the record</h2>
          <p className="mt-2 text-soft">
            {live.summary.n > 0
              ? <>{live.summary.correct} of {live.summary.n} recorded forecasts have been right ({pct(live.summary.accuracy, 1)}). </>
              : <>{live.rows.length} forecasts are recorded and waiting for results. </>}
            {live.startedAt && <>Recording began {stamp(live.startedAt)}. Nothing is ever edited or back-filled. </>}
            <Link href="/tracker" className="link">See the track record</Link>
          </p>
        </div>
        <div>
          <h2>What to expect</h2>
          <p className="mt-2 text-soft">
            In a backtest of {tracker.backtest.overall.n.toLocaleString("en-US")} games the model picked {pct(tracker.backtest.overall.accuracy, 1)} of winners,
            and {pct(strong.accuracy, 1)} when it was at least 75% sure. Upsets are normal: a 70% favorite loses three times in ten.{" "}
            <Link href="/model" className="link">How the model works</Link>
          </p>
        </div>
      </section>
    </div>
  );
}
