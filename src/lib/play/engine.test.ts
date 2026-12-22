import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { build, careerPool, meets, mysteryPool, PlayError, start, step, view } from "./engine.ts";
import { addDays, etDay, newSeed, parseRound, roundId } from "./rounds.ts";
import { MODES, type Action, type Bank, type Content, type Mode, type State } from "./types.ts";

const bank: Bank = JSON.parse(readFileSync(new URL("../../../data/bank.json", import.meta.url), "utf8"));
const P = new Map(bank.players.map((p) => [p.id, p]));
const days = Array.from({ length: 200 }, (_, i) => addDays("2026-12-22", i));
const play = (c: Content, moves: Action[], s: State = start()) => moves.reduce((x, m) => step(bank, c, x, m), s);

/** The perfect set of moves for a round. */
function solve(c: Content): Action[] {
  if (c.mode === "trivia" || c.mode === "survival") return c.questions.map((q) => q.answer);
  if (c.mode === "mystery") return [c.player];
  if (c.mode === "career") return c.players;
  if (c.mode === "five") return c.five.players.map((p) => p.id);
  if (c.mode === "duel") return c.pairs.map((p) => (p.b[1] > p.a[1] ? 0 : 1));
  const used = new Set<number>();
  return Array.from({ length: 9 }, (_, i) => i).map((cell) => { const p = bank.players.find((x) => !used.has(x.id) && meets(x, c.rows[Math.floor(cell / 3)]) && meets(x, c.cols[cell % 3]))!; used.add(p.id); return { cell, id: p.id }; });
}

test("200 days of every daily can be built, solved for 100 points, and never leak the answer", () => {
  for (const mode of MODES) for (const d of days) {
    const c = build(bank, mode, "salt", d);
    assert.deepEqual(c, build(bank, mode, "salt", d), "same day, same round");
    const first = view(bank, c, start());
    assert.equal(first.done, false);
    const shown = JSON.stringify(first);
    if (c.mode === "mystery") assert.ok(!shown.includes(P.get(c.player)!.n) && first.mystery!.clues.length === 1);
    if (c.mode === "career") for (const id of c.players) assert.ok(!shown.includes(`"${P.get(id)!.n}"`));
    if (c.mode === "five") for (const x of c.five.players) assert.ok(!shown.includes(P.get(x.id)!.n));
    if (c.mode === "duel") assert.equal(first.duel!.pair!.b.value, null);
    if (c.mode === "trivia") { assert.ok(!("answer" in first.trivia!.question!)); assert.equal(first.trivia!.past.length, 0); assert.equal(c.questions.length, 10); assert.equal(new Set(c.questions.map((q) => q.id)).size, 10); }
    if (c.mode === "grid") for (const r of c.rows) for (const k of c.cols) assert.ok(bank.players.filter((p) => meets(p, r) && meets(p, k)).length >= 8);
    const end = view(bank, c, play(c, solve(c)));
    assert.equal(end.score, 100, `${mode} ${d}`); assert.equal(end.done, true);
  }
});

test("dailies do not repeat for months", () => {
  const seen = (mode: Mode, n: number, ids: (c: Content) => (string | number)[]) => { const all = days.slice(0, n).flatMap((d) => ids(build(bank, mode, "salt", d))); assert.equal(new Set(all).size, all.length, mode); };
  seen("mystery", 150, (c) => (c.mode === "mystery" ? [c.player] : []));
  seen("five", 150, (c) => (c.mode === "five" ? [c.five.id] : []));
  seen("trivia", 45, (c) => (c.mode === "trivia" ? c.questions.map((q) => q.id) : []));
  assert.notDeepEqual(build(bank, "mystery", "salt", days[0]), build(bank, "mystery", "other", days[0]), "the secret changes the deck");
  assert.ok(mysteryPool(bank).length > 200 && careerPool(bank).length > 150);
});

