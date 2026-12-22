"use client";
import { useMemo, useState } from "react";
import { availabilityChange, impactOf, shareMinutes, toPlayer } from "@/lib/sim/lineup";
import { phi } from "@/lib/sim/random";
import type { SeasonResult } from "@/lib/sim/season";
import type { PoolDoc, SimDoc } from "@/lib/sim/types";
import type { Team } from "@/lib/types";
import { deepColor, teamColor } from "@/lib/color";
import { pct, signed } from "@/lib/format";
import { TeamLogo } from "../team-logo";
import { ProOnly, ProTag } from "../me";
import { Panel, Section, Segmented, Status } from "../ui";
import { Go, Progress } from "./parts";
import { useSeason } from "./use-season";

export function Availability({ sim, pool, teams, initial, status }: { sim: SimDoc; pool: PoolDoc; teams: Team[]; initial: SeasonResult; status: Record<number, string> }) {
  const by = useMemo(() => Object.fromEntries(teams.map((t) => [t.id, t])), [teams]);
  const players = useMemo(() => pool.rows.map(toPlayer), [pool]);
  const [team, setTeam] = useState(initial.teams.reduce((a, b) => (a.title > b.title ? a : b)).id);
  const [out, setOut] = useState<Record<number, boolean>>({});
  const [span, setSpan] = useState<"10" | "25" | "all">("25");
  const { result, progress, error, run } = useSeason(null);
  const roster = useMemo(() => players.filter((p) => p.team === team).sort((a, b) => b.mpg - a.mpg).slice(0, 14), [players, team]);
  const isOut = (id: number) => out[id] ?? status[id] === "Out";
  const active = new Set(roster.filter((p) => !isOut(p.id)).map((p) => p.id));
  const now = new Set(roster.filter((p) => status[p.id] !== "Out").map((p) => p.id));
  const T = by[team], me = sim.teams.find((t) => t.id === team)!, played = me.w + me.l;
  const change = availabilityChange(roster, active, played), today = availabilityChange(roster, now, played);
  const mins = shareMinutes(roster, active);
  const next = sim.games.filter(([h, a]) => h === team || a === team).slice(0, 5);
  const str = Object.fromEntries(sim.teams.map((t) => [t.id, t.strength]));
  const win = ([h, a]: [number, number], add: number) => { const home = h === team; return phi((str[team] + add - str[home ? a : h] + (home ? 1 : -1) * sim.model.hca) / Math.hypot(sim.model.game, sim.model.drift * Math.SQRT2)); };
  const edited = roster.some((p) => out[p.id] !== undefined && out[p.id] !== (status[p.id] === "Out"));
  const before = initial.teams.find((t) => t.id === team)!;
  const [ranFor, setRanFor] = useState("");
  const key = `${team}|${[...active].join()}|${span}`;
  const after = ranFor === key ? result?.teams.find((t) => t.id === team) : null;
  const go = async () => { const g = span === "all" ? Infinity : Number(span); if (await run({ ...sim, adjust: [{ team, points: change.points, games: g }] }, 10_000, 20270)) setRanFor(key); };
  const n = sim.games.filter(([h, a]) => h === team || a === team).length;
  return (
    <div className="space-y-10">
      <div className="rail -mx-4 flex gap-1.5 px-4 sm:mx-0 sm:flex-wrap sm:px-0" role="group" aria-label="Team">{[...teams].sort((a, b) => a.abbr.localeCompare(b.abbr)).map((t) => <button key={t.id} type="button" aria-pressed={t.id === team} aria-label={t.fullName} title={t.fullName} onClick={() => { setTeam(t.id); setOut({}); }} className={`shrink-0 rounded-xl p-1.5 transition-transform hover:scale-110 ${t.id === team ? "bg-white/20 ring-2 ring-white" : ""}`}><TeamLogo team={t} size={40} /></button>)}</div>
      <div className="grid gap-6 lg:grid-cols-[3fr_2fr]">
        <section aria-label="Roster" className="min-w-0"><div className="mb-3 flex items-end justify-between gap-3"><h2>{T.fullName}</h2>{edited && <button type="button" className="link" onClick={() => setOut({})}>Back to today&rsquo;s injuries</button>}</div>
          <ul className="grid gap-2 sm:grid-cols-2">{roster.map((p) => { const o = isOut(p.id), extra = (mins.get(p.id) ?? 0) - p.mpg; return (
            <li key={p.id}><button type="button" role="switch" aria-checked={!o} aria-label={`${p.name} available`} onClick={() => setOut((x) => ({ ...x, [p.id]: !o }))} className={`num flex w-full items-center gap-3 rounded-2xl border p-3 text-left transition-all ${o ? "border-dashed border-line bg-transparent opacity-65" : "border-line hover:border-rule"}`} style={o ? undefined : { background: `linear-gradient(100deg, ${deepColor(T)}, var(--color-panel) 60%)` }}>
              <span className={`relative h-7 w-12 shrink-0 rounded-full transition-colors ${o ? "bg-loss" : "bg-win"}`}><span className={`absolute top-1 h-5 w-5 rounded-full bg-white transition-all ${o ? "left-1" : "left-6"}`} /></span>
              <span className="min-w-0 flex-1"><span className={`block truncate font-bold ${o ? "line-through" : ""}`}>{p.name}</span><span className="text-[14px] text-soft">{o ? "Out" : `${Math.round(mins.get(p.id) ?? 0)} minutes`}{!o && extra >= 1 && <span className="text-good"> (+{Math.round(extra)})</span>}{status[p.id] && <>, listed <Status status={status[p.id]} /></>}</span></span>
              <span className={`font-extrabold ${impactOf(p) >= 0 ? "text-good" : "text-bad"}`} title="Impact per 100 possessions">{signed(impactOf(p))}</span></button></li>); })}</ul>
          <p className="mt-3 text-[14px] text-dim">The number on the right is each player&rsquo;s impact per 100 possessions. Minutes left behind go to the rest in proportion.</p></section>
        <div className="space-y-4">
          <div className="rounded-3xl p-6 text-center" style={{ background: `linear-gradient(150deg, ${deepColor(T)}, var(--color-panel))` }}><p className="text-soft">Against how they have played this season</p><p className="score mt-2 text-7xl">{signed(change.points)}</p><p className="mt-2 text-lg">points a game</p>{Math.abs(change.points - today.points) >= 0.05 && <p className="num mt-2 text-[15px] text-soft">Today&rsquo;s injury list alone: {signed(today.points)}</p>}</div>
          <Panel className="p-5"><h3 className="text-lg">Next five games</h3><ul className="num mt-3 space-y-3">{next.map((g, i) => { const opp = by[g[0] === team ? g[1] : g[0]], w = win(g, change.points), b = win(g, 0); return <li key={i}><div className="flex items-center gap-2.5"><TeamLogo team={opp} size={26} /><span className="flex-1 font-semibold">{g[0] === team ? "vs" : "at"} {opp.name}</span><span className="text-[14px] text-dim">{pct(b)} to</span><span className="w-12 text-right text-lg font-extrabold">{pct(w)}</span></div><div className="relative mt-1.5 h-2.5 rounded-full bg-raised"><div className="grow h-full rounded-full" style={{ width: `${w * 100}%`, background: teamColor(T) }} /><span className="absolute -top-0.5 h-3.5 w-0.5 bg-white" style={{ left: `${b * 100}%` }} /></div></li>; })}</ul>
            <p className="mt-3 text-[14px] text-dim">White mark: at their season level. These use the simulator&rsquo;s simple ratings, so they can differ from the forecasts on the matchup pages.</p></Panel>
        </div>
      </div>
      <Section title="Over a season" note={<>Keep this group together for a while and replay the rest of the season 10,000 times. <ProTag /></>}>
        <ProOnly what="Season-long what-ifs"><Panel className="p-5 sm:p-6">
          <div className="flex flex-wrap items-center gap-4"><Segmented label="For how long" value={span} onChange={setSpan} options={[{ value: "10", label: "10 games" }, { value: "25", label: "25 games" }, { value: "all", label: `All ${n} left` }]} /><Go busy={progress !== null} onClick={() => void go()}>{progress !== null ? "Simulating…" : "Simulate"}</Go></div>
          <div className="mt-3"><Progress value={progress} /></div>{error && <p className="mt-2 text-warn">The simulation could not start in this browser.</p>}
          <dl className="num mt-4 grid grid-cols-2 gap-3 lg:grid-cols-4">{([["Wins", before.wins, after?.wins, 1], ["Playoffs", before.playoffs, after?.playoffs, 0], ["Conference finals", before.confFinals, after?.confFinals, 0], ["Title", before.title, after?.title, 0]] as const).map(([k, b, a, d]) => { const f = (x: number) => (d ? x.toFixed(1) : pct(x, x < 0.1 ? 1 : 0)); return <div key={k} className="rounded-2xl bg-raised p-4"><dt className="text-[15px] text-soft">{k}</dt><dd className="score mt-1 text-4xl">{f(a ?? b)}</dd><dd className="mt-1 text-[15px] text-dim">{a === undefined ? "at their season level" : <>from {f(b)} <b className={a >= b ? "text-good" : "text-bad"}>{signed(d ? a - b : (a - b) * 100)}{d ? "" : " pts"}</b></>}</dd></div>; })}</dl></Panel></ProOnly>
      </Section>
      {sim.check && <Section title="Does this work on real absences?"><p className="max-w-3xl text-soft">Checked on {sim.check.absence.games.toLocaleString("en-US")} games since 2014–15: when the method said missing players should cost a point, teams really lost {sim.check.absence.slope.toFixed(2)} points on average, so the results here are scaled by that. Any single game still swings by about 12 points either way.</p></Section>}
    </div>
  );
}
