import type { SeasonInput } from "./season.ts";
export interface SimDoc extends SeasonInput {
  season: number; through: string;
  check: {
    seasons: [number, number]; coverage80: number; winsError: number; favoriteWon: number; topThreeWon: number; of: number;
    absence: { games: number; slope: number; slopeError: number; seasons: [number, number] }; matchup: { marginSpread: number; games: number };
  } | null;
}
/** id, name, team, pos, inches, gp, mpg, ppg, rpg, apg, ts, usage, off, def */
export type PoolRow = [number, string, number, string, number | null, number, number, number, number, number, number, number, number, number];
export interface PoolDoc { season: number; cols: string[]; rows: PoolRow[] }
export interface TeamYear {
  y: number; id: number; name: string; abbr?: string; color?: string; w: number; l: number; o: number; d: number; pace: number; lo: number; lp: number;
  fin: "champion" | "finals" | "playoffs" | "missed" | null; top: [string, number][];
}
