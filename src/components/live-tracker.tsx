"use client";
import dynamic from "next/dynamic";
import { useMemo, useState, type CSSProperties } from "react";
import { matchColors } from "@/lib/color";
import { day, gameDay } from "@/lib/format";
import { isLive } from "@/lib/live";
import type { Run, Side, TeamLine, Tracker, TrackerPlayer } from "@/lib/tracker-types";
import type { Game, Team } from "@/lib/types";
import { Share, Updated } from "./live-bits";
import { LockedTracker } from "./locked";
import { ProTag, useMe } from "./me";
import { SectionTabs } from "./section-tabs";
import { TeamLogo } from "./team-logo";
import { Panel, Section, Segmented } from "./ui";
import { useLive, useNow, useTracker } from "./use-live";

const wait = () => <div className="skeleton h-52" />;
const LeadChart = dynamic(() => import("./charts").then((m) => m.LeadChart), { ssr: false, loading: wait }), WinChart = dynamic(() => import("./charts").then((m) => m.WinChart), { ssr: false, loading: wait });

/** Where a game stands, from the shared scores. */
function useStage(g: Game, built: string) {
  const now = useNow(built), feed = useLive(g.date, !g.final && g.date <= gameDay(now)), live = feed.games[g.gameId];
  return { live, stage: g.final || live?.state === "post" ? "final" as const : isLive(live) ? "live" as const : null };
}
export function GameTabs({ items, game, now }: { items: { id: string; label: string }[]; game: Game; now: string }) {
  const { stage } = useStage(game, now), all = useMemo(() => (stage ? [{ id: "tracker", label: stage === "live" ? "Live tracker" : "Game tracker" }, ...items] : items), [items, stage]);
  return <SectionTabs items={all} />;
}

const made = ([m, a]: [number, number]) => (a ? (100 * m) / a : null);
const per = (x: number | null | undefined, unit = "%") => (x === null || x === undefined ? "–" : `${x.toFixed(1)}${unit}`);
interface Ctx { home: Team; away: Team; color: Record<Side, string> }

function Quarters({ line, home, away }: { line: [number[], number[]]; home: Team; away: Team }) {
  const n = Math.max(4, line[0].length, line[1].length), name = (i: number) => (i < 4 ? `Q${i + 1}` : i === 4 ? "OT" : `${i - 3}OT`);
  return <div className="overflow-x-auto rounded-2xl border border-line bg-panel"><table className="num"><caption className="sr-only">Points by quarter</caption><thead><tr><th className="py-2 pl-4 text-left">By quarter</th>{Array.from({ length: n }, (_, i) => <th key={i} className="px-1 text-center">{name(i)}</th>)}<th className="pr-4 pl-1 text-right">Total</th></tr></thead>
    <tbody>{([[away, line[0]], [home, line[1]]] as const).map(([t, xs]) => <tr key={t.id} className="border-t border-line"><th scope="row" className="py-2 pl-4 text-left !text-ink"><span className="flex items-center gap-2 font-bold"><TeamLogo team={t} size={24} />{t.abbr}</span></th>{Array.from({ length: n }, (_, i) => <td key={i} className="px-1 text-center">{xs[i] ?? <span className="text-dim">–</span>}</td>)}<td className="pr-4 pl-1 text-right text-lg font-extrabold">{xs.reduce((a, b) => a + b, 0)}</td></tr>)}</tbody></table></div>;
}

