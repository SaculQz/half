import { SIMULATOR } from "@/lib/features";
import { getSim } from "@/lib/data";
import { body, currentUser, handle, HttpError, isPro, limitFor } from "@/lib/play/server";
import { simulateSeason, type SeasonInput } from "@/lib/sim/season";
export const dynamic = "force-dynamic";
export const maxDuration = 30;
/** Season simulations beyond the free ones run here, so the plan is checked where it cannot be changed. */
export const POST = (req: Request) => handle(async () => {
  if (!SIMULATOR) throw new HttpError(404, "There is no such page.");
  const b = await body<{ sims?: unknown; seed?: unknown; adjust?: { team?: unknown; points?: unknown; games?: unknown }[] }>(req), user = await currentUser(), max = limitFor(user, "sim_runs") ?? 10_000;
  const sims = Number(b.sims), adjust = Array.isArray(b.adjust) ? b.adjust : [];
  if (!Number.isInteger(sims) || sims < 1 || sims > 10_000 || adjust.length > 4) throw new HttpError(400, "That simulation could not be run.");
  if (sims > max || (adjust.length && !isPro(user))) throw new HttpError(402, "This simulation is part of Pro.");
  const sim = await getSim();
  if (!sim) throw new HttpError(503, "The simulator is not ready yet.");
  const ids = new Set(sim.teams.map((t) => t.id));
  const clean: SeasonInput["adjust"] = adjust.map((a) => {
    const games = a.games === null || a.games === "all" ? Infinity : Number(a.games), points = Number(a.points), team = Number(a.team);
    if (!ids.has(team) || !(Math.abs(points) <= 30) || !(games >= 0)) throw new HttpError(400, "That simulation could not be run.");
    return { team, points, games };
  });
  return simulateSeason({ ...sim, adjust: clean }, sims, Number.isInteger(b.seed) ? (b.seed as number) : 1);
});
