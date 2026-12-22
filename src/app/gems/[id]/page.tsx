import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { GemScore, Jersey } from "@/components/gems/art";
import { GameLog } from "@/components/gems/charts";
import { ProOnly, ProTag } from "@/components/me";
import { TeamLogo } from "@/components/team-logo";
import { Back, Panel, Section } from "@/components/ui";
import { deepColor, teamColor } from "@/lib/color";
import { getGems, getPlayer, getTeams } from "@/lib/data";
import { ordinal, signed } from "@/lib/format";
import { CATEGORIES, mainPos, PARTS } from "@/lib/gems";

export const revalidate = 300;
export const generateStaticParams = () => [];
type Props = { params: Promise<{ id: string }> };
const load = async (params: Props["params"]) => { const { id } = await params; const doc = /^\d{1,9}$/.test(id) ? await getPlayer(id) : null; if (!doc) notFound(); return doc; };
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { card, explain } = await load(params);
  return { title: `${card.name} scouting report`, description: explain[0] };
}

export default async function PlayerPage({ params }: Props) {
  const doc = await load(params);
  const [{ teams }, gems] = await Promise.all([getTeams(), getGems()]);
  const p = doc.card, by = Object.fromEntries(teams.map((t) => [t.id, t])), team = by[p.team], color = teamColor(team);
  const twins = (gems?.players ?? []).filter((x) => x.id !== p.id && !x.star && mainPos(x.pos) === mainPos(p.pos))
    .map((x) => ({ x, d: Math.abs(x.ppg - p.ppg) / 6 + Math.abs(x.rpg - p.rpg) / 3 + Math.abs(x.apg - p.apg) / 2 + Math.abs(x.mpg - p.mpg) / 8 + Math.abs(x.usage - p.usage) / 5 })).sort((a, b) => a.d - b.d).slice(0, 3).map((o) => o.x);
  const change: [string, number | null, number | null, string][] = [["Points", doc.earlier.pts, doc.recent.pts, ""], ["Rebounds", doc.earlier.reb, doc.recent.reb, ""], ["Assists", doc.earlier.ast, doc.recent.ast, ""], ["True shooting", doc.earlier.ts, doc.recent.ts, "%"]];
  return (
    <div className="space-y-12">
      <div className="relative -mx-4 -mt-5 overflow-hidden p-4 sm:mx-0 sm:mt-0 sm:rounded-3xl sm:p-8" style={{ background: `radial-gradient(44rem 26rem at 12% 60%, ${deepColor(team)}, transparent), linear-gradient(120deg,#171b3d,#0a0d20)` }}>
        <TeamLogo team={team} size={520} eager ghost className="absolute -top-16 -right-24 max-w-none opacity-10" />
        <div className="relative"><Back href="/gems">Hidden Gems</Back>
          <div className="mt-6 flex flex-wrap items-center gap-x-10 gap-y-6">
            <Jersey team={team} number={p.jersey} name={p.name} size={176} className="shrink-0 drop-shadow-2xl max-sm:!h-32 max-sm:w-28" />
            <div className="min-w-0 flex-1 basis-64 max-sm:order-3 max-sm:basis-full"><h1 className="sm:!text-5xl">{p.name}</h1>
              <Link href={`/teams/${team.slug}`} className="mt-2 inline-flex items-center gap-2 text-lg text-soft hover:text-ink"><TeamLogo team={team} size={30} />{team.fullName}</Link>
              <p className="mt-1 text-[15px] text-soft">{[p.pos, p.height, p.age !== null && `age ${p.age}`, p.exp === 0 ? "rookie" : p.exp !== null && `${p.exp} year${p.exp === 1 ? "" : "s"} of experience`].filter(Boolean).join(", ")}</p>
              {p.tags.length > 0 && <ul className="mt-3 flex flex-wrap gap-2">{p.tags.map((t) => <li key={t} className="rounded-full bg-white/12 px-3 py-1 text-[14px] font-semibold">{CATEGORIES.find((c) => c.key === t)!.label}</li>)}</ul>}</div>
            <div className="text-center max-sm:ml-auto [&_svg]:max-sm:scale-90"><GemScore score={p.score} size={150} id={p.id} /><p className="mt-1 text-[15px] text-soft">{p.star ? "Already a star, so not ranked" : `${ordinal(p.rank!)} of ${gems?.players.filter((x) => !x.star).length ?? "–"} scouted`}</p></div>
          </div>
          <dl className="num mt-8 grid grid-cols-3 gap-2 sm:grid-cols-6">{([["Points", p.ppg], ["Rebounds", p.rpg], ["Assists", p.apg], ["Minutes", p.mpg], ["True shooting", `${p.ts}%`], ["Impact", signed(p.impact)]] as const).map(([k, v]) => <div key={k} className="flex flex-col-reverse rounded-2xl bg-night/65 p-3 sm:p-4"><dt className="mt-1 text-[14px] text-white/75">{k}</dt><dd className="score text-2xl sm:text-3xl">{v}</dd></div>)}</dl>
        </div>
      </div>

      <div className="grid gap-x-6 gap-y-12 lg:grid-cols-[3fr_2fr]">
        <Section title={p.star ? "What the numbers say" : "Why he stands out"} note="Written automatically from his statistics.">
          <Panel className="p-5 sm:p-6"><div className="space-y-3 text-[17px]">{doc.explain.map((s, i) => <p key={i} className={i ? "text-soft" : "text-xl font-semibold"}>{s}</p>)}</div>{doc.caution && <p className="mt-4 rounded-xl bg-warn/12 px-4 py-3 text-[15px] text-warn">{doc.caution}</p>}</Panel>
        </Section>
        <Section title="Score breakdown">
          <Panel className="p-5 sm:p-6"><ul className="space-y-4">{PARTS.map((x) => { const v = p.parts[x.key]; return <li key={x.key}><div className="num flex justify-between text-[16px]"><span className="font-semibold">{x.label} <span className="font-normal text-dim">{Math.round((gems?.weights[x.key] ?? 0) * 100)}%</span></span><span className="font-extrabold">{v ?? "–"}</span></div><div className="mt-1.5 h-2.5 rounded-full bg-raised"><div className="h-full rounded-full bg-gradient-to-r from-[#7dfbe0] via-blue to-violet" style={{ width: `${v ?? 50}%`, opacity: v === null ? 0.25 : 1 }} /></div>{v === null && <p className="mt-1 text-[13px] text-dim">Not enough games to measure, so it counts as 50.</p>}</li>; })}</ul></Panel>
        </Section>
      </div>

      <Section title="Game by game"><Panel className="p-4 sm:p-6"><GameLog games={doc.games} abbr={Object.fromEntries(teams.map((t) => [t.id, t.abbr]))} color={color} leagueTs={doc.leagueTs} name={p.name} /></Panel></Section>

      <Section title="Then and now" note={`Averages in his last ${doc.recent.games} games against everything before.`}>
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">{change.map(([k, a, b, u]) => { const up = a !== null && b !== null ? b - a : null; return (
          <Panel key={k} className="num p-4 sm:p-5"><p className="text-[15px] text-soft">{k}</p><p className="score mt-2 text-4xl">{b === null ? "–" : b.toFixed(1)}{b !== null && u && <small className="text-xl">{u}</small>}</p><p className="mt-2 text-[15px] text-dim">from {a === null ? "–" : `${a.toFixed(1)}${u}`}{up !== null && Math.abs(up) >= 0.05 && <span className={`ml-2 font-bold ${up > 0 ? "text-good" : "text-bad"}`}>{signed(up)}</span>}</p></Panel>); })}</div>
        {doc.lastSeason && <p className="mt-3 text-[15px] text-dim">Last season: {doc.lastSeason.ppg.toFixed(1)} points in {doc.lastSeason.mpg.toFixed(1)} minutes, impact {signed(doc.lastSeason.impact)}.</p>}
      </Section>

      <Section title="Against the league" note={<>Percentile among {gems?.players.length ?? "all"} regulars. Counting stats are per 36 minutes. <ProTag /></>}>
        <ProOnly what="Full percentile profile"><Panel className="p-5 sm:p-6"><div className="grid gap-x-10 gap-y-4 md:grid-cols-2">{doc.stats.map((s) => (
          <div key={s.key}><div className="num flex justify-between text-[16px]"><span>{s.label}</span><span><b>{s.value === null ? "–" : s.key === "io" || s.key === "id" ? signed(s.value) : `${s.value.toFixed(1)}${["ts", "fg3", "usage"].includes(s.key) ? "%" : ""}`}</b> <span className="text-dim">{s.pct === null ? "" : ordinal(Math.min(99, Math.max(1, s.pct)))}</span></span></div>
            <div className="mt-1.5 h-2.5 rounded-full bg-raised"><div className="h-full rounded-full" style={{ width: `${s.pct ?? 0}%`, background: color, opacity: (s.pct ?? 0) >= 50 ? 1 : 0.5 }} /></div></div>))}</div>
          {doc.official.net !== null && <p className="num mt-6 border-t border-line pt-4 text-[15px] text-soft">With him on the floor his team scores {doc.official.off} and allows {doc.official.def} points per 100 possessions, a net of {signed(doc.official.net)}. The team&rsquo;s overall net is {signed(doc.official.teamNet)}.</p>}</Panel></ProOnly>
      </Section>

      {twins.length > 0 && <Section title="Similar players" note="Closest scouted players at his position in scoring, rebounding, assists, minutes and usage.">
        <div className="grid gap-3 sm:grid-cols-3">{twins.map((x) => <Link key={x.id} href={`/gems/${x.id}`} className="card flex items-center gap-4 rounded-2xl border border-line bg-panel p-4" style={{ ["--a" as string]: teamColor(by[x.team]), ["--h" as string]: teamColor(by[x.team]) }}><Jersey team={by[x.team]} number={x.jersey} name={x.name} size={56} className="shrink-0" /><span className="min-w-0 flex-1"><span className="block font-bold">{x.name}</span><span className="num text-[15px] text-dim">{x.ppg} / {x.rpg} / {x.apg}</span></span><GemScore score={x.score} size={48} id={`t${x.id}`} /></Link>)}</div></Section>}
    </div>
  );
}
