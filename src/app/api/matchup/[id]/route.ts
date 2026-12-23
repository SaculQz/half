import { phases, swings, trends, type Advanced } from "@/lib/advanced";
import { getGames, getMatchup, getTeams, getTrade } from "@/lib/data";
import { currentUser, handle, HttpError, isPro } from "@/lib/play/server";
export const dynamic = "force-dynamic";
/** The deeper look at one game. Part of Pro. Only before a game ends, because it uses the teams' numbers as they are now. */
export const GET = (_: Request, { params }: { params: Promise<{ id: string }> }) => handle(async (): Promise<Advanced> => {
  const { id } = await params, doc = /^\d{6,12}$/.test(id) ? await getMatchup(id) : null;
  if (!doc) throw new HttpError(404, "There is no such game.");
  if (!isPro(await currentUser())) throw new HttpError(402, "Advanced matchup analysis is part of Pro.");
  const [{ teams, metrics }, { games }, trade] = await Promise.all([getTeams(), getGames(), getTrade()]);
  const g = { ...doc.game, ...games.find((x) => x.gameId === doc.game.gameId) }, home = teams.find((t) => t.id === g.home)!, away = teams.find((t) => t.id === g.away)!;
  if (g.final) throw new HttpError(404, "This game is over.");
  const side = (t: typeof home, s: typeof doc.home, p: number) => swings(t.id, s.players, trade?.players.filter((x) => x.team === t.id) ?? [], t.record.w + t.record.l, p);
  return { phases: phases(home, away, teams, metrics), trends: [...trends(away, teams, metrics), ...trends(home, teams, metrics)], swings: g.homeProb === null ? [] : [...side(away, doc.away, 1 - g.homeProb), ...side(home, doc.home, g.homeProb)] };
});
