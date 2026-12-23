import { scoringShare } from "./live.ts";
import type { Side, TeamLine, Tracker, TrackerPlayer, Run } from "./tracker-types.ts";

/** What we know about a player's season, from our own data. */
export interface Season { gp: number; mpg: number; ppg: number }
interface Name { id: number; name: string; plural?: string }

const num = (x: unknown) => { const n = Number(x); return x === null || x === undefined || x === "" || !Number.isFinite(n) ? null : n; };
const pair = (x: unknown): [number, number] | null => { const m = /^(\d+)-(\d+)$/.exec(String(x ?? "")); return m && Number(m[1]) <= Number(m[2]) ? [Number(m[1]), Number(m[2])] : null; };
export const quarterName = (p: number) => (p <= 4 ? ["1st", "2nd", "3rd", "4th"][p - 1] + " quarter" : p === 5 ? "overtime" : `${p - 4}OT`);
/** Minutes played so far, from the period and the clock the provider shows. */
export function elapsed(period: number, clock: string): number | null {
  const m = /^(?:(\d+):)?(\d+(?:\.\d+)?)$/.exec(clock);
  if (!m || period < 1) return null;
  const left = Number(m[1] ?? 0) + Number(m[2]) / 60, long = period <= 4 ? 12 : 5;
  return left > long ? null : (period <= 4 ? (period - 1) * 12 : 48 + (period - 5) * 5) + long - left;
}

/** Team totals for this game. Before tip-off the same fields hold season averages, so without a made-attempted count there is nothing to show. */
function teamLine(stats: any[], points: number): TeamLine | null {
  const get = (k: string) => stats.find((s) => s?.name === k)?.displayValue;
  const fg = pair(get("fieldGoalsMade-fieldGoalsAttempted")), three = pair(get("threePointFieldGoalsMade-threePointFieldGoalsAttempted")), ft = pair(get("freeThrowsMade-freeThrowsAttempted"));
  if (!fg || !three || !ft) return null;
  return {
    points, fg, three, ft, efg: fg[1] ? (100 * (fg[0] + 0.5 * three[0])) / fg[1] : null,
    reb: num(get("totalRebounds")), orb: num(get("offensiveRebounds")), ast: num(get("assists")), tov: num(get("totalTurnovers") ?? get("turnovers")), stl: num(get("steals")), blk: num(get("blocks")),
    paint: num(get("pointsInPaint")), fast: num(get("fastBreakPoints")), offTov: null, lead: num(get("largestLead")), rating: null,
  };
}

/** Plays by game clock. Plays at the same moment stay as sent: the provider's own numbering jumps around. */
function ordered(xs: any[]): any[] {
  const at = (p: any) => elapsed(Number(p?.period?.number), String(p?.clock?.displayValue ?? "")) ?? -1;
  return xs.map((p, i) => ({ p, t: at(p), q: i })).filter((x) => x.t >= 0).sort((a, b) => a.t - b.t || a.q - b.q).map((x) => x.p);
}

/** Points as the shooting totals have them. The score can run a play ahead of the box score, so rates use only the box score. */
const boxPoints = (t: TeamLine) => 2 * t.fg[0] + t.three[0] + t.ft[0];

interface Score { t: number; home: number; away: number; period: number; clock: string }
/**
 * Every change of score in order. During play the log sometimes shows a wrong score that is put right a moment later.
 * A real score never falls, so each one is held to the lowest that follows it: the correction counts, the mistake does not.
 */
