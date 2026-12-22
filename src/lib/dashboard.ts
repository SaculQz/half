import "server-only";
import { getGames, getGems, getPlayer, getSim, getTeam, getTeams } from "./data";
import { standard } from "./sim/standard";

export interface DashTeam { id: number; next: { gameId: number; tip: string; home: boolean; opp: number; prob: number | null } | null; more: { net: number | null; last10: number | null; wins: number | null; playoffs: number | null; title: number | null; out: { name: string; status: string }[] } | null }
export interface DashPlayer { id: number; name: string; team: number; jersey: string | null; ppg: number; rpg: number; apg: number; more: { last: { d: string; o: number | null; h: boolean; w: boolean; pts: number; reb: number; ast: number; min: number }[]; recent: number; earlier: number; impact: number; score: number } | null }
export interface Dashboard { teams: DashTeam[]; players: DashPlayer[]; pro: boolean }

/** A member's teams and players. The forecasts, odds and form are only looked up, and only sent, for Pro. */
export async function dashboard(fav: { teams: number[]; players: number[] }, pro: boolean): Promise<Dashboard> {
  const [{ games }, { teams }, gems, sim] = await Promise.all([getGames(), getTeams(), getGems(), pro ? getSim() : null]);
  const season = sim && standard(sim), now = Date.now();
  const T = await Promise.all(fav.teams.slice(0, 30).flatMap((id) => {
    const t = teams.find((x) => x.id === id);
    return t ? [(async (): Promise<DashTeam> => {
      const n = t.next[0], g = games.filter((x) => (x.home === id || x.away === id) && !x.final && new Date(x.tip).getTime() > now - 3 * 3_600_000).sort((a, b) => a.tip.localeCompare(b.tip))[0];
      const next = g ? { gameId: g.gameId, tip: g.tip, home: g.home === id, opp: g.home === id ? g.away : g.home, prob: pro && g.homeProb !== null ? (g.home === id ? g.homeProb : 1 - g.homeProb) : null } : n ? { gameId: 0, tip: n.tip, home: n.home, opp: n.opp, prob: null } : null;
      if (!pro) return { id, next, more: null };
      const o = season?.teams.find((x) => x.id === id), doc = await getTeam(t.slug);
      return { id, next, more: { net: t.values.net, last10: t.last10?.net ?? null, wins: o?.wins ?? null, playoffs: o?.playoffs ?? null, title: o?.title ?? null, out: (doc?.roster ?? []).filter((p) => p.status && p.status !== "Available").sort((a, b) => b.minutes - a.minutes).slice(0, 4).map((p) => ({ name: p.name, status: p.status! })) } };
    })()] : [];
  }));
  const P = await Promise.all(fav.players.slice(0, 30).flatMap((id) => {
    const p = gems?.players.find((x) => x.id === id);
    return p ? [(async (): Promise<DashPlayer> => {
      const base = { id, name: p.name, team: p.team, jersey: p.jersey, ppg: p.ppg, rpg: p.rpg, apg: p.apg };
      const doc = pro ? await getPlayer(String(id)) : null;
      return { ...base, more: doc && { last: doc.games.slice(-5).map(({ d, o, h, w, pts, reb, ast, min }) => ({ d, o, h, w, pts, reb, ast, min })), recent: doc.recent.pts, earlier: doc.earlier.pts, impact: p.impact, score: p.score } };
    })()] : [];
  }));
  return { teams: T, players: P, pro };
}
