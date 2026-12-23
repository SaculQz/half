import type { Metadata } from "next";
import { Players } from "@/components/more/players";
import { Empty, PageTitle } from "@/components/ui";
import { getGems, getTeams, getTrade } from "@/lib/data";
export const revalidate = 1800;
export const metadata: Metadata = { title: "Player Directory", description: "Every player on an NBA roster, with this season's numbers." };
export default async function Page() {
  const [doc, gems, { teams }] = await Promise.all([getTrade(), getGems(), getTeams()]), pages = new Set(gems?.players.map((p) => p.id));
  return <div className="space-y-6"><PageTitle title="Player Directory" />{doc ? <Players teams={teams} players={doc.players.map((p) => ({ id: p.id, name: p.name, team: p.team, pos: p.pos, age: p.age, num: p.num, status: p.status, page: p.nba && pages.has(p.nba) ? p.nba : null, s: p.s && { last: p.s.y !== doc.season, ppg: p.s.ppg, rpg: p.s.rpg, apg: p.s.apg } }))} /> : <Empty title="Not ready yet">Rosters load with the next data update.</Empty>}</div>;
}
