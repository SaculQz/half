import type { Metadata } from "next";
import Link from "next/link";
import { Standings } from "@/components/standings";
import { PageTitle } from "@/components/ui";
import { getMeta, getTeams } from "@/lib/data";
import { day, seasonLabel } from "@/lib/format";

export const revalidate = 300;
export const metadata: Metadata = { title: "Standings" };

export default async function StandingsPage() {
  const [{ teams, season }, meta] = await Promise.all([getTeams(), getMeta()]);
  return (
    <div className="space-y-6">
      <PageTitle title="Standings" >{seasonLabel(season)} season</PageTitle>
      <div className="flex flex-wrap gap-x-6 gap-y-2 text-[15px] text-soft">
        <span className="flex items-center gap-2"><i className="h-4 w-1.5 rounded-full bg-blue" />Playoffs (1 to 6)</span>
        <span className="flex items-center gap-2"><i className="h-4 w-1.5 rounded-full bg-violet" />Play-in (7 to 10)</span></div>
      <Standings teams={teams} />
      <Link href="/teams" className="flex items-center justify-between gap-4 rounded-2xl border border-line bg-panel p-4 hover:bg-raised"><span><span className="block text-lg font-extrabold">Team stats</span><span className="text-[15px] text-soft">Offense, defense, shooting and more for all 30 teams</span></span><span aria-hidden className="text-2xl text-dim">›</span></Link>
      <p className="text-[14px] text-dim">Ties are ordered by wins only. The league&rsquo;s full tiebreakers are not applied. Results through {day(meta.dataThrough)}.</p>
    </div>
  );
}
