/** What each plan costs and includes. Prices can be changed with PRICE_MONTHLY and PRICE_YEARLY, in cents. */
export type Limit = "practice" | "saved_trade" | "saved_comparison" | "sim_runs" | "past_seasons" | "trade_teams" | "reports";
export type Limits = Record<Limit, number | null>;
/** Null means no limit. Members' limits come from the plan_limits table; these are for guests and as a fallback. */
export const DEFAULTS: Record<"free" | "pro", Limits> = {
  free: { practice: 3, saved_trade: 5, saved_comparison: 3, sim_runs: 1000, past_seasons: 5, trade_teams: 2, reports: 0 },
  pro: { practice: null, saved_trade: null, saved_comparison: null, sim_runs: 10000, past_seasons: null, trade_teams: 4, reports: 40 },
};
export interface Prices { month: number; year: number }
export const saving = (p: Prices) => ({ cents: Math.max(0, 12 * p.month - p.year), percent: Math.max(0, Math.round((1 - p.year / (12 * p.month)) * 100)) });
export const dollars = (cents: number) => `$${(cents / 100).toFixed(2)}`;
export const within = (n: number, limit: number | null) => limit === null || n <= limit;

const n = (x: number | null, unit = "") => (x === null ? "Unlimited" : `${x.toLocaleString("en-US")}${unit}`);
export type Cell = string | boolean;
/** The comparison table. Only things that exist on the site belong here. */
export const compare = (free: Limits = DEFAULTS.free, pro: Limits = DEFAULTS.pro, accounts = false): { group: string; rows: [string, Cell, Cell][] }[] => [
  { group: "Matchups and standings", rows: [["Pregame win chances, form, injuries and head-to-head", true, true], ["Live scores and game clocks", true, true], ["Live performance percentages", false, true], ["Live Game Tracker: momentum graphs, runs, players and win probability graphs", false, true], ["Standings and team pages", true, true], ["Advanced matchup analysis", false, true]] },
  { group: "Games", rows: [["Six daily challenges, streaks and badges", true, true], ["Practice rounds", `${free.practice} a day`, n(pro.practice)], ["Custom quizzes", false, true], ["Archived challenges", false, true], ...(accounts ? [["Profile, achievements and drawn avatars", true, true], ["Pro avatars and banners", false, true]] as [string, Cell, Cell][] : []), ["Survival mode", false, true], ["Advanced personal stats", false, true]] },
  { group: "Gems", rows: [["Gem list, scores and written reports", true, true], ["Full player percentiles", "Preview", true], ["Player comparison", "Two players", "Three, in full depth"], ["Saved comparisons", n(free.saved_comparison), n(pro.saved_comparison)], ["Scouting reports (PDF)", false, true]] },
  { group: "More", rows: [["Favorites", true, true], ["Personal dashboard", "Next games", true], ["Trade Lab", "Two teams", `Up to ${pro.trade_teams}, full report`], ["Saved trades", n(free.saved_trade), n(pro.saved_trade)]] },
];