function scores(plays: any[]): Score[] {
  const all = plays.flatMap((p): Score[] => {
    const home = num(p?.homeScore), away = num(p?.awayScore), period = num(p?.period?.number), clock = String(p?.clock?.displayValue ?? ""), t = period === null ? null : elapsed(period, clock);
    return home === null || away === null || period === null || t === null ? [] : [{ t, home, away, period, clock }];
  });
  for (let i = all.length - 2; i >= 0; i--) { all[i].home = Math.min(all[i].home, all[i + 1].home); all[i].away = Math.min(all[i].away, all[i + 1].away); }
  return all.filter((s, i) => (i ? s.home !== all[i - 1].home || s.away !== all[i - 1].away : s.home + s.away > 0));
}
/** Stretches where one team scored and the other did not. */
function unanswered(xs: Score[]): Run[] {
  const runs: Run[] = [];
  let last: Score = { t: 0, home: 0, away: 0, period: 1, clock: "12:00" };
  for (const s of xs) {
    const dh = s.home - last.home, da = s.away - last.away, side: Side | null = dh > 0 && da === 0 ? "home" : da > 0 && dh === 0 ? "away" : null, open = runs.at(-1);
    if (side && open?.side === side && !open.closed) Object.assign(open, { points: open.points + dh + da, period: s.period, clock: s.clock });
    else { if (open) open.closed = true; if (side) runs.push({ side, points: dh + da, fromPeriod: s.period, from: s.clock, period: s.period, clock: s.clock, closed: false }); }
    last = s;
  }
  return runs;
}

function player(a: any, keys: string[], side: Side, season: Map<number, Season>): TrackerPlayer | null {
  const id = num(a?.athlete?.id), v = (k: string) => a?.stats?.[keys.indexOf(k)];
  if (id === null || a.didNotPlay || !Array.isArray(a.stats) || !a.stats.length) return null;
  const min = num(v("minutes")), pts = num(v("points")), fg = pair(v("fieldGoalsMade-fieldGoalsAttempted")), three = pair(v("threePointFieldGoalsMade-threePointFieldGoalsAttempted")), ft = pair(v("freeThrowsMade-freeThrowsAttempted"));
  if (min === null || pts === null || !fg || !three || !ft) return null;
  const s = season.get(id), usual = s && s.gp >= 5 && s.mpg > 0 && min >= 8 ? (s.ppg * min) / s.mpg : null, pm = String(v("plusMinus") ?? "");
  return { id, side, name: String(a.athlete.displayName ?? ""), starter: a.starter === true, min, pts, fg, three, ft, reb: num(v("rebounds")), ast: num(v("assists")), stl: num(v("steals")), blk: num(v("blocks")), tov: num(v("turnovers")), pf: num(v("fouls")), plus: /^[+-]?\d+$/.test(pm) ? Number(pm) : null, ppg: s && s.gp >= 5 ? s.ppg : null, over: usual === null ? null : Math.round((pts - usual) * 10) / 10 };
}

/** ESPN's own chance of winning after each play, only for a finished game, and only when it covers the whole game and ends on the team that won. */
function winProbability(doc: any, plays: any[], homeWon: boolean): { t: number; p: number }[] | null {
  const wp = new Map<string, any>((Array.isArray(doc.winprobability) ? doc.winprobability : []).map((w: any) => [String(w?.playId), w]));
  const pts = plays.flatMap((p) => { const h = num(wp.get(String(p.id))?.homeWinPercentage), t = elapsed(Number(p.period?.number), String(p.clock?.displayValue ?? "")); return h !== null && h >= 0 && h <= 1 && t !== null ? [{ t: Math.round(t * 100) / 100, p: Math.round(h * 1000) / 1000 }] : []; });
  const last = pts.at(-1);
  if (pts.length < 150 || pts.length < 0.9 * plays.length || !last || last.t < 48 || (homeWon ? last.p < 0.95 : last.p > 0.05)) return null;
  const gap = Math.max(...pts.slice(1).map((x, i) => x.t - pts[i].t));
  return gap > 4 ? null : pts;
}

