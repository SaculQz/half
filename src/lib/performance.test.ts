import assert from "node:assert/strict";
import { test } from "node:test";
import { createSource } from "./live-source.ts";
import { memberBoard, parsePerformance, publicBoard } from "./performance.ts";

const st = (o: Record<string, number>) => Object.entries(o).map(([name, v]) => ({ name, displayValue: String(v) }));
/** Shapes and figures as ESPN sent them on 22 December 2026: one game on, one still showing season totals. */
const on = st({ points: 29, fieldGoalsMade: 12, fieldGoalsAttempted: 23, threePointFieldGoalsMade: 0, threePointFieldGoalsAttempted: 5, rebounds: 15, assists: 9 }), on2 = st({ points: 27, fieldGoalsMade: 10, fieldGoalsAttempted: 29, threePointFieldGoalsMade: 3, threePointFieldGoalsAttempted: 13, rebounds: 11, assists: 8 });
const season = st({ points: 3172, fieldGoalsMade: 1184, fieldGoalsAttempted: 2546, threePointFieldGoalsMade: 323, threePointFieldGoalsAttempted: 907, rebounds: 1255, assists: 650 });
const ev = (id: string, state: string, name: string, h: any, a: any, hs = "29", as = "27") => ({ id, date: "2026-12-23T00:00Z", status: { type: { state, name }, period: 2, displayClock: "9:59" }, competitions: [{ competitors: [{ homeAway: "home", score: hs, statistics: h }, { homeAway: "away", score: as, statistics: a }] }] });

test("live percentages come from this game's totals", () => {
  const [p] = parsePerformance({ events: [ev("1", "in", "STATUS_IN_PROGRESS", on, on2)] });
  assert.deepEqual(p.share, { home: 51.8, away: 48.2 }); assert.equal(p.home!.fg!.toFixed(1), "52.2"); assert.equal(p.away!.three!.toFixed(1), "23.1"); assert.equal(p.home!.three, 0);
});
test("season totals and games not being played are left out", () => {
  assert.deepEqual(parsePerformance({ events: [ev("1", "pre", "STATUS_SCHEDULED", season, season, "0", "0"), ev("2", "post", "STATUS_FINAL", on, on2)] }), []);
  const [p] = parsePerformance({ events: [ev("1", "in", "STATUS_IN_PROGRESS", season, season, "0", "0")] }); assert.equal(p.home, null); assert.equal(p.away, null); assert.equal(p.share, null);
});
test("the free scoreboard carries no performance data at all", async () => {
  const read = createSource((async () => new Response(JSON.stringify({ events: [ev("1", "in", "STATUS_IN_PROGRESS", on, on2)] }))) as typeof fetch), full = await read("2026-12-22");
  assert.equal(memberBoard(full).games.length, 1); assert.deepEqual(Object.keys(publicBoard(full)).sort(), ["asOf", "games", "nextMs", "stale"]);
  assert.doesNotMatch(JSON.stringify(publicBoard(full)), /share|performance|fg|three|51\.8/);
});
