"use client";
import Link from "next/link";
import type { Team } from "@/lib/types";
import type { CapRules, Check, Factor, TeamReport, TradeCard, TradeCheck, TradeResult } from "@/lib/trade/types";
import { deepColor, teamColor } from "@/lib/color";
import { pct, seasonLabel, signed } from "@/lib/format";
import { Jersey } from "../gems/art";
import { ProTag } from "../me";
import { TeamLogo } from "../team-logo";
import { Section } from "../ui";
import { PayrollBar } from "./bits";

const LOOK = {
  breaks: { mark: "✕", bg: "linear-gradient(110deg,#7a1426,#2a0f24 70%)", head: "Breaks a salary cap rule", sub: "At least one check below fails, so this version would not go through." },
  unsure: { mark: "?", bg: "linear-gradient(110deg,#7a4a08,#2a1c1a 70%)", head: "Can't be confirmed", sub: "Nothing below clearly fails, but something needed for the answer is unknown or too close to call." },
  passes: { mark: "✓", bg: "linear-gradient(110deg,#0d5a3a,#0c2530 70%)", head: "Passes every check we can run", sub: "That is not a ruling that the trade is legal. Money owed to former players, unused exceptions and private contract terms are not in our data." },
} as const;
const DOT: Record<Check["state"], [string, string, string]> = { bad: ["✕", "bg-loss text-white", "Fails"], unsure: ["?", "bg-warn text-[#050817]", "Unsure"], ok: ["✓", "bg-win text-white", "Passes"], note: ["i", "bg-raised text-ink", "Note"] };
const Line = ({ c }: { c: Check }) => <li className="flex gap-3"><span className={`mt-0.5 grid h-6 w-6 shrink-0 place-items-center rounded-full text-[14px] font-extrabold ${DOT[c.state][1]}`} role="img" aria-label={DOT[c.state][2]}>{DOT[c.state][0]}</span><span>{c.text}</span></li>;

export function Results({ data, cards, teams, rules, season, check }: { check: TradeCheck; data: TradeResult; cards: Map<number, TradeCard>; teams: Record<number, Team>; rules: CapRules | null; season: number }) {
  const v = LOOK[data.rules.verdict], cols = data.reports.length === 3 ? "lg:grid-cols-3" : "lg:grid-cols-2";
  return (
    <div className="space-y-12">
      <Section title="The grades" note="A projection, not a fact. C+ is a trade that changes nothing. Percentages show how much each part counts.">
        <div className={`grid gap-4 ${cols}`}>{data.reports.map((r, i) => <GradeCard key={r.team} r={r} team={teams[r.team]} delay={i * 140} />)}</div></Section>

      <Section title="The rules" note="From published salaries and the league's cap figures for this season.">
        <div className="pop flex items-center gap-4 rounded-3xl p-5 sm:p-6" style={{ background: v.bg }}><span aria-hidden className="score grid h-14 w-14 shrink-0 place-items-center rounded-full bg-white/15 text-3xl ring-2 ring-white/40">{v.mark}</span><div><p className="text-2xl leading-tight font-extrabold [font-stretch:112%]">{v.head}</p><p className="mt-1 max-w-3xl text-white/85">{v.sub}</p></div></div>
        {data.rules.general.length > 0 && <ul className="mt-4 space-y-2">{data.rules.general.map((c) => <Line key={c.text} c={c} />)}</ul>}
        <div className={`mt-4 grid gap-4 ${cols}`}>{data.rules.teams.map((t) => <div key={t.team} className="rounded-3xl border border-line bg-panel p-5"><div className="mb-4 flex items-center gap-3"><TeamLogo team={teams[t.team]} size={36} /><h3 className="text-lg font-extrabold">{teams[t.team].name}</h3></div>
          {t.money && rules && <PayrollBar team={teams[t.team]} before={t.money.before} after={t.money.after} unknown={t.money.unknown} rules={rules} />}
          <ul className="mt-4 space-y-2.5 text-[15px]">{t.checks.map((c) => <Line key={c.text} c={c} />)}</ul></div>)}</div></Section>

      <Section title="What changes on the floor" note="Team totals at projected minutes, before and after. Bars to the right are gains.">
        <div className={`grid gap-4 ${cols}`}>{data.reports.map((r) => <div key={r.team} className="rounded-3xl border border-line bg-panel p-5"><div className="mb-4 flex items-center gap-3"><TeamLogo team={teams[r.team]} size={36} /><h3 className="text-lg font-extrabold">{teams[r.team].name}</h3></div><div className="space-y-4">{r.factors.map((f) => <FactorRow key={f.key} f={f} color={teamColor(teams[r.team])} />)}</div></div>)}</div>
        {!data.pro && <Upsell>Spacing, playmaking, rebounding, balance, depth and age, with projected minutes and playoff odds for every team, are in the full report.</Upsell>}</Section>

      <Section title="Projected starters" note="The five with the most projected minutes, with at least one guard, forward and center.">
        <div className={`grid gap-4 ${data.reports.length === 2 ? "xl:grid-cols-2" : ""}`}>{data.reports.map((r) => <Lineups key={r.team} r={r} team={teams[r.team]} teams={teams} cards={cards} />)}</div></Section>

      {data.reports.some((r) => r.detail) && <Section title="Rotation and odds" note={<>Projected minutes for the ten men who would play most, and 2,500 simulated finishes to the season. <ProTag /></>}>
        <div className={`grid gap-4 ${cols}`}>{data.reports.map((r) => r.detail && <Rotation key={r.team} r={r} team={teams[r.team]} cards={cards} />)}</div></Section>}

      <details className="rounded-2xl border border-line bg-panel p-5 text-soft"><summary className="text-lg font-bold text-ink">How the grade works</summary><div className="mt-3 max-w-3xl space-y-3">
        <p>Half of the grade is this season, three tenths is two seasons from now, and a fifth is contract value. If a salary is unknown, contract value is left out and the other two carry the weight.</p>
        <p>This season: each player is worth so many points per 100 possessions, the same rating Hidden Gems uses. We share out 240 minutes before and after the trade and compare. The rating was tested on {check.teams} team changes in real mid-season trades since {seasonLabel(check.seasons[0])}: results moved about {check.slope} points for each point predicted, so every projection here is cut to match. Real teams also moved by about {check.unexplained} points in ways the numbers did not see coming.</p>
        <p>Two seasons on: ratings move by the average change players have shown at each age since 1996–97. A traded player whose contract is up by then counts half, since he may leave.</p>
        <p>Contract value: what his play costs at league prices, less his salary this season.</p>
        <p>It cannot see fit, coaching, locker rooms or injuries to come. The write-ups are built from these numbers by fixed rules, not by a language model.</p></div></details>
      <p className="text-[14px] text-dim">Draft picks are not included, because we have no verified source for who owns which pick. Salaries are for {seasonLabel(season)}, from ESPN. {rules && <>Rules and cap figures: {rules.sources.map((s, i) => <span key={s.name + i}>{i > 0 && ", "}{s.url ? <a className="link" href={s.url}>{s.name}</a> : s.name}</span>)}.</>}</p>
    </div>
  );
}

