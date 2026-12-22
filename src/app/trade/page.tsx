import type { Metadata } from "next";
import { TradeLab } from "@/components/trade/lab";
import { Empty, PageTitle } from "@/components/ui";
import { getTeams, getTrade } from "@/lib/data";
import { toCard } from "@/lib/trade/server";

export const revalidate = 1800;
export const metadata: Metadata = { title: "Trade Lab", description: "Build NBA trades between two, three or four teams, check them against the salary cap rules and see a grade for each side." };

export default async function TradePage() {
  const [doc, { teams }] = await Promise.all([getTrade(), getTeams()]);
  return (
    <div className="space-y-6">
      <PageTitle title="Trade Lab">Build a deal, check it against the cap, and see who comes out ahead.</PageTitle>
      {doc ? <TradeLab cards={doc.players.map((p) => toCard(p, doc))} teams={teams} rules={doc.rules} season={doc.season} check={doc.check} /> : <Empty title="Not ready yet">Rosters and salaries load with the next data update.</Empty>}
    </div>
  );
}
