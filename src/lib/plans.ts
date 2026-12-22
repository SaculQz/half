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
export const compare = (free: Limits = DEFAULTS.free, pro: Limits = DEFAULTS.pro): { group: string; rows: [string, Cell, Cell][] }[] => [
  { group: "Games and forecasts", rows: [["Daily matchups, win chances and full analysis", true, true], ["Player and team stats, standings, head-to-head history", true, true], ["Pick history and model accuracy", true, true]] },
  { group: "Trade Lab", rows: [["Trades with grades and salary cap checks", "Two teams", `Up to ${pro.trade_teams} teams`], ["Offense and defense impact, projected starters", true, true], ["Full report: spacing, playmaking, rebounding, balance, depth, age", false, true], ["Projected minutes, win total and playoff odds after a trade", false, true], ["Saved trades", n(free.saved_trade), n(pro.saved_trade)]] },
  { group: "Hidden Gems", rows: [["Gem list, filters and written reports", true, true], ["Every percentile against the league", "Preview", true], ["Player comparison", "Two players, main stats", "Three players, every percentile"], ["Saved comparisons", n(free.saved_comparison), n(pro.saved_comparison)], ["Scouting reports to download (PDF)", false, true]] },
  { group: "Simulator", rows: [["Season and playoff simulations", `${n(free.sim_runs)} at a time`, `${n(pro.sim_runs)} at a time`], ["Title and injury what-ifs over a season", false, true], ["Dream matchups and custom lineups", `Last ${free.past_seasons} seasons`, "Back to 1996–97"]] },
  { group: "NBA Games", rows: [["All six daily challenges, streaks and badges", true, true], ["Leaderboards and friends", true, true], ["Practice rounds", `${free.practice} a day`, n(pro.practice)], ["Archive of past dailies", false, true], ["Survival mode", false, true], ["Choose your own categories and difficulty", false, true], ["Advanced personal stats", false, true]] },
  { group: "Your account", rows: [["Favorite teams and players", true, true], ["Dashboard with your teams' forecasts and your players' form", "Next games", true], ["No ads", true, true]] },
];