test("scores fall with mistakes and rounds end when they should", () => {
  const t = build(bank, "trivia", "salt", days[0]); if (t.mode !== "trivia") throw 0;
  const wrong = t.questions.map((q) => (q.answer + 1) % 4);
  assert.equal(view(bank, t, play(t, wrong)).score, 0);
  assert.equal(view(bank, t, play(t, [t.questions[0].answer, ...wrong.slice(1)])).score, 10);
  const m = build(bank, "mystery", "salt", days[0]); if (m.mode !== "mystery") throw 0;
  const others = mysteryPool(bank).filter((p) => p.id !== m.player).slice(0, 6).map((p) => p.id);
  const two = view(bank, m, play(m, others.slice(0, 2)));
  assert.equal(two.mystery!.clues.length, 3);
  assert.equal(view(bank, m, play(m, [...others.slice(0, 2), m.player])).score, 70);
  const lost = view(bank, m, play(m, others)); assert.equal(lost.done, true); assert.equal(lost.score, 0); assert.equal(lost.mystery!.answer!.id, m.player);
  const f = build(bank, "five", "salt", days[0]); if (f.mode !== "five") throw 0;
  const no = bank.players.filter((p) => !f.five.players.some((x) => x.id === p.id)).slice(0, 5).map((p) => p.id);
  assert.equal(view(bank, f, play(f, [f.five.players[0].id, ...no])).score, 20);
  const c = build(bank, "career", "salt", days[0]); if (c.mode !== "career") throw 0;
  assert.equal(view(bank, c, play(c, [0, c.players[0]])).score, 13, "a skipped try still costs points");
  assert.equal(view(bank, c, play(c, [0, 0, 0])).career!.index, 1);
  const d = build(bank, "duel", "salt", days[0]); if (d.mode !== "duel") throw 0;
  const good = solve(d) as number[]; const miss = view(bank, d, play(d, [good[0], good[1], 1 - good[2]]));
  assert.equal(miss.done, true); assert.equal(miss.score, 10);
});

test("illegal moves are refused", () => {
  const no = (c: Content, moves: Action[]) => assert.throws(() => play(c, moves), PlayError);
  const t = build(bank, "trivia", "salt", days[1]), m = build(bank, "mystery", "salt", days[1]), g = build(bank, "grid", "salt", days[1]);
  no(t, [4]); no(t, [-1]); no(t, [1.5]); no(t, [...Array(11).fill(0)]); no(t, [{ cell: 0, id: 1 }]);
  no(m, [999999999]); const id = mysteryPool(bank).find((p) => m.mode === "mystery" && p.id !== m.player)!.id; no(m, [id, id]);
  no(g, [3]); no(g, [{ cell: 9, id }]);
  const s = solve(g) as { cell: number; id: number }[];
  no(g, [s[0], s[0]]); no(g, [s[0], { cell: 1, id: s[0].id }]);
  no(t, [...solve(t), 0]);
});

test("filters and round names", () => {
  for (const o of [{ cat: "Draft" }, { level: "hard" as const }, { team: 13 }, { cat: "Draft", level: "easy" as const }]) {
    const id = roundId("abcdefg", o), r = parseRound(id)!; assert.deepEqual(r.options, o);
    const c = build(bank, "trivia", r.seed, null, r.options); if (c.mode !== "trivia") throw 0;
    assert.ok(c.questions.every((q) => (!o.cat || q.cat === o.cat) && (!o.level || q.level === o.level) && (!("team" in o) || q.teams.includes(o.team!))));
  }
  for (let t = 1; t <= 30; t++) for (const m of ["trivia", "mystery", "grid"] as Mode[]) assert.ok(build(bank, m, "teamtest", null, { team: t }), `${m} ${t}`);
  for (const bad of ["", "2026-13-40", "2026-02-30", "r-ab", "r-abcdef.c-nope", "r-abcdef.t-31", "../x", "r-abcdef.t-0"]) assert.equal(parseRound(bad), null, bad);
  assert.ok(parseRound(roundId(newSeed()))); assert.equal(etDay(new Date("2026-12-23T04:30:00Z")), "2026-12-22");
});

test("the bank is sound", () => {
  assert.ok(bank.trivia.length > 1500);
  for (const q of bank.trivia) { assert.equal(new Set(q.options).size, 4, q.q); assert.ok(q.answer >= 0 && q.answer < 4 && q.q.endsWith("?")); }
  for (const f of bank.fives) for (const x of f.players) assert.ok(P.has(x.id));
});
