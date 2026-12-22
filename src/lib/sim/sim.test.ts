import { test } from "node:test";
import assert from "node:assert/strict";
import { phi, rng } from "./random.ts";
import { playSeries, seed, seriesLengths, seriesProb, simulateSeason, winProb, type SeasonInput, type SimTeam } from "./season.ts";
import { playGame, project, simulateMatchup, type Side } from "./matchup.ts";
import { availabilityChange, shareMinutes, type Player } from "./lineup.ts";

const M = { hca: 2, game: 12.53, drift: 2.5 };
const near = (a: number, b: number, e: number, m = "") => assert.ok(Math.abs(a - b) <= e, `${m} ${a} is not within ${e} of ${b}`);

test("random numbers are repeatable and normal", () => {
  assert.equal(rng(5).uniform(), rng(5).uniform());
  const r = rng(1), n = 200_000; let s = 0, q = 0;
  for (let i = 0; i < n; i++) { const x = r.normal(); s += x; q += x * x; }
  near(s / n, 0, 0.01); near(q / n, 1, 0.01); near(phi(1.96), 0.975, 1e-4); near(phi(0), 0.5, 1e-7);
});

test("series chances match theory and direct simulation", () => {
  const even = { hca: 0, game: 12, drift: 0 };
  near(seriesProb(0, even), 0.5, 1e-7);
  const L = seriesLengths(0, even);
  near(L["4-0"], 1 / 16, 1e-7); near(L["4-3"], (20 / 64) / 2, 1e-7);
  near(Object.values(seriesLengths(3, M)).reduce((a, b) => a + b, 0), 1, 1e-9);
  const r = rng(3); let w = 0; const n = 40_000;
  for (let i = 0; i < n; i++) w += Number(playSeries(1, 2, 3, M, r).winner === 1);
  near(w / n, seriesProb(3, M), 0.008);
  assert.ok(seriesProb(0, M) > 0.5, "home court helps");
  assert.equal(seriesProb(0, M, 4, 1), 1);
});

const league = (strength: (i: number) => number, w = 20, l = 20): SeasonInput => {
  const teams: SimTeam[] = Array.from({ length: 30 }, (_, i) => ({ id: i + 1, conf: i < 15 ? "East" : "West", w, l, confW: 10, confL: 10, strength: strength(i) }));
  const games: [number, number][] = [];
  for (let d = 1; d <= 21; d++) for (let i = 0; i < 30; i++) { const j = (i + d) % 30; if (j !== i) games.push([i + 1, j + 1]); }
  return { teams, games, h2h: {}, model: M };
};

test("identical teams get identical chances", () => {
  const r = simulateSeason(league(() => 0), 20_000, 7);
  for (const t of r.teams) { near(t.title, 1 / 30, 0.006); near(t.playoffs, 16 / 30, 0.015); near(t.wins, 41, 0.35); }
});

test("every season has one champion, 16 playoff teams and whole seeds", () => {
  const r = simulateSeason(league((i) => 6 - (i % 15) * 0.8), 2000, 2);
  const sum = (k: "title" | "finals" | "confFinals" | "semis" | "playoffs" | "topSix" | "playIn") => r.teams.reduce((a, t) => a + t[k], 0);
  near(sum("title"), 1, 1e-9); near(sum("finals"), 2, 1e-9); near(sum("confFinals"), 4, 1e-9); near(sum("semis"), 8, 1e-9); near(sum("playoffs"), 16, 1e-9); near(sum("topSix"), 12, 1e-9); near(sum("playIn"), 8, 1e-9);
  for (const t of r.teams) { near(t.dist.reduce((a, b) => a + b, 0), 1, 1e-9); near(t.seeds.reduce((a, b) => a + b, 0), 1, 1e-9); assert.ok(t.lo <= t.wins + 1 && t.hi >= t.wins - 1); }
  assert.ok(r.teams[0].title > r.teams[5].title && r.teams[5].title > r.teams[14].title);
  const b = r.sample.bracket;
  assert.equal(new Set(b.East.seeds).size, 8);
  assert.deepEqual([b.East.rounds[0].length, b.East.rounds[1].length, b.East.rounds[2].length], [4, 2, 1]);
  assert.deepEqual([b.East.rounds[0][0].high, b.East.rounds[0][0].low], [b.East.seeds[0], b.East.seeds[7]]);
  for (const s of [...b.East.rounds.flat(), ...b.West.rounds.flat(), b.finals]) { assert.equal(Math.max(s.highWins, s.lowWins), 4); assert.equal(s.winner, s.highWins === 4 ? s.high : s.low); }
});

