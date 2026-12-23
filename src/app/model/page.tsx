import type { Metadata } from "next";
import { PageTitle, Panel, Section } from "@/components/ui";
import { getMeta, getModel } from "@/lib/data";
import { AuditReport } from "@/components/audit";
import { pct, seasonLabel, stamp } from "@/lib/format";

export const revalidate = 300;
export const metadata: Metadata = { title: "The model" };

const SOURCES = [
  ["Box scores, schedule, results", "SportsDataverse archive of ESPN data", "Daily, overnight", "Community-run. A late rebuild means last night's games are missing."],
  ["Injury reports, for training and backtests", "NBA official injury report, archived by SportsDataverse", "Daily archive of reports the league files through the day", "Starts December 2018, so earlier seasons train without injury data."],
  ["Injuries right now", "ESPN public feed", "Checked on every update", "Undocumented and can change without notice. The official archive is the backup."],
  ["Live scores", "ESPN public feed", "Every 7 seconds while games are on", "Same caveat. Scores never affect a forecast."],
];

export default async function ModelPage() {
  const [m, meta] = await Promise.all([getModel(), getMeta()]);
  const o = m.backtest.overall;
  const top = m.importance[0].share;
  const steps = [
    ["Rate both teams", "Strength adjusted for opponents, recent form, home court, rest, schedule and past meetings."],
    ["Check who is playing", "Each player\u2019s value, weighted by minutes and the chance they suit up from the injury report."],
    ["Ask two models", "A logistic regression weighs each factor directly. XGBoost finds combinations it misses."],
    ["Average and calibrate", "The two answers are averaged and adjusted so 70% really means about 70%."],
  ];
  return (
    <div className="space-y-14">
      <div className="space-y-6"><PageTitle title="How the model works">It learned from {m.trainGames.toLocaleString("en-US")} games between {seasonLabel(m.trainSeasons[0])} and {seasonLabel(m.trainSeasons[1])}. It does not know motivation or trades announced an hour ago.</PageTitle>
        <ol className="grid gap-px overflow-hidden rounded-2xl bg-line sm:grid-cols-2 lg:grid-cols-4">{steps.map(([t, d], i) => <li key={t} className="bg-linear-to-br from-[#182a6b] to-panel p-5"><span className="score text-5xl text-white/35">{i + 1}</span><h3 className="mt-2 text-lg">{t}</h3><p className="mt-1 text-soft">{d}</p></li>)}</ol></div>

      <div className="grid gap-x-6 gap-y-14 lg:grid-cols-2">
        <Section title="What moves the picks" note="Average share of influence, last four seasons">
          <Panel className="space-y-3 p-4 sm:p-6">{m.importance.map((i) => (
            <div key={i.name}><div className="num flex justify-between"><span className="font-semibold">{i.name}</span><b>{i.share < 0.01 ? "<1%" : pct(i.share)}</b></div>
              <div className="mt-1 h-3 rounded-full bg-raised" aria-hidden><div className="h-full rounded-full bg-linear-to-r from-blue to-violet" style={{ width: `${(i.share / top) * 100}%` }} /></div></div>))}</Panel>
          <p className="mt-3 text-[14px] text-dim">Injuries look small because this only counts changes from a team&rsquo;s recent lineups. Who is on the floor is also most of what lineup talent and starting five measure.</p>
        </Section>
        <div className="space-y-14">
          <Section title="Is it better than something simple?" note={`Winners picked in the same ${o.n.toLocaleString("en-US")} backtested games`}>
            <Panel className="space-y-4 p-4 sm:p-6">{m.backtest.baselines.map((b, i) => (
              <div key={b.name}><div className="flex items-end justify-between gap-3"><span className={i ? "text-soft" : "font-bold"}>{b.name}</span><span className={`score text-2xl ${i ? "text-soft" : ""}`}>{pct(b.accuracy, 1)}</span></div>
                <div className="mt-1 h-3 rounded-full bg-raised" aria-hidden><div className={`h-full rounded-full ${i ? "bg-rule" : "bg-linear-to-r from-blue to-violet"}`} style={{ width: `${(b.accuracy ?? 0) * 100}%` }} /></div></div>))}</Panel>
            <p className="mt-3 text-[15px] text-soft">Picking winners is only half of it. The report below checks whether the percentages can be trusted.</p>
          </Section>
          <Section title="What injury labels really mean" note="How often listed players ended up playing, since December 2018">
            <Panel className="grid grid-cols-2 gap-px overflow-hidden bg-line sm:grid-cols-5">{m.statusRates.map((s) => <div key={s.status} className="bg-panel p-4"><div className="score text-3xl">{s.played < 0.01 ? "<1%" : pct(s.played)}</div><div className="mt-1 text-[15px] font-semibold">{s.status}</div><div className="num text-[13px] text-dim">{s.n.toLocaleString("en-US")} cases</div></div>)}</Panel>
          </Section>
        </div>
      </div>

      {m.audit && <AuditReport a={m.audit} />}

      <Section title="How we keep it honest">
        <ul className="grid gap-3 md:grid-cols-2">{[
          "Every season is forecast by a model trained only on earlier seasons.",
          "Each day\u2019s inputs are computed before that day\u2019s results are read. A test scrambles all future results and checks that nothing changes.",
          "Backtests use the injury report as it stood an hour before tip-off, not who ended up playing.",
          "Settings were chosen on 2019\u201320 to 2021\u201322. The seasons reported here were not used to tune anything.",
          "Live picks can only be added. Games that start before a pick is recorded stay blank.",
          "Everything written on a card before tip-off, from the win chance and margin to the injury list, stays as it was once the game starts.",
        ].map((x) => <li key={x} className="flex gap-3 rounded-2xl border border-line bg-panel p-4"><span aria-hidden className="font-bold text-good">✓</span><span className="text-soft">{x}</span></li>)}</ul>
      </Section>

      <Section title="Where the data comes from" note={meta.injurySource === "espn-live" ? "The latest update used live injury data." : "The latest update used the official injury archive because the live feed was not reachable."}>
        <div className="grid gap-3 sm:grid-cols-2">{SOURCES.map(([what, src, when, limit]) => <Panel key={what} className="p-5"><h3 className="text-lg">{what}</h3><p className="mt-1 text-soft">{src}. {when}.</p><p className="mt-2 text-[15px] text-dim">{limit}</p></Panel>)}</div>
        <p className="num mt-4 text-[14px] text-dim">Model {m.version}, trained {stamp(m.trainedAt)}.</p>
      </Section>
    </div>
  );
}