/** One number for each side, with the season figure underneath. */
function Versus({ label, value, usual, good = "high", unit = "%", note, ctx, detail }: { label: string; value: Record<Side, number | null>; usual?: Record<Side, number | null>; good?: "high" | "low"; unit?: string; note?: string; ctx: Ctx; detail?: Record<Side, string> }) {
  const a = value.away, h = value.home, best: Side | null = a === null || h === null || a === h ? null : (a > h) === (good === "high") ? "away" : "home", top = Math.max(a ?? 0, h ?? 0, 0.001);
  const cell = (s: Side) => { const v = value[s], u = usual?.[s] ?? null, d = v === null || u === null ? null : v - u, ok = d !== null && (good === "high" ? d > 0 : d < 0); return (
    <div className={s === "home" ? "text-right" : ""}><p className={`score text-2xl sm:text-3xl ${best === s || best === null ? "" : "text-soft/75"}`}>{per(v, unit)}</p>{detail && <p className="text-[13px] text-dim">{detail[s]}</p>}
      {u !== null && <p className="text-[13px] text-dim">Season {per(u, unit)}{d !== null && Math.abs(d) >= 0.1 && <span className={`ml-1.5 font-bold whitespace-nowrap ${ok ? "text-good" : "text-bad"}`}><span role="img" aria-label={ok ? "better by" : "worse by"}>{d > 0 ? "▲" : "▼"}</span> {Math.abs(d).toFixed(1)}</span>}</p>}</div>); };
  return (
    <li className="border-t border-line py-3.5 first:border-0"><p className="text-center font-bold">{label}{note && <span className="block text-[13px] font-normal text-dim">{note}</span>}</p>
      <div className="num mt-1 grid grid-cols-2 gap-6">{cell("away")}{cell("home")}</div>
      <div aria-hidden className="mt-2 grid grid-cols-2 gap-1">{(["away", "home"] as const).map((s) => <div key={s} className={`flex h-2 rounded-full bg-raised ${s === "away" ? "justify-end" : ""}`}><span className="grow-0 rounded-full transition-[width] duration-500" style={{ width: `${((value[s] ?? 0) / top) * 100}%`, background: ctx.color[s] }} /></div>)}</div></li>);
}

const where = (r: Run) => { const q = (p: number) => (p <= 4 ? `Q${p}` : p === 5 ? "OT" : `${p - 4}OT`); return r.fromPeriod === r.period && r.from === r.clock ? `${q(r.period)} ${r.clock}` : `${q(r.fromPeriod)} ${r.from} to ${q(r.period)} ${r.clock}`; };

function PlayerTable({ d, ctx }: { d: Tracker; ctx: Ctx }) {
  const [side, setSide] = useState<Side>("away"), [all, setAll] = useState(false), rows = d.players.filter((p) => p.side === side).sort((a, b) => b.pts - a.pts || b.min - a.min), shown = all ? rows : rows.slice(0, 5);
  const shots = (x: [number, number]) => `${x[0]}-${x[1]}`;
  const usual = (p: TrackerPlayer) => (p.over === null ? null : Math.abs(p.over) < 1.5 ? "About his usual scoring" : `${Math.abs(p.over).toFixed(0)} ${p.over > 0 ? "above" : "below"} his usual for ${p.min} min`);
  return (
    <Panel className="p-4 sm:p-6"><div className="mb-3 flex flex-wrap items-center justify-between gap-3"><h3 className="text-lg">Players</h3><Segmented label="Team" value={side} onChange={(s) => { setSide(s); setAll(false); }} options={[{ value: "away", label: ctx.away.name }, { value: "home", label: ctx.home.name }]} /></div>
      <ul className="num">{shown.map((p) => <li key={p.id} className="border-t border-line py-3 first:border-0"><div className="flex items-start justify-between gap-3"><div className="min-w-0"><p className="font-bold">{p.name}</p><p className="text-[14px] text-soft">{p.min} min, {shots(p.fg)} FG, {shots(p.three)} 3PT, {shots(p.ft)} FT</p></div>
        <dl className="grid shrink-0 grid-cols-3 gap-1 text-center">{([["PTS", p.pts], ["REB", p.reb], ["AST", p.ast]] as const).map(([k, v]) => <div key={k} className="flex w-10 flex-col-reverse"><dt className="text-[11px] text-dim">{k}</dt><dd className={`score ${k === "PTS" ? "text-2xl" : "text-xl"}`}>{v ?? "–"}</dd></div>)}</dl></div>
        <p className="mt-1 flex flex-wrap gap-x-3 text-[14px]">{usual(p) && <span className={`font-semibold ${p.over! >= 1.5 ? "text-good" : p.over! <= -1.5 ? "text-bad" : "text-soft"}`}>{usual(p)}</span>}{p.ppg !== null && <span className="text-dim">Season {p.ppg.toFixed(1)} a game</span>}<span className="text-dim">{[p.stl ? `${p.stl} stl` : "", p.blk ? `${p.blk} blk` : "", p.tov ? `${p.tov} TO` : "", p.pf ? `${p.pf} foul${p.pf === 1 ? "" : "s"}` : "", p.plus !== null ? `${p.plus > 0 ? "+" : ""}${p.plus}`.replace("-", "−") : ""].filter(Boolean).join(", ")}</span></p></li>)}</ul>
      {rows.length > 5 && <button type="button" onClick={() => setAll(!all)} className="mt-2 rounded-full bg-raised px-5 py-2.5 font-bold hover:bg-line">{all ? "Show the top five" : `Show all ${rows.length}`}</button>}</Panel>);
}

