"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import { rng } from "@/lib/sim/random";
import { FIRST_ROUND, playSeries, seriesProb, type SeasonResult, type SimModel } from "@/lib/sim/season";
import type { SimDoc } from "@/lib/sim/types";
import type { Team } from "@/lib/types";
import { pct } from "@/lib/format";
import { TeamLogo } from "../team-logo";
import { Panel, Segmented } from "../ui";
import { BracketGrid, type Tie } from "./bracket-view";
import { Go, Quiet } from "./parts";

type Conf = "West" | "East";
interface State { West: Tie[][]; East: Tie[][]; finals: Tie }
const none = (): Tie => ({ a: { team: null }, b: { team: null }, winner: null });

/** Series chance for the better seed, averaged over doubt about both teams. */
const cacheP = new Map<string, number>();
function odds(gap: number, m: SimModel) {
  const k = gap.toFixed(2);
  if (!cacheP.has(k)) { const r = rng(9); let s = 0; for (let i = 0; i < 300; i++) s += seriesProb(gap + Math.SQRT2 * m.drift * r.normal(), m); cacheP.set(k, s / 300); }
  return cacheP.get(k)!;
}

export function PlayoffSim({ sim, teams, initial }: { sim: SimDoc; teams: Team[]; initial: SeasonResult }) {
  const by = useMemo(() => Object.fromEntries(teams.map((t) => [t.id, t])), [teams]);
  const strength = useMemo(() => Object.fromEntries(sim.teams.map((t) => [t.id, t.strength])), [sim]);
  const wins = useMemo(() => Object.fromEntries(initial.teams.map((t) => [t.id, t.wins])), [initial]);
  const [from, setFrom] = useState<"today" | "projected">("today");
  const seeds = useMemo(() => {
    const of = (c: Conf) => teams.filter((t) => t.conference === c).sort((a, b) => (from === "today" ? a.record.seed - b.record.seed : wins[b.id] - wins[a.id])).slice(0, 8).map((t) => t.id);
    return { West: of("West"), East: of("East") };
  }, [teams, from, wins]);

  // The better seed is listed first. In the Finals it is the team with more projected wins.
  const order = (c: Conf | "finals", x: number, y: number) => (c === "finals" ? (wins[x] >= wins[y] ? [x, y] : [y, x]) : seeds[c].indexOf(x) < seeds[c].indexOf(y) ? [x, y] : [y, x]);
  const pair = (c: Conf | "finals", x: number, y: number): Tie => {
    const [a, b] = order(c, x, y), s = (t: number) => (c === "finals" ? undefined : seeds[c].indexOf(t) + 1);
    return { a: { team: a, seed: s(a), wins: null }, b: { team: b, seed: s(b), wins: null }, winner: null, prob: odds(strength[a] - strength[b], sim.model) };
  };
  const fresh = (): State => {
    const c = (n: Conf) => [FIRST_ROUND.map(([i, j]) => pair(n, seeds[n][i], seeds[n][j])), [none(), none()], [none()]];
    return { West: c("West"), East: c("East"), finals: none() };
  };
  const [st, setSt] = useState<State>(fresh);
  const live = useRef(st);
  const [busy, setBusy] = useState(false);
  const [many, setMany] = useState<{ id: number; p: number }[] | null>(null);
  const stop = useRef(false);
  const put = (s: State) => { live.current = s; setSt(s); };
  useEffect(() => { stop.current = true; setBusy(false); put(fresh()); setMany(null); }, [seeds]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => () => { stop.current = true; }, []);

  /** Rebuild every later round from the results so far, keeping results that still involve the same two teams. */
  const settle = (s: State): State => {
    const n: State = { West: s.West.map((r) => [...r]), East: s.East.map((r) => [...r]), finals: s.finals };
    const next = (c: Conf | "finals", old: Tie, x: number | null, y: number | null): Tie => {
      if (x === null || y === null) return x === null && y === null ? none() : { a: { team: x, wins: null, seed: x !== null && c !== "finals" ? seeds[c].indexOf(x) + 1 : undefined }, b: { team: y, wins: null, seed: y !== null && c !== "finals" ? seeds[c].indexOf(y) + 1 : undefined }, winner: null };
      const p = pair(c, x, y);
      return old.a.team === p.a.team && old.b.team === p.b.team ? { ...old, prob: p.prob } : p;
    };
    for (const c of ["West", "East"] as Conf[]) for (const r of [1, 2]) n[c][r] = n[c][r].map((t, i) => next(c, t, n[c][r - 1][2 * i].winner, n[c][r - 1][2 * i + 1].winner));
    n.finals = next("finals", n.finals, n.West[2][0].winner, n.East[2][0].winner);
    return n;
  };
  type Where = { side: Conf | "finals"; round: number; i: number };
  const get = (s: State, w: Where) => (w.side === "finals" ? s.finals : s[w.side][w.round][w.i]);
  const set = (w: Where, t: Tie) => { const s = live.current; put(settle(w.side === "finals" ? { ...s, finals: t } : { ...s, [w.side]: s[w.side].map((r, k) => (k === w.round ? r.map((x, j) => (j === w.i ? t : x)) : r)) })); };
  const pick = (w: Where, id: number) => { if (busy) return; const t = get(live.current, w); set(w, { ...t, winner: t.winner === id && t.a.wins == null ? null : id, a: { ...t.a, wins: null }, b: { ...t.b, wins: null } }); };

  const ready = (s: State): Where[] => {
    for (const r of [0, 1, 2]) { const w = (["West", "East"] as Conf[]).flatMap((side) => s[side][r].flatMap((t, i) => (t.a.team !== null && t.b.team !== null && t.winner === null ? [{ side, round: r, i }] : []))); if (w.length) return w; }
    return s.finals.a.team !== null && s.finals.b.team !== null && s.finals.winner === null ? [{ side: "finals", round: 0, i: 0 }] : [];
  };
  const wait = (ms: number) => new Promise((r) => setTimeout(r, matchMedia("(prefers-reduced-motion: reduce)").matches ? 0 : ms));

  /** Plays the open series one game at a time so the scores tick up together. */
  const round = async () => {
    const r = rng(Math.floor(Math.random() * 1e9));
    const open = ready(live.current).map((w) => {
      const t = get(live.current, w), gap = strength[t.a.team!] - strength[t.b.team!] + Math.SQRT2 * sim.model.drift * r.normal();
      const s = playSeries(t.a.team!, t.b.team!, gap, sim.model, r);
      // Only the order of wins is made up here: the last game always goes to the winner.
      const games = [...Array(s.highWins - (s.winner === s.high ? 1 : 0)).fill("a"), ...Array(s.lowWins - (s.winner === s.low ? 1 : 0)).fill("b")].map((g) => [r.uniform(), g] as const).sort((x, y) => x[0] - y[0]).map((x) => x[1] as "a" | "b");
      return { w, games: [...games, s.winner === s.high ? "a" : "b"] as ("a" | "b")[] };
    });
    for (let g = 0; g < 7; g++) {
      if (stop.current) return;
      let any = false;
      for (const o of open) if (g < o.games.length) {
        any = true;
        const t = get(live.current, o.w), n = { ...t, a: { ...t.a, wins: o.games.slice(0, g + 1).filter((x) => x === "a").length }, b: { ...t.b, wins: o.games.slice(0, g + 1).filter((x) => x === "b").length } };
        set(o.w, { ...n, winner: g === o.games.length - 1 ? (o.games[g] === "a" ? t.a.team : t.b.team) : null });
      }
      if (!any) break;
      await wait(330);
    }
  };
  const play = async (all: boolean) => {
    stop.current = false; setBusy(true);
    do { await round(); if (all) await wait(350); } while (all && !stop.current && ready(live.current).length);
    setBusy(false);
  };
  const thousand = () => {
    const r = rng(41), n = 10_000, c: Record<number, number> = {};
    for (let k = 0; k < n; k++) {
      const s: Record<number, number> = {};
      for (const id of [...seeds.West, ...seeds.East]) s[id] = strength[id] + sim.model.drift * r.normal();
      const champ = (["West", "East"] as Conf[]).map((cf) => { let alive = FIRST_ROUND.flatMap(([i, j]) => [seeds[cf][i], seeds[cf][j]]); while (alive.length > 1) alive = Array.from({ length: alive.length / 2 }, (_, i) => { const [a, b] = order(cf, alive[2 * i], alive[2 * i + 1]); return playSeries(a, b, s[a] - s[b], sim.model, r).winner; }); return alive[0]; });
      const [a, b] = order("finals", champ[0], champ[1]);
      const w = playSeries(a, b, s[a] - s[b], sim.model, r).winner;
      c[w] = (c[w] ?? 0) + 1;
    }
    setMany(Object.entries(c).map(([id, x]) => ({ id: Number(id), p: x / n })).sort((a, b) => b.p - a.p));
  };
  const open = ready(st).length > 0, started = st.West[0].some((t) => t.winner) || st.East[0].some((t) => t.winner);
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center gap-3">
        <Go busy={busy} disabled={!open} onClick={() => void play(true)}>{busy ? "Playing…" : "Play the whole bracket"}</Go>
        <Quiet disabled={busy || !open} onClick={() => void play(false)}>Play one round</Quiet>
        <Quiet disabled={busy || !started} onClick={() => put(fresh())}>Start over</Quiet>
        <span className="lg:ml-auto"><Segmented label="Seeds" value={from} onChange={setFrom} options={[{ value: "today", label: "Today's standings" }, { value: "projected", label: "Projected seeds" }]} /></span>
      </div>
      <p className="text-[15px] text-dim">Tap a team to send it through yourself. Percentages are the chance of winning that series. {from === "today" ? "The top eight in each conference as they stand today; the play-in is skipped." : "The eight best projected records in each conference; the play-in is skipped."}</p>
      <BracketGrid west={st.West} east={st.East} finals={st.finals} teams={by} onPick={pick} />
      <Panel className="p-5 sm:p-6"><div className="flex flex-wrap items-center justify-between gap-3"><div><h2>Title chances from this bracket</h2><p className="mt-1 text-[15px] text-dim">Plays these 16 teams from scratch 10,000 times.</p></div>{!many && <Quiet onClick={thousand}>Run 10,000 brackets</Quiet>}</div>
        {many && <ul className="num mt-5 grid gap-x-10 gap-y-2.5 sm:grid-cols-2">{many.slice(0, 10).map((x) => <li key={x.id} className="flex items-center gap-3"><TeamLogo team={by[x.id]} size={30} /><span className="w-28 font-bold">{by[x.id].name}</span><span className="h-3 flex-1 overflow-hidden rounded-full bg-raised"><span className="grow block h-full rounded-full bg-gradient-to-r from-blue to-violet" style={{ width: `${(x.p / many[0].p) * 100}%` }} /></span><span className="w-14 text-right font-bold">{pct(x.p, 1)}</span></li>)}</ul>}</Panel>
    </div>
  );
}
