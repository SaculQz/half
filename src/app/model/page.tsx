import type { Metadata } from "next";
import { Section } from "@/components/ui";
import { getMeta, getModel } from "@/lib/data";
import { pct, seasonLabel, stamp } from "@/lib/format";

export const revalidate = 300;
export const metadata: Metadata = { title: "The model" };

const SOURCES = [
  ["Box scores, schedule, results", "SportsDataverse archive of ESPN data", "Daily, overnight", "Community-run. A late rebuild means last night's games are missing."],
  ["Injury reports, for training and backtests", "NBA official injury report, archived by SportsDataverse", "Daily archive of reports the league files through the day", "Starts December 2018, so earlier seasons train without injury data."],
  ["Injuries right now", "ESPN public feed", "Checked on every update", "Undocumented and can change without notice. The official archive is the backup."],
  ["Live scores", "ESPN public feed", "Every minute while games are on", "Same caveat. Scores never affect a forecast."],
];

export default async function ModelPage() {
  const [m, meta] = await Promise.all([getModel(), getMeta()]);
  const o = m.backtest.overall;
  const top = m.importance[0].share;
  return (
    <div className="space-y-12">
      <div><h1>How the model works</h1>
        <div className="mt-3 max-w-2xl space-y-3 text-soft">
          <p>Two models look at each game: a logistic regression, which weighs every factor in a straight line, and XGBoost, which picks up interactions between them. The forecast is the average of the two. They learned from {m.trainGames.toLocaleString("en-US")} games between {seasonLabel(m.trainSeasons[0])} and {seasonLabel(m.trainSeasons[1])}.</p>
          <p>It knows team strength adjusted for opponents, recent form, home court, rest, schedule, matchup history and who is expected to play. It does not know motivation, trades announced an hour ago, or betting odds.</p>
        </div></div>

      <Section title="What moves the forecasts" note="Average share of influence across the last four seasons.">
        <ul className="max-w-3xl">{m.importance.map((i) => (
          <li key={i.name} className="grid grid-cols-[11rem_1fr_3rem] items-center gap-3 py-1.5 text-sm"><span className="text-soft">{i.name}</span>
            <span className="h-2.5 bg-turf" style={{ width: `${(i.share / top) * 100}%`, minWidth: 2 }} aria-hidden /><span className="num text-right">{pct(i.share)}</span></li>))}</ul>
        <p className="mt-3 max-w-2xl text-[13px] text-dim">Injuries look small because this only counts changes from a team&rsquo;s recent lineups. Who is on the floor is also most of what &ldquo;lineup talent&rdquo; and &ldquo;starting five&rdquo; measure.</p>
      </Section>

      <Section title="Is it better than something simple?" note={`Same ${o.n.toLocaleString("en-US")} backtested games for every method. Lower log loss is better.`}>
        <table className="num max-w-3xl text-sm"><thead><tr className="border-b border-line text-right"><th className="py-2 text-left">Method</th><th>Winners picked</th><th className="pl-3">Log loss</th></tr></thead>
          <tbody>{m.backtest.baselines.map((b, i) => <tr key={b.name} className="border-b border-line text-right"><td className={`py-2 text-left ${i ? "text-soft" : "font-medium"}`}>{b.name}</td><td className={i ? "text-soft" : "font-medium"}>{pct(b.accuracy, 1)}</td><td className="pl-3 text-soft">{b.logLoss?.toFixed(3) ?? "–"}</td></tr>)}</tbody></table>
        <p className="mt-3 max-w-2xl text-sm text-soft">Picking about two winners in three is close to the ceiling for NBA games. This has not been tested against betting lines, so there is no evidence that it beats them.</p>
      </Section>

      <Section title="How we keep it honest">
        <ul className="max-w-2xl list-disc space-y-2 pl-5 text-soft marker:text-dim">
          <li>Every season is forecast by a model trained only on earlier seasons.</li>
          <li>Each day&rsquo;s inputs are computed before any of that day&rsquo;s results are read. An automated test scrambles all future results and checks that no input changes.</li>
          <li>Backtests use the injury report as it stood an hour before tip-off, not who ended up playing.</li>
          <li>Settings were chosen on 2019–20 to 2021–22. The seasons reported here were not used to tune anything.</li>
          <li>Live forecasts are append-only. Games that start before a forecast is recorded stay blank.</li>
        </ul>
      </Section>

      <Section title="What injury designations really mean" note="How often listed players ended up playing, measured from every official report since December 2018.">
        <table className="num max-w-md text-sm"><thead><tr className="border-b border-line text-right"><th className="py-2 text-left">Listed as</th><th>Played</th><th>Cases</th></tr></thead>
          <tbody>{m.statusRates.map((s) => <tr key={s.status} className="border-b border-line text-right"><td className="py-2 text-left">{s.status}</td><td className="font-medium">{pct(s.played, 1)}</td><td className="text-dim">{s.n.toLocaleString("en-US")}</td></tr>)}</tbody></table>
      </Section>

      <Section title="Where the data comes from" note={meta.injurySource === "espn-live" ? "The latest update used live injury data." : "The latest update used the official injury archive because the live feed was not reachable."}>
        <div className="overflow-x-auto"><table className="min-w-[44rem] text-sm"><thead><tr className="border-b border-line text-left"><th className="py-2 pr-4">What</th><th className="pr-4">Source</th><th className="pr-4">Updated</th><th>Limits</th></tr></thead>
          <tbody>{SOURCES.map((r) => <tr key={r[0]} className="border-b border-line align-top">{r.map((c, i) => <td key={i} className={`py-2.5 pr-4 ${i ? "text-soft" : "font-medium"}`}>{c}</td>)}</tr>)}</tbody></table></div>
        <p className="num mt-4 text-[13px] text-dim">Model {m.version}, trained {stamp(m.trainedAt)}.</p>
      </Section>
    </div>
  );
}
