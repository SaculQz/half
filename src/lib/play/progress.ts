import { addDays } from "./rounds.ts";
import { MODES, type Mode } from "./types.ts";

/** One finished round. `day` is set only for dailies played on their own day. */
export interface Result { mode: Mode; round: string; day: string | null; score: number; at: string; moves?: number }
export interface Badge { key: string; name: string; what: string; have: number; need: number; earned: boolean }
export interface Progress {
  xp: number; level: number; into: number; span: number; streak: number; best: number; playedToday: Mode[]; badges: Badge[];
  modes: Record<Mode, { played: number; best: number; average: number; perfect: number }>; dailies: number; perfects: number;
}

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

export function progress(results: Result[], today: string): Progress {
  const xp = xpOf(results), daily = results.filter((r) => r.day), days = new Set(daily.map((r) => r.day!));
  const { streak, best } = streakOf(days, today);
  const modes = Object.fromEntries([...MODES, "survival" as const].map((m) => { const x = results.filter((r) => r.mode === m); return [m, { played: x.length, best: Math.max(0, ...x.map((r) => r.score)), average: x.length ? x.reduce((a, r) => a + r.score, 0) / x.length : 0, perfect: x.filter((r) => r.score === 100).length }]; })) as Progress["modes"];
  const sweep = Math.max(0, ...[...days].map((d) => new Set(daily.filter((r) => r.day === d).map((r) => r.mode)).size));
  const perfects = daily.filter((r) => r.score === 100).length;
  const b = (key: string, name: string, what: string, have: number, need: number): Badge => ({ key, name, what, have: Math.min(have, need), need, earned: have >= need });
  return {
    xp, ...levelOf(xp), streak, best, modes, dailies: daily.length, perfects, playedToday: daily.filter((r) => r.day === today).map((r) => r.mode),
    badges: [
      b("tipoff", "Tip-off", "Finish your first daily", daily.length, 1),
      b("sweep", "Six-man rotation", "Finish all six dailies in one day", sweep, 6),
      b("week", "Homestand", "Seven-day streak", best, 7),
      b("month", "Iron man", "Thirty-day streak", best, 30),
      b("perfect", "Perfect night", "Score 100 in any daily", perfects, 1),
      b("perfect10", "Unguardable", "Ten perfect dailies", perfects, 10),
      b("scout", "Head scout", "Solve 10 Mystery Players", results.filter((r) => r.mode === "mystery" && r.score > 0).length, 10),
      b("onelook", "One look", "Name the Mystery Player on the first guess", results.filter((r) => r.mode === "mystery" && r.score === 100).length, 1),
      b("grid", "Nine for nine", "Fill every square in a grid", modes.grid.perfect, 1),
      b("heat", "Heat check", "Reach a streak of 10 in Higher or Lower", Math.floor(modes.duel.best / 5), 10),
      b("history", "Historian", "Name three full starting fives", modes.five.perfect, 3),
      b("century", "Century club", "Finish 100 dailies", daily.length, 100),
    ],
  };
}
