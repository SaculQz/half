import "server-only";
import { cache } from "react";
import { getSim, getTeams } from "../data";
import { simulateSeason, type SeasonResult } from "./season";

const r4 = (x: number) => Math.round(x * 1e4) / 1e4;
/** The standard 10,000-season run. Pages that show it are cached, so it is only worked out when the data changes. */
export const baseline = cache(async () => {
  const [sim, { teams }] = await Promise.all([getSim(), getTeams()]);
  if (!sim) return null;
  const r = simulateSeason(sim, 10_000, 20270);
  const result: SeasonResult = { ...r, teams: r.teams.map((t) => ({ ...t, dist: t.dist.map(r4), seeds: t.seeds.map(r4) })) };
  return { sim, teams, result };
});
