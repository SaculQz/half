import { rng, type Rng } from "./random.ts";
import { seriesProb, type SimModel } from "./season.ts";
import type { TeamYear } from "./types.ts";

export interface Env { o: number; pace: number }
export type Venue = "home" | "away" | "neutral";
export interface Side { o: number; d: number; pace: number; doubt: number }
export interface Projection { a: number; b: number; margin: number; pace: number; doubt: number }

/** Spread of combined points around expectation, from real games. Margins use the shared game model. */
const TOTAL_SD = 17;

/**
 * A team as the simulator sees it: points per 100 possessions better than its own league's average.
 * Ratings from part of a season are pulled in, because early numbers overstate how far apart teams are.
 */
export function teamSide(t: TeamYear, full: number, drift: number): Side {
  const k = t.fin === null ? (t.w + t.l) / (t.w + t.l + 12) : 1;
  return { o: t.o * k, d: t.d * k, pace: t.pace / t.lp, doubt: t.fin === null ? drift : full };
}
/** Sampling error of a full 82-game rating: one game's spread divided by the square root of 82. */
export const FULL_SEASON_DOUBT = 1.4;

export function project(a: Side, b: Side, env: Env, venue: Venue, m: SimModel): Projection {
  const pace = env.pace * a.pace * b.pace;
  const h = venue === "home" ? m.hca / 2 : venue === "away" ? -m.hca / 2 : 0;
  const pa = ((env.o + a.o - b.d) * pace) / 100 + h, pb = ((env.o + b.o - a.d) * pace) / 100 - h;
  return { a: pa, b: pb, margin: pa - pb, pace, doubt: Math.hypot(a.doubt, b.doubt) };
}

/** One final score. Ties go to overtime, which either side may win. */
function draw(p: Projection, m: SimModel, r: Rng): [number, number, number] {
  const margin = p.margin + p.doubt * r.normal() + m.game * r.normal();
  const total = p.a + p.b + TOTAL_SD * r.normal();
  let a = Math.max(50, Math.round((total + margin) / 2)), b = Math.max(50, Math.round((total - margin) / 2)), ot = 0;
  while (a === b) { ot++; a += Math.max(4, Math.round(11 + 3 * r.normal())); b += Math.max(4, Math.round(11 + 3 * r.normal())); }
  return [a, b, ot];
}

export interface MatchupResult { sims: number; winA: number; lo: number; hi: number; avgA: number; avgB: number; hist: { from: number; n: number }[]; close: number; blowout: number; rangeA: [number, number]; rangeB: [number, number] }
export const BIN = 4;

export function simulateMatchup(p: Projection, m: SimModel, sims: number, seed = 1): MatchupResult {
  const r = rng(seed);
  let win = 0, sa = 0, sb = 0, close = 0, blow = 0;
  const A = new Int16Array(sims), B = new Int16Array(sims), bins = new Map<number, number>();
  for (let i = 0; i < sims; i++) {
    const [a, b] = draw(p, m, r);
    if (a > b) win++;
    A[i] = a; B[i] = b; sa += a; sb += b;
    const d = a - b;
    if (Math.abs(d) <= 5) close++;
    if (Math.abs(d) >= 20) blow++;
    const f = Math.floor(Math.max(-44, Math.min(43, d)) / BIN) * BIN;
    bins.set(f, (bins.get(f) ?? 0) + 1);
  }
  // Doubt about the ratings themselves: win chance if the true gap sat at the 10th or 90th percentile.
  const at = (z: number) => { let w = 0; const q = rng(seed + 9), n = 4000; for (let i = 0; i < n; i++) if (p.margin + z * p.doubt + m.game * q.normal() > 0) w++; return w / n; };
  A.sort(); B.sort();
  const q = (x: Int16Array, f: number) => x[Math.min(sims - 1, Math.floor(f * sims))];
  return {
    sims, winA: win / sims, lo: at(-1.2816), hi: at(1.2816), avgA: sa / sims, avgB: sb / sims, close: close / sims, blowout: blow / sims,
    hist: Array.from({ length: 22 }, (_, i) => ({ from: -44 + i * BIN, n: (bins.get(-44 + i * BIN) ?? 0) / sims })), rangeA: [q(A, 0.1), q(A, 0.9)], rangeB: [q(B, 0.1), q(B, 0.9)],
  };
}

/** One game told minute by minute. Its final score comes from the same draw as the big simulation. */
export function playGame(p: Projection, m: SimModel, seed: number): { a: number[]; b: number[]; ot: number } {
  const r = rng(seed);
  const [fa, fb, ot] = draw(p, m, r);
  const spread = (points: number) => {
    const per = new Array<number>(48).fill(0);
    let left = points;
    while (left > 0) { const v = Math.min(left, r.uniform() < 0.18 ? 1 : r.uniform() < 0.36 ? 3 : 2); per[Math.floor(r.uniform() * 48)] += v; left -= v; }
    let acc = 0;
    return [0, ...per.map((x) => (acc += x))];
  };
  return { a: spread(fa), b: spread(fb), ot };
}

/** Best of seven with A holding home court, averaging over doubt about both teams. */
export function seriesOdds(p: Projection, neutralMargin: number, m: SimModel) {
  const r = rng(5);
  const n = 400, ps = Array.from({ length: n }, () => seriesProb(neutralMargin + p.doubt * r.normal(), m)).sort((x, y) => x - y);
  return { p: ps.reduce((x, y) => x + y, 0) / n, lo: ps[Math.floor(n * 0.1)], hi: ps[Math.floor(n * 0.9)] };
}
