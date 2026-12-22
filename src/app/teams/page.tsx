import type { Metadata } from "next";
import { Freshness } from "@/components/freshness";
import { TeamsTable } from "@/components/teams-table";
import { getMeta, getTeams } from "@/lib/data";
import { seasonLabel } from "@/lib/format";

export const revalidate = 300;
export const metadata: Metadata = { title: "Teams" };

export default async function TeamsPage() {
  const [{ teams, season }, meta] = await Promise.all([getTeams(), getMeta()]);
  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-end justify-between gap-4"><h1>{seasonLabel(season)} teams</h1><Freshness meta={meta} /></div>
      <TeamsTable teams={teams} />
    </div>
  );
}
