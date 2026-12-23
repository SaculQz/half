import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { AdvancedMatchup } from "@/components/advanced";
import { HistoryChart, MarginChart, MatchRadar } from "@/components/charts";
import { ProTag } from "@/components/me";
import { MatchHero } from "@/components/match-hero";
import { GameTabs, LiveTracker } from "@/components/live-tracker";
import { StatBars } from "@/components/stat-bars";
import { TeamLogo } from "@/components/team-logo";
import { Empty, Form, Panel, Section, statusColor } from "@/components/ui";
import { deepColor, matchColors } from "@/lib/color";
import { getGames, getMatchup, getMeta, getTeam, getTeams } from "@/lib/data";
import { day, stamp, wallClock } from "@/lib/format";
import type { Factor, MatchPlayer, Meeting, RosterPlayer, Side, Team } from "@/lib/types";

export const revalidate = 300;
export const generateStaticParams = () => []; // rendered on first visit, then cached

type Props = { params: Promise<{ id: string }> };
type Colors = ReturnType<typeof matchColors>;

async function load(params: Props["params"]) {
  const { id } = await params;
  if (!/^\d{6,12}$/.test(id)) notFound();
  const [doc, { teams, metrics }, { games }] = await Promise.all([getMatchup(id), getTeams(), getGames()]);
  if (!doc) notFound();
  const find = (t: number) => teams.find((x) => x.id === t)!;
  // A recorded game's page is frozen at tip-off; the games list carries the final score.
  const game = { ...doc.game, ...games.find((g) => g.gameId === doc.game.gameId) };
  return { doc, game, metrics, home: find(game.home), away: find(game.away), teams };
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { home, away } = await load(params);
  return { title: `${away.name} at ${home.name}` };
}

export default async function MatchupPage({ params }: Props) {
  const { doc, game: g, metrics, home, away, teams } = await load(params);
  const [homeDoc, awayDoc, meta] = await Promise.all([getTeam(home.slug), getTeam(away.slug), getMeta()]);
  const c = matchColors(home, away);
  const abbr = Object.fromEntries(teams.map((t) => [t.id, t.abbr]));
  const named = (s: Side) => s.recent.map((x) => ({ ...x, oppAbbr: abbr[x.opp] }));
  const peak = Math.max(...[...doc.home.recent, ...doc.away.recent].map((x) => Math.abs(x.pf - x.pa)), 10);
  const domain = Math.ceil(peak / 10) * 10;
  const hasPick = g.homeProb !== null && doc.factors.length > 0;
  const fav = (g.homeProb ?? 0) >= 0.5 ? home : away;
  const recorded = doc.history.at(-1);
  const tabs = [hasPick && { id: "why", label: "Why this pick" }, { id: "stats", label: "Team stats" }, { id: "form", label: "Recent form" }, { id: "players", label: "Players and injuries" }, { id: "h2h", label: "Head-to-head" }, !g.final && { id: "advanced", label: "Advanced" }].filter((x) => !!x);

  return (
    <div className="space-y-6">
      <MatchHero game={g} home={home} away={away} now={new Date().toISOString()} />
      <GameTabs items={tabs} game={g} now={new Date().toISOString()} />
      <div className="space-y-14 pt-4">
        <LiveTracker game={g} home={home} away={away} through={meta.dataThrough} now={new Date().toISOString()} />
        {hasPick && (
          <Section id="why" title={`Why the ${fav.name}${Math.max(g.homeProb!, 1 - g.homeProb!) < 0.55 ? ", just barely" : ""}`} note="Each bar is how many percentage points the pick would move without that factor.">
            <Factors factors={doc.factors} home={home} away={away} colors={c} />
          </Section>
        )}
        <Section id="stats" title="Team stats head to head">
          <div className="space-y-4">
            <StatBars home={home} away={away} teams={teams} metrics={metrics} colors={c} />
            <div className="grid gap-4 lg:grid-cols-[1.1fr_1fr]">
              <Panel className="p-4 sm:p-6"><h3 className="text-lg [font-stretch:112%]">Team shape</h3><p className="text-[15px] text-dim">League rank in six areas. The outer edge is first in the NBA.</p>
                <MatchRadar home={home} away={away} colors={c} />
                <div className="flex justify-center gap-6 text-[15px] font-semibold">{[[away, c.away], [home, c.home]].map(([t, col]) => <span key={(t as Team).id} className="flex items-center gap-2"><i className="h-3 w-3 rounded-full" style={{ background: col as string }} />{(t as Team).name}</span>)}</div></Panel>
              <div className="grid content-start gap-4">
                <Venue home={home} away={away} colors={c} />
                <Edges side={doc.away} team={away} /><Edges side={doc.home} team={home} />
              </div>
            </div>
          </div>
        </Section>
        <Section id="form" title="Recent form" note="Winning and losing margin in each of the last 10 games. The newest is on the right.">
          <div className="grid gap-4 lg:grid-cols-2">
            {([[away, doc.away, c.away], [home, doc.home, c.home]] as const).map(([t, s, color]) => (
              <Panel key={t.id} className="min-w-0 p-4 sm:p-6">
                <div className="mb-4 flex flex-wrap items-center gap-3"><TeamLogo team={t} size={40} /><h3 className="flex-1 text-xl [font-stretch:112%]">{t.name}</h3><Form games={s.recent.slice(-5).map((x) => x.won)} /></div>
                {s.recent.length ? <MarginChart games={named(s)} color={color} name={t.name} domain={domain} /> : <Empty title="No games played yet this season" />}
              </Panel>
            ))}
          </div>
        </Section>
        <Section id="players" title="Key players and injuries" note={<ReportNote home={doc.home} away={doc.away} homeName={home.name} awayName={away.name} />}>
          <div className="grid gap-4 lg:grid-cols-2">
            <Roster side={doc.away} team={away} roster={awayDoc?.roster ?? []} /><Roster side={doc.home} team={home} roster={homeDoc?.roster ?? []} />
          </div>
        </Section>
        <Section id="h2h" title="Head-to-head"><HeadToHead meetings={doc.meetings.slice(0, 5)} home={home} away={away} colors={c} /></Section>
        {!g.final && <Section id="advanced" title="Advanced analysis" note={<>Where each side can win it. <ProTag /></>}><AdvancedMatchup id={g.gameId} home={home} away={away} /></Section>}
        {doc.history.length > 1 && (
          <Section title="How the pick has moved" note={`${home.name} win probability. Every version is kept, and the last one before tip-off is graded.`}><Panel className="p-4 sm:p-6"><HistoryChart points={doc.history} name={home.name} color={c.home} /></Panel></Section>
        )}
        {recorded && <p className="text-[14px] text-dim">Pick recorded {stamp(recorded.at)}, version {doc.history.length}.</p>}
      </div>
    </div>
  );
}

