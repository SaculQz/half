import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { SeasonChart } from "@/components/charts";
import { TeamLogo } from "@/components/team-logo";
import { Back, Empty, Section, Stat, Status } from "@/components/ui";
import { teamColor } from "@/lib/color";
import { getGames, getTeam, getTeams } from "@/lib/data";
import { day, ordinal, pct, signed, time } from "@/lib/format";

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
  return (
    <div className="space-y-12">
      <div>
        <Back href="/teams">All teams</Back>
        <div className="mt-5 flex items-center gap-5"><TeamLogo team={team} size={84} />
          <div><h1>{team.fullName}</h1><p className="num mt-1 text-soft">{r.w}-{r.l}, {ordinal(r.seed)} in the {team.conference}, {team.division} Division</p></div></div>
        <div className="mt-6 h-[3px] w-full" style={{ background: teamColor(team) }} />
        <div className="mt-6 grid grid-cols-2 gap-x-6 gap-y-6 sm:grid-cols-3 lg:grid-cols-6">
          <Stat label="Offensive rating" value={team.values.ortg?.toFixed(1) ?? "–"} note={team.ranks.ortg && `${ordinal(team.ranks.ortg)} in the league`} />
          <Stat label="Defensive rating" value={team.values.drtg?.toFixed(1) ?? "–"} note={team.ranks.drtg && `${ordinal(team.ranks.drtg)} in the league`} />
          <Stat label="Net rating" value={signed(team.values.net)} note={team.ranks.net && `${ordinal(team.ranks.net)} in the league`} />
          <Stat label="Last 10" value={r.l10} note={`${signed(team.values.netL10)} net rating`} />
          <Stat label="Home" value={r.home} note={`${r.away} on the road`} />
          <Stat label="Streak" value={r.streak || "–"} note={`${r.conf} vs the ${team.conference}`} />
        </div>
      </div>

      <Section title="Season so far" note="Gray bars are net rating in each game. The colored line is the five-game average.">
        {doc.games.length ? <div className="border border-line bg-panel p-3"><SeasonChart games={doc.games.map((g) => ({ ...g, oppAbbr: by[g.opp].abbr }))} color={teamColor(team)} name={team.name} /></div> : <Empty title="No games played yet this season" />}
      </Section>

      <div className="grid gap-x-10 gap-y-12 lg:grid-cols-2">
        <Section title="Upcoming games">
          {doc.upcoming.length ? <table className="num text-sm"><tbody>{doc.upcoming.map((g) => {
            const c = card[g.gameId]; const p = c?.homeProb == null ? null : g.home ? c.homeProb : 1 - c.homeProb;
            return <tr key={g.gameId} className="border-b border-line"><td className="py-2.5 pr-3 text-soft">{day(g.tip)}<span className="hidden text-dim sm:inline">, {time(g.tip)}</span></td>
              <td className="py-2.5"><Link href={p === null ? `/teams/${by[g.opp].slug}` : `/games/${g.gameId}`} className="flex items-center gap-2 hover:underline"><span className="w-5 text-dim">{g.home ? "vs" : "at"}</span><TeamLogo team={by[g.opp]} size={20} />{by[g.opp].name}</Link></td>
              <td className="py-2.5 text-right font-medium">{p === null ? <span className="text-dim">–</span> : pct(p)}</td></tr>;
          })}</tbody></table> : <Empty title="No games left on the schedule" />}
          <p className="mt-3 text-[13px] text-dim">Win probabilities appear about two days before each game.</p>
        </Section>
        <Section title="Recent results">
          {doc.games.length ? <table className="num text-sm"><tbody>{doc.games.slice(-12).reverse().map((g) => (
            <tr key={g.gameId} className="border-b border-line"><td className="py-2.5 pr-3 text-soft">{day(g.date)}</td>
              <td className="py-2.5"><Link href={`/teams/${by[g.opp].slug}`} className="flex items-center gap-2 hover:underline"><span className="w-5 text-dim">{g.home ? "vs" : "at"}</span><TeamLogo team={by[g.opp]} size={20} />{by[g.opp].name}</Link></td>
              <td className="py-2.5 text-right"><span className={g.won ? "font-medium text-turf" : "text-soft"}>{g.won ? "W" : "L"}</span> {Math.max(g.pf, g.pa)}–{Math.min(g.pf, g.pa)}</td></tr>))}</tbody></table> : <Empty title="No results yet" />}
        </Section>
        <Section title="Rankings" note="League rank out of 30, best first.">
          <table className="num text-sm"><tbody>{metrics.map((m) => (
            <tr key={m.key} className="border-b border-line"><td className="py-2 pr-3 text-soft">{m.label}</td><td className="py-2 text-right">{team.values[m.key]?.toFixed(m.decimals) ?? "–"}{m.unit}</td>
              <td className="w-28 py-2 pl-4"><Rank rank={team.ranks[m.key]} neutral={m.higherIsBetter === null} /></td></tr>))}</tbody></table>
        </Section>
        <Section title="Rotation" note="Impact is estimated points per 36 minutes above an average player, from box scores only.">
          <table className="num text-sm"><thead><tr className="border-b border-line text-left"><th className="py-2">Player</th><th className="px-2 text-right">Min</th><th className="pl-2 text-right">Impact</th></tr></thead>
            <tbody>{doc.roster.map((p) => (
              <tr key={p.id} className="border-b border-line"><td className="py-2">{p.name} <span className="text-dim">{p.pos}</span>{p.status && <span className="block text-[13px]"><Status status={p.status} /></span>}</td>
                <td className="px-2 text-right text-soft">{p.minutes.toFixed(0)}</td><td className="pl-2 text-right">{signed(p.impact)}</td></tr>))}</tbody></table>
        </Section>
      </div>
    </div>
  );
}

function Rank({ rank, neutral }: { rank?: number; neutral: boolean }) {
  if (!rank) return null;
  return (
    <span className="flex items-center gap-2"><span className="relative h-px flex-1 bg-rule" aria-hidden>
      <span className={`absolute -top-1 h-[9px] w-[3px] ${neutral ? "bg-dim" : rank <= 10 ? "bg-turf" : "bg-soft"}`} style={{ left: `${((30 - rank) / 29) * 100}%` }} /></span>
      <span className="w-8 text-right text-dim">{ordinal(rank)}</span></span>
  );
}
