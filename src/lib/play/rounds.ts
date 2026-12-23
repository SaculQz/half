import type { Level, Mode, Options } from "./types.ts";

/** Round names. "2026-12-22" is that day's daily. "r-k3x9q2" is a practice or friend round, optionally with choices. */
export interface Round { id: string; day: string | null; seed: string; options: Options }
export const CATS = ["Season leaders", "Champions", "Draft", "Careers", "Big games", "Teams"] as const;
const slug = (s: string) => s.toLowerCase().replace(/ /g, "_");
export const LEVELS: Level[] = ["easy", "medium", "hard"];

/** Trivia from one stretch of NBA history, by the season or year a question names. */
export const SETS: { key: string; name: string; line: string; from?: number; to?: number; cat?: (typeof CATS)[number]; color: string }[] = [
  { key: "nineties", name: "Late ’90s", line: "1996 to 2000", from: 1996, to: 2000, color: "#ff6b57" },
  { key: "aughts", name: "The 2000s", line: "2001 to 2010", from: 2001, to: 2010, color: "#4bb4ff" },
  { key: "tens", name: "The 2010s", line: "2011 to 2020", from: 2011, to: 2020, color: "#ffb52e" },
  { key: "twenties", name: "The 2020s", line: "2021 to now", from: 2021, to: 9999, color: "#2fd3a3" },
  { key: "finals", name: "Finals History", line: "Champions and Finals heroes", cat: "Champions", color: "#ffd84a" },
  { key: "nights", name: "Big Nights", line: "Famous scoring games", cat: "Big games", color: "#b57bff" },
];
/** The year a question is about. A season counts as the year it ended. */
export function yearOf(q: string): number | null {
  if (/\bthrough \d{4}/.test(q)) return null;                // about a whole career so far, not about a year
  const s = /\b(\d{4})[–-]\d\d\b/.exec(q);
  if (s) return Number(s[1]) + 1;
  const y = q.match(/\b(?:19|20)\d\d\b/g);
  return y ? Number(y.at(-1)) : null;
}

export function parseRound(id: string): Round | null {
  if (/^\d{4}-\d\d-\d\d$/.test(id) && !Number.isNaN(Date.parse(`${id}T00:00:00Z`)) && new Date(`${id}T00:00:00Z`).toISOString().startsWith(id)) return { id, day: id, seed: id, options: {} };
  const m = /^r-([a-z0-9]{4,12})(?:\.c-([a-z_]+))?(?:\.l-([a-z]+))?(?:\.t-(\d{1,2}))?(?:\.h-([a-z]+))?$/.exec(id);
  if (!m) return null;
  const cat = m[2] && CATS.find((c) => slug(c) === m[2]), level = m[3] && LEVELS.find((l) => l === m[3]), team = m[4] ? Number(m[4]) : undefined, set = m[5] && SETS.find((x) => x.key === m[5])?.key;
  if ((m[5] && !set) || (m[2] && !cat) || (m[3] && !level) || (team !== undefined && (team < 1 || team > 30))) return null;
  return { id, day: null, seed: m[1], options: { ...(cat && { cat }), ...(level && { level }), ...(team && { team }), ...(set && { set }) } };
}
export const roundId = (seed: string, o: Options = {}) => `r-${seed}${o.cat ? `.c-${slug(o.cat)}` : ""}${o.level ? `.l-${o.level}` : ""}${o.team ? `.t-${o.team}` : ""}${o.set ? `.h-${o.set}` : ""}`;
export const newSeed = () => Array.from({ length: 7 }, () => "abcdefghijkmnpqrstuvwxyz23456789"[Math.floor(Math.random() * 32)]).join("");
export const isCustom = (o: Options) => Boolean(o.cat || o.level || o.team || o.set);

/** The first day of daily challenges. Nothing before it is in the archive. */
export const FIRST_DAY = "2026-12-22";
export const etDay = (now = new Date()) => new Intl.DateTimeFormat("en-CA", { timeZone: "America/New_York", year: "numeric", month: "2-digit", day: "2-digit" }).format(now);
export const addDays = (d: string, n: number) => new Date(Date.parse(`${d}T00:00:00Z`) + n * 864e5).toISOString().slice(0, 10);

export const INFO: Record<Mode, { name: string; line: string; how: string; color: string; deep: string }> = {
  trivia: { name: "Daily Trivia", line: "Ten questions, four choices each", how: "Ten questions that get harder as you go. Each right answer is worth 10 points.", color: "#ffb52e", deep: "#7a3b00" },
  mystery: { name: "Mystery Player", line: "Six guesses to name him", how: "Every guess opens another clue. Solve it early for more points.", color: "#b57bff", deep: "#3d1a86" },
  grid: { name: "NBA Grid", line: "Nine squares, nine guesses", how: "Name a player who fits both the row and the column. Each player counts once, and only seasons since 1996–97 count.", color: "#2fd3a3", deep: "#06564a" },
  duel: { name: "Higher or Lower", line: "How long can you last?", how: "Is the second player's number higher or lower? One miss ends the run.", color: "#ff6b57", deep: "#7d1626" },
  career: { name: "Career Path", line: "Five careers to recognize", how: "Work out who he is from the teams he played for. Three tries each, with a hint after every miss.", color: "#4bb4ff", deep: "#0b3f86" },
  five: { name: "Starting Five", line: "Fill in the lineup", how: "Name all five starters. Five wrong guesses and the round is over.", color: "#ff7ac0", deep: "#7c1257" },
  survival: { name: "Survival", line: "Trivia until you miss", how: "Trivia questions keep coming, and getting harder, until your first wrong answer.", color: "#ffd84a", deep: "#5a4300" },
};
