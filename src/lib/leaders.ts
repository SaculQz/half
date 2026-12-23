import type { TradePlayer, TradeStats } from "./trade/types";

export interface Board { key: string; label: string; unit: string; note: string; decimals: number; plus?: boolean; get: (s: TradeStats) => number; ok?: (s: TradeStats) => boolean }
export const BOARDS: Board[] = [
  { key: "points", label: "Points", unit: "a game", note: "", decimals: 1, get: (s) => s.ppg },
  { key: "rebounds", label: "Rebounds", unit: "a game", note: "", decimals: 1, get: (s) => s.rpg },
  { key: "assists", label: "Assists", unit: "a game", note: "", decimals: 1, get: (s) => s.apg },
  { key: "steals", label: "Steals", unit: "a game", note: "", decimals: 1, get: (s) => s.spg },
  { key: "blocks", label: "Blocks", unit: "a game", note: "", decimals: 1, get: (s) => s.bpg },
  { key: "threes", label: "Threes made", unit: "a game", note: "", decimals: 1, get: (s) => s.tpm },
  { key: "shooting", label: "True shooting", unit: "%", note: "At least 8 shots a game. Counts threes and free throws, so it shows points earned per shot.", decimals: 1, get: (s) => s.ts, ok: (s) => s.fga >= 8 },
  { key: "impact", label: "Impact", unit: "per 100", note: "At least 20 minutes a game. Our estimate of the points per 100 possessions he is worth, from box scores.", decimals: 1, plus: true, get: (s) => s.off + s.def, ok: (s) => s.mpg >= 20 },
];
export interface Leader { id: number; name: string; team: number; pos: string; nba: number | null; gp: number; value: number; rank: number }

/** Players on a roster today who have appeared in at least 70% of their team's games. Equal numbers as shown share a place. */
export function leaders(players: TradePlayer[], season: number, games: Record<number, number>, b: Board, n = 25): Leader[] {
  const round = (x: number) => Number(x.toFixed(b.decimals));
  const list = players.flatMap((p) => (p.s && p.s.y === season && p.s.gp >= 0.7 * (games[p.team] ?? Infinity) && (b.ok?.(p.s) ?? true) ? [{ id: p.id, name: p.name, team: p.team, pos: p.pos, nba: p.nba, gp: p.s.gp, value: round(b.get(p.s)), rank: 0 }] : []))
    .sort((a, c) => c.value - a.value || a.name.localeCompare(c.name));
  list.forEach((p, i) => { p.rank = i && list[i - 1].value === p.value ? list[i - 1].rank : i + 1; });
  return list.slice(0, n);
}
