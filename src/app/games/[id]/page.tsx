import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { FormChart, HistoryChart } from "@/components/charts";
import { ProbBar } from "@/components/prob-bar";
import { TeamLogo } from "@/components/team-logo";
import { Back, Empty, Section, Status } from "@/components/ui";
import { matchColors } from "@/lib/color";
import { getMatchup, getTeams } from "@/lib/data";
import { day, ordinal, pct, signed, split, stamp, time, wallClock } from "@/lib/format";
import type { Factor, Metric, Side, Team, Trait } from "@/lib/types";

export const revalidate = 300;
export const generateStaticParams = () => []; // rendered on first visit, then cached

type Props = { params: Promise<{ id: string }> };

async function load(params: Props["params"]) {
  const { id } = await params;
  if (!/^\d{6,12}$/.test(id)) notFound();
  const [doc, { teams, metrics }] = await Promise.all([getMatchup(id), getTeams()]);
  if (!doc) notFound();
  const find = (t: number) => teams.find((x) => x.id === t)!;
  return { doc, metrics, home: find(doc.game.home), away: find(doc.game.away), teams };
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { home, away } = await load(params);
  return { title: `${away.name} at ${home.name}` };
}

export default async function MatchupPage({ params }: Props) {
  const { doc, metrics, home, away, teams } = await load(params);
  const g = doc.game;
  const p = g.homeProb!;
  const odds = split(p);
  const c = matchColors(home, away);
  const abbr = Object.fromEntries(teams.map((t) => [t.id, t.abbr]));
  const recorded = doc.history.at(-1);
  const named = (s: Side) => s.recent.map((x) => ({ ...x, oppAbbr: abbr[x.opp] }));
  const peak = Math.max(...[...doc.home.recent, ...doc.away.recent].map((x) => Math.abs(x.net)), 10);
  const domain = Math.ceil(peak / 20) * 20;

  return (
    <div className="space-y-12">
      <div>
        <Back href="/">All games</Back>
        <h1 className="sr-only">{away.fullName} at {home.fullName}</h1>
        <div className="mt-5 grid grid-cols-2 gap-x-6 gap-y-5">
          <Headline team={away} record={g.awayRecord} prob={odds.away} favored={p < 0.5} />
          <Headline team={home} record={g.homeRecord} prob={odds.home} favored={p >= 0.5} end />
          <div className="col-span-2"><ProbBar homeProb={p} homeColor={c.home} awayColor={c.away} height={16} both /></div>
        </div>
        <div className="mt-4 flex flex-wrap justify-between gap-x-8 gap-y-1 text-sm text-soft">
          <p>{day(g.date)}, {time(g.tip)} at {g.venue}, {g.city}{g.neutral ? " (neutral site)" : ""}{g.tv ? `. TV: ${g.tv}` : ""}{g.note ? `. ${g.note}` : ""}</p>
          <p className="text-dim">{recorded ? `Forecast recorded ${stamp(recorded.at)}${doc.history.length > 1 ? `, version ${doc.history.length}` : ""}` : "Preview. This forecast goes on record within 48 hours of tip-off."}</p>
        </div>
      </div>

      <Section title={`Why the ${p >= 0.5 ? home.name : away.name} are favored`}
        note="Each bar shows how many percentage points the forecast would move without that factor. Factors overlap, since good teams also tend to have good lineups, so the bars do not add up to the final number and a small one can point the unexpected way.">
        <Factors factors={doc.factors} home={home} away={away} colors={c} />
      </Section>

      <Section title="Availability" note={<Report home={doc.home} away={doc.away} homeName={home.name} awayName={away.name} />}>
        <div className="grid gap-x-10 gap-y-8 lg:grid-cols-2">
          <Players side={doc.away} team={away} /><Players side={doc.home} team={home} />
        </div>
      </Section>

      <Section title="Team comparison" note="Season averages with league rank. The better mark in each row is highlighted.">
        <Compare metrics={metrics} home={home} away={away} />
      </Section>

      <Section title="Last 10 games" note="Net rating in each game: points scored minus points allowed per 100 possessions. Colored bars are wins, gray bars are losses. Newest on the right.">
        <div className="grid gap-x-10 gap-y-8 lg:grid-cols-2">
          {([[away, doc.away, c.away], [home, doc.home, c.home]] as const).map(([t, s, color]) => (
            <div key={t.id} className="min-w-0">
              <div className="mb-2 flex items-baseline justify-between"><h3 className="font-medium">{t.name}</h3>
                <span className="num text-sm text-dim">{t.record.l5} last 5, {t.record.l10} last 10</span></div>
              {s.recent.length ? <div className="border border-line bg-panel p-3"><FormChart games={named(s)} color={color} name={t.name} domain={domain} /></div> : <Empty title="No games played yet this season" />}
            </div>
          ))}
        </div>
      </Section>

      <Section title="Strengths and weaknesses" note="Where each team ranks in the top 10 or bottom 10 of the league.">
        <div className="grid gap-x-10 gap-y-8 lg:grid-cols-2">
          <Traits side={doc.away} team={away} /><Traits side={doc.home} team={home} />
        </div>
      </Section>

      <Section title="Recent meetings" note="Includes the playoffs.">
        {doc.meetings.length ? (
          <table className="num text-sm"><thead><tr className="border-b border-line text-left"><th className="py-2 pr-3">Date</th><th className="pr-3">Winner</th><th className="pr-3">Score</th><th>Site</th></tr></thead>
            <tbody>{doc.meetings.map((m) => {
              const w = m.homeScore > m.awayScore ? m.home : m.away;
              return <tr key={m.gameId} className="border-b border-line"><td className="py-2 pr-3 text-soft">{day(m.date)}, {m.date.slice(0, 4)}{m.playoffs && " (playoffs)"}</td>
                <td className="pr-3 font-medium">{w === home.id ? home.name : away.name}</td><td className="pr-3">{Math.max(m.homeScore, m.awayScore)}–{Math.min(m.homeScore, m.awayScore)}</td><td className="text-soft">{m.home === home.id ? home.city : away.city}</td></tr>;
            })}</tbody></table>
        ) : <Empty title="These teams have not met in the data" />}
      </Section>

      {doc.history.length > 1 && (
        <Section title="How the forecast has moved" note="Every version is kept. The last one before tip-off is the one that gets graded.">
          <HistoryChart points={doc.history} name={home.name} />
        </Section>
      )}
    </div>
  );
}

