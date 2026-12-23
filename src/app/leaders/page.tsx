import type { Metadata } from "next";
import { Leaders } from "@/components/more/leaders";
import { Empty, PageTitle } from "@/components/ui";
import { getGems, getMeta, getTeamMap, getTrade } from "@/lib/data";
import { day, seasonLabel } from "@/lib/format";
import { BOARDS, leaders } from "@/lib/leaders";
export const revalidate = 1800;
export const metadata: Metadata = { title: "Leaderboards", description: "This season's NBA leaders in points, rebounds, assists, steals, blocks, threes, shooting and impact." };
export default async function Page() {
  const [doc, gems, teams, meta] = await Promise.all([getTrade(), getGems(), getTeamMap(), getMeta()]);
  if (!doc) return <div className="space-y-6"><PageTitle title="Leaderboards" /><Empty title="Not ready yet">Leaders load with the next data update.</Empty></div>;
  const pages = new Set(gems?.players.map((p) => p.id)), games = Object.fromEntries(Object.values(teams).map((t) => [t.id, t.record.w + t.record.l]));
  const boards = BOARDS.map((b) => ({ key: b.key, label: b.label, unit: b.unit, note: b.note, plus: Boolean(b.plus), rows: leaders(doc.players, doc.season, games, b).map((p) => ({ ...p, nba: p.nba && pages.has(p.nba) ? p.nba : null })) }));
  return <div className="space-y-6"><PageTitle title="Leaderboards" aside={<p className="text-[15px] text-dim">Results through {day(meta.dataThrough)}</p>}>{seasonLabel(doc.season)} leaders</PageTitle><Leaders boards={boards} teams={teams} nums={Object.fromEntries(doc.players.map((p) => [p.id, p.num]))} /></div>;
}