function Body({ d, ctx, through }: { d: Tracker; ctx: Ctx; through: string }) {
  const { home, away, color } = ctx, h = d.home!, a = d.away!, over = d.phase === "final", team = { home, away };
  const both = (f: (t: TeamLine) => number | null): Record<Side, number | null> => ({ away: f(a), home: f(h) }), usual = (k: "ortg" | "drtg" | "efg" | "fgp" | "tpp") => ({ away: d.season.away[k], home: d.season.home[k] }), shots = (f: (t: TeamLine) => [number, number]) => ({ away: f(a).join(" of "), home: f(h).join(" of ") });
  const end = over ? (d.period > 4 ? 48 + (d.period - 4) * 5 : 48) : Math.max(1, d.flow.at(-1)?.t ?? 1), m = d.momentum, sum = m ? m.home + m.away : 0;
  const head = <div className="flex items-center justify-between text-[15px] font-bold"><span className="flex items-center gap-2"><TeamLogo team={away} size={26} />{away.name}</span><span className="flex items-center gap-2">{home.name}<TeamLogo team={home} size={26} /></span></div>;
  const two = { home: { name: home.name, color: color.home }, away: { name: away.name, color: color.away } };
  const rest: [string, (t: TeamLine) => number | null][] = [["Points in the paint", (t) => t.paint], ["Fast break points", (t) => t.fast], ["Points off turnovers", (t) => t.offTov], ["Rebounds", (t) => t.reb], ["Offensive rebounds", (t) => t.orb], ["Assists", (t) => t.ast], ["Turnovers", (t) => t.tov], ["Steals", (t) => t.stl], ["Blocks", (t) => t.blk], ["Biggest lead", (t) => t.lead]];
  return (
    <div className="space-y-4">
      {d.share && <Panel className="p-4 sm:p-6"><h3 className="text-lg">{over ? "Scoring share" : "Live scoring share"}</h3><p className="mt-1 text-[15px] text-dim">Each side&rsquo;s part of all the points. It describes the score and is not a chance of winning.</p>
        <div className="mt-3 mb-2 flex items-end justify-between"><span className={`score text-4xl sm:text-6xl ${d.share.away >= d.share.home ? "" : "text-soft/70"}`}><Share value={d.share.away} /></span><span className={`score text-4xl sm:text-6xl ${d.share.home >= d.share.away ? "" : "text-soft/70"}`}><Share value={d.share.home} /></span></div>
        <div aria-hidden className="flex h-3 gap-1"><span className="rounded-full transition-[width] duration-500" style={{ width: `${d.share.away}%`, background: color.away }} /><span className="rounded-full transition-[width] duration-500" style={{ width: `${d.share.home}%`, background: color.home }} /></div></Panel>}
      {d.summary.length > 0 && <Panel className="p-4 sm:p-6"><h3 className="text-lg">{over ? "The game in short" : "The story so far"}</h3><ul className="mt-2 space-y-1.5 text-soft">{d.summary.map((s, i) => <li key={i} className={i ? "" : "text-lg font-bold text-ink"}>{s}</li>)}</ul></Panel>}
      {over && (d.win ? <Panel className="p-4 sm:p-6"><h3 className="text-lg">Win probability, play by play</h3><p className="mt-1 text-[15px] text-dim">ESPN&rsquo;s estimate after each play, not our pre-game pick and not scoring share. The {home.name} are at the top, the {away.name} at the bottom.</p><div className="mt-3"><WinChart points={d.win} {...two} /></div></Panel>
        : <p className="rounded-2xl border border-line bg-panel p-4 text-soft">There is no win probability graph for this game yet, because ESPN&rsquo;s play-by-play estimates are missing or incomplete.</p>)}
      <div className="grid gap-4 lg:grid-cols-2">
        <Panel className="p-4 sm:p-6"><h3 className="text-lg">{over ? "How the lead moved" : "Momentum"}</h3>
          {m && <div className="mt-3"><p className="text-[15px] text-dim">Points in the last {m.minutes >= 5 ? "5 minutes" : `${Math.max(1, m.minutes)} minute${m.minutes > 1 ? "s" : ""}`} of play</p><div className="num mt-1 flex items-end justify-between"><span className={`score text-4xl ${m.away >= m.home ? "" : "text-soft/70"}`}>{m.away}</span><span className="pb-1 text-[15px] font-semibold text-soft">{sum === 0 ? "No scoring" : m.away === m.home ? "Even" : `${m.home > m.away ? home.name : away.name} on top`}</span><span className={`score text-4xl ${m.home >= m.away ? "" : "text-soft/70"}`}>{m.home}</span></div>
            <div aria-hidden className="mt-2 flex h-2.5 gap-1"><span className="rounded-full transition-[width] duration-500" style={{ width: `${sum ? (100 * m.away) / sum : 50}%`, background: color.away }} /><span className="rounded-full transition-[width] duration-500" style={{ width: `${sum ? (100 * m.home) / sum : 50}%`, background: color.home }} /></div></div>}
          {d.flow.length > 0 && <div className="mt-4"><div className="mb-1 flex justify-between text-[14px] text-soft"><span className="flex items-center gap-2"><i className="h-3 w-3 rounded-full" style={{ background: color.home }} />{home.name} ahead, above</span><span className="flex items-center gap-2"><i className="h-3 w-3 rounded-full" style={{ background: color.away }} />{away.name}, below</span></div><LeadChart flow={d.flow} end={end} {...two} /></div>}</Panel>
        <Panel className="p-4 sm:p-6"><h3 className="text-lg">Scoring runs</h3><p className="mt-1 text-[15px] text-dim">Straight points without an answer. {d.leadChanges} lead change{d.leadChanges === 1 ? "" : "s"}.</p>
          {d.run && d.run.points >= 4 && <p className="mt-3 rounded-xl bg-night/60 px-4 py-3 font-bold"><span className="score mr-2 text-2xl">{d.run.points}–0</span>{team[d.run.side].name}, right now</p>}
          {d.runs.length ? <ul className="num mt-2">{d.runs.map((r, i) => <li key={i} className="flex items-center gap-3 border-t border-line py-3 first:border-0"><TeamLogo team={team[r.side]} size={34} /><span className="min-w-0 flex-1"><span className="block font-bold">{team[r.side].name}</span><span className="text-[14px] text-dim">{where(r)}</span></span><span className="score text-3xl">{r.points}–0</span></li>)}</ul> : <p className="mt-3 text-soft">No run of 6 or more yet.</p>}</Panel>
        <Panel className="p-4 sm:p-6"><h3 className="mb-3 text-lg">{over ? "Shooting" : "Live shooting"}</h3>{head}<ul className="mt-1">
          <Versus ctx={ctx} label="Field goals" value={both((t) => made(t.fg))} usual={usual("fgp")} detail={shots((t) => t.fg)} />
          <Versus ctx={ctx} label="Three-pointers" value={both((t) => made(t.three))} usual={usual("tpp")} detail={shots((t) => t.three)} />
          <Versus ctx={ctx} label="Free throws" value={both((t) => made(t.ft))} detail={shots((t) => t.ft)} />
          <Versus ctx={ctx} label="Effective field goal %" note="Counts a three as worth more than a two" value={both((t) => t.efg)} usual={usual("efg")} /></ul></Panel>
        <Panel className="p-4 sm:p-6"><h3 className="mb-3 text-lg">Offense and defense</h3>{head}{h.rating === null ? <p className="mt-4 text-soft">Ratings appear once each side has had about 10 possessions.</p> : <ul className="mt-1">
          <Versus ctx={ctx} unit="" label="Offense" note="Points scored per 100 possessions" value={both((t) => t.rating)} usual={usual("ortg")} />
          <Versus ctx={ctx} unit="" good="low" label="Defense" note="Points allowed per 100 possessions. Lower is better" value={{ away: h.rating, home: a.rating }} usual={usual("drtg")} /></ul>}
          <table className="num mt-2 text-[15px]"><caption className="sr-only">Other team totals</caption><tbody>{rest.filter(([, f]) => f(a) !== null && f(h) !== null).map(([k, f]) => <tr key={k} className="border-t border-line"><td className="w-12 py-2 text-lg font-bold">{f(a)}</td><th scope="row" className="py-2 text-center">{k}</th><td className="w-12 py-2 text-right text-lg font-bold">{f(h)}</td></tr>)}</tbody></table></Panel>
      </div>
      {d.players.length > 0 && <PlayerTable d={d} ctx={ctx} />}
      <p className="text-[14px] text-dim">Live numbers come from ESPN&rsquo;s box score and play log, and can be corrected during a game. Possessions are estimated. Season averages run through {day(through)}. {d.possessions !== null && d.possessions < 50 && !over ? "Early numbers swing a lot. " : ""}{over ? "" : "None of these numbers predict who will win."}</p>
    </div>);
}

