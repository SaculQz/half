"use client";
import { useMemo, useState } from "react";
import { impactOf, LINEUP_DOUBT, rateLineup, toPlayer, type Player } from "@/lib/sim/lineup";
import { phi } from "@/lib/sim/random";
import type { SimModel } from "@/lib/sim/season";
import type { PoolDoc, PoolRow } from "@/lib/sim/types";
import type { Team } from "@/lib/types";
import { pct, seasonLabel, signed } from "@/lib/format";
import { Jersey } from "../gems/art";
import { TeamLogo } from "../team-logo";
import { ProTag, useMe } from "../me";
import { Panel, Section } from "../ui";
import { Quiet, useSeasonPlayers } from "./parts";

type Pick = Player & { y: number };
type Five = (Pick | null)[];
const SPOTS = [{ n: "Point guard", x: 50, y: 82 }, { n: "Shooting guard", x: 18, y: 62 }, { n: "Small forward", x: 82, y: 62 }, { n: "Power forward", x: 30, y: 27 }, { n: "Center", x: 68, y: 22 }];
const empty = (): Five => [null, null, null, null, null];
const feet = (i: number) => `${Math.floor(i / 12)}'${(i % 12).toFixed(0)}"`;

export function LineupLab({ pool, teams, model }: { pool: PoolDoc; teams: Team[]; model: SimModel }) {
  const { me } = useMe();
  const by = useMemo(() => Object.fromEntries(teams.map((t) => [t.id, t])), [teams]);
  const current = useMemo(() => pool.rows.map(toPlayer), [pool]);
  const starters = (id: number): Five => { const r = current.filter((p) => p.team === id && p.gp >= 8).sort((a, b) => b.mpg - a.mpg).slice(0, 5).map((p) => ({ ...p, y: pool.season })); const o = { G: 0, F: 1, C: 2 } as Record<string, number>; r.sort((a, b) => (o[a.pos[0]] ?? 1) - (o[b.pos[0]] ?? 1) || (a.inches ?? 0) - (b.inches ?? 0)); return r.length === 5 ? r : empty(); };
  const best = [...teams].sort((a, b) => (b.values.net ?? 0) - (a.values.net ?? 0));
  const [mine, setMine] = useState<Five>(() => starters(best[0].id));
  const [theirs, setTheirs] = useState<Five>(() => starters(best[1].id));
  const [slot, setSlot] = useState<{ side: 0 | 1; i: number }>({ side: 0, i: 0 });
  const [y, setY] = useState(pool.season);
  const [q, setQ] = useState("");
  const { rows, error } = useSeasonPlayers<PoolRow>(y, pool);
  const fives = [mine, theirs], setters = [setMine, setTheirs];
  const used = new Set(fives[slot.side].flatMap((p) => (p ? [p.id] : [])));
  const plain = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
  const found = (rows ?? []).map(toPlayer).filter((p) => !used.has(p.id) && (plain(p.name).includes(plain(q)) || by[p.team]?.abbr.toLowerCase() === q.toLowerCase())).sort((a, b) => (q ? 0 : impactOf(b) - impactOf(a))).slice(0, 40);
  const put = (p: Player) => { const n = [...fives[slot.side]]; n[slot.i] = { ...p, y }; setters[slot.side](n); const next = n.findIndex((x) => !x); setSlot({ side: slot.side, i: next >= 0 ? next : slot.i }); setQ(""); };
  const full = fives.map((f) => (f.every(Boolean) ? rateLineup(f as Player[]) : null));
  const gap = full[0] && full[1] ? full[0].net - full[1].net : null;
  const chance = (g: number) => phi(g / Math.hypot(model.game, LINEUP_DOUBT * Math.SQRT2));
  const seasons = Array.from({ length: pool.season - 1996 }, (_, i) => pool.season - i);
  const notes = (f: Five, r: ReturnType<typeof rateLineup> | null) => {
    if (!r) return [];
    const n: string[] = [], ps = f as Pick[];
    if (r.usage > 125) n.push(`These five usually take ${Math.round(r.usage)}% of their teams' shots between them, so some would have to give up the ball. That is not in the number.`);
    if (r.usage < 85) n.push(`Between them they usually use only ${Math.round(r.usage)}% of plays. Someone would have to shoot more than he is used to.`);
    if (r.height && r.height < 77.5) n.push(`Small, at an average of ${feet(Math.round(r.height))}.`);
    if (r.height && r.height > 81) n.push(`Huge, at an average of ${feet(Math.round(r.height))}.`);
    const top = [...ps].sort((a, b) => impactOf(b) - impactOf(a))[0];
    n.push(`${top.name} adds the most: ${signed(impactOf(top))} per 100 possessions.`);
    return n;
  };
  const spot = (p: Pick | null, side: 0 | 1, i: number) => {
    const on = slot.side === side && slot.i === i, t = p && by[p.team];
    return (
      <button key={i} type="button" onClick={() => setSlot({ side, i })} aria-pressed={on} aria-label={`${SPOTS[i].n}: ${p ? p.name : "empty"}`} className="absolute w-[30%] -translate-x-1/2 -translate-y-1/2 text-center" style={{ left: `${SPOTS[i].x}%`, top: `${SPOTS[i].y}%` }}>
        {p && t ? <span className={`mx-auto block w-fit rounded-2xl transition-transform ${on ? "scale-110 ring-3 ring-blue" : "hover:scale-105"}`}><Jersey team={t} number={null} name={p.name} size={66} className="max-sm:h-14 max-sm:w-12" /></span> : <span className={`mx-auto grid h-16 w-16 place-items-center rounded-full border-2 border-dashed text-3xl ${on ? "border-blue bg-blue/25" : "border-white/50 bg-night/50"}`}>+</span>}
        <span className="mt-1 block truncate rounded-md bg-night/80 px-1 text-[13px] font-bold">{p ? p.name.split(" ").slice(1).join(" ") || p.name : SPOTS[i].n}</span>{p && p.y !== pool.season && <span className="num block text-[12px] text-white/80">{seasonLabel(p.y)}</span>}
      </button>);
  };
  return (
    <div className="space-y-10">
      <div className="grid gap-4 xl:grid-cols-[1fr_1fr_20rem]">
        {([0, 1] as const).map((side) => (
          <div key={side} className="min-w-0"><div className="mb-2 flex items-center justify-between gap-2"><h2>{side ? "Opponents" : "Your five"}</h2>
            <span className="flex items-center gap-2"><select aria-label="Load a team's five" value="" onChange={(e) => { if (e.target.value) setters[side](starters(Number(e.target.value))); }} className="rounded-full border border-line bg-panel px-3 py-2 text-[15px]"><option value="">Load a team</option>{[...teams].sort((a, b) => a.name.localeCompare(b.name)).map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}</select><button type="button" onClick={() => { setters[side](empty()); setSlot({ side, i: 0 }); }} className="text-[15px] font-semibold text-dim hover:text-ink">Clear</button></span></div>
            <div className="relative aspect-[10/11] overflow-hidden rounded-2xl bg-[linear-gradient(160deg,#243067,#141836)]"><svg viewBox="0 0 100 110" className="absolute inset-0 h-full w-full" fill="none" stroke="#fff" strokeOpacity=".3" strokeWidth=".7" aria-hidden><rect x="33" y="0" width="34" height="42" fill="#4b8bff" fillOpacity=".12" /><circle cx="50" cy="42" r="13" /><path d="M7 0v18a47 47 0 0 0 86 0V0M42 7h16" /><circle cx="50" cy="10" r="2.500" stroke="#ffbf4d" strokeOpacity="1" /><path d="M35 110a15 15 0 0 1 30 0" /></svg>{fives[side].map((p, i) => spot(p, side, i))}</div></div>))}
        <Panel className="flex h-[30rem] flex-col p-4 xl:h-auto xl:max-h-[38rem]">
          <p className="font-bold">{slot.side ? "Opponents" : "Your five"}: {SPOTS[slot.i].n.toLowerCase()}</p>
          <div className="mt-2 grid grid-cols-[7.500rem_1fr] gap-2"><select aria-label="Season" value={y} onChange={(e) => setY(Number(e.target.value))} className="rounded-xl border border-line bg-night px-2 py-2.5 text-[16px]">{(me.limits.past_seasons === null ? seasons : seasons.slice(0, me.limits.past_seasons)).map((s) => <option key={s} value={s}>{seasonLabel(s)}</option>)}</select><input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Player or team" aria-label="Search players" className="min-w-0 rounded-xl border border-line bg-night px-3 py-2.5 text-[16px]" /></div>
          <p className="mt-2 text-[13px] text-dim">Any season back to 1996–97 <ProTag /></p>
          <ul className="mt-2 -mr-2 flex-1 overflow-y-auto pr-2">{error ? <li className="py-6 text-warn">That season could not be loaded. Choose another and come back.</li> : !rows ? Array.from({ length: 6 }, (_, i) => <li key={i} className="skeleton mb-2 h-12" />) : found.length === 0 ? <li className="py-6 text-soft">No regular by that name in {seasonLabel(y)}.</li> : found.map((p) => (
            <li key={p.id}><button type="button" onClick={() => put(p)} className="num flex w-full items-center gap-3 rounded-xl px-2 py-2 text-left hover:bg-raised"><TeamLogo team={by[p.team]} size={28} /><span className="min-w-0 flex-1"><span className="block truncate font-bold">{p.name}</span><span className="text-[13px] text-dim">{p.pos}, {p.ppg.toFixed(1)} points</span></span><span className={`font-extrabold ${impactOf(p) >= 0 ? "text-good" : "text-bad"}`}>{signed(impactOf(p))}</span></button></li>))}</ul>
        </Panel>
      </div>
      {gap !== null ? (
        <section aria-label="Result" className="overflow-hidden rounded-3xl border border-white/12 bg-[linear-gradient(100deg,#12337f,#0e1230_50%,#43258f)] p-5 sm:p-8">
          <div className="num flex flex-wrap items-end justify-between gap-x-4 gap-y-3"><div><p className="text-soft">Your five</p><p className="score text-5xl sm:text-7xl">{pct(chance(gap))}</p></div><p className="text-[15px] text-soft max-sm:order-3 max-sm:basis-full sm:pb-2 sm:text-center">chance to win if these ten played all 48 minutes</p><div className="text-right"><p className="text-soft">Opponents</p><p className="score text-5xl sm:text-7xl">{pct(1 - Math.round(chance(gap) * 100) / 100)}</p></div></div>
          <div className="mt-4 flex h-5 gap-1 overflow-hidden rounded-lg"><div className="bg-blue" style={{ flex: `0 0 ${chance(gap) * 100}%` }} /><div className="flex-1 bg-violet" /></div>
          <p className="num mt-4 text-soft">Projected margin {signed(gap)} points on a neutral floor. Lineups are hard to predict, so the true figure could be anywhere from {signed(gap - 1.28 * LINEUP_DOUBT * Math.SQRT2, 0)} to {signed(gap + 1.28 * LINEUP_DOUBT * Math.SQRT2, 0)}.</p>
        </section>) : <Panel className="p-5 text-lg text-soft">Fill all ten spots to see who would win.</Panel>}
      <div className="grid gap-4 lg:grid-cols-2">{([0, 1] as const).map((side) => { const r = full[side]; return r && (
        <Panel key={side} className="p-5 sm:p-6"><h2>{side ? "Opponents" : "Your five"}</h2><dl className="num mt-4 grid grid-cols-3 gap-3 sm:grid-cols-5">{([["Overall", signed(r.net)], ["Offense", signed(r.off)], ["Defense", signed(r.def)], ["True shooting", `${r.ts.toFixed(0)}%`], ["Height", r.height ? feet(Math.round(r.height)) : "–"]] as const).map(([k, v]) => <div key={k} className="flex flex-col-reverse"><dt className="text-[14px] text-dim">{k}</dt><dd className="score text-3xl">{v}</dd></div>)}</dl><ul className="mt-4 space-y-1.5 text-[15px] text-soft">{notes(fives[side], r).map((n) => <li key={n}>{n}</li>)}</ul></Panel>); })}</div>
      <Section title="What the number means"><p className="max-w-3xl text-soft">Each player carries an impact rating: points per 100 possessions above an average player of his own season, learned from 10,215 real five-man lineups. A five&rsquo;s rating is the sum. It says nothing about chemistry, spacing or who guards whom, and a player from another season keeps the edge he had over his own league.</p></Section>
      <div className="flex gap-3"><Quiet onClick={() => { setMine(theirs); setTheirs(mine); }}>Swap sides</Quiet></div>
    </div>
  );
}
