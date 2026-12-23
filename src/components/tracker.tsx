"use client";
import Link from "next/link";
import { useMemo, useState } from "react";
import type { Bin, Team, TrackerDoc } from "@/lib/types";
import { matchColors } from "@/lib/color";
import { byPeriod, favored, isCorrect, lastDays, summarize, type Graded, type Period } from "@/lib/scoring";
import { day, etDate, pct, seasonLabel, stamp } from "@/lib/format";
import { AccuracyChart, CalibrationChart } from "./charts";
import { ProbBar } from "./prob-bar";
import { TeamLogo, type LogoTeam } from "./team-logo";
import { Empty, Outcome, Panel, Section, Segmented, Stat } from "./ui";

type Row = Graded & { gameId: number; home: number; away: number };
type Teams = Record<number, LogoTeam & Pick<Team, "name">>;

export function Tracker({ doc, teams, season }: { doc: TrackerDoc; teams: Teams; season: number }) {
  const [tab, setTab] = useState<"live" | "backtest">("live");
  return (
    <div>
      <Segmented label="Record type" value={tab} onChange={setTab} options={[{ value: "live", label: "Recorded picks" }, { value: "backtest", label: "Backtest" }]} />
      <div className="mt-6 space-y-12">{tab === "live" ? <Live doc={doc} teams={teams} /> : <Backtest doc={doc} teams={teams} season={season} />}</div>
    </div>
  );
}

function Live({ doc, teams }: { doc: TrackerDoc; teams: Teams }) {
  const { live } = doc;
  const today = etDate(new Date(doc.asOf));
  const done = useMemo<Row[]>(() => live.rows.filter((r) => r.homeScore !== null)
    .map((r) => ({ gameId: r.gameId, home: r.home, away: r.away, homeProb: r.homeProb, date: etDate(new Date(r.tip)), homeScore: r.homeScore!, awayScore: r.awayScore! })), [live.rows]);
  const graded = live.rows.filter((r) => r.homeScore !== null && typeof r.margin === "number"), miss = graded.length ? graded.reduce((n, r) => n + Math.abs(r.homeScore! - r.awayScore! - r.margin!), 0) / graded.length : null;
  const open = live.rows.filter((r) => r.homeScore === null).reverse();
  return (
    <>
      <p className="max-w-2xl text-lg text-soft">Written down before tip-off and never changed afterwards. If a pick moves, a new version is added and the last one before the game is graded.</p>
      {done.length ? <><div className="space-y-3"><Windows rows={done} today={today} />{done.length < 100 && <p className="rounded-2xl border border-line bg-panel p-4 text-soft">Only {done.length} recorded {done.length === 1 ? "pick has" : "picks have"} finished so far. That is far too few to judge anything, good or bad. Expect the rate to settle near the backtest.</p>}{miss !== null && <p className="num text-[15px] text-soft">Projected margins have missed by {miss.toFixed(1)} points on average over {graded.length} {graded.length === 1 ? "game" : "games"}.</p>}</div><Trend rows={done} /><Calibration bins={live.bins} n={done.length} /></>
        : <div className="flex flex-wrap items-center gap-x-8 gap-y-3 rounded-2xl bg-linear-to-r from-[#17347f] to-[#43298f] p-6"><span className="score text-7xl">{open.length}</span><p className="max-w-md text-lg">picks are waiting on results. Accuracy appears here as soon as the first game ends. The backtest shows how the same model did on past seasons.</p></div>}
      <Section title="Waiting on results">
        {open.length ? <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-3">{open.map((r) => {
          const h = teams[r.home], a = teams[r.away], c = matchColors(h, a), f = r.homeProb >= 0.5 ? h : a;
          return (
            <Link key={r.gameId} href={`/games/${r.gameId}`} title={`Recorded ${stamp(r.recordedAt)}. Fingerprint ${r.hash}`} className="rounded-2xl border border-line bg-panel p-4 transition-colors hover:border-blue hover:bg-raised">
              <div className="flex items-center gap-2"><TeamLogo team={a} size={36} /><span className="text-dim">at</span><TeamLogo team={h} size={36} /><span className="ml-auto text-right leading-tight"><span className="score block text-2xl">{pct(favored(r.homeProb))}</span><span className="text-[14px] text-soft">{f.name}</span></span></div>
              <div className="mt-3"><ProbBar homeProb={r.homeProb} homeColor={c.home} awayColor={c.away} height={8} /></div>
              <div className="num mt-3 flex justify-between text-[13px] text-dim"><span>{day(r.tip)}{r.revisions > 1 && `, version ${r.revisions}`}</span><span>ID {r.hash.slice(0, 8)}</span></div>
            </Link>); })}</div>
          : <Empty title="Nothing pending">New picks are recorded within 48 hours of tip-off.</Empty>}
        <p className="mt-4 max-w-2xl text-[14px] text-dim">Each ID is a fingerprint built from the pick and the one before it, so changing an old pick would break every later one. {live.ledgerLength} entries so far.</p>
      </Section>
      {done.length > 0 && <Log rows={done} teams={teams} linked />}
    </>
  );
}