/** Everything behind the score, on the game's own page. The quarter scores are free; the rest is Pro. */
export function LiveTracker({ game: g, home, away, through, now }: { game: Game; home: Team; away: Team; through: string; now: string }) {
  const { live, stage } = useStage(g, now), { me, ready } = useMe(), t = useTracker(g.gameId, stage !== null && ready && me.pro), d = t.data;
  const c = matchColors(home, away), ctx: Ctx = { home, away, color: { home: c.home, away: c.away } }, line = live?.line?.[0].length ? live.line : d?.line[0].length ? d.line : null;
  if (!stage) return null;
  const q = d && d.period ? `${d.period <= 4 ? `Q${d.period}` : d.period === 5 ? "OT" : `${d.period - 4}OT`} ${d.clock}` : "";
  return (
    <Section id="tracker" title={stage === "live" ? "Live Game Tracker" : "Game tracker"} note={<><ProTag /> {d?.ready && stage === "live" ? <span className="num">Statistics through {d.phase === "halftime" ? "halftime" : q}. </span> : ""}<Updated live={{ games: {}, asOf: t.asOf, failed: t.failed }} /></>}>
      <div className="space-y-4">
        {line && <Quarters line={line} home={home} away={away} />}
        {!ready ? <div className="skeleton h-64" /> : !me.pro ? <div style={{ "--a": c.away, "--h": c.home } as CSSProperties}><LockedTracker tall>Live percentages, momentum graphs, scoring runs, shooting and every player, updated as the game goes</LockedTracker></div>
          : d?.ready ? <Body d={d} ctx={ctx} through={through} />
          : d ? <p className="rounded-2xl border border-line bg-panel p-5 text-soft">The game has started, but its statistics have not arrived yet. They will appear here by themselves.</p>
          : t.failed ? <p className="rounded-2xl border border-line bg-panel p-5 text-soft">The statistics could not be loaded. Trying again.</p> : <div className="space-y-4" role="status" aria-label="Loading"><div className="skeleton h-32" /><div className="skeleton h-72" /></div>}
      </div>
    </Section>);
}
