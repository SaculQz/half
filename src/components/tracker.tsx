"use client";
import Link from "next/link";
import { useMemo, useState } from "react";
import type { Bin, Team, TrackerDoc } from "@/lib/types";
import { byPeriod, favored, isCorrect, lastDays, summarize, type Graded, type Period } from "@/lib/scoring";
import { day, etDate, pct, seasonLabel, stamp } from "@/lib/format";
import { AccuracyChart, CalibrationChart } from "./charts";
import { Empty, Outcome, Section, Segmented, Stat } from "./ui";

type Row = Graded & { gameId: number; home: number; away: number };
type Teams = Record<number, Pick<Team, "abbr" | "name">>;

export function Tracker({ doc, teams, season }: { doc: TrackerDoc; teams: Teams; season: number }) {
  const [tab, setTab] = useState<"live" | "backtest">("live");
  return (
    <div>
      <Segmented label="Record type" value={tab} onChange={setTab} options={[{ value: "live", label: "Recorded forecasts" }, { value: "backtest", label: "Backtest" }]} />
      <div className="mt-8 space-y-12">{tab === "live" ? <Live doc={doc} teams={teams} /> : <Back doc={doc} teams={teams} season={season} />}</div>
    </div>
  );
}

function Live({ doc, teams }: { doc: TrackerDoc; teams: Teams }) {
  const { live } = doc;
  const today = etDate(new Date(doc.asOf));
  const done = useMemo<Row[]>(() => live.rows.filter((r) => r.homeScore !== null)
    .map((r) => ({ gameId: r.gameId, home: r.home, away: r.away, homeProb: r.homeProb, date: etDate(new Date(r.tip)), homeScore: r.homeScore!, awayScore: r.awayScore! })), [live.rows]);
  const open = live.rows.filter((r) => r.homeScore === null).reverse();
  return (
    <>
      <p className="max-w-2xl text-soft">These forecasts were written down before tip-off and cannot be changed afterwards. If a forecast moves, the new version is added and the last one before the game is graded.</p>
      {done.length ? <><Windows rows={done} today={today} /><Trend rows={done} />
        <Calibration bins={live.bins} n={done.length} /></>
        : <Empty title="No recorded forecast has finished yet"><p>{open.length} are waiting on results{open[0] && <>, starting with {teams[open[0].away].name} at {teams[open[0].home].name} on {day(open[0].tip)}</>}. Accuracy and calibration fill in here as games end. The backtest tab shows how the same model did on past seasons.</p></Empty>}
      <Section title="Waiting on results">
        {open.length ? <table className="num text-sm"><thead><tr className="border-b border-line text-left"><th className="py-2 pr-3">Game</th><th className="pr-3">Pick</th><th className="hidden pr-3 sm:table-cell">Recorded</th><th className="text-right">Fingerprint</th></tr></thead>
          <tbody>{open.map((r) => { const h = r.homeProb >= 0.5;
            return <tr key={r.gameId} className="border-b border-line"><td className="py-2.5 pr-3"><Link className="link" href={`/games/${r.gameId}`}>{teams[r.away].abbr} at {teams[r.home].abbr}</Link> <span className="text-dim">{day(r.tip)}</span></td>
              <td className="pr-3 font-medium">{teams[h ? r.home : r.away].abbr} {pct(favored(r.homeProb), 1)}</td><td className="hidden pr-3 text-dim sm:table-cell">{stamp(r.recordedAt)}{r.revisions > 1 && ` (version ${r.revisions})`}</td><td className="text-right text-dim" title={r.hash}>{r.hash.slice(0, 8)}</td></tr>; })}</tbody></table>
          : <Empty title="Nothing pending">New forecasts are recorded within 48 hours of tip-off.</Empty>}
        <p className="mt-3 max-w-2xl text-[13px] text-dim">Each fingerprint is computed from the forecast and the fingerprint before it, so changing an old forecast would break every later one. {live.ledgerLength} entries so far.</p>
      </Section>
      {done.length > 0 && <Log rows={done} teams={teams} />}
    </>
  );
}

function Back({ doc, teams, season }: { doc: TrackerDoc; teams: Teams; season: number }) {
  const rows = doc.simulated.rows as Row[];
  const b = doc.backtest;
  return (
    <>
      <p className="max-w-2xl text-soft">A backtest replays past games with only what was known an hour before tip-off, using a model trained on earlier seasons. These numbers were <strong className="font-semibold text-ink">calculated afterwards, not recorded live</strong>, so treat them as an estimate of what to expect.</p>
      <Section title="By season"><SeasonTable doc={doc} /></Section>
      <Calibration bins={b.bins} n={b.overall.n} />
      <Section title="By confidence" note="Confident forecasts should win more often. They do.">
        <table className="num text-sm"><thead><tr className="border-b border-line text-right"><th className="py-2 text-left">Forecast for the favorite</th><th>Games</th><th className="pl-3">Winners picked</th></tr></thead>
          <tbody>{b.tiers.map((t) => <tr key={t.tier} className="border-b border-line text-right"><td className="py-2 text-left">{t.tier}</td><td className="text-soft">{t.n.toLocaleString("en-US")}</td><td className="pl-3 font-medium">{pct(t.accuracy, 1)}</td></tr>)}</tbody></table>
      </Section>
      <div className="border-t border-line pt-5"><h2 className="!text-xl">{seasonLabel(season)} season, simulated</h2></div>
      {rows.length ? <><Windows rows={rows} today={rows[0].date} /><Trend rows={rows} /><Log rows={rows} teams={teams} /></> : <Empty title="No games yet this season" />}
    </>
  );
}

