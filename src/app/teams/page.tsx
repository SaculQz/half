import type { Metadata } from "next";
import Link from "next/link";
import { LeagueMap } from "@/components/charts";
import { Freshness } from "@/components/freshness";
import { StatsTable } from "@/components/stats-table";
import { TeamLogo } from "@/components/team-logo";
import { PageTitle, Panel, Section } from "@/components/ui";
import { deepColor } from "@/lib/color";
import { getMeta, getTeams } from "@/lib/data";
import type { Team } from "@/lib/types";

export const revalidate = 300;
export const metadata: Metadata = { title: "Team stats" };

export default async function TeamsPage() {
  const [{ teams, metrics }, meta] = await Promise.all([getTeams(), getMeta()]);
  const lead = (k: string) => teams.find((t) => t.ranks[k] === 1);
  const leaders: [string, Team | undefined, string][] = [["Best offense", lead("ortg"), "ortg"], ["Best defense", lead("drtg"), "drtg"], ["Best shooting", lead("efg"), "efg"], ["Hottest, last 10", lead("netL10"), "netL10"]];
  return (
    <div className="space-y-12">
      <div className="space-y-6">
        <PageTitle title="Team stats" aside={<Freshness meta={meta} />} />
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">{leaders.map(([label, t, k]) => t && (
          <Link key={k} href={`/teams/${t.slug}`} className="relative overflow-hidden rounded-2xl p-4 transition-transform hover:-translate-y-1 sm:p-5" style={{ background: `linear-gradient(150deg, ${deepColor(t)}, var(--color-panel))` }}>
            <TeamLogo team={t} size={104} className="absolute -top-3 -right-5 opacity-90 sm:top-auto sm:-right-4 sm:-bottom-4" />
            <div className="text-[15px] text-white/85">{label}</div><div className="mt-1 text-lg font-extrabold">{t.name}</div><div className="score mt-4 text-4xl">{k === "netL10" && t.values[k]! > 0 ? "+" : ""}{t.values[k]?.toFixed(1)}</div></Link>))}</div>
      </div>
      <Section title="Who is good at both ends?" note="Teams toward the top right score well and defend well. Tap a logo to open its team page."><Panel className="p-2 sm:p-5"><div className="flex justify-between px-2 pb-1 text-[15px] font-semibold"><span>↑ Better defense</span><span className="text-good">Good at both</span></div><LeagueMap teams={teams} /><p className="px-2 text-right text-[15px] font-semibold">Better offense →</p></Panel></Section>
      <Section title="All 30 teams"><StatsTable teams={teams} metrics={metrics} /></Section>
    </div>
  );
}
