import { test } from "node:test";
import assert from "node:assert/strict";
import { levelOf, progress, streakOf, xpOf, type Result } from "./progress.ts";
import { addDays } from "./rounds.ts";
import { MODES } from "./types.ts";
const T = "2027-01-10";
const day = (d: string, mode: Result["mode"] = "trivia", score = 50): Result => ({ mode, round: d, day: d, score, at: `${d}T18:00:00Z` });
const extra = (i: number, score = 100): Result => ({ mode: "grid", round: `r-aaaa${i}`, day: null, score, at: `${T}T18:00:00Z` });

test("streaks survive until the day is over and break after a gap", () => {
  const d = (n: number) => addDays(T, -n);
  assert.deepEqual(streakOf(new Set([d(0), d(1), d(2)]), T), { streak: 3, best: 3 });
  assert.deepEqual(streakOf(new Set([d(1), d(2)]), T), { streak: 2, best: 2 });
  assert.deepEqual(streakOf(new Set([d(2), d(3), d(4), d(0)]), T), { streak: 1, best: 3 });
  assert.deepEqual(streakOf(new Set(), T), { streak: 0, best: 0 });
});
test("experience and levels", () => {
  assert.equal(xpOf([day(T)]), 70);
  assert.equal(xpOf(Array.from({ length: 30 }, (_, i) => extra(i))), 50, "practice is capped each day");
  assert.deepEqual(levelOf(149), { level: 1, into: 149, span: 150 });
  assert.deepEqual(levelOf(150), { level: 2, into: 0, span: 225 });
  assert.equal(levelOf(375).level, 3);
});
test("badges and practice", () => {
  const p = progress([...MODES.map((m) => day(T, m, 100)), extra(1)], T);
  const has = (k: string) => p.badges.find((b) => b.key === k)!.earned;
  assert.ok(has("tipoff") && has("sweep") && has("perfect") && has("onelook") && has("grid") && has("heat") && !has("week") && !has("century"));
  assert.equal(p.playedToday.length, 6); assert.equal(p.dailies, 6);
  assert.equal(progress([extra(1)], T).streak, 0, "practice does not make a streak");
});
test("achievements count what they say, and stay once saved", () => {
  const t = (i: number, x: Partial<Result>): Result => ({ mode: "trivia", round: `r-aaaa${i}`, day: null, score: 100, at: `${T}T18:00:00Z`, asked: 10, hits: 10, ...x });
  const p = progress([...Array.from({ length: 10 }, (_, i) => t(i, {})), t(20, { mode: "career" }), t(21, { round: "2026-12-30" }), t(22, { round: "r-aaaa.c-draft" }), t(23, { mode: "survival", score: 4, asked: 5, hits: 4 })], T);
  const b = (k: string) => p.badges.find((x) => x.key === k)!;
  assert.equal(p.right, 124); assert.equal(p.asked, 125); assert.ok(b("nerd").earned);
  assert.equal(b("historian").have, 2); assert.equal(b("allstar").have, 13); assert.equal(b("vault").have, 1); assert.equal(b("coach").have, 1);
  const q = progress([], T, { week: "2026-12-30T00:00:00Z" }).badges.find((x) => x.key === "week")!;
  assert.ok(q.earned); assert.equal(q.have, 0); assert.equal(q.at, "2026-12-30T00:00:00Z");
  assert.equal(progress([{ ...day(T), score: 70 }], T).right, 7, "older rounds are worked out from the score");
});
