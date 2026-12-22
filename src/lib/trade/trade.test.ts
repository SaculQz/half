import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { aged, gradeOf, report, starters } from "./analyze.ts";
import { checkRules, fitsWithoutCombining, matchLimit } from "./rules.ts";
import { clean, readTrade, tradeQuery } from "./share.ts";
import type { CapRules, TradeDoc, TradePlayer } from "./types.ts";

const rules = JSON.parse(readFileSync("pipeline/caprules.json", "utf8")) as CapRules;
const check = JSON.parse(readFileSync("data/model/tradecheck.json", "utf8"));
const NOW = new Date("2026-12-23T12:00:00Z");
let next = 1;
const man = (team: number, pay: number | null, x: Partial<TradePlayer> = {}, net = 0): TradePlayer => ({ id: next++, name: `Man ${next}`, team, pos: ["G", "F", "C"][next % 3], age: 27, exp: 5, num: "1", inches: 79, status: null, pay, out: pay, in: pay, years: 3, src: pay === null ? null : "feed", flags: [], nba: null, twoWay: false, how: "draft", on: null,
  s: { y: 2027, gp: 25, mpg: 22, ppg: 10, rpg: 4, apg: 3, spg: 1, bpg: 0.5, tpa: 4, tpm: 1.5, fga: 9, orb: 1, tov: 1.5, ts: 57, usage: 20, off: net / 2, def: net / 2 }, ...x });
/** A team of 14 with this total payroll. */
const squad = (team: number, total: number) => Array.from({ length: 14 }, () => man(team, total / 14));
// Teams 9, 10 and 7 have no hard cap; 1 is hard-capped at the first apron, 21 at the second.
const world = (a: TradePlayer[], b: TradePlayer[], more: TradePlayer[] = []): TradeDoc => ({ season: 2027, rules, check, replacement: -2, price: 12_000_000, known: 0, players: [...a, ...b, ...more], published: null });
const swap = (d: TradeDoc, a: TradePlayer[], b: TradePlayer[]) => { const [x, y] = [a[0].team, b[0].team]; return checkRules({ teams: [x, y], moves: [...a.map((p) => ({ id: p.id, to: y })), ...b.map((p) => ({ id: p.id, to: x }))] }, d, NOW); };
/** Teams of 14 where the first man earns `star`. */
const with1 = (team: number, total: number, star: number, x: Partial<TradePlayer> = {}) => { const rest = squad(team, total - star).slice(1), k = (total - star) / rest.length; rest.forEach((p) => { p.pay = p.in = p.out = k; }); return [man(team, star, x), ...rest]; };

test("matching limits follow the published tiers", () => {
  assert.equal(matchLimit(5e6, rules), 10.25e6);                      // 200% plus $250K
  assert.equal(matchLimit(20e6, rules), 29_096_000);                  // plus the expanded amount
  assert.equal(matchLimit(40e6, rules), 50.25e6);                     // 125% plus $250K
  assert.equal(matchLimit(0, rules), 0);
});

test("an even swap passes, a lopsided one breaks matching", () => {
  const a = with1(9, 180e6, 30e6), b = with1(10, 180e6, 30e6);
  assert.equal(swap(world(a, b), [a[0]], [b[0]]).verdict, "passes");
  const c = with1(9, 165e6, 10e6), e = with1(10, 180e6, 45e6);
  const r = swap(world(c, e), [c[0]], [e[0]]);
  assert.equal(r.verdict, "breaks");
  assert.match(r.teams[0].checks[0].text, /most it can take back is \$19\.1M/);
});

test("a team over the first apron cannot take back more than it sends", () => {
  const a = with1(9, 212e6, 30e6), b = with1(10, 180e6, 32e6);
  assert.equal(swap(world(a, b), [a[0]], [b[0]]).verdict, "breaks");
  const c = with1(9, 212e6, 32e6), e = with1(10, 180e6, 30e6);
  assert.equal(swap(world(c, e), [c[0]], [e[0]]).verdict, "passes");
});

test("close to an apron is never called fine", () => {
  const a = with1(9, 203e6, 30e6), b = with1(10, 175e6, 32e6);
  const r = swap(world(a, b), [a[0]], [b[0]]);
  assert.equal(r.verdict, "unsure");
});

test("second apron: salaries cannot be added together", () => {
  const a = squad(9, 230e6), b = with1(10, 180e6, 30e6);
  const r = swap(world(a, b), [a[0], a[1]], [b[0]]);
  assert.ok(r.teams[0].checks.some((c) => c.state === "bad" && /second apron/.test(c.text)));
  assert.ok(fitsWithoutCombining([30, 20], [25, 5, 20]) && !fitsWithoutCombining([15, 15], [20]));
});

test("a missing salary can never pass, whoever it belongs to", () => {
  const a = with1(9, 180e6, 30e6), b = with1(10, 180e6, 30e6);
  a[0].pay = a[0].in = a[0].out = null;
  assert.equal(swap(world(a, b), [a[0]], [b[0]]).verdict, "unsure");
  // Someone else's missing salary leaves the payroll in doubt, which matters as soon as a line could be crossed.
  const c = with1(9, 160e6, 30e6), e = with1(10, 175e6, 32e6);
  c[5].pay = null;
  assert.equal(swap(world(c, e), [c[0]], [e[0]]).verdict, "unsure");
});

