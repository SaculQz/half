import { isCustom, SETS, yearOf } from "./rounds.ts";
import { rng, type Rng } from "../sim/random.ts";
import type { Action, Axis, Bank, BankPlayer, Content, DuelPair, DuelView, Hint, Level, Mode, Name, Options, Question, State, View } from "./types.ts";

export class PlayError extends Error {}
const fail = (m: string): never => { throw new PlayError(m); };

export function hash(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}
const shuffle = <T,>(x: T[], r: Rng): T[] => { const a = [...x]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(r.uniform() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };

/** Days since the first daily, so daily rounds walk through a shuffled deck without repeats until it runs out. */
const dayNumber = (day: string) => Math.round((Date.parse(`${day}T00:00:00Z`) - Date.UTC(2026, 11, 22)) / 864e5);
/** n items for this round: consecutive cards from a deck for dailies, random ones otherwise. */
function deal<T>(deck: T[], n: number, key: string, day: string | null): T[] {
  if (!deck.length) return [];
  if (day === null) return shuffle(deck, rng(hash(key))).slice(0, n);
  const at = dayNumber(day) * n, out: T[] = [];
  for (let i = 0; i < n; i++) { const c = Math.floor((at + i) / deck.length); out.push(shuffle(deck, rng(hash(`${key}|deck${c}`)))[(at + i) % deck.length]); }
  return out;
}

const index = new WeakMap<Bank, Map<number, BankPlayer>>();
const people = (b: Bank) => { if (!index.has(b)) index.set(b, new Map(b.players.map((p) => [p.id, p]))); return index.get(b)!; };
const who = (b: Bank, id: number): BankPlayer => people(b).get(id) ?? fail("That player is not in the records.");
const name = (b: Bank, id: number): Name => ({ id, name: who(b, id).n });

export const meets = (p: BankPlayer, x: Axis) => ("team" in x ? p.teams.includes(x.team) : p.has.includes(x.key));
const RANK: Record<Level, number> = { easy: 0, medium: 1, hard: 2 };
const QUOTA: [string, number][] = [["Season leaders", 2], ["Champions", 2], ["Draft", 2], ["Careers", 2], ["Big games", 1], ["Teams", 1]];
export const mysteryPool = (b: Bank) => b.players.filter((p) => p.whole && p.best && p.pos && p.in && p.fame >= 50 && (p.gp >= 400 || (p.b === b.through && p.gp >= 180)));
export const careerPool = (b: Bank) => b.players.filter((p) => p.whole && p.fame >= 46 && p.gp >= 350 && p.path.length >= 3 && p.path.length <= 11);
const lev = (p: BankPlayer): Level => (p.fame >= 66 ? "easy" : p.fame >= 55 ? "medium" : "hard");

function makeGrid(b: Bank, r: Rng, team?: number): Content {
  const teams = Object.keys(b.teams).map(Number);
  const count = (x: Axis, y: Axis) => { let n = 0, known = 0; for (const p of b.players) if (meets(p, x) && meets(p, y)) { n++; if (p.fame >= 45) known++; } return n >= 8 && known >= 4; };
  for (let k = 0; k < 5000; k++) {
    const t = shuffle(teams, r).filter((x) => x !== team), c = shuffle(b.criteria, r);
    const rows: Axis[] = [{ team: team ?? t[5] }, { team: t[0] }, { team: t[1] }];
    const cols: Axis[] = r.uniform() < 0.6 ? [{ team: t[2] }, c[0], c[1]] : [c[0], c[1], c[2]];
    const keys = cols.flatMap((x) => ("key" in x ? [x.key] : []));
    if ((keys.includes("ppg20") && keys.includes("ppg25")) || (keys.includes("no1") && keys.includes("top10")) || (keys.includes("r2") && (keys.includes("no1") || keys.includes("top10")))) continue;
    if (rows.every((x) => cols.every((y) => count(x, y)))) return { mode: "grid", rows: shuffle(rows, r), cols };
  }
  return fail("No fair grid could be made.");
}

const DUELS = 20;
function makeDuels(b: Bank, r: Rng): Content {
  const pairs: DuelPair[] = [];
  let guard = 0;
  while (pairs.length < DUELS && guard++ < 20000) {
    const s = b.duels[Math.floor(r.uniform() * b.duels.length)];
    if (pairs.length && pairs[pairs.length - 1].label === s.label) continue;
    const x = s.rows[Math.floor(r.uniform() * s.rows.length)], y = s.rows[Math.floor(r.uniform() * s.rows.length)];
    const hi = Math.max(x[1], y[1]), lo = Math.min(x[1], y[1]), gap = (hi - lo) / hi;
    // Gaps start wide and close in. Never closer than anyone could fairly be asked.
    const step = pairs.length / DUELS, min = 0.32 - 0.26 * step, max = 0.75 - 0.5 * step;
    if (x[0] === y[0] || gap < min || gap > max || pairs.some((p) => [p.a[0], p.b[0]].includes(x[0]) || [p.a[0], p.b[0]].includes(y[0]))) continue;
    pairs.push({ label: s.label, scope: s.scope, dec: s.dec, a: x, b: y });
  }
  return pairs.length === DUELS ? { mode: "duel", pairs } : fail("Not enough pairs.");
}

const byTeam = (o: Options) => (q: { teams: number[] }) => !o.team || q.teams.includes(o.team);

/**
 * Builds a round. For a daily, `key` is the secret deck name and `day` picks the cards; otherwise `key` is the
 * round's own seed. The same inputs always give the same round for everybody.
 */
export function build(b: Bank, mode: Mode, key: string, day: string | null, o: Options = {}): Content {
  const k = `${mode}|${key}`;
  const r = rng(hash(`${k}|${day ?? ""}`));
  if (mode === "trivia" || mode === "survival") {
    const set = SETS.find((x) => x.key === o.set), inSet = (q: Question) => { if (!set) return true; if (set.cat) return q.cat === set.cat; const y = yearOf(q.q); return y !== null && y >= set.from! && y <= set.to!; };
    const fits = (q: Question) => inSet(q) && (!o.cat || q.cat === o.cat) && (!o.level || q.level === o.level) && byTeam(o)(q);
    if (mode === "survival") return { mode, questions: deal(b.trivia.filter(fits), 60, k, null).sort((x, y) => RANK[x.level] - RANK[y.level]) };
    const custom = isCustom(o);
    const qs = custom ? deal(b.trivia.filter(fits), 10, k, day) : QUOTA.flatMap(([cat, n]) => deal(b.trivia.filter((q) => q.cat === cat), n, `${k}|${cat}`, day));
    if (qs.length < 10) fail("There are not enough questions for that combination. Try a wider choice.");
    return { mode, questions: qs.sort((x, y) => RANK[x.level] - RANK[y.level]) };
  }
  if (mode === "mystery") { const p = deal(mysteryPool(b).filter((p) => byTeam(o)(p) && (!o.level || lev(p) === o.level)), 1, k, day)[0] ?? fail("Nobody fits that choice. Try another."); return { mode, player: p.id }; }
  if (mode === "career") { const p = deal(careerPool(b).filter((p) => byTeam(o)(p) && (!o.level || lev(p) === o.level)), 5, k, day); if (p.length < 5) fail("Not enough careers fit that choice. Try another."); return { mode, players: p.sort((x, y) => y.fame - x.fame).map((x) => x.id) }; }
  if (mode === "five") return { mode, five: deal(b.fives.filter((f) => (!o.team || f.team === o.team) && (!o.level || f.level === o.level)), 1, k, day)[0] ?? fail("No lineup fits that choice. Try another.") };
  if (mode === "grid") return makeGrid(b, r, o.team);
  return makeDuels(b, r);
}

// ---------------------------------------------------------------- playing

const LIMIT = { mystery: 6, grid: 9, career: 3, five: 5 };
const MYSTERY = [100, 85, 70, 55, 40, 25], CAREER = [20, 13, 7];
const num = (a: Action) => (typeof a === "number" && Number.isInteger(a) ? a : fail("That move does not fit this game."));
const feet = (i: number) => `${Math.floor(i / 12)}'${i % 12}"`;
export const season = (y: number) => `${y - 1}–${String(y).slice(2)}`;
const position = (p: string) => p.split("-").map((x) => ({ G: "Guard", F: "Forward", C: "Center" })[x] ?? x).join(" and ").replace(/ and (\w)/, (_, c: string) => ` and ${c.toLowerCase()}`);

export const start = (): State => ({ moves: [] });

/** Applies one move after checking it is legal, and returns the new state. */
export function step(b: Bank, c: Content, s: State, a: Action): State {
  const v = view(b, c, s);
  if (v.done) fail("This round is already finished.");
  if (c.mode === "trivia" || c.mode === "survival") { const n = num(a); if (n < 0 || n > 3) fail("Pick one of the four answers."); }
  else if (c.mode === "duel") { const n = num(a); if (n !== 0 && n !== 1) fail("Pick one of the two."); }
  else if (c.mode === "grid") {
    if (typeof a !== "object" || !Number.isInteger(a.cell) || a.cell < 0 || a.cell > 8) return fail("Pick a square first.");
    who(b, a.id);
    if (v.grid!.cells[a.cell]) fail("That square is already filled.");
    if (v.grid!.cells.some((x) => x?.id === a.id)) fail("You have already used him. Each player counts once.");
    if (s.moves.some((m) => typeof m === "object" && m.cell === a.cell && m.id === a.id)) fail("You already tried him there.");
  } else {
    const id = num(a);
    if (!(c.mode === "career" && id === 0)) who(b, id);
    const tried = c.mode === "mystery" ? v.mystery!.guesses : c.mode === "career" ? v.career!.tries : [...v.five!.wrong, ...v.five!.spots.flatMap((x) => (x.found && x.player ? [x.player] : []))];
    if (id !== 0 && tried.some((x) => x.id === id)) fail("You already guessed him.");
  }
  return { moves: [...s.moves, typeof a === "number" ? a : { cell: a.cell, id: a.id }] };
}

const compare = (x: number, y: number, near: number, value: string): Hint => ({ value, match: x === y ? "yes" : Math.abs(x - y) <= near ? "near" : "no", ...(x === y ? {} : { dir: y > x ? "up" as const : "down" as const }) });

/** Everything the player is allowed to see right now. */
export function view(b: Bank, c: Content, s: State): View {
  const m = s.moves;
  if (c.mode === "trivia" || c.mode === "survival") {
    const past = m.map((x, i) => ({ q: c.questions[i].q, options: c.questions[i].options, picked: x as number, answer: c.questions[i].answer, note: c.questions[i].note }));
    const right = past.filter((p) => p.picked === p.answer).length, total = c.questions.length;
    const done = m.length >= total || (c.mode === "survival" && right < m.length);
    const q = done ? null : c.questions[m.length];
    return { mode: c.mode, done, score: c.mode === "survival" ? right : right * 10, max: c.mode === "survival" ? total : 100, summary: c.mode === "survival" ? `${right} in a row` : `${right} of ${total} correct`, marks: past.map((p) => (p.picked === p.answer ? "hit" : "miss")),
      trivia: { index: m.length, total, question: q && { q: q.q, options: q.options, cat: q.cat, level: q.level }, past } };
  }
  if (c.mode === "mystery") {
    const p = who(b, c.player), won = m.includes(p.id), done = won || m.length >= LIMIT.mystery;
    const last = p.b === b.through ? "still active" : `last played in ${season(p.b)}`;
    const clues: View["mystery"] extends infer T ? NonNullable<T> extends { clues: infer C } ? C : never : never = [
      { label: "Position and height", value: `${position(p.pos)}, ${feet(p.in!)}` },
      { label: "Career", value: `Debuted in ${season(p.a)}, ${last}, ${p.gp.toLocaleString("en-US")} games` },
      { label: "Career averages", value: `${p.avg[0]} points, ${p.avg[1]} rebounds, ${p.avg[2]} assists` },
      { label: "How he arrived", value: p.pick ? `No. ${p.pick[1]} pick in the ${p.pick[0]} draft${p.school ? `, from ${p.school}` : ""}` : `Undrafted${p.school ? `, from ${p.school}` : ""}` },
      { label: "Teams", value: "", teams: p.teams },
      { label: "Best scoring season", value: `${p.best![1]} points a game in ${season(p.best![0])}. ${p.rings ? `${p.rings} championship${p.rings > 1 ? "s" : ""}.` : "No championships."} Initials ${p.n.split(" ").slice(0, 2).map((x) => x[0]).join("")}` },
    ];
    const guesses = m.map((id) => { const g = who(b, id as number); return { id: g.id, name: g.n, right: g.id === p.id, shared: g.teams.filter((t) => p.teams.includes(t)),
      pos: { value: g.pos || "?", match: g.pos === p.pos ? "yes" : g.pos.split("-").some((x) => p.pos.split("-").includes(x)) ? "near" : "no" } as Hint,
      height: g.in ? compare(g.in, p.in!, 2, feet(g.in)) : { value: "?", match: "no" } as Hint, debut: compare(g.a, p.a, 2, season(g.a)) }; });
    return { mode: c.mode, done, score: won ? MYSTERY[m.length - 1] : 0, max: 100, summary: won ? `Solved in ${m.length} of 6` : done ? "Not solved" : "", marks: m.map((x) => (x === p.id ? "hit" : "miss")),
      mystery: { clues: done ? clues : clues.slice(0, m.length + 1), guesses, left: LIMIT.mystery - m.length, answer: done ? { id: p.id, name: p.n } : null } };
  }
  if (c.mode === "grid") {
    const cells: (Name | null)[] = Array(9).fill(null), misses: { cell: number; name: string }[] = [], marks: View["marks"] = [];
    for (const x of m) { if (typeof x === "number") continue; const p = who(b, x.id), ok = meets(p, c.rows[Math.floor(x.cell / 3)]) && meets(p, c.cols[x.cell % 3]); marks.push(ok ? "hit" : "miss"); if (ok) cells[x.cell] = { id: p.id, name: p.n }; else misses.push({ cell: x.cell, name: p.n }); }
    const n = cells.filter(Boolean).length, done = m.length >= LIMIT.grid || n === 9;
    const answers = done ? Array.from({ length: 9 }, (_, i) => { const a = b.players.filter((p) => meets(p, c.rows[Math.floor(i / 3)]) && meets(p, c.cols[i % 3])); return { count: a.length, names: a.slice(0, 5).map((p) => p.n) }; }) : null;
    return { mode: c.mode, done, score: Math.round((100 * n) / 9), max: 100, summary: `${n} of 9 squares`, marks: done ? cells.map((x) => (x ? "hit" : "miss")) : marks, grid: { rows: c.rows, cols: c.cols, cells, misses, left: LIMIT.grid - m.length, answers } };
  }
  if (c.mode === "duel") {
    const show = (p: DuelPair, open: boolean): DuelView => ({ label: p.label, scope: p.scope, dec: p.dec, a: { ...name(b, p.a[0]), value: p.a[1], year: p.a[2] }, b: { ...name(b, p.b[0]), value: open ? p.b[1] : null, year: p.b[2] } });
    const past = m.map((x, i) => { const p = c.pairs[i]; return { ...show(p, true), picked: x as 0 | 1, right: (x === 0) === (p.b[1] > p.a[1]) }; });
    const streak = past.filter((p) => p.right).length, done = streak < m.length || m.length >= c.pairs.length;
    return { mode: c.mode, done, score: streak * 5, max: 100, summary: `Streak of ${streak}`, marks: past.map((p) => (p.right ? "hit" : "miss")), duel: { index: m.length, streak, total: c.pairs.length, pair: done ? null : show(c.pairs[m.length], false), past } };
  }
  if (c.mode === "career") {
    const past: NonNullable<View["career"]>["past"] = [];
    let i = 0, tries: Name[] = [], score = 0, used = 0;
    for (const x of m) {
      const p = who(b, c.players[i]);
      used++;
      if (x === p.id) score += CAREER[used - 1];
      if (x === p.id || used >= LIMIT.career) { past.push({ id: p.id, name: p.n, tries: used, right: x === p.id, path: p.path }); i++; tries = []; used = 0; } else if (x !== 0) tries.push(name(b, x as number));
    }
    const done = i >= c.players.length, p = done ? null : who(b, c.players[i]);
    const hints = p ? [{ label: "Career averages", value: `${p.avg[0]} points, ${p.avg[1]} rebounds, ${p.avg[2]} assists` }, { label: "Position and draft", value: `${position(p.pos)}, ${p.in ? feet(p.in) : ""}. ${p.pick ? `No. ${p.pick[1]} pick in ${p.pick[0]}` : "Undrafted"}. Initials ${p.n.split(" ").slice(0, 2).map((x) => x[0]).join("")}` }].slice(0, used) : [];
    return { mode: c.mode, done, score, max: 100, summary: `${past.filter((x) => x.right).length} of ${c.players.length} careers`, marks: past.map((x) => (!x.right ? "miss" : x.tries === 1 ? "hit" : "part")), career: { index: i, total: c.players.length, path: p?.path ?? null, hints, tries, past } };
  }
  const ids = c.five.players.map((p) => p.id), found = new Set(m.filter((x) => ids.includes(x as number)) as number[]);
  const wrong = (m as number[]).filter((x) => !ids.includes(x)), done = found.size === 5 || wrong.length >= LIMIT.five;
  return { mode: c.mode, done, score: found.size * 20, max: 100, summary: `${found.size} of 5 starters`, marks: c.five.players.map((p) => (found.has(p.id) ? "hit" : "miss")),
    five: { title: c.five.title, detail: c.five.detail, team: c.five.team, teamName: c.five.teamName, y: c.five.y, wrong: wrong.map((x) => name(b, x)), strikes: LIMIT.five - wrong.length,
      spots: c.five.players.map((p) => ({ pos: p.pos, ppg: p.ppg, found: found.has(p.id), player: found.has(p.id) || done ? name(b, p.id) : null })) } };
}
