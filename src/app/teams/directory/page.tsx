import type { Metadata } from "next";
import Link from "next/link";
import { TeamLogo } from "@/components/team-logo";
import { PageTitle, Section } from "@/components/ui";
import { deepColor } from "@/lib/color";
import { getTeams } from "@/lib/data";
export const revalidate = 300;
export const metadata: Metadata = { title: "Team Directory", description: "All 30 NBA teams by division." };
export default async function Page() {
  const { teams } = await getTeams();
  return (
    <div className="space-y-8"><PageTitle title="Team Directory" aside={<Link href="/teams" className="link font-bold">Team stats</Link>} />
      {(["East", "West"] as const).map((c) => { const mine = teams.filter((t) => t.conference === c); return (
        <Section key={c} title={`${c}ern Conference`}><div className="grid gap-6 lg:grid-cols-3">{[...new Set(mine.map((t) => t.division))].sort().map((d) => (
          <div key={d}><h3 className="mb-2 px-1 text-soft">{d}</h3><ul className="overflow-hidden rounded-3xl border border-line">{mine.filter((t) => t.division === d).sort((a, b) => a.fullName.localeCompare(b.fullName)).map((t) => (
            <li key={t.id} className="border-t border-line first:border-0"><Link href={`/teams/${t.slug}`} className="flex items-center gap-4 px-4 py-3 hover:brightness-125" style={{ background: `linear-gradient(100deg, ${deepColor(t)}, var(--color-panel) 62%)` }}><TeamLogo team={t} size={44} /><span className="min-w-0 flex-1"><span className="block text-[14px] leading-tight text-white/80">{t.city}</span><span className="block text-lg leading-tight font-extrabold">{t.name}</span></span><span className="num font-bold">{t.record.w}-{t.record.l}</span></Link></li>))}</ul></div>))}</div></Section>); })}
    </div>
  );
}
