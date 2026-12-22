import { phi, rng, type Rng } from "./random.ts";

export interface SimTeam { id: number; conf: "East" | "West"; w: number; l: number; confW: number; confL: number; strength: number }
export interface SeasonInput {
  teams: SimTeam[];
  /** Games still to play, as [home id, away id]. */
  games: [number, number][];
  /** Head-to-head wins so far: key "a-b" is wins by a over b. */
  h2h: Record<string, number>;
  model: SimModel;
  /** What-if changes to a team's level, in points, for its next `games` games (Infinity: the rest of the way, playoffs included). */
  adjust?: { team: number; points: number; games: number }[];
}
/** Points. `hca` is home advantage, `game` the spread of one result, `drift` how far a team's true level may differ from its rating. */
export interface SimModel { hca: number; game: number; drift: number }

export const winProb = (diff: number, m: SimModel) => phi(diff / m.game);

/** Home court goes 2-2-1-1-1: true when the better seed hosts. */
const HOSTS = [true, true, false, false, true, false, true];

/** Chance that A (home court) wins a best-of-seven, for a known strength gap. Exact, not simulated. */
export function seriesProb(gap: number, m: SimModel, a = 0, b = 0): number {
  const home = winProb(gap + m.hca, m), away = winProb(gap - m.hca, m);
  const memo = new Map<number, number>();
  const go = (x: number, y: number): number => {
    if (x === 4) return 1;
    if (y === 4) return 0;
    const k = x * 5 + y;
    const hit = memo.get(k);
    if (hit !== undefined) return hit;
    const p = HOSTS[x + y] ? home : away;
    const v = p * go(x + 1, y) + (1 - p) * go(x, y + 1);
    memo.set(k, v);
    return v;
  };
  return go(a, b);
}

/** The chance of each final score, from A's point of view: "4-2" and so on. */
export function seriesLengths(gap: number, m: SimModel): Record<string, number> {
  const home = winProb(gap + m.hca, m), away = winProb(gap - m.hca, m);
  const out: Record<string, number> = {};
  const go = (x: number, y: number, p: number) => {
    if (x === 4 || y === 4) { out[`${x}-${y}`] = (out[`${x}-${y}`] ?? 0) + p; return; }
    const q = HOSTS[x + y] ? home : away;
    go(x + 1, y, p * q); go(x, y + 1, p * (1 - q));
  };
  go(0, 0, 1);
  return out;
}

export interface Series { high: number; low: number; highWins: number; lowWins: number; winner: number }
export function playSeries(high: number, low: number, gap: number, m: SimModel, r: Rng): Series {
  const home = winProb(gap + m.hca, m), away = winProb(gap - m.hca, m);
  let a = 0, b = 0;
  while (a < 4 && b < 4) { if (r.uniform() < (HOSTS[a + b] ? home : away)) a++; else b++; }
  return { high, low, highWins: a, lowWins: b, winner: a === 4 ? high : low };
}

/** Bracket slots in the order they are drawn: 1v8, 4v5, 3v6, 2v7. */
export const FIRST_ROUND: [number, number][] = [[0, 7], [3, 4], [2, 5], [1, 6]];
export interface ConfBracket { seeds: number[]; playIn: { seventh: number; eighth: number; games: { home: number; away: number; winner: number; for: string }[] }; rounds: Series[][] }
export interface Bracket { East: ConfBracket; West: ConfBracket; finals: Series }

/**
 * Orders one conference. Ties go to head-to-head record among the tied teams, then conference
 * record, then a coin flip. (The league's rules add division winners and further steps.)
 */
export function seed(ids: number[], w: ArrayLike<number>, l: ArrayLike<number>, cw: ArrayLike<number>, cl: ArrayLike<number>, h2h: (a: number, b: number) => number, r: Rng): number[] {
  const pct = (i: number) => w[i] / Math.max(1, w[i] + l[i]);
  const sorted = [...ids].sort((a, b) => pct(b) - pct(a));
  const out: number[] = [];
  for (let i = 0; i < sorted.length; ) {
    let j = i + 1;
    while (j < sorted.length && Math.abs(pct(sorted[j]) - pct(sorted[i])) < 1e-9) j++;
    const tied = sorted.slice(i, j);
    if (tied.length > 1) {
      const key = new Map(tied.map((t) => {
        let won = 0, lost = 0;
        for (const o of tied) if (o !== t) { won += h2h(t, o); lost += h2h(o, t); }
        return [t, [won + lost ? won / (won + lost) : 0.5, cw[t] / Math.max(1, cw[t] + cl[t]), r.uniform()]];
      }));
      tied.sort((a, b) => { const x = key.get(a)!, y = key.get(b)!; return y[0] - x[0] || y[1] - x[1] || y[2] - x[2]; });
    }
    out.push(...tied);
    i = j;
  }
  return out;
}

