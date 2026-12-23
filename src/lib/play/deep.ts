import { answers, isHistory, progress, type Badge, type Result } from "./progress.ts";
import { MODES, type Mode } from "./types.ts";

/** The deeper look at someone's games. For members it is worked out on the server, and sent only to Pro. */
export interface Deep {
  trend: { mode: Mode; score: number }[]; average: number; lately: number; weekdays: (number | null)[];
  modes: { mode: Mode; played: number; best: number; average: number; lately: number; daily: number | null; practice: number | null }[];
  trivia: { asked: number; right: number; lately: number | null }; history: number;
  next: (Badge & { /** Days left at the pace so far. Null until there is a week to judge by. */ days: number | null })[]; earned: { key: string; at: string }[];
}
const mean = (x: number[]) => x.reduce((a, b) => a + b, 0) / x.length;
const some = (x: number[]) => (x.length ? mean(x) : null);

/** `results` come newest first, as they are stored. */
export function deep(results: Result[], today: string, saved: Record<string, string> = {}): Deep {
  const p = progress(results, today, saved), scored = results.filter((r) => r.mode !== "survival"), week = new Map<number, number[]>();
  for (const r of results) if (r.day) { const d = new Date(`${r.day}T00:00:00Z`).getUTCDay(); week.set(d, [...(week.get(d) ?? []), r.score]); }
  const quizzes = results.filter((r) => r.mode === "trivia" || r.mode === "survival").map(answers), recent = quizzes.slice(0, 10), asked = recent.reduce((a, x) => a + x.asked, 0);
  const first = results.length ? Math.min(...results.map((r) => Date.parse(r.at))) : NaN, days = Math.floor((Date.parse(`${today}T23:59:59Z`) - first) / 864e5) + 1;
  return {
    trend: scored.slice(0, 40).reverse().map(({ mode, score }) => ({ mode, score })), average: some(scored.map((r) => r.score)) ?? 0, lately: some(scored.slice(0, 10).map((r) => r.score)) ?? 0,
    weekdays: Array.from({ length: 7 }, (_, i) => some(week.get(i) ?? [])),
    modes: ([...MODES, "survival"] as Mode[]).flatMap((mode) => { const x = results.filter((r) => r.mode === mode); return x.length ? [{ mode, played: x.length, best: Math.max(...x.map((r) => r.score)), average: mean(x.map((r) => r.score)), lately: mean(x.slice(0, 5).map((r) => r.score)), daily: some(x.filter((r) => r.day).map((r) => r.score)), practice: some(x.filter((r) => !r.day).map((r) => r.score)) }] : []; }),
    trivia: { asked: p.asked, right: p.right, lately: asked ? recent.reduce((a, x) => a + x.right, 0) / asked : null }, history: results.filter(isHistory).length,
    next: p.badges.filter((b) => !b.earned).sort((a, b) => b.have / b.need - a.have / a.need).slice(0, 4).map((b) => ({ ...b, days: b.have > 0 && days >= 7 ? Math.ceil(((b.need - b.have) * days) / b.have) : null })),
    earned: Object.entries(saved).map(([key, at]) => ({ key, at })).sort((a, b) => b.at.localeCompare(a.at)),
  };
}