function Factors({ factors, home, away, colors }: { factors: Factor[]; home: Team; away: Team; colors: Colors }) {
  const max = Math.max(...factors.map((f) => Math.abs(f.points)), 1);
  const top = factors.slice(0, 3);
  const rest = factors.slice(3);
  const team = (f: Factor) => (f.points > 0 ? home : away);
  return (
    <div className="space-y-4">
      <div className="grid gap-4 md:grid-cols-3">
        {top.map((f) => { const t = team(f); return (
          <div key={f.name} className="relative overflow-hidden rounded-2xl p-5" style={{ background: `linear-gradient(150deg, ${t === home ? colors.homeDeep : colors.awayDeep}, var(--color-panel) 85%)` }}>
            <TeamLogo team={t} size={120} className="absolute -top-5 -right-7 opacity-30" ghost />
            <div className="score text-5xl">+{Math.abs(f.points).toFixed(0)}</div>
            <div className="mt-2 text-lg font-bold">{f.name}</div><div className="text-[15px] font-semibold text-white/85">Helps the {t.name}</div>
            <p className="mt-2 text-[15px] leading-snug text-soft">{f.detail}</p>
          </div>); })}
      </div>
      <Panel className="px-4 py-2 sm:px-6">
        <div className="flex justify-between py-2 text-[15px] font-semibold"><span className="flex items-center gap-2"><TeamLogo team={away} size={24} />Helps {away.name}</span><span className="flex items-center gap-2">Helps {home.name}<TeamLogo team={home} size={24} /></span></div>
        {rest.map((f) => {
          const none = Math.abs(f.points) < 0.05, toHome = f.points > 0, w = `${(Math.abs(f.points) / max) * 50}%`;
          return (
            <details key={f.name} className="group border-t border-line">
              <summary className="list-none py-3 [&::-webkit-details-marker]:hidden">
                <div className="flex items-baseline justify-between gap-3"><span className="font-semibold">{f.name} <span aria-hidden className="inline-block text-dim transition-transform group-open:rotate-90">›</span></span>
                  <span className="num font-bold">{none ? <span className="font-normal text-dim">No effect</span> : <>+{Math.abs(f.points).toFixed(1)} <span className="font-normal text-soft">{team(f).abbr}</span></>}</span></div>
                <div className="relative mt-2 h-3 rounded-full bg-raised" aria-hidden><i className="absolute -inset-y-0.5 left-1/2 w-0.5 bg-rule" />
                  {!none && <i className="absolute inset-y-0 rounded-full" style={toHome ? { left: "50%", width: w, background: colors.home } : { right: "50%", width: w, background: colors.away }} />}</div>
              </summary>
              <p className="pb-4 text-[15px] text-soft">{f.detail}</p>
            </details>
          );
        })}
      </Panel>
      <p className="text-[14px] text-dim">Factors overlap, since good teams also tend to have good lineups. They do not add up to the final number, and a small one can point the unexpected way.</p>
    </div>
  );
}