export interface TeamOutcome {
  id: number; wins: number; lo: number; hi: number; dist: number[]; seeds: number[];
  topSix: number; playIn: number; playoffs: number; semis: number; confFinals: number; finals: number; title: number;
}
export interface SeasonResult { sims: number; teams: TeamOutcome[]; sample: { wins: Record<number, number>; losses: Record<number, number>; bracket: Bracket } }

/**
 * Plays out the rest of the season `sims` times. Each run first redraws every team's true level around its
 * rating, so the spread of outcomes includes doubt about the ratings as well as luck in the games.
 */
export function simulateSeason(input: SeasonInput, sims: number, randomSeed = 1, onProgress?: (done: number) => void): SeasonResult {
  const { teams, games, model } = input;
  const n = teams.length;
  const ix = new Map(teams.map((t, i) => [t.id, i]));
  const G = games.map(([h, a]) => [ix.get(h)!, ix.get(a)!]);
  const same = G.map(([h, a]) => teams[h].conf === teams[a].conf);
  const shift = new Float64Array(G.length), late = new Float64Array(n);
  for (const a of input.adjust ?? []) {
    const i = ix.get(a.team)!;
    let left = a.games;
    if (a.games === Infinity) late[i] += a.points;
    for (let g = 0; g < G.length && left > 0; g++) if (G[g][0] === i || G[g][1] === i) { shift[g] += G[g][0] === i ? a.points : -a.points; left--; }
  }
  const base = new Int16Array(n * n);
  for (const [k, v] of Object.entries(input.h2h)) { const [a, b] = k.split("-").map(Number); if (ix.has(a) && ix.has(b)) base[ix.get(a)! * n + ix.get(b)!] = v; }
  const conf = { East: teams.flatMap((t, i) => (t.conf === "East" ? [i] : [])), West: teams.flatMap((t, i) => (t.conf === "West" ? [i] : [])) };
  const r = rng(randomSeed);
  const dist = teams.map(() => new Array<number>(83).fill(0));
  const seeds = teams.map(() => new Array<number>(15).fill(0));
  const c = { topSix: new Float64Array(n), playIn: new Float64Array(n), playoffs: new Float64Array(n), semis: new Float64Array(n), confFinals: new Float64Array(n), finals: new Float64Array(n), title: new Float64Array(n), wins: new Float64Array(n) };
  const w = new Float64Array(n), l = new Float64Array(n), cw = new Float64Array(n), cl = new Float64Array(n), s = new Float64Array(n), hh = new Int16Array(n * n);
  let sample!: SeasonResult["sample"];
  const beats = (a: number, b: number) => hh[a * n + b];

  for (let k = 0; k < sims; k++) {
    hh.set(base);
    for (let i = 0; i < n; i++) { const t = teams[i]; w[i] = t.w; l[i] = t.l; cw[i] = t.confW; cl[i] = t.confL; s[i] = t.strength + model.drift * r.normal(); }
    for (let g = 0; g < G.length; g++) {
      const h = G[g][0], a = G[g][1];
      // A normal margin around the expected one, which is the same thing as comparing with winProb.
      const homeWon = s[h] - s[a] + shift[g] + model.hca + model.game * r.normal() > 0;
      const x = homeWon ? h : a, y = homeWon ? a : h;
      w[x]++; l[y]++; hh[x * n + y]++;
      if (same[g]) { cw[x]++; cl[y]++; }
    }
    for (let i = 0; i < n; i++) s[i] += late[i];
    const better = (a: number, b: number) => (w[a] !== w[b] ? w[a] > w[b] : beats(a, b) !== beats(b, a) ? beats(a, b) > beats(b, a) : r.uniform() < 0.5);
    const single = (h: number, a: number) => (r.uniform() < winProb(s[h] - s[a] + model.hca, model) ? h : a);
    const run = (name: "East" | "West"): ConfBracket => {
      const order = seed(conf[name], w, l, cw, cl, beats, r);
      order.forEach((t, i) => { seeds[t][i]++; if (i < 6) c.topSix[t]++; else if (i < 10) c.playIn[t]++; });
      const [t7, t8, t9, t10] = order.slice(6, 10);
      const g1 = single(t7, t8), loser = g1 === t7 ? t8 : t7, g2 = single(t9, t10), g3 = single(loser, g2);
      const field = [...order.slice(0, 6), g1, g3];
      const rounds: Series[][] = [];
      let alive = FIRST_ROUND.map(([a, b]) => [a, b] as [number, number]);
      const tally = [c.playoffs, c.semis, c.confFinals];
      for (let q = 0; q < 3; q++) {
        const played = alive.map(([a, b]) => { tally[q][field[a]]++; tally[q][field[b]]++; const [x, y] = a < b ? [a, b] : [b, a]; return playSeries(field[x], field[y], s[field[x]] - s[field[y]], model, r); });
        rounds.push(played);
        const next = played.map((p) => field.indexOf(p.winner));
        alive = []; for (let z = 0; z < next.length; z += 2) if (next.length > 1) alive.push([next[z], next[z + 1]]);
      }
      return { seeds: field, playIn: { seventh: g1, eighth: g3, games: [{ home: t7, away: t8, winner: g1, for: "7" }, { home: t9, away: t10, winner: g2, for: "" }, { home: loser, away: g2, winner: g3, for: "8" }] }, rounds };
    };
    const E = run("East"), W = run("West");
    const e = E.rounds[2][0].winner, v = W.rounds[2][0].winner;
    const [hi, lo] = better(e, v) ? [e, v] : [v, e];
    const F = playSeries(hi, lo, s[hi] - s[lo], model, r);
    c.finals[e]++; c.finals[v]++; c.title[F.winner]++;
    for (let i = 0; i < n; i++) { c.wins[i] += w[i]; dist[i][Math.min(82, w[i])]++; }
    if (k === 0) {
      const id = (i: number) => teams[i].id;
      const ser = (x: Series): Series => ({ ...x, high: id(x.high), low: id(x.low), winner: id(x.winner) });
      const out = (b: ConfBracket): ConfBracket => ({ seeds: b.seeds.map(id), playIn: { seventh: id(b.playIn.seventh), eighth: id(b.playIn.eighth), games: b.playIn.games.map((g) => ({ ...g, home: id(g.home), away: id(g.away), winner: id(g.winner) })) }, rounds: b.rounds.map((q) => q.map(ser)) });
      sample = { wins: Object.fromEntries(teams.map((t, i) => [t.id, w[i]])), losses: Object.fromEntries(teams.map((t, i) => [t.id, l[i]])), bracket: { East: out(E), West: out(W), finals: ser(F) } };
    }
    if (onProgress && k % 250 === 249) onProgress(k + 1);
  }
  const quantile = (d: number[], q: number) => { let acc = 0; for (let i = 0; i < d.length; i++) { acc += d[i]; if (acc >= q * sims) return i; } return 82; };
  return {
    sims, sample,
    teams: teams.map((t, i) => ({
      id: t.id, wins: c.wins[i] / sims, lo: quantile(dist[i], 0.1), hi: quantile(dist[i], 0.9), dist: dist[i].map((x) => x / sims), seeds: seeds[i].map((x) => x / sims),
      topSix: c.topSix[i] / sims, playIn: c.playIn[i] / sims, playoffs: c.playoffs[i] / sims, semis: c.semis[i] / sims, confFinals: c.confFinals[i] / sims, finals: c.finals[i] / sims, title: c.title[i] / sims,
    })),
  };
}

/** Series win chance with doubt about both teams' true levels included, plus the range that doubt implies. */
export function seriesOutlook(gap: number, m: SimModel, n = 400) {
  const r = rng(77);
  const ps = Array.from({ length: n }, () => seriesProb(gap + Math.SQRT2 * m.drift * r.normal(), m)).sort((a, b) => a - b);
  return { p: ps.reduce((a, b) => a + b, 0) / n, lo: ps[Math.floor(n * 0.1)], hi: ps[Math.floor(n * 0.9)] };
}
