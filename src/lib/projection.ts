export interface Margin { /** Points for the home side. Negative favors the visitors. */ home: number; /** 8 in 10 past games finished this close to the projection. */ within: number }
export interface Projection { side: "home" | "away" | null; points: number; /** The range 8 in 10 games fall in, as leads: [side, points] from most away to most home. */ low: number; high: number; within: number }

/** Whole points only: a decimal would claim more than an estimate this loose can know. */
export function project(m: Margin): Projection {
  const points = Math.round(Math.abs(m.home)), at = Math.round(m.home) || 0;
  return { side: points === 0 ? null : m.home > 0 ? "home" : "away", points, low: at - m.within, high: at + m.within, within: m.within };
}
const pts = (n: number) => `${n} point${n === 1 ? "" : "s"}`;
export const lead = (n: number, home: string, away: string) => (n === 0 ? "a tie" : `${n > 0 ? home : away} by ${Math.abs(n)}`);
export const headline = (p: Projection, home: string, away: string) => (p.side ? `${p.side === "home" ? home : away} by ${p.points}` : "Dead even");
/** How far the result landed from the projection. */
export function missed(m: Margin, homeScore: number, awayScore: number): string {
  const d = Math.abs(Math.round(homeScore - awayScore - (Math.round(m.home) || 0)));
  return d === 0 ? "exactly right" : `${pts(d)} off`;
}
