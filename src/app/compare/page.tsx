import type { Metadata } from "next";
import { ComparePage } from "@/components/more/compare";
import { Empty, PageTitle } from "@/components/ui";
import { getGems, getTeams } from "@/lib/data";
export const revalidate = 300;
export const metadata: Metadata = { title: "Player Comparison", description: "Compare NBA players side by side on scoring, shooting, defense and impact." };
export default async function Page() {
  const [doc, { teams }] = await Promise.all([getGems(), getTeams()]);
  return <div className="space-y-6"><PageTitle title="Player Comparison" />{doc ? <ComparePage players={doc.players} teams={teams} /> : <Empty title="Not enough games yet">Comparisons open about three weeks into the season.</Empty>}</div>;
}
