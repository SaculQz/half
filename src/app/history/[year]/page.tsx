import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { TeamLogo } from "@/components/team-logo";
import { Back, Section } from "@/components/ui";
import { deepColor } from "@/lib/color";
import { getPastPlayers, getPastTeams, getTeamMap } from "@/lib/data";
import { seasonLabel, signed } from "@/lib/format";
import { FIN, leadersOf, lookOf } from "@/lib/history";
export const revalidate = 86400;
type Props = { params: Promise<{ year: string }> };
export const generateStaticParams = () => [];
const load = async ({ params }: Props) => { const { year } = await params, past = await getPastTeams(), y = /^\d{4}$/.test(year) ? Number(year) : 0; const teams = past.filter((t) => t.y === y); if (!teams.length) notFound(); return { y, teams, years: new Set(past.map((t) => t.y)) }; };
export async function generateMetadata(p: Props): Promise<Metadata> { return { title: `${seasonLabel((await load(p)).y)} season` }; }
const BOARDS = [["ppg", "Points"], ["rpg", "Rebounds"], ["apg", "Assists"]] as const;
export default async function Page(p: Props) {
  const { y, teams, years } = await load(p), [players, now] = await Promise.all([getPastPlayers(y), getTeamMap()]);
  const look = Object.fromEntries(teams.map((t) => [t.id, lookOf(t, now[t.id])])), champ = teams.find((t) => t.fin === "champion")!, rival = teams.find((t) => t.fin === "finals");
  const order = [...teams].sort((a, b) => b.w / (b.w + b.l) - a.w / (a.w + a.l) || b.o + b.d - a.o - a.d);
  return (
    <div className="space-y-10">
      <div className="space-y-4"><div className="flex items-center justify-between gap-3"><Back href="/history">All seasons</Back><nav aria-label="Seasons" className="flex gap-2">{([[y - 1, "‹", "Earlier"], [y + 1, "›", "Later"]] as const).map(([n, a, l]) => years.has(n) && <Link key={n} href={`/history/${n}`} aria-label={`${l}: ${seasonLabel(n)}`} className="grid h-11 w-11 place-items-center rounded-full bg-raised text-2xl leading-none hover:bg-line">{a}</Link>)}</nav></div>
        <section className="relative overflow-hidden rounded-3xl p-5 sm:p-8" style={{ background: `linear-gradient(120deg, ${deepColor(look[champ.id])}, var(--color-panel) 95%)` }}><TeamLogo team={look[champ.id]} size={280} ghost className="absolute -right-16 -bottom-20 max-w-none opacity-15" />
          <div className="relative flex items-center gap-5"><TeamLogo team={look[champ.id]} size={92} className="max-sm:!h-16 max-sm:!w-16" /><div className="num"><h1>{seasonLabel(y)} season</h1><p className="mt-2 text-lg leading-snug"><strong>{champ.name}</strong> won the title{rival && <>, beating the {rival.name}</>}.</p><p className="mt-1 text-white/80">{champ.w}-{champ.l} in the regular season. {champ.top.map(([n, x]) => `${n} ${x.toFixed(1)}`).join(", ")} points a game.</p></div></div></section></div>
      <Section title="Season leaders" note="Regular season averages, for players who appeared in at least 70% of their team’s games. The official list uses slightly different minimums."><div className="grid gap-4 md:grid-cols-3">{BOARDS.map(([k, label]) => (
        <div key={k} className="rounded-3xl border border-line bg-panel p-4"><h3 className="mb-2">{label}</h3><ol className="num space-y-2">{leadersOf(players, teams, k).map((x) => <li key={x.id} className="flex items-center gap-3"><TeamLogo team={look[x.team]} size={28} /><span className="min-w-0 flex-1 truncate font-semibold">{x.name}</span><span className="score text-xl">{x[k].toFixed(1)}</span></li>)}</ol></div>))}</div></Section>
      <Section title="Every team" note="Net rating is points scored minus points allowed, per 100 possessions."><div className="overflow-hidden rounded-3xl border border-line bg-panel"><table className="num"><thead><tr><th className="py-3 pl-4 text-left">Team</th><th className="px-2 text-right">Record</th><th className="px-4 text-right">Net</th></tr></thead><tbody>{order.map((t) => (
        <tr key={t.id} className="border-t border-line"><td className="py-2.5 pl-4"><span className="flex items-center gap-3"><TeamLogo team={look[t.id]} size={32} /><span><span className="block leading-tight font-bold">{t.name}</span>{t.fin && t.fin !== "missed" && <span className={`text-[13px] ${t.fin === "champion" ? "font-bold text-warn" : "text-dim"}`}>{FIN[t.fin]}</span>}</span></span></td><td className="px-2 text-right font-bold whitespace-nowrap">{t.w}-{t.l}</td><td className="px-4 text-right">{signed(t.o + t.d)}</td></tr>))}</tbody></table></div></Section>
    </div>
  );
}
