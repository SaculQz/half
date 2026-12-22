import type { PoolRow } from "./types.ts";

export interface Player { id: number; name: string; team: number; pos: string; inches: number | null; gp: number; mpg: number; ppg: number; rpg: number; apg: number; ts: number; usage: number; off: number; def: number }
export const toPlayer = (r: PoolRow): Player => ({ id: r[0], name: r[1], team: r[2], pos: r[3], inches: r[4], gp: r[5], mpg: r[6], ppg: r[7], rpg: r[8], apg: r[9], ts: r[10], usage: r[11], off: r[12], def: r[13] });
export const impactOf = (p: Player) => p.off + p.def;

/** How far a five's true level may sit from the sum of its parts, in points per 100 possessions. */
export const LINEUP_DOUBT = 3;

export function rateLineup(five: Player[]) {
  const off = five.reduce((s, p) => s + p.off, 0), def = five.reduce((s, p) => s + p.def, 0);
  const inches = five.filter((p) => p.inches).map((p) => p.inches!);
  const usage = five.reduce((s, p) => s + p.usage, 0);
  return { off, def, net: off + def, usage, height: inches.length ? inches.reduce((a, b) => a + b, 0) / inches.length : null, ts: usage ? five.reduce((s, p) => s + p.ts * p.usage, 0) / usage : 0, assists: five.reduce((s, p) => s + p.apg, 0) };
}

/** In 14,429 real games since 2014-15, each predicted point of absence cost teams 1.13 points. */
export const ABSENCE_SLOPE = 1.13;

/**
 * Change in a team's level, in points a game, when exactly the players in `active` are available.
 * Its rating already reflects how much each man has played so far, so someone who has missed half the
 * season costs only half his value when ruled out, and adds the other half when he returns.
 */
export function availabilityChange(roster: Player[], active: Set<number>, teamGames: number) {
  const inn = roster.filter((p) => active.has(p.id));
  const minutes = inn.reduce((s, p) => s + p.mpg, 0);
  if (!minutes) return { points: 0, parts: [] as { id: number; points: number }[] };
  const fill = inn.reduce((s, p) => s + p.mpg * impactOf(p), 0) / minutes;
  const parts = roster.map((p) => ({ id: p.id, points: (Number(active.has(p.id)) - Math.min(1, p.gp / Math.max(1, teamGames))) * (p.mpg / 48) * (impactOf(p) - fill) * ABSENCE_SLOPE }));
  return { points: parts.reduce((s, x) => s + x.points, 0), parts };
}

/** Projected minutes with the missing time shared out in proportion, nobody above 42. */
export function shareMinutes(roster: Pick<Player, "id" | "mpg">[], active: Set<number>): Map<number, number> {
  const inn = roster.filter((p) => active.has(p.id)).sort((a, b) => b.mpg - a.mpg).slice(0, 11);
  const out = new Map(inn.map((p) => [p.id, p.mpg]));
  for (let k = 0; k < 12; k++) {
    const total = [...out.values()].reduce((a, b) => a + b, 0), open = [...out].filter(([, m]) => m < 42);
    const base = open.reduce((s, [, m]) => s + m, 0);
    if (Math.abs(total - 240) < 0.1 || !base) break;
    for (const [id, m] of open) out.set(id, Math.min(42, Math.max(0, m + ((240 - total) * m) / base)));
  }
  return out;
}
