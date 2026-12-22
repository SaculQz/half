import "server-only";
import { simulateSeason, type SeasonInput, type SeasonResult } from "./season";
import type { SimDoc } from "./types";

const RUNS = 2500, SEED = 20270;
let base: { key: string; r: SeasonResult } | null = null;
/** The season as it stands, simulated once per data update and kept in memory. */
export function standard(sim: SimDoc): SeasonResult {
  const key = `${sim.through}-${sim.games.length}`;
  if (base?.key !== key) base = { key, r: simulateSeason(sim, RUNS, SEED) };
  return base.r;
}
export const whatIf = (sim: SimDoc, adjust: SeasonInput["adjust"]) => simulateSeason({ ...sim, adjust }, RUNS, SEED);