function GradeCard({ r, team, delay }: { r: TeamReport; team: Team; delay: number }) {
  return (
    <article className="relative overflow-hidden rounded-3xl border border-white/12 p-5 sm:p-7" style={{ background: `linear-gradient(140deg, ${deepColor(team)}, var(--color-panel) 75%)` }}>
      <TeamLogo team={team} size={280} ghost className="absolute -right-16 -bottom-16 max-w-none opacity-[.13]" />
      <div className="relative">
        <div className="flex items-start justify-between gap-4"><div className="flex items-center gap-3"><TeamLogo team={team} size={52} /><h3 className="text-2xl font-extrabold [font-stretch:112%]">{team.name}</h3></div>
          <span className="score pop text-8xl" style={{ animationDelay: `${delay}ms` }} aria-label={`Grade ${r.grade.replace("−", " minus").replace("+", " plus")}`}>{r.grade}</span></div>
        <dl className="num mt-3 flex flex-wrap gap-x-8 gap-y-2"><div className="flex flex-col-reverse"><dt className="text-[14px] text-white/75">points a game{Math.abs(r.high - r.low) >= 0.15 ? `, likely ${signed(r.low)} to ${signed(r.high)}` : ""}</dt><dd className="score text-4xl">{signed(r.points)}</dd></div><div className="flex flex-col-reverse"><dt className="text-[14px] text-white/75">wins this season</dt><dd className="score text-4xl">{signed(r.wins)}</dd></div></dl>
        <div className="mt-5 space-y-3">{r.parts.map((p) => <div key={p.label}><div className="num flex justify-between gap-3 text-[15px]"><span>{p.label} <span className="text-white/60">{Math.round(p.weight * 100)}%</span></span><b>{p.text}</b></div><Diverge size={(p.z / 3) * 100} color={teamColor(team)} /></div>)}</div>
        <div className="mt-5 space-y-2">{r.summary.map((s) => <p key={s}>{s}</p>)}</div>
        {r.notes.length > 0 && <ul className="mt-4 space-y-1 text-[14px] text-warn">{r.notes.map((n) => <li key={n}>{n}</li>)}</ul>}
      </div>
    </article>
  );
}