test("a finished season is taken as it is", () => {
  const x = league((i) => -i, 0, 0);
  x.teams.forEach((t, i) => { t.w = 82 - i; t.l = i; });
  const r = simulateSeason({ ...x, games: [] }, 300, 1);
  for (const t of r.teams) { const real = x.teams.find((q) => q.id === t.id)!; assert.equal(t.wins, real.w); assert.equal(t.lo, t.hi); }
});

test("a what-if change lasts only as long as it should", () => {
  const x = league(() => 0);
  const run = (games: number) => simulateSeason({ ...x, adjust: [{ team: 1, points: -12, games }] }, 4000, 5).teams[0];
  const none = run(0), ten = run(10), all = run(Infinity);
  near(none.wins, 41, 0.6);
  assert.ok(none.wins - ten.wins > 2 && ten.wins - all.wins > 5 && all.title < ten.title);
});

test("ties are broken by head-to-head, then conference record", () => {
  const w = [0, 50, 50, 50, 40], l = [0, 32, 32, 32, 42], cw = [0, 30, 28, 31, 20], cl = [0, 22, 24, 21, 32];
  const h: Record<string, number> = { "2-1": 3, "1-2": 1 };
  assert.deepEqual(seed([1, 2, 4], w, l, cw, cl, (a, b) => h[`${a}-${b}`] ?? 0, rng(1)), [2, 1, 4]);
  assert.deepEqual(seed([1, 2, 3], w, l, cw, cl, () => 0, rng(1)), [3, 1, 2]);
});

const side = (o: number, d: number): Side => ({ o, d, pace: 1, doubt: 0 });
test("matchups agree with the exact answer and mirror each other", () => {
  const env = { o: 114, pace: 99 };
  const p = project(side(4, 3), side(1, 1), env, "neutral", M), q = project(side(1, 1), side(4, 3), env, "neutral", M);
  near(p.margin, 5 * 0.99, 1e-9); near(p.margin, -q.margin, 1e-9);
  const r = simulateMatchup(p, M, 40_000, 3);
  near(r.winA, winProb(p.margin, M), 0.01); near(r.avgA - r.avgB, p.margin, 0.25); near(r.hist.reduce((a, b) => a + b.n, 0), 1, 1e-9);
  near(project(side(0, 0), side(0, 0), env, "home", M).margin, M.hca, 1e-9);
  const g = playGame(p, M, 11);
  assert.equal(g.a.length, 49); assert.notEqual(g.a[48], g.b[48]); assert.ok(g.a.every((x, i) => !i || x >= g.a[i - 1]));
});

const pl = (id: number, mpg: number, imp: number, gp = 30): Player => ({ id, name: `P${id}`, team: 1, pos: "G", inches: 78, gp, mpg, ppg: 10, rpg: 4, apg: 3, ts: 57, usage: 20, off: imp, def: 0 });
test("losing a star hurts, losing a weak player helps, and time already missed is not counted twice", () => {
  const roster = [pl(1, 36, 6), ...Array.from({ length: 8 }, (_, i) => pl(i + 2, 25.5, 0)), pl(20, 20, -3)];
  const all = new Set(roster.map((p) => p.id)), without = (id: number) => new Set([...all].filter((x) => x !== id));
  near(availabilityChange(roster, all, 30).points, 0, 1e-9);
  assert.ok(availabilityChange(roster, without(1), 30).points < -4);
  assert.ok(availabilityChange(roster, without(20), 30).points > 0.5);
  const hurt = [pl(1, 36, 6, 0), ...roster.slice(1)];
  near(availabilityChange(hurt, without(1), 30).points, 0, 1e-9);
  assert.ok(availabilityChange(hurt, all, 30).points > 3);
  near([...shareMinutes(roster, without(1)).values()].reduce((a, b) => a + b, 0), 240, 0.5);
});