function Backtest({ doc, teams, season }: { doc: TrackerDoc; teams: Teams; season: number }) {
  const rows = doc.simulated.rows as Row[];
  const b = doc.backtest;
  const bars = (items: { k: string; label: string; note: string; v: number | null }[]) => (
    <Panel className="space-y-4 p-4 sm:p-6">{items.map((i) => (
      <div key={i.k} className="grid grid-cols-[1fr_auto] items-end gap-x-4 gap-y-1.5"><span className="font-semibold">{i.label} <span className="num font-normal text-dim">{i.note}</span></span><span className="score text-2xl">{pct(i.v, 1)}</span>
        <div className="col-span-2 h-3 rounded-full bg-raised" aria-hidden><div className="h-full rounded-full bg-linear-to-r from-blue to-violet" style={{ width: `${(i.v ?? 0) * 100}%` }} /></div></div>))}</Panel>
  );
  return (
    <>
      <p className="max-w-2xl text-lg text-soft">Past games replayed with only what was known an hour before tip-off, using a model trained on earlier seasons. These were <strong className="text-ink">worked out afterwards, not recorded live</strong>.</p>
      <div className="grid gap-x-6 gap-y-12 lg:grid-cols-2">
        <Section title="Winners picked by season">{bars([...b.seasons].reverse().map((s) => ({ k: String(s.season), label: seasonLabel(s.season), note: `${s.n.toLocaleString("en-US")} games${s.inProgress ? " so far" : ""}`, v: s.accuracy })))}
          <p className="num mt-3 text-[14px] text-dim">All {b.overall.n.toLocaleString("en-US")} games: {pct(b.overall.accuracy, 1)}, log loss {b.overall.logLoss?.toFixed(3)}, Brier score {b.overall.brier?.toFixed(3)}. Calling every game 50/50 scores 0.693 and 0.250; lower is better.</p></Section>
        <Section title="Surer picks win more often">{bars(b.tiers.map((t) => ({ k: t.tier, label: t.tier, note: `${t.n.toLocaleString("en-US")} games`, v: t.accuracy })))}</Section>
      </div>
      <Calibration bins={b.bins} n={b.overall.n} />
      <h2 className="border-t border-line pt-8 !text-2xl">{seasonLabel(season)}, simulated</h2>
      {rows.length ? <><Windows rows={rows} today={rows[0].date} /><Trend rows={rows} /><Log rows={rows} teams={teams} /></> : <Empty title="No games yet this season" />}
    </>
  );
}

function Windows({ rows, today }: { rows: Row[]; today: string }) {
  const items = [{ label: "Latest day", rows: lastDays(rows, rows[0].date, 1) }, { label: "Last 7 days", rows: lastDays(rows, today, 7) }, { label: "Last 30 days", rows: lastDays(rows, today, 30) }, { label: "All games", rows }];
  return <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">{items.map((i) => { const s = summarize(i.rows);
    return <Stat key={i.label} label={i.label} value={pct(s.accuracy)} note={s.n ? `${s.correct} of ${s.n} right, ${pct(s.expected)} expected` : "No games"} />; })}</div>;
}

