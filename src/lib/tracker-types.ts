export type Side = "home" | "away";
export interface TeamLine {
  points: number; fg: [number, number]; three: [number, number]; ft: [number, number]; efg: number | null;
  reb: number | null; orb: number | null; ast: number | null; tov: number | null; stl: number | null; blk: number | null;
  paint: number | null; fast: number | null; /** Points scored after the other side's turnovers. */ offTov: number | null; lead: number | null;
  /** Points per 100 possessions in this game. The other side's rating is this side's defense. */ rating: number | null;
}
export interface Run { side: Side; points: number; fromPeriod: number; from: string; period: number; clock: string; closed: boolean }
export interface TrackerPlayer {
  id: number; side: Side; name: string; starter: boolean; min: number; pts: number; fg: [number, number]; three: [number, number]; ft: [number, number];
  reb: number | null; ast: number | null; stl: number | null; blk: number | null; tov: number | null; pf: number | null; plus: number | null;
  ppg: number | null; /** Points above or below what his season scoring rate gives for the minutes he has played. */ over: number | null;
}
export interface TeamSeason { ortg: number | null; drtg: number | null; efg: number | null; fgp: number | null; tpp: number | null }
export interface Tracker {
  asOf: string; stale: boolean; nextMs: number | null; ready: boolean; phase: "scheduled" | "live" | "halftime" | "endPeriod" | "final";
  /** Of the last play in the provider's log. */ period: number; clock: string; /** The play log agrees with the score. */ inStep?: boolean;
  home: TeamLine | null; away: TeamLine | null; season: Record<Side, TeamSeason>; possessions: number | null; /** Each side's part of all points. Not a win chance. */ share: { home: number; away: number } | null; line: [number[], number[]];
  momentum: { minutes: number; home: number; away: number } | null; flow: { t: number; m: number; h: number; a: number }[];
  run: Run | null; runs: Run[]; leadChanges: number; players: TrackerPlayer[]; win: { t: number; p: number }[] | null; summary: string[];
}
