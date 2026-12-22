import type { Metric, Team } from "./types.ts";

export type Span = "season" | "last10";
export const valueOf = (t: Team, key: string, span: Span) => (span === "season" ? t.values[key] : t.last10?.[key]) ?? null;

/** League low and high for a stat, so a bar's length means "where this sits among 30 teams". */
export function leagueRange(teams: Team[], key: string, span: Span) {
  const xs = teams.map((t) => valueOf(t, key, span)).filter((v): v is number => v !== null);
  return xs.length ? { min: Math.min(...xs), max: Math.max(...xs) } : null;
}

/** 0 to 1, where 1 is the best mark in the league. Stats where less is better are flipped. */
export function standing(value: number | null, range: { min: number; max: number } | null, m: Pick<Metric, "higherIsBetter">) {
  if (value === null || !range || range.max === range.min) return 0;
  const x = (value - range.min) / (range.max - range.min);
  return Math.min(1, Math.max(0, m.higherIsBetter === false ? 1 - x : x));
}

export const better = (a: number | null, b: number | null, m: Pick<Metric, "higherIsBetter">): "a" | "b" | null => {
  if (a === null || b === null || a === b || m.higherIsBetter === null) return null;
  return a > b === m.higherIsBetter ? "a" : "b";
};