const rate = (record: string) => { const [w, l] = record.split("-").map(Number); return w + l ? w / (w + l) : 0; };
function Venue({ home, away, colors }: { home: Team; away: Team; colors: Colors }) {
  const row = (t: Team, record: string, where: string, color: string) => (
    <div className="flex items-center gap-4"><TeamLogo team={t} size={44} /><div className="min-w-0 flex-1"><div className="flex items-baseline justify-between"><span className="text-[15px] text-soft">{t.name} {where}</span><span className="score text-2xl">{record}</span></div>
      <div className="mt-1.5 h-2.5 overflow-hidden rounded-full bg-raised"><div className="h-full rounded-full" style={{ width: `${rate(record) * 100}%`, background: color }} /></div></div></div>
  );
  return <Panel className="space-y-5 p-4 sm:p-6"><h3 className="text-lg [font-stretch:112%]">Home and away records</h3>{row(away, away.record.away, "on the road", colors.away)}{row(home, home.record.home, "at home", colors.home)}</Panel>;
}

function Edges({ side, team }: { side: Side; team: Team }) {
  const chips = (xs: Side["strengths"], good: boolean) => xs.slice(0, 3).map((x) => (
    <li key={x.metric} className={`flex items-center gap-2 rounded-full px-3 py-1.5 text-[15px] ${good ? "bg-win/25" : "bg-loss/25"}`}><span aria-hidden className={`font-bold ${good ? "text-good" : "text-bad"}`}>{good ? "▲" : "▼"}</span>{x.label} <span className="num font-bold">#{x.rank}</span></li>));
  return (
    <Panel className="p-4 sm:p-5"><h3 className="mb-3 flex items-center gap-2"><TeamLogo team={team} size={26} />{team.name}: best and worst</h3>
      <ul className="flex flex-wrap gap-2">{chips(side.strengths, true)}{chips(side.weaknesses, false)}</ul>
      {!side.strengths.length && !side.weaknesses.length && <p className="text-soft">Middle of the league in every area.</p>}</Panel>
  );
}

function ReportNote({ home, away, homeName, awayName }: { home: Side; away: Side; homeName: string; awayName: string }) {
  if ([...home.players, ...away.players].some((p) => p.source === "espn")) return <>From ESPN&rsquo;s current injury list.</>;
  const say = (s: Side, n: string) => (s.reportAt ? `${n} report from ${wallClock(s.reportAt)}${s.reportCarried ? " (previous game)" : ""}.` : `No recent ${n} report.`);
  return <>{say(away, awayName)} {say(home, homeName)}</>;
}

function Roster({ side, team, roster }: { side: Side; team: Team; roster: RosterPlayer[] }) {
  const extra = new Map(roster.map((p) => [p.id, p]));
  const all = side.players.map((p): MatchPlayer => ({ ...extra.get(p.id), ...p, pts: p.pts ?? extra.get(p.id)?.pts, reb: p.reb ?? extra.get(p.id)?.reb, ast: p.ast ?? extra.get(p.id)?.ast, jersey: p.jersey ?? extra.get(p.id)?.jersey }));
  const hurt = all.filter((p) => p.status && p.playProb < 0.8);
  const stars = all.filter((p) => p.playProb >= 0.3).sort((a, b) => (b.pts ?? b.minutes / 3) - (a.pts ?? a.minutes / 3)).slice(0, 5);
  const best = Math.max(...stars.map((p) => p.pts ?? 0), 1);
  const color = deepColor(team);
  const badge = (p: MatchPlayer) => <span aria-hidden className="score grid h-11 w-11 shrink-0 place-items-center rounded-xl text-xl text-white" style={{ background: color }}>{p.jersey ?? p.name[0]}</span>;
  return (
    <Panel className="overflow-hidden">
      <div className="flex items-center gap-3 px-4 py-3 sm:px-6" style={{ background: `linear-gradient(100deg, ${color}, transparent)` }}><TeamLogo team={team} size={44} /><h3 className="flex-1 text-xl [font-stretch:112%]">{team.name}</h3>
        <span className="text-right text-[14px] text-white/85">{side.b2b ? "Played last night" : `${side.restDays}${side.restDays >= 5 ? "+" : ""} ${side.restDays === 1 ? "day" : "days"} rest`}</span></div>
      <ul className="px-4 sm:px-6">{stars.map((p) => (
        <li key={p.id} className="flex items-center gap-3 border-b border-line py-3">{badge(p)}
          <div className="min-w-0 flex-1"><div className="truncate font-bold"><span className="sm:hidden">{p.name.replace(/^(\S)\S* /, "$1. ")}</span><span className="hidden sm:inline">{p.name}{p.projectedStarter && <span className="font-normal text-dim"> starter</span>}</span></div>
            <div className="mt-1.5 h-2 rounded-full bg-raised" aria-hidden><div className="h-full rounded-full bg-linear-to-r from-blue to-violet" style={{ width: `${((p.pts ?? 0) / best) * 100}%` }} /></div></div>
          {p.pts != null ? <dl className="num flex gap-3 text-center">{([["PTS", p.pts], ["REB", p.reb], ["AST", p.ast]] as const).map(([k, v]) => <div key={k} className="w-9"><dd className="text-lg leading-tight font-extrabold">{v?.toFixed(1)}</dd><dt className="text-[12px] text-dim">{k}</dt></div>)}</dl>
            : <span className="num text-soft">{p.minutes.toFixed(0)} min</span>}
        </li>))}</ul>
      <div className="px-4 py-4 sm:px-6"><h4 className="mb-2 font-bold">Injuries</h4>
        {hurt.length ? <ul className="space-y-2">{hurt.map((p) => (
          <li key={p.id} className="flex items-baseline justify-between gap-3 text-[15px]"><span className="min-w-0"><span className="font-semibold">{p.name}</span>{p.reason && <span className="text-dim">, {p.reason.replace(/^Injury\/Illness - /, "").replaceAll("; ", ", ").toLowerCase().replace("g league", "G League")}</span>}</span>
            <span className={`shrink-0 font-bold ${statusColor(p.status!)}`}>{p.status === "Day-To-Day" ? "Day to day" : p.status}</span></li>))}</ul> : <p className="text-soft">Nobody in the rotation is listed.</p>}
      </div>
    </Panel>
  );
}

function HeadToHead({ meetings, home, away, colors }: { meetings: Meeting[]; home: Team; away: Team; colors: Colors }) {
  if (!meetings.length) return <Empty title="These teams have not met in the data" />;
  const winner = (m: Meeting) => ((m.homeScore > m.awayScore ? m.home : m.away) === home.id ? home : away);
  const hw = meetings.filter((m) => winner(m) === home).length, aw = meetings.length - hw;
  const score = (m: Meeting, t: Team) => (m.home === t.id ? m.homeScore : m.awayScore);
  return (
    <Panel className="overflow-hidden">
      <div className="flex items-center gap-3 p-4 sm:gap-6 sm:p-6"><TeamLogo team={away} size={64} className="max-sm:!h-11 max-sm:!w-11" /><span className="score text-5xl sm:text-6xl">{aw}</span>
        <div className="flex-1"><div className="flex h-4 gap-1" aria-hidden>{Array.from({ length: meetings.length }, (_, i) => <i key={i} className="flex-1 -skew-x-[18deg] rounded-[3px]" style={{ background: i < aw ? colors.away : colors.home }} />)}</div>
          <p className="mt-2 text-center text-[15px] text-soft">{hw === aw ? "Even" : `${hw > aw ? home.name : away.name} lead`} over the last {meetings.length}</p></div>
        <span className="score text-5xl sm:text-6xl">{hw}</span><TeamLogo team={home} size={64} className="max-sm:!h-11 max-sm:!w-11" /></div>
      <ol className="border-t border-line">{meetings.map((m) => { const w = winner(m); return (
        <li key={m.gameId} className="grid grid-cols-[1fr_auto_1fr] items-center gap-3 border-b border-line px-4 py-3 last:border-0 sm:px-6" style={{ background: `linear-gradient(${w === home ? 270 : 90}deg, color-mix(in oklab, ${w === home ? colors.homeDeep : colors.awayDeep} 70%, transparent), transparent 45%)` }}>
          <div className={`flex items-center gap-3 ${w === away ? "font-extrabold" : "text-soft"}`}><TeamLogo team={away} size={34} /><span className="hidden sm:inline">{away.name}</span>{w === away && <span className="text-[14px] font-bold text-good">Won</span>}</div>
          <div className="text-center"><div className="score text-2xl"><span className={w === away ? "" : "text-soft/70"}>{score(m, away)}</span> <span className="text-dim">–</span> <span className={w === home ? "" : "text-soft/70"}>{score(m, home)}</span></div>
            <div className="num mt-1 text-[13px] text-soft">{day(m.date)}, {m.date.slice(0, 4)}{m.playoffs ? ", playoffs" : ""}</div></div>
          <div className={`flex items-center justify-end gap-3 ${w === home ? "font-extrabold" : "text-soft"}`}>{w === home && <span className="text-[14px] font-bold text-good">Won</span>}<span className="hidden sm:inline">{home.name}</span><TeamLogo team={home} size={34} /></div>
        </li>); })}</ol>
    </Panel>
  );
}