function Headline({ team, record, prob, favored, end }: { team: Team; record: string; prob: string; favored: boolean; end?: boolean }) {
  return (
    <div className={`flex flex-col gap-3 sm:items-center sm:gap-5 ${end ? "items-end text-right sm:flex-row-reverse" : "sm:flex-row"}`}>
      <TeamLogo team={team} size={76} />
      <div className="min-w-0 flex-1">
        <Link href={`/teams/${team.slug}`} className="text-lg leading-tight font-medium hover:underline sm:text-xl">{team.fullName}</Link>
        <div className="num text-sm text-dim">{record}, {ordinal(team.record.seed)} in the {team.conference}</div>
      </div>
      <div className={`figure text-5xl leading-none sm:text-6xl ${favored ? "text-ink" : "text-dim"}`}>{prob}</div>
    </div>
  );
}

function Factors({ factors, home, away, colors }: { factors: Factor[]; home: Team; away: Team; colors: { home: string; away: string } }) {
  const max = Math.max(...factors.map((f) => Math.abs(f.points)), 1);
  return (
    <div>
      <div className="hidden justify-end pr-4 pb-1 text-[13px] text-dim md:flex"><div className="flex w-[22rem] justify-between"><span>Helps {away.name}</span><span>Helps {home.name}</span></div></div>
      <ul className="-mx-4 divide-y divide-line border-y border-line bg-panel sm:mx-0 sm:border-x">
        {factors.map((f) => {
          const toHome = f.points > 0;
          const none = Math.abs(f.points) < 0.05;
          const w = `${(Math.abs(f.points) / max) * 50}%`;
          return (
            <li key={f.name} className="grid gap-x-8 gap-y-2 px-4 py-3 md:grid-cols-[minmax(0,1fr)_22rem] md:items-center">
              <div><h3 className="font-medium">{f.name}</h3><p className="text-sm text-soft">{f.detail}</p></div>
              <div className="flex items-center gap-3 md:order-last">
                <div className="relative h-3 flex-1" aria-hidden>
                  <div className="absolute inset-y-0 left-1/2 w-px bg-rule" />
                  {!none && <div className="absolute inset-y-0" style={toHome ? { left: "50%", width: w, background: colors.home } : { right: "50%", width: w, background: colors.away }} />}
                </div>
                <div className="num w-24 text-right text-sm">{none ? <span className="text-dim">No effect</span> : <><span className="font-medium">{Math.abs(f.points).toFixed(1)}</span> <span className="text-dim">to {toHome ? home.abbr : away.abbr}</span></>}</div>
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

function Report({ home, away, homeName, awayName }: { home: Side; away: Side; homeName: string; awayName: string }) {
  const live = [...home.players, ...away.players].some((p) => p.source === "espn");
  if (live) return <>Current ESPN injury list. Impact is estimated points per 36 minutes above an average player, from box scores only, so it undersells defenders.</>;
  const say = (s: Side, n: string) => s.reportAt ? `${n}: report of ${wallClock(s.reportAt)}${s.reportCarried ? ", for their previous game" : ""}.` : `${n}: no recent report.`;
  return <>{say(away, awayName)} {say(home, homeName)} Impact is estimated points per 36 minutes above an average player, from box scores only, so it undersells defenders.</>;
}

function Players({ side, team }: { side: Side; team: Team }) {
  const rows = side.players.filter((p) => p.status || p.projectedStarter || p.minutes >= 15);
  return (
    <div className="min-w-0">
      <div className="mb-1 flex items-baseline justify-between"><h3 className="font-medium">{team.name}</h3>
        <span className="text-sm text-dim">{side.b2b ? "Second night of a back-to-back" : `${side.restDays}${side.restDays >= 5 ? "+" : ""} ${side.restDays === 1 ? "day" : "days"} of rest`}</span></div>
      <table className="num text-sm">
        <thead><tr className="border-b border-line text-left"><th className="py-1.5">Player</th><th className="px-2 text-right">Min</th><th className="px-2 text-right">Impact</th><th className="pl-2 text-right">Plays</th></tr></thead>
        <tbody>{rows.map((p) => (
          <tr key={p.id} className="border-b border-line align-top">
            <td className="py-2 pr-2"><span className={p.playProb < 0.3 ? "text-dim line-through decoration-rule" : "font-medium"}>{p.name}</span>{p.projectedStarter && <span className="text-dim"> (starter)</span>}
              {p.status && <div className="text-[13px] leading-snug"><Status status={p.status} />{p.reason && <span className="text-dim">, {p.reason.replace(/^Injury\/Illness - /, "").replaceAll("; ", ", ").toLowerCase().replace("g league", "G League")}</span>}</div>}</td>
            <td className="px-2 py-2 text-right text-soft">{p.minutes.toFixed(0)}</td><td className="px-2 py-2 text-right">{signed(p.impact)}</td><td className="py-2 pl-2 text-right text-soft">{pct(p.playProb)}</td>
          </tr>))}</tbody>
      </table>
    </div>
  );
}

function Compare({ metrics, home, away }: { metrics: Metric[]; home: Team; away: Team }) {
  const cell = (t: Team, m: Metric, better: boolean) => (
    <td className="py-2 text-right"><span className={better ? "font-semibold text-ink" : "text-soft"}>{t.values[m.key]?.toFixed(m.decimals) ?? "–"}{m.unit}</span>
      <span className="ml-2 inline-block w-9 text-[13px] text-dim">{t.ranks[m.key] ? ordinal(t.ranks[m.key]) : ""}</span></td>
  );
  const extra: Metric[] = [{ key: "netL5", label: "Net rating, last 5", higherIsBetter: true, decimals: 1, unit: "" }, { key: "sos", label: "Average opponent strength", higherIsBetter: null, decimals: 1, unit: "" }];
  return (
    <table className="num text-sm">
      <thead><tr className="border-b border-line"><th className="py-2 text-left">Measure</th><th className="text-right">{away.name}</th><th className="text-right">{home.name}</th></tr></thead>
      <tbody>{[...metrics, ...extra].map((m) => {
        const [a, h] = [away.values[m.key], home.values[m.key]];
        const homeBetter = m.higherIsBetter !== null && a != null && h != null && a !== h ? (m.higherIsBetter ? h > a : h < a) : null;
        return <tr key={m.key} className="border-b border-line"><td className="py-2 pr-2 text-soft">{m.label}</td>{cell(away, m, homeBetter === false)}{cell(home, m, homeBetter === true)}</tr>;
      })}
        <tr className="border-b border-line"><td className="py-2 text-soft">Home / road record</td><td className="py-2 pr-11 text-right">{away.record.away} road</td><td className="py-2 pr-11 text-right">{home.record.home} home</td></tr></tbody>
    </table>
  );
}

function Traits({ side, team }: { side: Side; team: Team }) {
  const list = (xs: Trait[], none: string) => xs.length ? (
    <ul className="mt-1 text-sm">{xs.map((x) => <li key={x.metric} className="flex justify-between border-b border-line py-1.5"><span>{x.label}</span><span className="num text-dim">{ordinal(x.rank)} ({x.value.toFixed(1)}{x.unit})</span></li>)}</ul>
  ) : <p className="mt-1 text-sm text-dim">{none}</p>;
  return (
    <div><h3 className="font-medium">{team.name}</h3>
      <div className="mt-2 grid gap-x-6 gap-y-4 sm:grid-cols-2"><div><h4 className="text-sm text-turf">Strengths</h4>{list(side.strengths, "Nothing in the top 10.")}</div>
        <div><h4 className="text-sm text-miss">Weaknesses</h4>{list(side.weaknesses, "Nothing in the bottom 10.")}</div></div></div>
  );
}