test("hard caps", () => {
  const a = with1(1, 205e6, 30e6), b = with1(10, 180e6, 37e6);
  const r = swap(world(a, b), [a[0]], [b[0]]);
  assert.ok(r.teams[0].checks.some((c) => c.state === "bad" && /Hard-capped at the first apron/.test(c.text)));
});

test("players who cannot be moved yet", () => {
  const a = with1(9, 180e6, 30e6, { how: "signed", on: "2026-11-16" }), b = with1(10, 180e6, 30e6);
  assert.match(swap(world(a, b), [a[0]], [b[0]]).teams[0].checks.find((c) => c.state === "bad")!.text, /until February 16, 2027/);
  const c = with1(9, 180e6, 30e6, { how: "signed", on: "2026-07-08" });
  assert.equal(swap(world(c, b), [c[0]], [b[0]]).verdict, "passes");            // December 15 has passed
  const e = with1(9, 180e6, 30e6, { flags: ["held"] }), f = with1(9, 180e6, 30e6, { name: "Damian Lillard" });
  assert.equal(swap(world(e, b), [e[0]], [b[0]]).verdict, "unsure");
  assert.equal(swap(world(f, b), [f[0]], [b[0]]).verdict, "unsure");
});

test("after the deadline, and with a team that gets nothing", () => {
  const a = with1(9, 180e6, 30e6), b = with1(10, 180e6, 30e6), d = world(a, b), t = { teams: [9, 10], moves: [{ id: a[0].id, to: 10 }, { id: b[0].id, to: 9 }] };
  assert.equal(checkRules(t, d, new Date("2027-02-12T00:00:00Z")).verdict, "breaks");
  assert.equal(checkRules({ teams: [9, 10], moves: [t.moves[0]] }, d, NOW).verdict, "unsure");
  assert.equal(checkRules(t, { ...d, rules: null }, NOW).verdict, "unsure");
});

test("grades: better players grade up, mirror trades grade opposite, no change is C+", () => {
  const a = squad(9, 180e6), b = squad(10, 180e6);
  b[0] = man(10, 180e6 / 14, {}, 6);
  a[0].s!.mpg = b[0].s!.mpg = 30;
  const d = world(a, b), t = { teams: [9, 10], moves: [{ id: a[0].id, to: 10 }, { id: b[0].id, to: 9 }] };
  const x = report(9, t, d, "Warriors", 50), y = report(10, t, d, "Rockets", 50);
  assert.ok(x.points > 0.5 && y.points < 0 && x.score > 1 && y.score < -0.5);
  assert.ok(x.low <= x.points && x.points <= x.high && x.wins > 0);
  const same = { teams: [9, 10], moves: [{ id: a[1].id, to: 10 }, { id: b[1].id, to: 9 }] };
  assert.equal(report(9, same, d, "Warriors", 50).grade, "C+");
  assert.equal(gradeOf(3), "A+"); assert.equal(gradeOf(-3), "F");
});

test("contract value drops out of the grade when a salary is unknown", () => {
  const a = squad(9, 180e6), b = squad(10, 180e6);
  a[0].pay = null;
  const r = report(9, { teams: [9, 10], moves: [{ id: a[0].id, to: 10 }, { id: b[0].id, to: 9 }] }, world(a, b), "Warriors", 50);
  assert.equal(r.surplus, null); assert.equal(r.parts.length, 2);
  assert.ok(Math.abs(r.parts.reduce((s, p) => s + p.weight, 0) - 1) < 1e-9);
});

test("young players rise and old ones fall", () => {
  assert.ok(aged(0, 20, 2, check) > 0 && aged(0, 33, 2, check) < 0);
});

test("lineups keep a big man and a guard on the floor", () => {
  const r = Array.from({ length: 8 }, (_, i) => man(9, 1e6, { pos: i === 6 ? "C" : i === 7 ? "PG" : "F" })), m = new Map(r.map((p, i) => [p.id, 36 - 3 * i]));
  const pos = starters(r, m).map((id) => r.find((p) => p.id === id)!.pos);
  assert.ok(pos.includes("C") && pos.includes("PG") && pos.length === 5);
});

test("links survive a round trip and refuse nonsense", () => {
  const t = { teams: [9, 2, 30], moves: [{ id: 3975, to: 2 }, { id: 4065648, to: 9 }] }, q = new URLSearchParams(tradeQuery(t));
  assert.deepEqual(readTrade(q.get("t"), q.get("m")), t);
  for (const [a, b] of [["9", ""], ["9,9", ""], ["9,2,3,4,5", ""], ["9,99", ""], ["9,2", "3975-30"], ["9,2", "1-2,1-9"], ["9,2", "x-2"]]) assert.equal(readTrade(a, b), null, `${a} ${b}`);
  assert.equal(clean(t, new Map([[3975, { id: 3975, team: 2 }], [4065648, { id: 4065648, team: 2 }]])).moves.length, 1);      // Curry already moved
});
