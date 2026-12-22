export interface TradeStats { y: number; gp: number; mpg: number; ppg: number; rpg: number; apg: number; spg: number; bpg: number; tpa: number; tpm: number; fga: number; orb: number; tov: number; ts: number; usage: number; off: number; def: number }
export interface TradePlayer {
  id: number; name: string; team: number; pos: string; age: number | null; exp: number | null; num: string | null; inches: number | null; status: string | null;
  /** This season's salary, and what it counts for when he is sent out or taken in. Null when no reliable figure exists. */
  pay: number | null; out: number | null; in: number | null; years: number | null; src: "feed" | "published" | "disagree" | null;
  flags: string[]; nba: number | null; s: TradeStats | null; twoWay: boolean; how: string | null; on: string | null;
}
export interface CapRules {
  season: number; cap: number; tax: number; apron1: number; apron2: number; expanded: number; cushion: number; deadline: string; minSalary: number;
  sources: { what: string; name: string; url?: string }[]; hardCaps: { asOf: string; first: number[]; second: number[] };
  notes: { asOf: string; players: Record<string, string>; incoming: Record<string, number> }; exceptions: { asOf: string; amount: Record<string, number> };
}
export interface TradeCheck { seasons: [number, number]; teams: number; slope: number; slopeError: number; unexplained: number; spreadNow: number; spreadLater: number; aging: Record<string, number> }
export interface TradeDoc {
  season: number; rules: CapRules | null; check: TradeCheck; replacement: number; price: number; known: number; players: TradePlayer[];
  published: { asOf: string; source: { name: string; url: string } } | null;
}

export interface Move { id: number; to: number }
export interface Trade { teams: number[]; moves: Move[] }

export type State = "bad" | "unsure" | "ok" | "note";
export interface Check { state: State; text: string }
export type Verdict = "breaks" | "unsure" | "passes";
export interface Money { out: number; in: number; before: number; after: number; unknown: number; limit: number | null; tier: "room" | "over" | "apron1" | "apron2" }
export interface TeamRules { team: number; checks: Check[]; money: Money | null }
export interface RuleReport { verdict: Verdict; teams: TeamRules[]; general: Check[] }

/** Per-game team totals at projected minutes. */
export interface Totals { off: number; def: number; tpm: number; tpPct: number | null; ast: number; tov: number; reb: number; orb: number; age: number; depth: number; G: number; F: number; C: number }
export interface Factor { key: string; label: string; before: string; after: string; /** -100 to 100: size on the shared scale, positive is good. */ size: number; text: string }
export interface RosterLine { id: number; min: number; starter: boolean; isNew: boolean }
export interface TeamReport {
  team: number; grade: string; score: number; points: number; low: number; high: number; wins: number; later: number; surplus: number | null;
  parts: { label: string; weight: number; z: number; text: string }[];
  summary: string[];
  notes: string[]; lineup: { before: number[]; after: number[] };
  /** Free members see the first two. */
  factors: Factor[];
  /** Pro. Null when the viewer's plan does not include it. */
  detail: { rosterBefore: RosterLine[]; rosterAfter: RosterLine[]; odds: { before: Odds; after: Odds } | null } | null;
}
export interface Odds { wins: number; playoffs: number; title: number }
/** What the page needs to show a player before anything is worked out. */
export interface TradeCard { id: number; name: string; team: number; pos: string; age: number | null; num: string | null; status: string | null; pay: number | null; through: number | null; src: TradePlayer["src"]; twoWay: boolean; held: boolean; nba: number | null; s: { last: boolean; gp: number; mpg: number; ppg: number; rpg: number; apg: number; ts: number; off: number; def: number } | null }
export interface TradeResult { rules: RuleReport; reports: TeamReport[]; pro: boolean }
