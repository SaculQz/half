import { test } from "node:test";
import assert from "node:assert/strict";
import { byPeriod, isCorrect, lastDays, periodStart, summarize } from "./scoring.ts";
import { parseScoreboard } from "./live.ts";
import { better, standing } from "./compare.ts";
import { matchColors } from "./color.ts";
import { confidence, day, etDate, ordinal, signed, split, time, wallClock } from "./format.ts";

const g = (date: string, homeProb: number, homeScore: number, awayScore: number) => ({ date, homeProb, homeScore, awayScore });

test("grading", () => {
  assert.ok(isCorrect(g("2026-12-01", 0.6, 100, 90)));
  assert.ok(isCorrect(g("2026-12-01", 0.4, 90, 100)));
  assert.ok(!isCorrect(g("2026-12-01", 0.6, 90, 100)));
  const s = summarize([g("2026-12-01", 0.6, 100, 90), g("2026-12-01", 0.3, 100, 90)]);
  assert.equal(s.accuracy, 0.5);
  assert.ok(Math.abs(s.expected! - 0.65) < 1e-9);
  assert.equal(summarize([]).accuracy, null);
});
test("periods", () => {
  assert.equal(periodStart("2026-12-20", "week"), "2026-12-14"); // Sunday belongs to the week before
  assert.equal(periodStart("2026-12-21", "week"), "2026-12-21");
  assert.equal(byPeriod([g("2026-12-20", 0.6, 1, 0), g("2026-12-14", 0.6, 0, 1)], "week").length, 1);
  assert.equal(lastDays([g("2026-12-14", 0.6, 1, 0), g("2026-12-13", 0.6, 1, 0)], "2026-12-20", 7).length, 1);
});
test("scoreboard parsing tolerates junk", () => {
  assert.deepEqual(parseScoreboard(null), []);
  assert.deepEqual(parseScoreboard({ events: [{ id: "1" }] }), []);
  const e = (state: string) => ({ events: [{ id: "7", status: { type: { state, shortDetail: "Q3 4:10" } }, competitions: [{ competitors: [
    { homeAway: "home", score: "88" }, { homeAway: "away", score: "0" }] }] }] });
  assert.deepEqual(parseScoreboard(e("in"))[0], { gameId: 7, tip: null, phase: "live", state: "in", period: 0, clock: "", detail: "Q3 4:10", homeScore: 88, awayScore: 0, line: [[], []] });
  assert.equal(parseScoreboard(e("pre"))[0].homeScore, null);
});
test("teams with the same colour are separated", () => {
  const c = matchColors({ color: "#1d428a", altColor: "#c8102e" }, { color: "#1d428a", altColor: "#ffc72c" });
  assert.notEqual(c.home, c.away);
});
test("dates are Eastern", () => {
  assert.equal(time("2026-12-22T03:30:00Z"), "10:30 PM ET");
  assert.equal(etDate(new Date("2026-12-22T03:30:00Z")), "2026-12-21");
  assert.equal(day("2026-12-21"), "Mon, Dec 21");
  assert.equal(wallClock("2026-12-20T21:15"), "Dec 20, 9:15 PM ET");
  assert.deepEqual(split(0.815), { home: "82%", away: "18%" });
  assert.deepEqual([0.52, 0.4, 0.68, 0.2, 0.5498].map(confidence), ["Toss-up", "Slight edge", "Likely winner", "Strong favorite", "Slight edge"]);
  assert.equal(signed(-3.25), "−3.3");
  assert.deepEqual([1, 2, 3, 11, 13, 21, 30].map(ordinal), ["1st", "2nd", "3rd", "11th", "13th", "21st", "30th"]);
});
test("comparison bars favour the better team", () => {
  const r = { min: 100, max: 120 };
  assert.equal(standing(120, r, { higherIsBetter: true }), 1);
  assert.equal(standing(120, r, { higherIsBetter: false }), 0);
  assert.equal(standing(null, r, { higherIsBetter: true }), 0);
  assert.equal(better(110, 105, { higherIsBetter: true }), "a");
  assert.equal(better(110, 105, { higherIsBetter: false }), "b");
  assert.equal(better(110, 110, { higherIsBetter: true }), null);
});
