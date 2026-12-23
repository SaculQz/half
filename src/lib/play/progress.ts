import { addDays, isCustom, parseRound } from "./rounds.ts";
import { MODES, type Mode } from "./types.ts";

/** One finished round. `day` is set only for dailies played on their own day. */
export interface Result { mode: Mode; round: string; day: string | null; score: number; at: string; moves?: number; /** Questions asked and answered right. Rounds saved before these were counted have neither. */ hits?: number; asked?: number }
export interface Badge { key: string; name: string; what: string; have: number; need: number; earned: boolean; pro?: boolean; at?: string }
export interface Progress {
  xp: number; level: number; into: number; span: number; streak: number; best: number; playedToday: Mode[]; badges: Badge[];
  modes: Record<Mode, { played: number; best: number; average: number; perfect: number }>; dailies: number; perfects: number; quizzes: number; /** Trivia and Survival questions. */ asked: number; right: number;
}
/** Questions from a trivia round. Older ones are worked out from the score, which is ten points an answer. */
export const answers = (r: Result) => (r.mode === "survival" ? { asked: r.asked || r.score + 1, right: r.hits ?? r.score } : r.mode === "trivia" ? { asked: r.asked || 10, right: r.asked ? r.hits ?? 0 : Math.round(r.score / 10) } : { asked: 0, right: 0 });
/** Archived dailies, and the games about careers and past lineups. */
const isPast = (r: Result) => !r.day && Boolean(parseRound(r.round)?.day);
export const isHistory = (r: Result) => r.mode === "career" || r.mode === "five" || isPast(r) || Boolean(parseRound(r.round)?.options.set);
/** Arcade games are everything but the day's own six: practice, friend rounds, quizzes and Survival. */
export const isArcade = (r: Result) => !r.day && !isPast(r);

/** 20 for finishing a daily plus its score. Practice and friend rounds earn a tenth of their score, up to 50 a day. */
export function xpOf(results: Result[]): number {
  let xp = 0;
  const extra = new Map<string, number>();
  for (const r of results) {
    if (r.day) xp += 20 + r.score;
    else { const d = r.at.slice(0, 10), have = extra.get(d) ?? 0, add = Math.min(50 - have, Math.round((r.mode === "survival" ? Math.min(100, r.score * 5) : r.score) / 10)); extra.set(d, have + add); xp += add; }
  }
  return xp;
}
/** Level 2 takes 150 XP, and each level after that takes 75 more than the last. */
export function levelOf(xp: number) {
  let level = 1, need = 150, left = xp;
  while (left >= need) { left -= need; level++; need += 75; }
  return { level, into: left, span: need };
}

/** Consecutive days with at least one daily. Today does not break it until it is over. */
export function streakOf(days: Set<string>, today: string) {
  let d = days.has(today) ? today : addDays(today, -1), n = 0;
  while (days.has(d)) { n++; d = addDays(d, -1); }
  let best = 0;
  for (const x of days) if (!days.has(addDays(x, -1))) { let k = 0, y = x; while (days.has(y)) { k++; y = addDays(y, 1); } best = Math.max(best, k); }
  return { streak: n, best };
}

/** `saved` holds badges already kept in the account, which stay earned whatever happens. */
export function progress(results: Result[], today: string, saved: Record<string, string> = {}): Progress {
  const xp = xpOf(results), daily = results.filter((r) => r.day), days = new Set(daily.map((r) => r.day!));
  const { streak, best } = streakOf(days, today);
  const modes = Object.fromEntries([...MODES, "survival" as const].map((m) => { const x = results.filter((r) => r.mode === m); return [m, { played: x.length, best: Math.max(0, ...x.map((r) => r.score)), average: x.length ? x.reduce((a, r) => a + r.score, 0) / x.length : 0, perfect: x.filter((r) => r.score === 100).length }]; })) as Progress["modes"];
  const sweep = Math.max(0, ...[...days].map((d) => new Set(daily.filter((r) => r.day === d).map((r) => r.mode)).size));
  const perfects = daily.filter((r) => r.score === 100).length;
  const count = (f: (r: Result) => boolean) => results.filter(f).length, q = results.map(answers), right = q.reduce((a, x) => a + x.right, 0), asked = q.reduce((a, x) => a + x.asked, 0);
  const b = (key: string, name: string, what: string, have: number, need: number, pro?: boolean): Badge => ({ key, name, what, have: Math.min(have, need), need, earned: have >= need || Object.hasOwn(saved, key), ...(pro && { pro }), ...(Object.hasOwn(saved, key) && { at: saved[key] }) });
  return {
    xp, ...levelOf(xp), streak, best, modes, dailies: daily.length, perfects, playedToday: daily.filter((r) => r.day === today).map((r) => r.mode),
    quizzes: results.length, asked, right,
    badges: [
      b("tipoff", "Rookie", "Finish your first quiz", results.length, 1),
      b("nerd", "Basketball Nerd", "Answer 100 trivia questions right", right, 100),
      b("perfect", "Perfect Game", "Finish a quiz without a mistake", count((r) => r.mode !== "survival" && r.score === 100), 1),
      b("week", "On Fire", "Seven-day streak", best, 7),
      b("month", "Dedicated Fan", "Thirty-day streak", best, 30),
      b("historian", "Historian", "Finish 25 history challenges", count(isHistory), 25),
      b("allstar", "All-Star", "Finish 100 Arcade games", count(isArcade), 100),
      b("sweep", "Six-man rotation", "Finish all six dailies in one day", sweep, 6),
      b("perfect10", "Unguardable", "Ten perfect dailies", perfects, 10),
      b("scout", "Head Scout", "Solve 10 Mystery Players", count((r) => r.mode === "mystery" && r.score > 0), 10),
      b("onelook", "One Look", "Name the Mystery Player on the first guess", count((r) => r.mode === "mystery" && r.score === 100), 1),
      b("grid", "Nine for Nine", "Fill every square in a grid", modes.grid.perfect, 1),
      b("heat", "Heat Check", "Reach a streak of 10 in Higher or Lower", Math.floor(modes.duel.best / 5), 10),
      b("history", "Full Lineup", "Name three full starting fives", modes.five.perfect, 3),
      b("century", "Century Club", "Finish 100 dailies", daily.length, 100),
      b("survivor", "Last One Standing", "Get 20 right in a row in Survival", modes.survival.best, 20, true),
      b("vault", "Time Traveler", "Finish 10 past challenges", count(isPast), 10, true),
      b("coach", "Quizmaster", "Finish 10 custom or history quizzes", count((r) => isCustom(parseRound(r.round)?.options ?? {})), 10, true),
    ],
  };
}
