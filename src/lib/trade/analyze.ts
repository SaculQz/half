import { shareMinutes } from "../sim/lineup.ts";
import { mainPosition, money } from "./share.ts";
import type { Factor, RosterLine, TeamReport, Totals, Trade, TradeCheck, TradeDoc, TradePlayer } from "./types.ts";

export const WEIGHTS = { now: 0.5, later: 0.3, contract: 0.2 } as const;
/** A contract swing this large counts as one step, the same size as a typical real trade's effect on the floor. */
export const CONTRACT_STEP = 15_000_000;
const LATER = 2;
/** One point per game is worth about this many wins per game: the height of a normal curve with a 13-point spread. */
const WIN_PER_POINT = 1 / (13 * Math.sqrt(2 * Math.PI));

const GRADES: [number, string][] = [[1.75, "A+"], [1.35, "A"], [1, "A−"], [0.7, "B+"], [0.4, "B"], [0.15, "B−"], [-0.15, "C+"], [-0.4, "C"], [-0.7, "C−"], [-1, "D+"], [-1.35, "D"], [-1.75, "D−"]];
export const gradeOf = (score: number) => GRADES.find(([s]) => score >= s)?.[1] ?? "F";

const level = (p: TradePlayer, d: TradeDoc) => (p.s ? p.s.off + p.s.def : d.replacement);
const curve = (age: number, c: TradeCheck) => c.aging[String(Math.min(39, Math.max(19, Math.round(age))))];
/** Impact some seasons from now, moved by the average change real players saw at each age. */
export const aged = (x: number, age: number | null, years: number, c: TradeCheck) => { for (let k = 0; k < years; k++) x += curve((age ?? 27) + k, c); return x; };

/** What his play is worth at league prices, less what he is paid. Null without a reliable salary. */
export function surplus(p: TradePlayer, d: TradeDoc): number | null {
  if (p.pay === null || !d.rules) return null;
  return value(p, d)! - p.pay;
}
export const value = (p: TradePlayer, d: TradeDoc) => (d.rules ? d.rules.minSalary + (p.s ? Math.max(0, level(p, d) - d.replacement) * (p.s.mpg / 48) * d.price : 0) : null);

const minutesOf = (roster: TradePlayer[]) => shareMinutes(roster.map((p) => ({ id: p.id, mpg: p.s?.mpg ?? 0 })), new Set(roster.map((p) => p.id)));

/** Five starters by projected minutes, with at least one guard, one forward and one center when the roster has them. */
export function starters(roster: TradePlayer[], min: Map<number, number>): number[] {
  const order = roster.filter((p) => (min.get(p.id) ?? 0) > 0).sort((a, b) => min.get(b.id)! - min.get(a.id)!), five = order.slice(0, 5);
  for (const want of ["C", "G", "F"] as const) {
    if (five.some((p) => mainPosition(p.pos, p.inches) === want)) continue;
    const next = order.slice(5).find((p) => mainPosition(p.pos, p.inches) === want && min.get(p.id)! >= 12);
    const count = (pos: string) => five.filter((p) => mainPosition(p.pos, p.inches) === pos).length;
    const drop = [...five].reverse().find((p) => count(mainPosition(p.pos, p.inches)) > 1);
    if (next && drop) five[five.indexOf(drop)] = next;
  }
  const at = { G: 0, F: 1, C: 2 };
  return five.sort((a, b) => at[mainPosition(a.pos, a.inches)] - at[mainPosition(b.pos, b.inches)] || (a.inches ?? 0) - (b.inches ?? 0)).map((p) => p.id);
}

export function totals(roster: TradePlayer[], d: TradeDoc): Totals {
  const min = minutesOf(roster);
  const t: Totals = { off: 0, def: 0, tpm: 0, tpPct: null, ast: 0, tov: 0, reb: 0, orb: 0, age: 0, depth: 0, G: 0, F: 0, C: 0 };
  let tpa = 0, all = 0, rated = 0;
  const bench = new Set([...min].sort((a, b) => b[1] - a[1]).slice(5, 10).map(([id]) => id));
  for (const p of roster) {
    const m = min.get(p.id) ?? 0;
    if (!m) continue;
    all += m;
    t.off += (m / 48) * (p.s ? p.s.off : d.replacement / 2);
    t.def += (m / 48) * (p.s ? p.s.def : d.replacement / 2);
    t[mainPosition(p.pos, p.inches)] += m;
    t.age += m * (p.age ?? 27);
    if (bench.has(p.id)) t.depth += (m / 48) * (level(p, d) - d.replacement);
    if (p.s) { const k = m / p.s.mpg; rated += m; t.tpm += k * p.s.tpm; tpa += k * p.s.tpa; t.ast += k * p.s.apg; t.tov += k * p.s.tov; t.reb += k * p.s.rpg; t.orb += k * p.s.orb; }
  }
  t.age /= Math.max(1, all);
  t.tpPct = tpa ? (100 * t.tpm) / tpa : null;
  const fill = rated ? all / rated : 1;                         // minutes of men without numbers are filled at the team's own rate
  for (const k of ["tpm", "ast", "tov", "reb", "orb"] as const) t[k] *= fill;
  return t;
}

