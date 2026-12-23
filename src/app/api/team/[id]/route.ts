import { getGames, getPastTeams, getTeam, getTeams } from "@/lib/data";
export const revalidate = 600;
export const generateStaticParams = () => [];
/** What a fan's profile shows about their team: the latest result, the next game, who is hurt, and past glory. */
export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const id = Number((await params).id), [{ teams }, { games }, past] = await Promise.all([getTeams(), getGames(), getPastTeams()]), t = teams.find((x) => x.id === id);
  if (!t) return Response.json({ error: "There is no such team." }, { status: 404 });
  const doc = await getTeam(t.slug), mine = past.filter((x) => x.id === id), last = doc?.games.at(-1), first = doc?.games[0], recent = last && first && first.date > last.date ? first : last, best = [...mine].sort((a, b) => b.w / (b.w + b.l) - a.w / (a.w + a.l))[0];
  const next = t.next.find((n) => new Date(n.tip).getTime() > Date.now() - 3 * 3_600_000), g = next && games.find((x) => x.gameId === next.gameId);
  return Response.json({ record: `${t.record.w}-${t.record.l}`, seed: t.record.seed, conference: t.conference, streak: t.record.streak, last: recent ? { gameId: recent.gameId, date: recent.date, home: recent.home, opp: recent.opp, won: recent.won, pf: recent.pf, pa: recent.pa } : null, next: next ? { gameId: g ? next.gameId : 0, tip: next.tip, home: next.home, opp: next.opp } : null,
    hurt: (doc?.roster ?? []).filter((p) => p.status && p.status !== "Available").sort((a, b) => b.minutes - a.minutes).slice(0, 5).map((p) => ({ name: p.name, status: p.status })), titles: mine.filter((x) => x.fin === "champion").map((x) => x.y), finals: mine.filter((x) => x.fin === "finals").length, best: best ? { y: best.y, name: best.name, w: best.w, l: best.l } : null, since: Math.min(...past.map((x) => x.y)) });
}