const avg = (a: number | null | undefined, b: number | null) => (a === null || a === undefined || b === null ? null : a - b);
/** The story so far, in plain sentences. Each one is a fact from the numbers above it; anything too early to mean much is left out. */
function summary(t: Omit<Tracker, "summary">, home: Name, away: Name): string[] {
  const out: string[] = [], h = t.home!, a = t.away!, by = { home, away }, d = h.points - a.points, lead = d > 0 ? home : away, trail = d > 0 ? away : home, hi = Math.max(h.points, a.points), lo = Math.min(h.points, a.points), over = t.phase === "final", now = !over;
  const when = t.phase === "halftime" ? " at halftime" : t.phase === "endPeriod" ? ` after the ${quarterName(t.period)}` : "";
  if (over) out.push(`The ${lead.name} beat the ${trail.name} ${hi}–${lo}${t.period > 4 ? ` in ${t.period === 5 ? "overtime" : `${t.period - 4} overtimes`}` : ""}.`);
  else out.push(d === 0 ? `Tied at ${hi}${when}.` : `The ${lead.name} lead ${hi}–${lo}${when}.`);
  if (now && t.run && t.run.points >= 6) out.push(`The ${by[t.run.side].name} have scored the last ${t.run.points} points.`);
  else if (t.runs[0] && t.runs[0].points >= 8) out.push(`The longest run is ${t.runs[0].points} straight points by the ${by[t.runs[0].side].name}, starting in ${t.runs[0].fromPeriod > 4 ? "" : "the "}${quarterName(t.runs[0].fromPeriod)}.`.replace("run is", over ? "run was" : "run is"));
  if (h.efg !== null && a.efg !== null && Math.min(h.fg[1], a.fg[1]) >= 15 && Math.abs(h.efg - a.efg) >= 4) { const [x, y, n] = h.efg > a.efg ? [h.efg, a.efg, home] : [a.efg, h.efg, away]; out.push(`The ${n.name} ${over ? "shot" : "are shooting"} better: ${x.toFixed(1)}% effective field goal percentage to ${y.toFixed(1)}%.`); }
  if (t.possessions !== null && t.possessions >= 25) {
    const c = (["home", "away"] as const).map((s) => ({ s, x: avg(t[s]!.rating, t.season[s].ortg) })).filter((c) => c.x !== null && Math.abs(c.x) >= 8).sort((p, q) => Math.abs(q.x!) - Math.abs(p.x!))[0];
    if (c) out.push(`The ${by[c.s].name} ${over ? "scored" : "are scoring"} ${Math.abs(c.x!).toFixed(0)} points per 100 possessions ${c.x! > 0 ? "above" : "below"} their season average.`);
  }
  const top = [...t.players].sort((p, q) => q.pts - p.pts || p.min - q.min)[0], hot = [...t.players].filter((p) => p.over !== null && p.over >= 6).sort((p, q) => q.over! - p.over!)[0];
  if (top && top.pts >= 8) out.push(`${top.name} ${over ? "led everyone" : "leads all scorers"} with ${top.pts}${top.over !== null && top.over >= 6 ? `, about ${top.over.toFixed(0)} more than usual for ${top.min} minutes` : ""}.`);
  if (hot && hot.id !== top?.id) out.push(`${hot.name} has ${hot.pts}, about ${hot.over!.toFixed(0)} more than usual for ${hot.min} minutes.`.replace(" has ", over ? " had " : " has "));
  return out;
}

