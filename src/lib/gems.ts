export const CATEGORIES = [
  { key: "underrated", label: "Underrated", blurb: "Big impact, small headlines" },
  { key: "breakout", label: "Breakouts", blurb: "25 or younger, with a bigger role and better numbers than last season" },
  { key: "rookie", label: "Improving rookies", blurb: "Better in the second half of their games than the first" },
  { key: "defender", label: "Defensive specialists", blurb: "Top 15% defensive impact, and either young or improving" },
  { key: "hot", label: "Trending up", blurb: "Last 10 games clearly better than the ones before" },
  { key: "bench", label: "Bench", blurb: "Strong impact while starting less than 40% of the time" },
  { key: "efficient", label: "Sharper shooting", blurb: "Shooting clearly better over the last 15 games" },
] as const;
export type Category = (typeof CATEGORIES)[number]["key"];
export type Part = "impact" | "overlooked" | "form" | "growth" | "efficiency";
export const PARTS: { key: Part; label: string; what: string }[] = [
  { key: "impact", label: "Impact", what: "Percentile of the points per 100 possessions he is worth to his team" },
  { key: "overlooked", label: "Overlooked", what: "How far his impact runs ahead of his scoring, minutes and shot share" },
  { key: "form", label: "Form", what: "Last 10 games against his earlier games, allowing for his usual ups and downs" },
  { key: "growth", label: "Growth", what: "Impact against last season. For rookies, second half of games against first" },
  { key: "efficiency", label: "Efficiency", what: "True shooting in his last 15 games against his earlier games" },
];

export interface GemCard {
  id: number; name: string; team: number; pos: string; age: number | null; exp: number | null; height: string | null; jersey: string | null;
  score: number; rank: number | null; star: boolean; tags: Category[]; gp: number; starts: number; min: number; mpg: number; ppg: number; rpg: number; apg: number;
  ts: number; usage: number; impact: number; off: number; def: number; parts: Record<Part, number | null>; profile: number; pImpact: number;
  z: { form: number | null; ts: number | null; half: number | null }; growth: number | null; role: number | null; spark: (number | null)[]; lines: Partial<Record<Category, string>>;
}
export interface PastGem { season: number; name: string; team: number; score: number; mpg: number; mpgAfter: number; ppg: number; ppgAfter: number }
export interface GemsDoc {
  season: number; through: string; weights: Record<Part, number>; leagueTs: number; rules: { games: number; minutes: number; star: number };
  impactTest: { learnedFrom: number; lineups: number; possessions: number; seasons: [number, number]; slope: number; corr: number; corrBig: number; bigLineups: number };
  check: { seasons: [number, number]; top: { n: number; minutes: number; level: number }; rest: { n: number; minutes: number; level: number }; past: PastGem[] } | null;
  players: GemCard[];
}
export interface PlayerGame { d: string; o: number | null; h: boolean; w: boolean; min: number; pts: number; reb: number; ast: number; stl: number; blk: number; fga: number; fta: number; gs: number }
export interface PlayerStat { key: string; label: string; value: number | null; pct: number | null }
export interface PlayerDoc {
  card: GemCard; explain: string[]; caution: string | null; leagueTs: number;
  official: { off: number | null; def: number | null; net: number | null; teamNet: number | null }; stats: PlayerStat[];
  recent: { games: number; pts: number; reb: number; ast: number; ts: number | null }; earlier: { pts: number; reb: number; ast: number; ts: number | null };
  lastSeason: { mpg: number; ppg: number; impact: number } | null; games: PlayerGame[];
}

/** G, F or C from strings like "G-F". The first letter is his main position. */
export const mainPos = (p: string) => (p[0] === "G" || p[0] === "F" || p[0] === "C" ? p[0] : "");

export interface GemFilter { category: Category | "all"; team: number; pos: string; age: string; minutes: string; sort: string }
const AGES: Record<string, (a: number) => boolean> = { "22": (a) => a <= 22, "25": (a) => a <= 25, "26": (a) => a >= 26 && a <= 29, "30": (a) => a >= 30 };
const MINUTES: Record<string, (m: number) => boolean> = { "15": (m) => m < 15, "24": (m) => m >= 15 && m < 24, "48": (m) => m >= 24 };
export function filterGems(players: GemCard[], f: GemFilter): GemCard[] {
  const by: Record<string, (p: GemCard) => number> = { score: (p) => p.score, impact: (p) => p.impact, form: (p) => p.z.form ?? -9, young: (p) => -(p.age ?? 99) };
  return players
    .filter((p) => !p.star && (f.category === "all" || p.tags.includes(f.category)) && (!f.team || p.team === f.team) && (!f.pos || p.pos.includes(f.pos))
      && (!f.age || (p.age !== null && AGES[f.age](p.age))) && (!f.minutes || MINUTES[f.minutes](p.mpg)))
    .sort((a, b) => by[f.sort](b) - by[f.sort](a) || b.score - a.score || a.id - b.id);
}