function Trend({ rows }: { rows: Row[] }) {
  const [p, setP] = useState<Period>("week");
  const data = useMemo(() => byPeriod(rows, p), [rows, p]);
  return (
    <Section title="Winners picked over time" note="The white line is how many the model itself expected to get right. A single day is mostly luck."
      action={<Segmented label="Group by" value={p} onChange={setP} options={[{ value: "day", label: "Daily" }, { value: "week", label: "Weekly" }, { value: "month", label: "Monthly" }]} />}>
      <Panel className="p-3 sm:p-6"><AccuracyChart data={data} unit={p} /></Panel>
    </Section>
  );
}

function Calibration({ bins, n }: { bins: Bin[]; n: number }) {
  const has = bins.filter((b) => b.n >= 10);
  return (
    <Section title="Can you trust the percentages?" note="A 70% pick should win about 70% of the time. Dots on the dashed line mean the odds were right.">
      {has.length >= 2 ? <Panel className="grid items-center gap-x-10 gap-y-5 p-3 sm:p-6 lg:grid-cols-[1.4fr_1fr]"><div className="min-w-0"><CalibrationChart bins={bins} /></div>
        <table className="num"><thead><tr className="text-right"><th className="py-1.5 text-left">Model said</th><th>Really won</th><th>Games</th></tr></thead>
          <tbody>{has.map((b) => <tr key={b.lo} className="border-t border-line text-right"><td className="py-1.5 text-left text-soft">{pct(b.predicted, 1)}</td><td className="font-extrabold">{pct(b.actual, 1)}</td><td className="text-dim">{b.n.toLocaleString("en-US")}</td></tr>)}</tbody></table></Panel>
        : <Empty title={`Too early to judge from ${n} ${n === 1 ? "game" : "games"}`}>This needs at least 10 results at two different confidence levels, and a few hundred before it means much.</Empty>}
    </Section>
  );
}

function Log({ rows, teams, linked = false }: { rows: Row[]; teams: Teams; linked?: boolean }) {
  const [n, setN] = useState(12);
  return (
    <Section title="Every pick">
      <Panel className="overflow-hidden"><ul>{rows.slice(0, n).map((r) => {
        const pick = r.homeProb > 0.5 ? r.home : r.away, hw = r.homeScore > r.awayScore;
        const body = <><span className="flex items-center gap-2"><TeamLogo team={teams[r.away]} size={32} /><span className={`score w-11 text-center text-xl ${hw ? "text-soft/70" : ""}`}>{r.awayScore}</span><span className="text-dim">–</span><span className={`score w-11 text-center text-xl ${hw ? "" : "text-soft/70"}`}>{r.homeScore}</span><TeamLogo team={teams[r.home]} size={32} /></span>
          <span className="num ml-auto text-right leading-tight sm:ml-4 sm:text-left"><span className="font-semibold">{teams[pick].name} {pct(favored(r.homeProb))}</span><span className="block text-[14px] text-dim">{day(r.date)}</span></span><span className="w-full sm:ml-auto sm:w-auto"><Outcome correct={isCorrect(r)} /></span></>;
        const cls = "flex flex-wrap items-center gap-x-3 gap-y-1 px-4 py-3";
        return <li key={r.gameId} className="border-b border-line last:border-0">{linked ? <Link href={`/games/${r.gameId}`} className={`${cls} hover:bg-raised`}>{body}</Link> : <div className={cls}>{body}</div>}</li>; })}</ul></Panel>
      {n < rows.length && <button type="button" onClick={() => setN(n + 50)} className="mt-4 rounded-full bg-raised px-6 py-3 font-bold ring-1 ring-rule hover:bg-line">Show more picks</button>}
    </Section>
  );
}
