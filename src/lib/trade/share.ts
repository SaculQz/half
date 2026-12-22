import type { Trade } from "./types.ts";

/** A trade as it appears in a link: ?t=9,2&m=3975-2,4065648-9 (player, then the team he goes to). */
export const tradeQuery = (t: Trade) => `t=${t.teams.join(",")}&m=${t.moves.map((m) => `${m.id}-${m.to}`).join(",")}`;

export function readTrade(t: unknown, m: unknown): Trade | null {
  if (typeof t !== "string" || t.length > 40) return null;
  const teams = t.split(",").map(Number);
  if (teams.length < 2 || teams.length > 4 || new Set(teams).size !== teams.length || !teams.every((x) => Number.isInteger(x) && x > 0 && x <= 30)) return null;
  const moves = (typeof m === "string" && m && m.length < 700 ? m.split(",") : []).map((x) => { const [id, to] = x.split("-").map(Number); return { id, to }; });
  if (moves.length > 32 || !moves.every((x) => Number.isInteger(x.id) && teams.includes(x.to)) || new Set(moves.map((x) => x.id)).size !== moves.length) return null;
  return { teams, moves };
}

/** Drops anything that no longer makes sense, such as a player who has since changed teams. */
export function clean<T extends { id: number; team: number }>(trade: Trade, players: Map<number, T>): Trade {
  return { teams: trade.teams, moves: trade.moves.filter((m) => { const p = players.get(m.id); return p && trade.teams.includes(p.team) && p.team !== m.to; }) };
}
export const money = (x: number) => `$${(x / 1e6).toFixed(1)}M`;
/** A forward of 6'11" or more counts as a center: the feed lists several big men that way. */
export const mainPosition = (p: string, inches: number | null = null): "G" | "F" | "C" => (p.endsWith("G") ? "G" : p === "C" || (inches ?? 0) >= 83 ? "C" : "F");
