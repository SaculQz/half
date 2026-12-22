import type { Metadata } from "next";
import Link from "next/link";
import { Freshness } from "@/components/freshness";
import { TeamLogo } from "@/components/team-logo";
import { Form, PageTitle } from "@/components/ui";
import { deepColor } from "@/lib/color";
import { getMeta, getTeams } from "@/lib/data";
import { seasonLabel } from "@/lib/format";
import type { Team } from "@/lib/types";

export const revalidate = 300;
export const metadata: Metadata = { title: "Standings" };

export default async function StandingsPage() {
  const [{ teams, season }, meta] = await Promise.all([getTeams(), getMeta()]);
  return (
    <div className="space-y-6">
      <PageTitle title={`${seasonLabel(season)} standings`} aside={<Freshness meta={meta} />} />
      <div className="flex flex-wrap gap-x-6 gap-y-2 text-[15px] text-soft">
        <span className="flex items-center gap-2"><i className="h-4 w-1.5 rounded-full bg-blue" />Playoffs (1 to 6)</span>
        <span className="flex items-center gap-2"><i className="h-4 w-1.5 rounded-full bg-violet" />Play-in (7 to 10)</span></div>
      <div className="grid gap-6 xl:grid-cols-2">
        {(["East", "West"] as const).map((c) => <Conference key={c} name={c} teams={teams.filter((t) => t.conference === c).sort((a, b) => a.record.seed - b.record.seed)} />)}
      </div>
      <p className="text-[14px] text-dim">Ties are ordered by wins only. The league&rsquo;s full tiebreakers are not applied.</p>
    </div>
  );
}

function Conference({ name, teams }: { name: string; teams: Team[] }) {
  const lead = teams[0];
  return (
    <section className="overflow-hidden rounded-2xl border border-line bg-panel">
      <div className="relative flex items-center justify-between overflow-hidden px-5 py-4" style={{ background: `linear-gradient(100deg, ${deepColor(lead)}, var(--color-panel) 80%)` }}>
        <h2>{name}ern Conference</h2><TeamLogo team={lead} size={110} ghost className="absolute -top-5 right-2 opacity-30" /></div>
      <table className="num"><thead><tr className="text-right"><th className="w-10 py-2"></th><th className="text-left">Team</th><th className="px-1 sm:px-2">W</th><th className="px-1 sm:px-2">L</th><th className="hidden px-1.5 sm:table-cell">GB</th><th className="hidden px-1.5 sm:table-cell">Home</th><th className="hidden px-1.5 sm:table-cell">Away</th><th className="py-2 pr-4 pl-2">Last 5</th></tr></thead>
        <tbody>{teams.map((t) => { const s = t.record.seed; return (
          <tr key={t.id} className={`text-right transition-colors hover:bg-raised ${s === 7 || s === 11 ? "border-t-2 border-rule" : "border-t border-line"}`}>
            <td className="relative pr-1 pl-2.5 text-right font-bold text-soft"><i aria-hidden className={`absolute inset-y-1.5 left-0 w-1.5 rounded-r-full ${s <= 6 ? "bg-blue" : s <= 10 ? "bg-violet" : ""}`} />{s}</td>
            <td className="text-left"><Link href={`/teams/${t.slug}`} className="flex items-center gap-2 py-2 pl-1 text-[15px] font-bold sm:text-base hover:underline sm:gap-3"><TeamLogo team={t} size={30} /><span>{t.name}</span></Link></td>
            <td className="px-1 font-extrabold sm:px-2 sm:text-lg">{t.record.w}</td><td className="px-1 text-soft sm:px-2 sm:text-lg">{t.record.l}</td><td className="hidden px-1.5 text-soft sm:table-cell">{t.record.gb || "–"}</td>
            <td className="hidden px-1.5 text-soft sm:table-cell">{t.record.home}</td><td className="hidden px-1.5 text-soft sm:table-cell">{t.record.away}</td>
            <td className="pr-3 pl-1 whitespace-nowrap sm:pr-4"><Form games={t.form.slice(-5)} size="sm" /></td>
          </tr>); })}</tbody></table>
    </section>
  );
}
