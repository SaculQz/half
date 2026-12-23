import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Follow } from "@/components/favorites";
import { SeasonChart } from "@/components/charts";
import { TipText } from "@/components/tip";
import { TeamLogo } from "@/components/team-logo";
import { Back, Empty, Form, Panel, Section, Status } from "@/components/ui";
import { deepColor, teamColor } from "@/lib/color";
import { getGames, getTeam, getTeams } from "@/lib/data";
import { day, ordinal, pct, signed, etDate } from "@/lib/format";

export const revalidate = 300;
export const generateStaticParams = () => [];
type Props = { params: Promise<{ slug: string }> };

async function load(params: Props["params"]) {
  const { slug } = await params;
  const { teams, metrics } = await getTeams();
  const team = teams.find((t) => t.slug === slug);
  if (!team) notFound();
  return { team, teams, metrics };
}
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  return { title: (await load(params)).team.fullName };
}

export default async function TeamPage({ params }: Props) {
  const { team, teams, metrics } = await load(params);
  const [doc, { games }] = await Promise.all([getTeam(team.slug), getGames()]);
  if (!doc) notFound();
  const by = Object.fromEntries(teams.map((t) => [t.id, t]));
  const card = Object.fromEntries(games.map((g) => [g.gameId, g]));
  const r = team.record;
  const color = teamColor(team);
  const big: [string, string, string][] = [
    ["Offense", team.values.ortg?.toFixed(1) ?? "–", team.ranks.ortg ? `${ordinal(team.ranks.ortg)} in the NBA` : ""],
    ["Defense", team.values.drtg?.toFixed(1) ?? "–", team.ranks.drtg ? `${ordinal(team.ranks.drtg)} in the NBA` : ""],
    ["Net rating", signed(team.values.net), team.ranks.net ? `${ordinal(team.ranks.net)} in the NBA` : ""],
    ["Home", r.home, `${r.away} away`],
  ];
  return (
    <div className="space-y-12">
      <div className="relative -mx-4 -mt-5 overflow-hidden p-4 sm:mx-0 sm:mt-0 sm:rounded-3xl sm:p-8" style={{ background: `linear-gradient(120deg, ${deepColor(team)}, color-mix(in oklab, ${deepColor(team)} 35%, var(--color-panel)))` }}>
        <TeamLogo team={team} size={560} eager ghost className="absolute -top-20 -right-32 max-w-none opacity-15" />
        <div className="relative"><div className="flex flex-wrap items-center justify-between gap-3"><Back href="/teams">All teams</Back><Follow kind="team" id={team.id} name={team.fullName} /></div>
          <div className="mt-6 flex items-center gap-5 sm:gap-8"><TeamLogo team={team} size={150} eager className="max-sm:!h-24 max-sm:!w-24" />
            <div className="min-w-0"><h1 className="sm:!text-5xl">{team.fullName}</h1><p className="num mt-2 text-lg text-white/85"><span className="score text-3xl text-white">{r.w}-{r.l}</span> &nbsp;{ordinal(r.seed)} in the {team.conference}</p>
              <div className="mt-3 flex flex-wrap items-center gap-3"><Form games={team.form} wrap />{r.streak && <span className="text-[15px] font-semibold">{r.streak.startsWith("W") ? "Won" : "Lost"} {r.streak.slice(1)} straight</span>}</div></div></div>
          <div className="mt-8 grid grid-cols-2 gap-3 lg:grid-cols-4">{big.map(([k, v, n]) => <div key={k} className="rounded-2xl bg-night/65 p-4"><div className="text-[15px] text-white/80">{k}</div><div className="score mt-1 text-4xl">{v}</div><div className="mt-1 text-[15px] text-white/75">{n}</div></div>)}</div></div>
      </div>

      <Section title="Season so far" note="Net rating in every game. Colored bars are wins, gray bars are losses, and the white line is the five-game average.">
        {doc.games.length ? <Panel className="p-3 sm:p-6"><SeasonChart games={doc.games.map((g) => ({ ...g, oppAbbr: by[g.opp].abbr }))} color={color} name={team.name} /></Panel> : <Empty title="No games played yet this season" />}
      </Section>

      <div className="grid gap-x-6 gap-y-12 lg:grid-cols-2">
        <Section title="Next games">
          <Panel className="overflow-hidden">{doc.upcoming.length ? <ul>{doc.upcoming.slice(0, 8).map((g) => {
            const c = card[g.gameId]; const p = c?.homeProb == null ? null : g.home ? c.homeProb : 1 - c.homeProb;
            return <li key={g.gameId} className="border-b border-line last:border-0"><Link href={c ? `/games/${g.gameId}` : `/teams/${by[g.opp].slug}`} className="flex items-center gap-3 px-4 py-3 hover:bg-raised"><TeamLogo team={by[g.opp]} size={38} />
              <span className="min-w-0 flex-1"><span className="block font-bold">{g.home ? "vs" : "at"} {by[g.opp].name}</span><span className="num text-[15px] text-dim">{day(g.tip)}, <TipText iso={g.tip} date={etDate(new Date(g.tip))} /></span></span>
              {p !== null && <span className={`score text-2xl ${p >= 0.5 ? "text-good" : "text-soft"}`}>{pct(p)}</span>}</Link></li>;
          })}</ul> : <p className="p-5 text-soft">No games left on the schedule.</p>}</Panel>
          <p className="mt-3 text-[14px] text-dim">Chances to win appear about two days before each game.</p>
        </Section>
        <Section title="Recent results">
          <Panel className="overflow-hidden">{doc.games.length ? <ul>{doc.games.slice(-8).reverse().map((g) => (
            <li key={g.gameId} className="border-b border-line last:border-0"><Link href={card[g.gameId] ? `/games/${g.gameId}` : `/teams/${by[g.opp].slug}`} className="flex items-center gap-3 px-4 py-3 hover:bg-raised"><Form games={[g.won]} /><TeamLogo team={by[g.opp]} size={38} />
              <span className="min-w-0 flex-1"><span className="block font-bold">{g.home ? "vs" : "at"} {by[g.opp].name}</span><span className="text-[15px] text-dim">{day(g.date)}</span></span><span className="score text-2xl">{g.pf}–{g.pa}</span></Link></li>))}</ul> : <p className="p-5 text-soft">No results yet.</p>}</Panel>
        </Section>
        <Section title="League rankings" note="Longer bars rank higher among the 30 teams.">
          <Panel className="space-y-3 p-4 sm:p-6">{metrics.filter((m) => m.higherIsBetter !== null && team.ranks[m.key]).map((m) => (
            <div key={m.key}><div className="num flex items-baseline justify-between"><span className="text-[15px] text-soft">{m.label}</span><span><span className="text-[15px] text-dim">{team.values[m.key]?.toFixed(m.decimals)}{m.unit}</span> <b className="ml-2 inline-block w-10 text-right">{ordinal(team.ranks[m.key])}</b></span></div>
              <div className="mt-1 h-2.5 rounded-full bg-raised" aria-hidden><div className="h-full rounded-full" style={{ width: `${((31 - team.ranks[m.key]) / 30) * 100}%`, background: color }} /></div></div>))}</Panel>
        </Section>
        <Section title="Rotation" note="Impact is estimated points per 36 minutes above an average player, from box scores only.">
          <Panel className="overflow-hidden"><table className="num"><thead><tr className="text-right"><th className="py-2.5 pl-4 text-left">Player</th>{doc.roster.some((p) => p.pts != null) && <><th className="px-1.5">PTS</th><th className="px-1.5">REB</th><th className="px-1.5">AST</th></>}<th className="pr-4 pl-1.5">Impact</th></tr></thead>
            <tbody>{doc.roster.slice(0, 13).map((p) => (
              <tr key={p.id} className="border-t border-line text-right"><td className="w-full max-w-0 py-2 pl-4"><div className="flex items-center gap-3 text-left"><span aria-hidden className="score grid h-9 w-9 shrink-0 place-items-center rounded-lg text-base" style={{ background: deepColor(team) }}>{p.jersey ?? p.name[0]}</span><span className="min-w-0 font-semibold"><span className="block truncate">{p.name}</span>{p.status && <span className="block text-[14px]"><Status status={p.status} /></span>}</span></div></td>
                {doc.roster.some((x) => x.pts != null) && <><td className="px-1.5 font-bold">{p.pts?.toFixed(1) ?? "–"}</td><td className="px-1.5 text-soft">{p.reb?.toFixed(1) ?? "–"}</td><td className="px-1.5 text-soft">{p.ast?.toFixed(1) ?? "–"}</td></>}
                <td className={`pr-4 pl-1.5 font-bold ${p.impact > 0 ? "text-good" : "text-soft"}`}>{signed(p.impact)}</td></tr>))}</tbody></table></Panel>
        </Section>
      </div>
    </div>
  );
}
