import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { phases, probit, swings, trends } from "./advanced.ts";
import { phi } from "./sim/random.ts";
import type { MatchPlayer, Metric, Team } from "./types.ts";
import type { TradePlayer } from "./trade/types.ts";

const { teams, metrics } = JSON.parse(readFileSync("data/snapshot/teams.json", "utf8")) as { teams: Team[]; metrics: Metric[] };
test("probit undoes phi", () => { for (const p of [0.02, 0.3, 0.5, 0.77, 0.98]) assert.ok(Math.abs(phi(probit(p)) - p) < 1e-6); });
test("phases: an average defense leaves an attack at its own level, and a turnover-prone matchup is a bad sign", () => {
  const mean = (k: string) => teams.reduce((s, t) => s + t.values[k]!, 0) / teams.length;
  const plain = { ...teams[1], values: { ...teams[1].values, o_efg: mean("o_efg"), o_tov: mean("o_tov") + 3 } }, all = teams.map((t) => (t.id === plain.id ? plain : t));
  const x = phases(plain, teams[0], teams, metrics), shot = x.find((p) => p.attack === teams[0].id && p.key === "efg")!;
  assert.equal(x.length, 8); assert.ok(Math.abs(shot.expected - teams[0].values.efg!) < 1e-6);
  const average = { ...teams[0], values: { ...teams[0].values, tov: mean("tov") } };
  assert.ok(phases(plain, average, all, metrics).find((p) => p.attack === average.id && p.key === "tov")!.edge < 0);
});
test("trends pick real changes and know which direction is good", () => {
  const t = trends(teams[0], teams, metrics);
  assert.ok(t.length <= 3 && t.every((x) => Math.abs(x.last10 - x.season - x.change) < 1e-9));
  const worse = { ...teams[0], last10: { ...teams[0].last10, drtg: teams[0].values.drtg! + 9 } };
  assert.equal(trends(worse, teams, metrics)[0].good, false);
});
const man = (id: number, net: number, mpg = 24) => ({ id, name: `P${id}`, pos: "G", inches: 78, s: { gp: 28, mpg, ppg: 1, rpg: 1, apg: 1, ts: 55, usage: 20, off: net, def: 0 } }) as unknown as TradePlayer;
test("losing a star hurts, weak starters are left off, and getting someone back helps", () => {
  const roster = [man(1, 6, 36), man(2, -4, 30), ...Array.from({ length: 8 }, (_, i) => man(i + 3, 0, 20)), man(20, 5, 34)];
  const listed = roster.map((p) => ({ id: p.id, playProb: p.id === 20 ? 0 : 0.95 })) as MatchPlayer[];
  const s = swings(9, listed, roster, 28, 0.5), of = (id: number) => s.find((x) => x.id === id)!;
  assert.ok(of(1).change < -0.05 && !of(1).out); assert.equal(of(2), undefined, "a player the ratings say costs his team is not listed as important"); assert.ok(of(20).out && of(20).change > 0.03);
  assert.deepEqual(swings(9, listed.slice(0, 4), roster, 28, 0.5), [], "too few players known");
});