const clamp = (x: number, a: number, b: number) => Math.min(b, Math.max(a, x));
const s1 = (x: number, d = 1) => `${Number(x.toFixed(d)) > 0 ? "+" : Number(x.toFixed(d)) < 0 ? "−" : ""}${Math.abs(x).toFixed(d)}`;
const last = (p: TradePlayer) => { const w = p.name.replace(/ (Jr\.|Sr\.|II|III|IV)$/, "").split(" "); return w.slice(1).join(" ") || w[0]; };
const list = (ps: TradePlayer[]) => (ps.length < 3 ? ps.map((p) => p.name).join(" and ") : `${ps.slice(0, -1).map((p) => p.name).join(", ")} and ${ps[ps.length - 1].name}`);

function factors(a: Totals, b: Totals): Factor[] {
  const row = (key: string, label: string, x: number, y: number, step: number, unit: string, digits: number, text: string, flip = false): Factor =>
    ({ key, label, before: `${x.toFixed(digits)}${unit}`, after: `${y.toFixed(digits)}${unit}`, size: Math.round(clamp(((flip ? x - y : y - x) / step) * 100, -100, 100)), text });
  const ideal = (t: Totals) => Math.abs(t.G - 96) + Math.abs(t.F - 96) + Math.abs(t.C - 48);
  const thin = (["G", "F", "C"] as const).map((k) => [k, b[k] / (k === "C" ? 48 : 96)] as const).sort((p, q) => p[1] - q[1])[0];
  const word = { G: "guard", F: "forward", C: "center" };
  return [
    { ...row("off", "Offense", a.off, b.off, 3, "", 1, `${s1(b.off - a.off)} points per 100 possessions on offense`), before: s1(a.off), after: s1(b.off) },
    { ...row("def", "Defense", a.def, b.def, 3, "", 1, `${s1(b.def - a.def)} points per 100 possessions on defense`), before: s1(a.def), after: s1(b.def) },
    row("space", "Floor spacing", a.tpm, b.tpm, 3, " threes", 1, `${s1(b.tpm - a.tpm)} made threes a game${a.tpPct !== null && b.tpPct !== null ? `, at ${b.tpPct.toFixed(1)}% instead of ${a.tpPct.toFixed(1)}%` : ""}`),
    row("play", "Playmaking", a.ast, b.ast, 5, " assists", 1, `${s1(b.ast - a.ast)} assists and ${s1(b.tov - a.tov)} turnovers a game`),
    row("reb", "Rebounding", a.reb, b.reb, 5, " rebounds", 1, `${s1(b.reb - a.reb)} rebounds a game, ${s1(b.orb - a.orb)} of them on offense`),
    { ...row("balance", "Positional balance", ideal(a), ideal(b), 60, "", 0, thin[1] < 0.6 ? `Short at ${word[thin[0]]}: about ${b[thin[0]].toFixed(0)} minutes a game are covered` : "Guards, forwards and centers are all covered", true), before: `${a.G.toFixed(0)}/${a.F.toFixed(0)}/${a.C.toFixed(0)}`, after: `${b.G.toFixed(0)}/${b.F.toFixed(0)}/${b.C.toFixed(0)}` },
    row("depth", "Depth", a.depth, b.depth, 1.5, "", 1, `The sixth to tenth men are worth ${b.depth.toFixed(1)} points a game over a minimum signing, against ${a.depth.toFixed(1)} before`),
    row("age", "Age", a.age, b.age, 3, " years", 1, `The rotation is ${Math.abs(b.age - a.age) < 0.1 ? "the same age" : `${Math.abs(b.age - a.age).toFixed(1)} years ${b.age < a.age ? "younger" : "older"}`}, weighted by minutes`, true),
  ];
}