const Diverge = ({ size, color }: { size: number; color: string }) => (
  <div aria-hidden className="relative mt-1 h-3 rounded-full bg-night/70"><span className="absolute inset-y-0 left-1/2 w-0.5 bg-white/50" /><span className="reveal absolute inset-y-0 rounded-full" style={{ left: size >= 0 ? "50%" : `${50 + size / 2}%`, width: `${Math.max(1, Math.abs(size) / 2)}%`, background: size >= 0 ? color : "#cf3247", transformOrigin: size >= 0 ? "left" : "right" }} /></div>
);

const FactorRow = ({ f, color }: { f: Factor; color: string }) => (
  <div><div className="num flex items-baseline justify-between gap-3"><span className="font-bold">{f.label}</span><span className="text-[15px]"><span className="text-dim">{f.before} to </span><b>{f.after}</b></span></div><Diverge size={f.size} color={color} /><p className="mt-1 text-[14px] text-dim">{f.key === "balance" ? `Guard, forward and center minutes. ${f.text}.` : `${f.text}.`}</p></div>
);

function Lineups({ r, team, teams, cards }: { r: TeamReport; team: Team; teams: Record<number, Team>; cards: Map<number, TradeCard> }) {
  const row = (ids: number[], label: string) => (
    <div><p className="mb-1 font-bold text-white/85">{label}</p><div className="grid grid-cols-5 gap-1">{ids.map((id) => { const p = cards.get(id)!, fresh = p.team !== r.team; return <div key={id} className={`rounded-2xl p-1 text-center ${fresh ? "bg-white/15 ring-2 ring-white" : ""}`}><Jersey team={fresh ? teams[p.team] : team} number={p.num} name={p.name} size={76} className="mx-auto h-auto w-full max-w-20" /><p className="truncate text-[13px] font-bold">{p.name.split(" ").slice(1).join(" ") || p.name}</p><p className="text-[12px] text-white/75">{fresh ? "New" : p.pos}</p></div>; })}</div></div>);
  return <div className="rounded-3xl border border-white/12 p-4 sm:p-6" style={{ background: `linear-gradient(160deg, ${deepColor(team)}, var(--color-panel))` }}><div className="mb-3 flex items-center gap-3"><TeamLogo team={team} size={40} /><h3 className="text-xl font-extrabold">{team.name}</h3></div><div className="space-y-4">{row(r.lineup.before, "Now")}{row(r.lineup.after, "After the trade")}</div></div>;
}

function Rotation({ r, team, cards }: { r: TeamReport; team: Team; cards: Map<number, TradeCard> }) {
  const d = r.detail!, was = new Map(d.rosterBefore.map((x) => [x.id, x.min])), o = d.odds;
  return (
    <div className="rounded-3xl border border-line bg-panel p-5"><div className="mb-4 flex items-center gap-3"><TeamLogo team={team} size={36} /><h3 className="text-lg font-extrabold">{team.name}</h3></div>
      {o && <dl className="num mb-5 grid grid-cols-3 gap-2 text-center">{([["Wins", o.before.wins.toFixed(1), o.after.wins.toFixed(1)], ["Playoffs", pct(o.before.playoffs), pct(o.after.playoffs)], ["Title", pct(o.before.title), pct(o.after.title)]] as const).map(([k, a, b]) => <div key={k} className="rounded-2xl bg-night/60 p-3"><dt className="text-[14px] text-dim">{k}</dt><dd><span className="text-[14px] text-dim">{a} to </span><span className="score text-2xl">{b}</span></dd></div>)}</dl>}
      <ul className="num space-y-2">{d.rosterAfter.slice(0, 10).map((x) => { const p = cards.get(x.id)!, old = was.get(x.id); return <li key={x.id} className="grid grid-cols-[minmax(0,1fr)_5rem_5.500rem] items-center gap-3 text-[15px]"><span className="truncate"><b>{p.name}</b> <span className="text-dim">{p.pos}</span></span><span aria-hidden className="h-2.5 rounded-full bg-raised"><span className="block h-full rounded-full" style={{ width: `${(x.min / 42) * 100}%`, background: teamColor(team) }} /></span><span className="text-right"><b>{x.min.toFixed(0)} min</b> <span className={`text-[13px] ${old === undefined ? "text-good" : "text-dim"}`}>{old === undefined ? "new" : signed(x.min - old, 0).replace(/^0$/, "")}</span></span></li>; })}</ul></div>
  );
}

const Upsell = ({ children }: { children: string }) => <p className="mt-4 rounded-2xl border border-violet/50 bg-[linear-gradient(120deg,#2a1c66,#11142c_70%)] p-5">{children} <Link href="/pricing" className="link font-bold">See Pro</Link></p>;
