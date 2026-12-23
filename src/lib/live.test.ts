import assert from "node:assert/strict";
import { mock, test } from "node:test";
import { createFeed } from "./live-feed.ts";
import { createSource } from "./live-source.ts";
import { isLive, LIVE_MS, nextPoll, parseScoreboard, statusText } from "./live.ts";
import type { LiveDoc } from "./types.ts";

const T = Date.parse("2026-12-23T00:55:00Z");
/** The provider's shape, as captured from a live game on 22 December 2026. */
const event = (name: string, state: string, period: number, clock: string, home = "29", away = "27", o: object = {}) => ({ id: "401910169", date: "2026-12-23T00:00Z", competitions: [{ competitors: [{ homeAway: "home", score: home }, { homeAway: "away", score: away }] }], status: { displayClock: clock, period, type: { name, state, completed: name === "STATUS_FINAL", shortDetail: "x", ...o } } });
const one = (...a: Parameters<typeof event>) => parseScoreboard({ events: [event(...a)] })[0];

test("every game status reads correctly", () => {
  const say = (...a: Parameters<typeof event>) => statusText(one(...a));
  assert.equal(say("STATUS_SCHEDULED", "pre", 0, "0.0", "0", "0"), null);
  assert.equal(say("STATUS_IN_PROGRESS", "in", 2, "9:59"), "Q2 9:59");
  assert.equal(say("STATUS_IN_PROGRESS", "in", 4, "32.1"), "Q4 32.1");
  assert.equal(say("STATUS_END_PERIOD", "in", 1, "0.0"), "End of Q1");
  assert.equal(say("STATUS_HALFTIME", "in", 2, "0.0"), "Halftime");
  assert.equal(say("STATUS_IN_PROGRESS", "in", 5, "4:10"), "OT 4:10");
  assert.equal(say("STATUS_IN_PROGRESS", "in", 6, "4:10"), "2OT 4:10");
  assert.equal(say("STATUS_FINAL", "post", 4, "0.0"), "Final");
  assert.equal(say("STATUS_FINAL", "post", 6, "0.0"), "Final/2OT");
});
test("a postponed game is never called final or given a score", () => {
  for (const n of ["STATUS_POSTPONED", "STATUS_CANCELED"]) { const g = one(n, "post", 0, "0.0", "0", "0"); assert.equal(g.state, "off"); assert.equal(g.homeScore, null); }
  assert.equal(one("STATUS_NEW", "post", 4, "0.0", "1", "2", { shortDetail: "Under review" }).state, "off");
  assert.equal(isLive(one("STATUS_DELAYED", "in", 2, "3:00")), false);
  assert.equal(statusText(one("STATUS_NEW", "in", 3, "3:00")), "Q3 3:00");
});
test("polling is quick during games, slow before them and stops after", () => {
  const live = one("STATUS_HALFTIME", "in", 2, "0.0"), done = one("STATUS_FINAL", "post", 4, "0.0"), pre = (min: number) => ({ ...one("STATUS_SCHEDULED", "pre", 0, "0.0"), tip: new Date(T + min * 60_000).toISOString() });
  assert.equal(nextPoll([live, done], T), LIVE_MS); assert.ok(LIVE_MS >= 5000 && LIVE_MS <= 10000);
  assert.equal(nextPoll([done], T), null); assert.equal(nextPoll([], T), null);
  assert.equal(nextPoll([pre(300)], T), 300_000); assert.equal(nextPoll([pre(6), done], T), 120_000);
  assert.equal(nextPoll([pre(2)], T), 15_000); assert.equal(nextPoll([pre(-10)], T), 15_000);
});
test("a crowd costs one upstream request, and failures pass on the last real scores marked stale", async () => {
  let now = T, calls = 0, up = true, score = 29, age = "3";
  const get = (async () => { calls++; if (!up) throw new Error("down"); return new Response(JSON.stringify({ events: [event("STATUS_IN_PROGRESS", "in", 2, "9:59", String(score))] }), { headers: { age } }); }) as typeof fetch;
  const read = createSource(get, () => now);
  const all = await Promise.all(Array.from({ length: 200 }, () => read("2026-12-22")));
  assert.equal(calls, 1); assert.equal(all[199].asOf, new Date(T - 3000).toISOString()); // the provider's time, not ours
  now += 3_000; await read("2026-12-22"); assert.equal(calls, 1);
  now += 2_000; score = 31; assert.equal((await read("2026-12-22")).games[0].homeScore, 31); assert.equal(calls, 2);
  now += 5_000; up = false; const s = await read("2026-12-22"); assert.equal(s.stale, true); assert.equal(s.games[0].homeScore, 31); assert.equal(s.asOf, new Date(T + 2000).toISOString());
  await read("2026-12-22"); assert.equal(calls, 3); // no hammering while it is down
  now += 11 * 60_000; await assert.rejects(read("2026-12-22"));
  now += 5_000; up = true; assert.equal((await read("2026-12-22")).stale, false);
  now += 5_000; age = "60"; score = 20; assert.equal((await read("2026-12-22")).games[0].homeScore, 31); // an older copy is ignored
});
test("the feed shares one copy, backs off, reconnects and rests when hidden", async () => {
  mock.timers.enable({ apis: ["setTimeout"] });
  let now = T, calls = 0, up = true, seen = true, n: number | null = 7000;
  const flush = async () => { for (let i = 0; i < 8; i++) await Promise.resolve(); }, pass = async (ms: number) => { now += ms; mock.timers.tick(ms); await flush(); };
  const feed = createFeed({ now: () => now, random: () => 0.5, visible: () => seen, get: async () => { calls++; if (!up) throw new Error("down"); return { asOf: new Date(now).toISOString(), stale: false, nextMs: n, games: [one("STATUS_IN_PROGRESS", "in", 2, "9:59", String(calls))] } as LiveDoc; } });
  const off = [feed.listen("d", () => {}), feed.listen("d", () => {})]; await flush();
  assert.equal(calls, 1); await pass(7000); assert.equal(calls, 2);
  up = false; await pass(7000); assert.equal(feed.read("d").failed, true); assert.equal(feed.read("d").games[401910169].homeScore, 2);
  await pass(3000); assert.equal(calls, 4); await pass(3000); assert.equal(calls, 4); await pass(3000); assert.equal(calls, 5);
  up = true; feed.wake(); await flush(); assert.equal(calls, 5); // asked a moment ago
  await pass(12000); assert.equal(feed.read("d").failed, false);
  seen = false; await pass(7000); await pass(60000); const idle = calls; await pass(60000); assert.equal(calls, idle);
  seen = true; feed.wake(); await flush(); assert.equal(calls, idle + 1);
  n = null; await pass(7000); const end = calls; await pass(600000); assert.equal(calls, end);
  off.forEach((f) => f()); assert.equal(feed.read("d").games[401910169].homeScore, end); // a page change keeps what was on screen
  mock.timers.reset();
});