export function report(team: number, trade: Trade, d: TradeDoc, name: string, gamesLeft: number): TeamReport {
  const by = new Map(d.players.map((p) => [p.id, p]));
  const before = d.players.filter((p) => p.team === team);
  const ins = trade.moves.filter((m) => m.to === team).map((m) => by.get(m.id)!), outs = trade.moves.map((m) => by.get(m.id)!).filter((p) => p.team === team);
  const gone = new Set(outs.map((p) => p.id)), after = [...before.filter((p) => !gone.has(p.id)), ...ins], moved = new Set([...outs, ...ins].map((p) => p.id));
  const mb = minutesOf(before), ma = minutesOf(after), c = d.check;

  const sum = (r: TradePlayer[], m: Map<number, number>, f: (p: TradePlayer) => number) => r.reduce((s, p) => s + ((m.get(p.id) ?? 0) / 48) * f(p), 0);
  const raw = sum(after, ma, (p) => level(p, d)) - sum(before, mb, (p) => level(p, d));
  // Two seasons on. A traded player whose deal has run out by then counts half: he may or may not stay.
  const then = (p: TradePlayer) => { const x = p.s ? aged(level(p, d), p.age, LATER, c) : d.replacement; return moved.has(p.id) && (p.years ?? 1) <= LATER ? (x + d.replacement) / 2 : x; };
  const rawLater = sum(after, ma, then) - sum(before, mb, then);
  const worth = [...outs, ...ins].map((p) => surplus(p, d)), known = worth.every((x) => x !== null) && moved.size > 0;
  const swing = known ? ins.reduce((s, p) => s + surplus(p, d)!, 0) - outs.reduce((s, p) => s + surplus(p, d)!, 0) : null;

  const points = raw * c.slope, later = rawLater * c.slope, spread = Math.abs(raw) * c.slopeError * 1.28;
  const z = { now: clamp(raw / c.spreadNow, -3, 3), later: clamp(rawLater / c.spreadLater, -3, 3), contract: swing === null ? 0 : clamp(swing / CONTRACT_STEP, -3, 3) };
  const total = WEIGHTS.now + WEIGHTS.later + (swing === null ? 0 : WEIGHTS.contract);
  const score = moved.size ? (WEIGHTS.now * z.now + WEIGHTS.later * z.later + (swing === null ? 0 : WEIGHTS.contract * z.contract)) / total : 0;
  const wins = points * gamesLeft * WIN_PER_POINT;

  const a = totals(before, d), b = totals(after, d), fs = factors(a, b);
  const sb = starters(before, mb), sa = starters(after, ma);
  const lines = (r: TradePlayer[], m: Map<number, number>, five: number[]): RosterLine[] => r.map((p) => ({ id: p.id, min: Math.round((m.get(p.id) ?? 0) * 10) / 10, starter: five.includes(p.id), isNew: r === after && moved.has(p.id) })).sort((x, y) => y.min - x.min);

  // ---- words, written from the numbers above
  const summary: string[] = [];
  if (moved.size) {
    const best = [...fs].filter((x) => x.key !== "age" && x.key !== "balance").sort((x, y) => Math.abs(y.size) - Math.abs(x.size));
    const up = best.find((x) => x.size >= 12), down = best.find((x) => x.size <= -12);
    const size = Math.abs(points) < 0.15 ? "about as good as they are now" : `${Math.abs(points) < 0.6 ? "slightly" : Math.abs(points) < 1.5 ? "clearly" : "much"} ${points > 0 ? "better" : "worse"} this season`;
    summary.push(`The ${name} get ${list(ins) || "nobody"}${outs.length ? ` for ${list(outs)}` : ""}. On the numbers, that leaves them ${size}${Math.abs(points) < 0.15 ? "." : `: ${s1(points)} points a game, or about ${Math.abs(wins).toFixed(1)} ${wins > 0 ? "more" : "fewer"} wins over the ${gamesLeft} games left.`}`);
    if (up || down) summary.push([up && `The biggest gain is in ${up.label.toLowerCase()} (${up.text[0].toLowerCase()}${up.text.slice(1)}).`, down && `The biggest cost is in ${down.label.toLowerCase()} (${down.text[0].toLowerCase()}${down.text.slice(1)}).`].filter(Boolean).join(" "));
    const balance = fs.find((x) => x.key === "balance")!;
    if (balance.text.startsWith("Short")) summary.push(`${balance.text.replace(/^Short at/, "They would be thin at").replace(":", ", with")}`.replace(/are covered$/, "covered.").replace("with about", "with only about"));
    const gap = later - points;
    summary.push(Math.abs(later) < 0.15 ? "Two seasons from now it is close to even." : `Two seasons from now it looks like ${s1(later)} points a game${Math.abs(gap) > 0.3 ? `, ${gap > 0 ? "better" : "worse"} than today, once ages and contract lengths are counted` : ""}.`);
    if (swing !== null) summary.push(Math.abs(swing) < 3e6 ? "Neither side of the swap is a better bargain this season." : `The players coming in are ${swing > 0 ? "better" : "worse"} value for their pay, by about ${money(Math.abs(swing))} this season.`);
    else summary.push("Contract value is left out of the grade because at least one salary is unknown.");
  }
  const notes: string[] = [];
  for (const p of [...ins, ...outs]) {
    if (!p.s) notes.push(`${p.name} has too few NBA minutes to rate, so he counts as a player on a minimum deal.`);
    else if (p.s.y !== d.season) notes.push(`${p.name} is judged on last season, because he has barely played in this one.`);
    else if (p.status === "Out") notes.push(`${p.name} is listed as out. The numbers assume he plays.`);
  }
  return {
    team, grade: gradeOf(score), score: Math.round(score * 100) / 100, points, low: points - spread, high: points + spread, wins, later, surplus: swing,
    parts: [
      { label: "This season", weight: WEIGHTS.now / total, z: z.now, text: `${s1(points)} points a game` },
      { label: "Two seasons on", weight: WEIGHTS.later / total, z: z.later, text: `${s1(later)} points a game` },
      ...(swing === null ? [] : [{ label: "Contract value", weight: WEIGHTS.contract / total, z: z.contract, text: `${swing < 0 ? "−" : "+"}${money(Math.abs(swing))} this season` }]),
    ],
    summary, notes, lineup: { before: sb, after: sa }, factors: fs,
    detail: { rosterBefore: lines(before, mb, sb), rosterAfter: lines(after, ma, sa), odds: null },
  };
}