function Windows({ rows, today }: { rows: Row[]; today: string }) {
  const items = [{ label: "Latest day", rows: lastDays(rows, rows[0].date, 1) }, { label: "Last 7 days", rows: lastDays(rows, today, 7) }, { label: "Last 30 days", rows: lastDays(rows, today, 30) }, { label: "All games", rows }];
  return <div className="grid grid-cols-2 gap-6 md:grid-cols-4">{items.map((i) => { const s = summarize(i.rows);
    return <Stat key={i.label} label={i.label} value={pct(s.accuracy, 1)} note={s.n ? `${s.correct} of ${s.n}, expected ${pct(s.expected, 1)}` : "No games"} />; })}</div>;
}

function Trend({ rows }: { rows: Row[] }) {
  const [p, setP] = useState<Period>("week");
  const data = useMemo(() => byPeriod(rows, p), [rows, p]);
  return (
    <Section title="Winners picked over time" note="Bars are the share of winners picked. The white line is the share the model itself expected; a single day is mostly luck."
      action={<Segmented label="Group by" value={p} onChange={setP} options={[{ value: "day", label: "Daily" }, { value: "week", label: "Weekly" }, { value: "month", label: "Monthly" }]} />}>
      <div className="border border-line bg-panel p-3"><AccuracyChart data={data} unit={p} /></div>
    </Section>
  );
}

function Calibration({ bins, n }: { bins: Bin[]; n: number }) {
  const has = bins.filter((b) => b.n >= 10);
  return (
    <Section title="Can the percentages be trusted?" note="If the model says 70%, that team should win about 70% of the time. Dots on the dashed line mean the stated odds were right. Bigger dots hold more games.">
      {has.length >= 2 ? <div className="grid items-center gap-x-10 gap-y-4 lg:grid-cols-[1.3fr_1fr]"><div className="min-w-0 border border-line bg-panel p-3"><CalibrationChart bins={bins} /></div>
        <table className="num text-sm"><thead><tr className="border-b border-line text-right"><th className="py-1.5 text-left">Forecast</th><th>Actually won</th><th>Games</th></tr></thead>
          <tbody>{has.map((b) => <tr key={b.lo} className="border-b border-line text-right"><td className="py-1.5 text-left">{pct(b.predicted, 1)}</td><td className="font-medium">{pct(b.actual, 1)}</td><td className="text-dim">{b.n.toLocaleString("en-US")}</td></tr>)}</tbody></table></div>
        : <Empty title={`Too early to judge from ${n} ${n === 1 ? "game" : "games"}`}>Calibration needs at least 10 results at two different confidence levels, and a few hundred before it means much.</Empty>}
    </Section>
  );
}

function SeasonTable({ doc }: { doc: TrackerDoc }) {
  const o = doc.backtest.overall;
  const row = (k: string, s: typeof o, note = "") => (
    <tr key={k} className="border-b border-line text-right"><td className="py-2 text-left">{k}{note && <span className="text-dim"> {note}</span>}</td><td className="text-soft">{s.n.toLocaleString("en-US")}</td><td className="font-medium">{pct(s.accuracy, 1)}</td><td className="hidden text-soft sm:table-cell">{s.logLoss?.toFixed(3)}</td><td className="text-soft">{s.brier?.toFixed(3)}</td></tr>);
  return (<>
    <table className="num text-sm"><thead><tr className="border-b border-line text-right"><th className="py-2 text-left">Season</th><th>Games</th><th className="pl-2">Winners picked</th><th className="hidden sm:table-cell">Log loss</th><th>Brier score</th></tr></thead>
      <tbody>{doc.backtest.seasons.map((s) => row(seasonLabel(s.season), s, s.inProgress ? "(so far)" : ""))}{row("All seasons", o)}</tbody></table>
    <p className="mt-3 text-[13px] text-dim">Lower is better for log loss and Brier score. Calling every game 50/50 scores 0.693 and 0.250.</p></>);
}

function Log({ rows, teams }: { rows: Row[]; teams: Teams }) {
  const [n, setN] = useState(15);
  return (
    <Section title="Game by game">
      <table className="num text-sm"><thead><tr className="border-b border-line text-left"><th className="py-2 pr-3">Game</th><th className="pr-3">Pick</th><th className="pr-3">Final</th><th className="text-right">Result</th></tr></thead>
        <tbody>{rows.slice(0, n).map((r) => <tr key={r.gameId} className="border-b border-line"><td className="py-2 pr-3">{teams[r.away].abbr} at {teams[r.home].abbr} <span className="block text-dim sm:inline">{day(r.date)}</span></td>
          <td className="pr-3">{teams[r.homeProb > 0.5 ? r.home : r.away].abbr} {pct(favored(r.homeProb))}</td><td className="pr-3 text-soft">{r.awayScore}–{r.homeScore}</td><td className="text-right"><Outcome correct={isCorrect(r)} /></td></tr>)}</tbody></table>
      {n < rows.length && <button type="button" onClick={() => setN(n + 50)} className="mt-4 border border-rule px-4 py-2 text-sm hover:bg-panel">Show more games</button>}
    </Section>
  );
}
