import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { leadersOf, titles, type PastPlayer } from "./history.ts";
import { BOARDS, leaders } from "./leaders.ts";
import type { TeamYear } from "./sim/types.ts";
import type { TradePlayer } from "./trade/types.ts";

const past = JSON.parse(readFileSync("data/history/teams.json", "utf8")) as TeamYear[];
test("every finished season has one champion and one runner-up", () => {
  for (const y of new Set(past.map((t) => t.y))) for (const f of ["champion", "finals"]) assert.equal(past.filter((t) => t.y === y && t.fin === f).length, 1, `${y} ${f}`);
});
test("titles since 1997 match the record books", () => {
  const n = Object.fromEntries(titles(past).map((t) => [past.find((x) => x.id === t.id && x.y === 2026)!.name, t.years.length]));
  assert.equal(n["Los Angeles Lakers"], 6); assert.equal(n["San Antonio Spurs"], 5); assert.equal(n["Golden State Warriors"], 4);
});
test("past leaders need 70% of their team's games", () => {
  const teams = [{ id: 1, w: 41, l: 41 }] as TeamYear[], p = (id: number, gp: number, ppg: number) => ({ id, name: `${id}`, team: 1, gp, ppg }) as PastPlayer;
  assert.deepEqual(leadersOf([p(1, 57, 40), p(2, 58, 20), p(3, 82, 25)], teams, "ppg").map((x) => x.id), [3, 2]);
});
test("current leaders skip last season's numbers and share ties", () => {
  const p = (id: number, y: number, gp: number, ppg: number) => ({ id, name: `${id}`, team: 1, pos: "G", nba: id, s: { y, gp, ppg } }) as unknown as TradePlayer;
  const r = leaders([p(1, 2026, 30, 40), p(2, 2027, 30, 30), p(3, 2027, 30, 30), p(4, 2027, 5, 50), p(5, 2027, 30, 10)], 2027, { 1: 30 }, BOARDS[0]);
  assert.deepEqual(r.map((x) => [x.id, x.rank]), [[2, 1], [3, 1], [5, 3]]);
});
