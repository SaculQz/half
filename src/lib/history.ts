import type { LogoTeam } from "@/components/team-logo";
import type { TeamYear } from "./sim/types";
import type { Team } from "./types";

/** A team from any season, with the name and colours it used at the time. */
export const lookOf = (y: TeamYear, now: Team): LogoTeam & { name: string } => (y.color ? { abbr: y.abbr!, logo: "", color: y.color, altColor: "#c0c5e4", name: y.name } : { abbr: now.abbr, logo: now.logo, color: now.color, altColor: now.altColor, name: y.name });
export const FIN = { champion: "Champions", finals: "Lost in the Finals", playoffs: "Made the playoffs", missed: "Missed the playoffs" } as const;

export interface PastPlayer { id: number; name: string; team: number; gp: number; ppg: number; rpg: number; apg: number }
/** The highest averages among players who appeared in at least 70% of their team's games. */
export function leadersOf(players: PastPlayer[], teams: TeamYear[], key: "ppg" | "rpg" | "apg", n = 5): PastPlayer[] {
  const games = new Map(teams.map((t) => [t.id, t.w + t.l]));
  return players.filter((p) => p.gp >= 0.7 * (games.get(p.team) ?? Infinity)).sort((a, b) => b[key] - a[key] || a.name.localeCompare(b.name)).slice(0, n);
}
/** Titles per franchise, most first. */
export function titles(teams: TeamYear[]): { id: number; years: number[] }[] {
  const by = new Map<number, number[]>();
  for (const t of teams) if (t.fin === "champion") by.set(t.id, [...(by.get(t.id) ?? []), t.y]);
  return [...by].map(([id, years]) => ({ id, years: years.sort((a, b) => a - b) })).sort((a, b) => b.years.length - a.years.length || b.years.at(-1)! - a.years.at(-1)!);
}
