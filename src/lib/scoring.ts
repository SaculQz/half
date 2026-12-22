export interface Graded { date: string; homeProb: number; homeScore: number; awayScore: number }

export const favored = (p: number) => Math.max(p, 1 - p);
export const isCorrect = (g: Graded) => g.homeProb > 0.5 === g.homeScore > g.awayScore;

export function summarize(rows: Graded[]) {
  const n = rows.length;
  if (!n) return { n: 0, correct: 0, accuracy: null, expected: null, brier: null };
  const correct = rows.filter(isCorrect).length;
  return {
    n, correct, accuracy: correct / n,
    /** What accuracy should have been if every stated probability was right. */
    expected: rows.reduce((s, r) => s + favored(r.homeProb), 0) / n,
    brier: rows.reduce((s, r) => s + (r.homeProb - Number(r.homeScore > r.awayScore)) ** 2, 0) / n,
  };
}

const shift = (date: string, days: number) => {
  const d = new Date(`${date}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
};

export type Period = "day" | "week" | "month";

export function periodStart(date: string, p: Period) {
  if (p === "day") return date;
  if (p === "month") return `${date.slice(0, 7)}-01`;
  const dow = new Date(`${date}T12:00:00Z`).getUTCDay();
  return shift(date, -((dow + 6) % 7)); // weeks start on Monday
}

export function byPeriod(rows: Graded[], p: Period) {
  const groups = new Map<string, Graded[]>();
  for (const r of rows) {
    const k = periodStart(r.date, p);
    groups.set(k, [...(groups.get(k) ?? []), r]);
  }
  return [...groups].sort(([a], [b]) => a.localeCompare(b)).map(([start, g]) => ({ start, ...summarize(g) }));
}

/** Rows from the last `days` calendar days up to and including `until`. */
export const lastDays = <T extends Graded>(rows: T[], until: string, days: number) => {
  const from = shift(until, 1 - days);
  return rows.filter((r) => r.date >= from && r.date <= until);
};
