import "server-only";
import { getSim, getTeams, getTrade } from "../data";
import { HttpError } from "../play/server";
import { simulateSeason, type SeasonInput, type SeasonResult } from "../sim/season";
import { report } from "./analyze";
import { checkRules } from "./rules";
import { clean, readTrade } from "./share";
import type { Odds, TradeCard, TradeDoc, TradePlayer, TradeResult } from "./types";

export const toCard = (p: TradePlayer, d: TradeDoc): TradeCard => ({
  id: p.id, name: p.name, team: p.team, pos: p.pos, age: p.age, num: p.num, status: p.status, pay: p.pay, src: p.src, twoWay: p.twoWay, held: p.flags.includes("held"), nba: p.nba,
  through: p.years && !p.flags.includes("held") ? d.season + p.years - 1 : null,
  s: p.s && { last: p.s.y !== d.season, gp: p.s.gp, mpg: p.s.mpg, ppg: p.s.ppg, rpg: p.s.rpg, apg: p.s.apg, ts: p.s.ts, off: p.s.off, def: p.s.def },
});

const RUNS = 2500, SEED = 20270;
let base: { key: string; r: SeasonResult } | null = null;
function seasons(input: SeasonInput & { through: string }, adjust: SeasonInput["adjust"]) {
  if (base?.key !== input.through) base = { key: input.through, r: simulateSeason(input, RUNS, SEED) };
  return { before: base.r, after: simulateSeason({ ...input, adjust }, RUNS, SEED) };
}

export async function analyzeTrade(input: { teams?: unknown; moves?: unknown }, pro: boolean): Promise<TradeResult> {
  const raw = Array.isArray(input.teams) && Array.isArray(input.moves) ? readTrade(input.teams.join(","), input.moves.map((m) => `${m?.id}-${m?.to}`).join(",")) : null;
  if (!raw) throw new HttpError(400, "That trade could not be read.");
  if (raw.teams.length > 2 && !pro) throw new HttpError(402, "Trades between three or four teams are part of Pro.");
  const [doc, { teams }, sim] = await Promise.all([getTrade(), getTeams(), getSim()]);
  if (!doc) throw new HttpError(503, "Rosters are not loaded yet. Try again later.");
  const byTeam = new Map(teams.map((t) => [t.id, t]));
  if (!raw.teams.every((t) => byTeam.has(t))) throw new HttpError(400, "That trade could not be read.");
  const trade = clean(raw, new Map(doc.players.map((p) => [p.id, p])));
  if (!trade.moves.length) throw new HttpError(400, "Add at least one player to the trade.");
  const left = (t: number) => sim?.games.filter((g) => g[0] === t || g[1] === t).length ?? 82 - byTeam.get(t)!.record.w - byTeam.get(t)!.record.l;
  const reports = trade.teams.map((t) => report(t, trade, doc, byTeam.get(t)!.name, left(t)));
  if (!pro) return { rules: checkRules(trade, doc), reports: reports.map((r) => ({ ...r, factors: r.factors.slice(0, 2), detail: null })), pro };
  if (sim) {
    const run = seasons(sim, reports.map((r) => ({ team: r.team, points: r.points, games: Infinity })));
    const odds = (r: SeasonResult, t: number): Odds => { const x = r.teams.find((y) => y.id === t)!; return { wins: x.wins, playoffs: x.playoffs, title: x.title }; };
    for (const r of reports) r.detail!.odds = { before: odds(run.before, r.team), after: odds(run.after, r.team) };
  }
  return { rules: checkRules(trade, doc), reports, pro };
}
