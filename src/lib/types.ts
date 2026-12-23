export type ProbKind = "recorded" | "preview" | "simulated" | null;

export interface Game {
  gameId: number; tip: string; date: string; home: number; away: number;
  homeRecord: string; awayRecord: string; venue: string; city: string; tv: string; note: string;
  neutral: boolean; final: boolean; homeScore: number | null; awayScore: number | null;
  homeProb: number | null; probKind: ProbKind;
  // Added with the redesign; documents published before it do not have these.
  h2h?: { home: number; away: number }; homeForm?: boolean[]; awayForm?: boolean[];
  injuries?: { team: number; name: string; status: string }[];
  /** Set before tip-off and frozen there. Games recorded before projections began have none, and none is added later. */
  margin?: { home: number; within: number } | null; why?: { name: string; side: "home" | "away" }[];
  basis?: { /** Last day of results in the numbers. */ stats: string; checked: string; injuries: "espn" | "official" };
}
export interface GamesDoc { generatedAt: string; games: Game[] }

export interface Metric { key: string; label: string; higherIsBetter: boolean | null; decimals: number; unit: string }
export interface TeamRecord {
  w: number; l: number; pct: number | null; home: string; away: string; conf: string;
  l10: string; l5: string; streak: string; seed: number; gb: number;
}
export interface Upcoming { gameId: number; tip: string; home: boolean; opp: number; note: string }
export interface Team {
  id: number; abbr: string; slug: string; city: string; name: string; fullName: string;
  color: string; altColor: string; logo: string; conference: "East" | "West"; division: string;
  record: TeamRecord; values: Record<string, number | null>; ranks: Record<string, number>; last10?: Record<string, number | null>;
  form: boolean[]; next: Upcoming[];
}
export interface TeamsDoc { season: number; metrics: Metric[]; teams: Team[] }

export interface TeamGame {
  gameId: number; date: string; home: boolean; opp: number; won: boolean; pf: number; pa: number;
  ortg: number; drtg: number; net: number; pace: number; oppNet: number;
}
export interface Trait { label: string; metric: string; rank: number; value: number; unit: string }
export interface RosterPlayer {
  id: number; name: string; pos: string; minutes: number; impact: number; status: string | null; reason: string;
  jersey?: string | null; gp?: number; pts?: number | null; reb?: number | null; ast?: number | null;
}
export interface TeamDoc {
  team: number; games: TeamGame[]; upcoming: Upcoming[]; roster: RosterPlayer[]; strengths: Trait[]; weaknesses: Trait[];
}

export interface Factor { name: string; logit: number; points: number; detail: string }
export interface MatchPlayer extends RosterPlayer { source: string | null; playProb: number; projectedStarter: boolean }
export interface Side {
  team: number; restDays: number; b2b: boolean; players: MatchPlayer[]; reportAt: string | null; reportCarried: boolean;
  recent: TeamGame[]; strengths: Trait[]; weaknesses: Trait[];
}
export interface Meeting {
  gameId: number; date: string; home: number; away: number; homeScore: number; awayScore: number; playoffs: boolean;
}
export interface MatchupDoc {
  generatedAt: string; game: Game; logit: number | null; factors: Factor[]; home: Side; away: Side; meetings: Meeting[];
  history: { at: string; homeProb: number }[];
}

export interface Score {
  n: number; correct: number; accuracy: number | null; logLoss: number | null; brier: number | null; ece: number | null;
}
export interface Bin { lo: number; hi: number; n: number; predicted: number | null; actual: number | null; se: number | null }
export interface LiveRow {
  gameId: number; tip: string; home: number; away: number; homeProb: number; recordedAt: string; model: string;
  hash: string; revisions: number; margin?: number | null; homeScore: number | null; awayScore: number | null;
}
export interface SimRow {
  gameId: number; date: string; home: number; away: number; homeProb: number; homeScore: number; awayScore: number;
}
export interface Backtest {
  overall: Score; bins: Bin[];
  seasons: (Score & { season: number; inProgress: boolean; homeWinRate: number })[];
  tiers: (Score & { tier: string })[];
  baselines: (Score & { name: string })[];
}
export interface TrackerDoc {
  asOf: string;
  live: { rows: LiveRow[]; summary: Score; bins: Bin[]; ledgerLength: number; headHash: string | null; startedAt: string | null };
  simulated: { rows: SimRow[] };
  backtest: Backtest;
}
export interface ModelDoc {
  season: number; version: string; trainedAt: string; trainGames: number; trainSeasons: [number, number];
  importance: { name: string; share: number }[];
  statusRates: { status: string; played: number; n: number }[];
  backtest: Backtest; audit?: Audit | null;
}
export interface Rival { name: string; accuracy: number; logLoss: number; /** How much worse than our model, in log loss. Negative means better. */ worse: number; range: [number, number] }
/** Written by `python -m pipeline audit`. Everything in it is out of sample. */
export interface Audit {
  asOf: string; version: string; n: number; through: string; seasons: [number, number]; accuracy: number; accuracyRange: [number, number]; logLoss: number; logLossRange: [number, number];
  rivals: Rival[]; parts: Rival[];
  calibration: { slope: number; range: [number, number]; top: { from: number; n: number; said: number; won: number }; highest: number; bins: Bin[] };
  margin: { mae: number; median: number; within5: number; within10: number; covered80: number; variance: number; rivals: { name: string; mae: number }[] };
  groups: { name: string; n: number; accuracy: number; logLoss: number; expected: number }[];
  home: { season: number; n: number; won: number | null; said: number | null; se: number | null };
}
export interface MetaDoc {
  generatedAt: string; season: number; dataThrough: string; modelVersion: string;
  injurySource: "espn-live" | "official-archive"; injuryReportAt: string | null; liveError: boolean;
}
/** What the provider says is happening right now. Nothing here is worked out or ticked forward by us. */
export type Phase = "scheduled" | "live" | "halftime" | "endPeriod" | "delayed" | "suspended" | "final" | "postponed" | "canceled" | "other";
export interface LiveGame {
  gameId: number; tip: string | null; phase: Phase;
  /** "off" is a game that is not being played: postponed, canceled, or ended without a result. */
  state: "pre" | "in" | "post" | "off";
  period: number; clock: string; detail: string; homeScore: number | null; awayScore: number | null;
  /** Points by period, away then home. Empty when the provider has not sent them. */
  line: [number[], number[]];
}
/** One day's scoreboard. `asOf` is when the provider produced it, not when we passed it on. `nextMs` is when to ask again; null means every game is over. */
export interface LiveDoc { asOf: string; stale: boolean; nextMs: number | null; games: LiveGame[] }