export interface Known { home: Name; away: Name; season: Tracker["season"]; players: Map<number, Season> }
/** Turns ESPN's game file into the tracker. `ready` is false until the game has started and real totals exist. */
export function buildTracker(doc: any, known: Known, asOf: string): Tracker {
  const comp = doc?.header?.competitions?.[0], type = comp?.status?.type, state = type?.state, name = String(type?.name ?? "");
  const c = (s: Side) => comp?.competitors?.find((x: any) => x.homeAway === s);
  if (!comp || !c("home") || !c("away") || Number(c("home").team?.id ?? c("home").id) !== known.home.id || Number(c("away").team?.id ?? c("away").id) !== known.away.id) throw new Error("upstream sent a different game");
  const done = state === "post" && (type.completed === true || name === "STATUS_FINAL"), phase = done ? "final" : name === "STATUS_HALFTIME" ? "halftime" : name === "STATUS_END_PERIOD" ? "endPeriod" : state === "in" ? "live" : "scheduled";
  const plays: any[] = ordered(Array.isArray(doc.plays) ? doc.plays : []), lastPlay = plays.at(-1);
  const settled = Date.parse(asOf) - Date.parse(String(lastPlay?.wallclock ?? "")) > 45 * 60_000;
  const base: Omit<Tracker, "summary"> = { asOf, stale: false, nextMs: 30_000, ready: false, phase, period: Number(lastPlay?.period?.number) || 0, clock: String(lastPlay?.clock?.displayValue ?? ""), home: null, away: null, season: known.season, possessions: null, share: null, line: [[], []], momentum: null, flow: [], run: null, runs: [], leadChanges: 0, players: [], win: null };
  if (state !== "in" && !done) return { ...base, nextMs: state === "post" ? null : 30_000, summary: [] };
  const hp = num(c("home").score), ap = num(c("away").score), box = (s: Side) => doc.boxscore?.teams?.find((t: any) => Number(t?.team?.id) === known[s].id)?.statistics ?? [];
  const home = hp === null ? null : teamLine(box("home"), hp), away = ap === null ? null : teamLine(box("away"), ap);
  const live = { ...base, nextMs: done ? 60_000 : 12_000 };
  if (!home || !away) return { ...live, summary: [] };
  const conceded = (s: Side) => num(box(s).find((x: any) => x?.name === "turnoverPoints" && /conceded/i.test(String(x.label ?? "")))?.displayValue);
  home.offTov = conceded("away"); away.offTov = conceded("home");
  // The same possession estimate as the season ratings, so the two can be compared.
  const part = (t: TeamLine) => (t.orb === null || t.tov === null ? null : t.fg[1] - t.orb + t.tov + 0.44 * t.ft[1]), x = part(home), y = part(away), poss = x === null || y === null ? null : (x + y) / 2;
  if (poss !== null && poss >= 10) { home.rating = (100 * boxPoints(home)) / poss; away.rating = (100 * boxPoints(away)) / poss; }
  const xs = scores(plays), clock = lastPlay ? elapsed(Number(lastPlay.period?.number), String(lastPlay.clock?.displayValue ?? "")) : null, runs = unanswered(xs), last = xs.at(-1);
  const inStep = last ? last.home === home.points && last.away === away.points : home.points + away.points === 0;
  let momentum: Tracker["momentum"] = null;
  if (clock !== null && last && !done) { const before = xs.filter((s) => s.t <= clock - 5).at(-1); momentum = { minutes: Math.min(5, Math.round(clock)), home: last.home - (before?.home ?? 0), away: last.away - (before?.away ?? 0) }; }
  let changes = 0, leader = 0;
  for (const s of xs) { const n = Math.sign(s.home - s.away); if (n && leader && n !== leader) changes++; if (n) leader = n; }
  const players = (["away", "home"] as const).flatMap((s) => { const st = doc.boxscore?.players?.find((t: any) => Number(t?.team?.id) === known[s].id)?.statistics?.[0]; return Array.isArray(st?.keys) ? (st.athletes ?? []).flatMap((a: any) => player(a, st.keys, s, known.players) ?? []) : []; });
  const line = (s: Side): number[] => (c(s).linescores ?? []).map((l: any) => Number(l?.value ?? l?.displayValue)).filter(Number.isFinite);
  const win = done && home.points !== away.points ? winProbability(doc, plays, home.points > away.points) : null;
  const t: Omit<Tracker, "summary"> = {
    ...live, ready: true, home, away, possessions: poss, share: scoringShare(home.points, away.points), line: [line("away"), line("home")], momentum, inStep,
    flow: xs.map((s) => ({ t: Math.round(s.t * 100) / 100, m: s.home - s.away, h: s.home, a: s.away })), run: !done && runs.length && !runs.at(-1)!.closed ? runs.at(-1)! : null,
    runs: runs.filter((r) => r.points >= 6).sort((p, q) => q.points - p.points).slice(0, 4), leadChanges: changes, players, win,
    // A finished game is asked for again until its last play and graph have arrived, or 45 minutes have passed.
    nextMs: done ? (settled || (inStep && win && /end game/i.test(String(lastPlay?.type?.text ?? ""))) ? null : 60_000) : phase === "live" ? 12_000 : 20_000,
  };
  return { ...t, summary: summary(t, known.home, known.away) };
}
