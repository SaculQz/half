import { test } from "node:test";
import assert from "node:assert/strict";
import { deep } from "./deep.ts";
import { isCustom, newSeed, parseRound, roundId, SETS, yearOf } from "./rounds.ts";
import { addDays } from "./rounds.ts";
import type { Result } from "./progress.ts";
const T = "2027-01-20", r = (n: number, score: number, x: Partial<Result> = {}): Result => { const d = addDays(T, -n); return { mode: "trivia", round: d, day: d, score, at: `${d}T18:00:00Z`, asked: 10, hits: score / 10, ...x }; };

test("deeper stats add up", () => {
  const d = deep([r(0, 100), r(1, 50), r(2, 60), r(3, 70, { mode: "career", asked: 5, hits: 3 }), r(4, 30, { round: "r-aaaa1", day: null })], T, { tipoff: "2027-01-16T00:00:00Z" });
  assert.equal(d.average, 62); assert.deepEqual(d.trend.map((x) => x.score), [30, 70, 60, 50, 100]);
  const t = d.modes.find((m) => m.mode === "trivia")!; assert.equal(t.played, 4); assert.equal(t.daily, 70); assert.equal(t.practice, 30);
  assert.equal(d.trivia.lately, 24 / 40); assert.ok(d.next.every((b) => !b.earned)); assert.ok(d.next.every((b) => b.days === null), "no pace from five days");
  assert.equal(d.weekdays[new Date(`${T}T00:00:00Z`).getUTCDay()], 100);
  assert.deepEqual(deep([], T).modes, []);
});
test("history collections have their own round names", () => {
  for (const s of SETS) { const id = roundId(newSeed(), { set: s.key }), p = parseRound(id)!; assert.equal(p.options.set, s.key); assert.ok(isCustom(p.options)); assert.ok(id.length <= 60); }
  assert.equal(parseRound("r-aaaa.h-nope"), null);
  assert.equal(yearOf("Who led the NBA in points per game in 1999–00?"), 2000); assert.equal(yearOf("Who averaged 23.4 points in 2000–01?"), 2001); assert.equal(yearOf("Who was the No. 1 pick in the 1996 NBA draft?"), 1996); assert.equal(yearOf("Which team did he play for?"), null);
});
