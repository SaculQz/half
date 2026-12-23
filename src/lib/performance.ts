import { isLive, parseScoreboard, scoringShare } from "./live.ts";
import type { LiveDoc } from "./types.ts";

export interface TeamPerformance { fg: number | null; three: number | null; reb: number | null; ast: number | null }
/** What each side is doing in a game being played. Pro only: it leaves the server through /api/tracker and nowhere else. */
export interface Performance { gameId: number; share: { home: number; away: number } | null; home: TeamPerformance | null; away: TeamPerformance | null }
export interface PerformanceDoc { asOf: string; stale: boolean; nextMs: number | null; games: Performance[] }
/** The scoreboard as the server holds it. */
export type FullBoard = LiveDoc & { performance: Performance[] };

const n = (x: unknown) => { const v = Number(x); return x === null || x === undefined || x === "" || !Number.isFinite(v) ? null : v; };
/** This game's totals, or null while the provider still has season totals in the same place, which it does until tip-off. */
function team(c: any, score: number | null): TeamPerformance | null {
  const get = (k: string) => n(c?.statistics?.find((s: any) => s?.name === k)?.displayValue), made = get("fieldGoalsMade"), shots = get("fieldGoalsAttempted"), tm = get("threePointFieldGoalsMade"), ta = get("threePointFieldGoalsAttempted"), pts = get("points");
  if (score === null || pts === null || Math.abs(pts - score) > 6 || made === null || shots === null || made > shots || shots > 200) return null;
  return { fg: shots ? (100 * made) / shots : null, three: tm !== null && ta && tm <= ta ? (100 * tm) / ta : null, reb: get("rebounds"), ast: get("assists") };
}
export function parsePerformance(body: unknown): Performance[] {
  const events = new Map<number, any>(((body as { events?: any[] })?.events ?? []).map((e: any) => [Number(e?.id), e]));
  return parseScoreboard(body).filter(isLive).map((g) => {
    const cs = events.get(g.gameId)?.competitions?.[0]?.competitors ?? [], side = (s: string) => cs.find((c: any) => c.homeAway === s);
    return { gameId: g.gameId, share: scoringShare(g.homeScore, g.awayScore), home: team(side("home"), g.homeScore), away: team(side("away"), g.awayScore) };
  });
}
/** Everything free members may have. Performance is dropped here, before anything is sent. */
export const publicBoard = ({ asOf, stale, nextMs, games }: FullBoard): LiveDoc => ({ asOf, stale, nextMs, games });
export const memberBoard = ({ asOf, stale, nextMs, performance }: FullBoard): PerformanceDoc => ({ asOf, stale, nextMs, games: performance });
