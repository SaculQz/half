import type { Metadata } from "next";
import Link from "next/link";
import { TeamLogo } from "@/components/team-logo";
import { PageTitle, Section } from "@/components/ui";
import { deepColor } from "@/lib/color";
import { getPastTeams, getTeamMap } from "@/lib/data";
import { seasonLabel } from "@/lib/format";
import { lookOf, titles } from "@/lib/history";
export const revalidate = 86400;
export const metadata: Metadata = { title: "NBA History", description: "Every NBA champion and season since 1996-97." };
export default async function Page() {
  const [past, now] = await Promise.all([getPastTeams(), getTeamMap()]);
  const champs = past.filter((t) => t.fin === "champion").sort((a, b) => b.y - a.y);
  return (
    <div className="space-y-10">
      <PageTitle title="NBA History">{champs.length} seasons, from {seasonLabel(champs.at(-1)!.y)} to {seasonLabel(champs[0].y)}.</PageTitle>
      <Section title="Most titles in that time"><ul className="rail -mx-4 flex gap-3 px-4 sm:mx-0 sm:flex-wrap sm:px-0">{titles(past).filter((t) => t.years.length > 1).map((t) => { const x = now[t.id]; return (
        <li key={t.id} className="w-36 shrink-0 rounded-3xl p-4" style={{ background: `linear-gradient(160deg, ${deepColor(x)}, var(--color-panel))` }}><div className="flex items-center justify-between"><TeamLogo team={x} size={48} /><span className="score text-5xl">{t.years.length}</span></div><p className="mt-3 font-extrabold">{x.name}</p><p className="num text-[13px] leading-snug text-white/80">{t.years.join(", ")}</p></li>); })}</ul></Section>
      <Section title="Champions" note="Open a season for its leaders and every team’s record."><ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{champs.map((c) => { const look = lookOf(c, now[c.id]), rival = past.find((t) => t.y === c.y && t.fin === "finals"); return (
        <li key={c.y}><Link href={`/history/${c.y}`} className="flex h-full items-center gap-4 rounded-3xl border border-white/10 p-4 hover:brightness-125" style={{ background: `linear-gradient(115deg, ${deepColor(look)}, var(--color-panel) 85%)` }}><TeamLogo team={look} size={56} /><span className="num min-w-0 flex-1"><span className="block text-[14px] text-white/80">{seasonLabel(c.y)}</span><span className="block text-lg leading-tight font-extrabold">{c.name}</span><span className="block text-[14px] text-white/80">{c.w}-{c.l}{rival && `, beat the ${rival.name}`}</span></span></Link></li>); })}</ul></Section>
    </div>
  );
}
