import { NextResponse } from "next/server";
import { getMatchup, getTeams, getTrade } from "@/lib/data";
import { buildTracker, type Season } from "@/lib/game-tracker";
import { currentUser, handle, HttpError, isPro, proOpen } from "@/lib/play/server";
import { fetchEspn, shared } from "@/lib/shared-source";
import type { Tracker } from "@/lib/tracker-types";
export const dynamic = "force-dynamic";

const shareFor = (next: number | null) => (next === null ? 600_000 : next <= 12_000 ? 8_000 : 15_000);
/** ESPN's file for one game, worked into the tracker once and shared by everyone watching it. */
const read = shared<Tracker>(async (id, now) => {
  const [doc, { teams }, trade] = await Promise.all([getMatchup(id), getTeams(), getTrade()]);
  const find = (n: number) => { const t = teams.find((x) => x.id === n)!; return { id: t.id, name: t.name, season: { ortg: t.values.ortg, drtg: t.values.drtg, efg: t.values.efg, fgp: t.values.fgp, tpp: t.values.tpp } }; };
  const home = find(doc!.game.home), away = find(doc!.game.away);
  const players = new Map<number, Season>((trade?.players ?? []).flatMap((p) => (p.s && p.s.y === trade!.season ? [[p.id, { gp: p.s.gp, mpg: p.s.mpg, ppg: p.s.ppg }] as const] : [])));
  const { body, asOf } = await fetchEspn(`https://site.api.espn.com/apis/site/v2/sports/basketball/nba/summary?event=${id}`, fetch, now);
  const out = buildTracker(body, { home, away, season: { home: home.season, away: away.season }, players }, asOf);
  return { doc: out, share: shareFor(out.nextMs) };
});

/** The Live Game Tracker. Part of Pro, checked here and not only on the page. */
export const GET = (_: Request, { params }: { params: Promise<{ id: string }> }) => handle(async () => {
  const { id } = await params;
  if (!/^\d{6,12}$/.test(id) || !(await getMatchup(id))) throw new HttpError(404, "There is no such game.");
  if (!isPro(await currentUser())) throw new HttpError(402, "The Live Game Tracker is part of Pro.");
  let doc: Tracker;
  try { doc = await read(id); } catch (e) { console.error("tracker:", e instanceof Error ? e.message : e); throw new HttpError(502, "Live statistics are unavailable right now."); }
  // While Pro is open to everyone the answer is the same for all, so the CDN may share it. Otherwise it is for this member only.
  return NextResponse.json(doc, { headers: proOpen() ? { "Cache-Control": "public, max-age=0, must-revalidate", "CDN-Cache-Control": `public, max-age=${doc.stale ? 2 : Math.min(60, shareFor(doc.nextMs) / 1000)}` } : { "Cache-Control": "private, no-store" } });
});
