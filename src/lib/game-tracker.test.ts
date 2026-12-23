import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { buildTracker, elapsed, type Known } from "./game-tracker.ts";
import { scoringShare } from "./live.ts";

/** A real overtime game: Trail Blazers 119, Hornets 108, December 2026. */
const real = () => JSON.parse(readFileSync("src/lib/fixtures/overtime-game.json", "utf8"));
const none = { ortg: 110, drtg: 110, efg: 54, fgp: 46, tpp: 36 }, ids = real().header.competitions[0].competitors, id = (s: string) => Number(ids.find((c: any) => c.homeAway === s).id);
const known: Known = { home: { id: id("home"), name: "Home" }, away: { id: id("away"), name: "Away" }, season: { home: none, away: none }, players: new Map() };
const build = (d: any, asOf = "2026-12-19T12:00:00Z") => buildTracker(d, known, asOf);
/** The same game paused after so many plays. Only what the play log gives can be rewound. */
const paused = (n: number) => { const d = real(), c = d.header.competitions[0]; d.plays = d.plays.slice(0, n); const p = d.plays.at(-1); c.status.type = { name: "STATUS_IN_PROGRESS", state: "in", completed: false }; for (const x of c.competitors) x.score = String(x.homeAway === "home" ? p.homeScore : p.awayScore); return d; };

test("scoring share adds up to 100 and waits for the first basket", () => {
  assert.deepEqual(scoringShare(41, 43), { home: 48.8, away: 51.2 }); assert.equal(scoringShare(0, 0), null); assert.equal(scoringShare(null, 3), null);
  for (let h = 0; h < 140; h += 7) for (let a = 1; a < 140; a += 9) { const s = scoringShare(h, a)!; assert.equal(Math.round((s.home + s.away) * 10), 1000); }
});
test("game time", () => { assert.equal(elapsed(1, "12:00"), 0); assert.equal(elapsed(4, "0.0"), 48); assert.equal(elapsed(5, "4:00"), 49); assert.equal(elapsed(6, "0:00"), 58); assert.equal(elapsed(5, "9:00"), null); assert.equal(elapsed(2, "junk"), null); });
test("a finished game agrees with itself", () => {
  const t = build(real());
  assert.equal(t.phase, "final"); assert.equal(t.ready, true); assert.equal(t.period, 5); assert.equal(t.inStep, true); assert.equal(t.nextMs, null); assert.equal(t.momentum, null);
  for (const [s, i] of [["away", 0], ["home", 1]] as const) {
    const x = t[s]!, ps = t.players.filter((p) => p.side === s);
    assert.equal(ps.reduce((a, p) => a + p.pts, 0), x.points); assert.equal(t.line[i].reduce((a, b) => a + b, 0), x.points); assert.equal(t.line[i].length, 5);
    assert.equal(2 * x.fg[0] + x.three[0] + x.ft[0], x.points);
  }
  assert.ok(Math.abs(t.home!.rating! - (100 * t.home!.points) / t.possessions!) < 1e-9);
  assert.match(t.summary[0], /beat the .* 119–108 in overtime/);
  assert.equal(Math.max(...t.runs.map((r) => r.points)), t.runs[0].points);
});
test("the win graph is in time order and ends on the winner, whatever order it came in", () => {
  const d = real(), a = build(d).win!; d.winprobability.reverse(); assert.deepEqual(build(d).win, a);
  assert.ok(a.every((x, i) => !i || x.t >= a[i - 1].t)); assert.equal(a.at(-1)!.t, 53); assert.ok(a.at(-1)!.p > 0.95 || a.at(-1)!.p < 0.05);
});
test("no win graph when it is missing, partial or ends on the wrong team, and none during play", () => {
  let d = real(); d.winprobability = []; assert.equal(build(d).win, null);
  d = real(); d.winprobability.splice(100, 200); assert.equal(build(d).win, null);
  d = real(); d.winprobability.forEach((w: any) => { w.homeWinPercentage = 1 - w.homeWinPercentage; }); assert.equal(build(d).win, null);
  assert.equal(build(paused(300)).win, null);
});
test("runs and momentum rewind correctly at every moment of the game", () => {
  for (let n = 5; n < 519; n += 7) {
    const d = paused(n), t = build(d); if (!t.ready) continue;
    let h = 0, a = 0, side = "", pts = 0; const now = elapsed(d.plays.at(-1).period.number, d.plays.at(-1).clock.displayValue)!; let h5 = 0, a5 = 0;
    for (const p of d.plays) { const dh = p.homeScore - h, da = p.awayScore - a; if (dh || da) { const s = dh ? "home" : "away"; pts = s === side ? pts + dh + da : dh + da; side = s; if (elapsed(p.period.number, p.clock.displayValue)! > now - 5) { h5 += dh; a5 += da; } } h = p.homeScore; a = p.awayScore; }
    if (h + a === 0) continue;
    assert.deepEqual([t.run?.side, t.run?.points], [side, pts], `play ${n}`); assert.deepEqual([t.momentum!.home, t.momentum!.away], [h5, a5], `play ${n}`);
  }
});
test("season averages sent before tip-off are never shown as live numbers", () => {
  const d = real(); d.header.competitions[0].status.type = { name: "STATUS_SCHEDULED", state: "pre", completed: false }; assert.equal(build(d).ready, false); assert.equal(build(d).home, null);
  const e = paused(20); for (const t of e.boxscore.teams) t.statistics = [{ name: "avgPoints", displayValue: "111.9" }, { name: "fieldGoalPct", displayValue: "46" }]; const t = build(e); assert.equal(t.ready, false); assert.equal(t.home, null); assert.deepEqual(t.summary, []);
});
test("the wrong game is refused", () => { const d = real(); d.header.competitions[0].competitors[0].team.id = "99"; assert.throws(() => build(d)); });
test("a player is compared with his season only once he has played enough", () => {
  const d = real(), a = build(d).players.find((p) => p.min >= 30)!, k = { ...known, players: new Map([[a.id, { gp: 20, mpg: 30, ppg: 15 }]]) };
  assert.equal(buildTracker(d, k, "").players.find((p) => p.id === a.id)!.over, Math.round((a.pts - (15 * a.min) / 30) * 10) / 10);
  k.players.set(a.id, { gp: 2, mpg: 30, ppg: 15 }); assert.equal(buildTracker(d, k, "").players.find((p) => p.id === a.id)!.over, null);
});
test("ratings do not move when the score is a play ahead of the box score", () => { const d = real(), was = build(d).home!.rating; d.header.competitions[0].competitors.find((c: any) => c.homeAway === "home").score = "110"; assert.equal(build(d).home!.rating, was); });
test("a wrong score that is corrected a moment later never becomes a run, a lead change or a basket", () => {
  const clean = paused(300), dirty = paused(300), was = build(clean);
  for (const i of [40, 90, 150, 220, 298]) { const p = dirty.plays[i]; dirty.plays.splice(i + 1, 0, { ...p, id: `x${i}`, homeScore: p.homeScore + 3 }, { ...p, id: `y${i}` }); }
  const now = build(dirty); assert.deepEqual(now.flow, was.flow); assert.deepEqual(now.runs, was.runs); assert.deepEqual(now.run, was.run); assert.equal(now.leadChanges, was.leadChanges); assert.deepEqual(now.momentum, was.momentum);
});
