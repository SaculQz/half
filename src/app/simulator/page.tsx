import type { Metadata } from "next";
import Link from "next/link";
import { ART } from "@/components/sim/hub-art";
import { TOOLS } from "@/components/sim/tools";
import { TeamLogo } from "@/components/team-logo";
import { Empty, PageTitle, Panel, Section } from "@/components/ui";
import { deepColor, teamColor } from "@/lib/color";
import { pct } from "@/lib/format";
import { baseline } from "@/lib/sim/server";

export const revalidate = 1800;
export const metadata: Metadata = { title: "NBA Simulator", description: "Simulate the NBA season, playoffs, title race, dream matchups across eras, custom lineups and injuries." };
const TINT = ["#12337f,#0e1230", "#6b3d10,#0e1230", "#43258f,#0e1230", "#7f2b12,#12143a", "#0d5a58,#0e1230", "#5c1440,#0e1230"];

export default async function SimulatorHub() {
  const b = await baseline();
  if (!b) return <div className="space-y-6"><PageTitle title="Simulator" /><Empty title="Not ready yet">The simulator needs a few weeks of results to work with.</Empty></div>;
  const by = Object.fromEntries(b.teams.map((t) => [t.id, t])), top = [...b.result.teams].sort((x, y) => y.title - x.title).slice(0, 6), c = b.sim.check;
  return (
    <div className="space-y-12">
      <div className="space-y-6"><PageTitle title="Simulator">Play the season forward, rewrite it, or invent your own.</PageTitle>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{TOOLS.map((t, i) => (
          <Link key={t.href} href={t.href} className="card group overflow-hidden rounded-3xl border border-white/12" style={{ ["--a" as string]: "#4b8bff", ["--h" as string]: "#9a6bff", background: `linear-gradient(160deg,${TINT[i]})` }}>
            <svg viewBox="0 0 180 104" className="logo block w-full px-4 pt-5" aria-hidden>{ART[t.href]}</svg>
            <div className="p-5"><h2>{t.name}</h2><p className="mt-1 text-soft">{t.line}</p></div></Link>))}</div></div>
      <Section title="Title race right now" note="From 10,000 simulated seasons." action={<Link href="/simulator/title" className="link">All 30 teams</Link>}>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">{top.map((t) => <Link key={t.id} href="/simulator/title" className="card rounded-2xl p-4 text-center" style={{ ["--a" as string]: teamColor(by[t.id]), ["--h" as string]: teamColor(by[t.id]), background: `linear-gradient(170deg, ${deepColor(by[t.id])}, var(--color-panel))` }}><TeamLogo team={by[t.id]} size={64} className="mx-auto" /><p className="mt-2 font-bold">{by[t.id].name}</p><p className="score mt-1 text-3xl">{pct(t.title)}</p></Link>)}</div></Section>
      {c && <Section title="How far to trust it"><Panel className="p-5 text-soft sm:p-6"><p className="max-w-3xl">The same method was run on each of the last {c.of} seasons, stopped at the point where this one is now. Final win totals landed inside its 80% range {pct(c.coverage80)} of the time, and its average miss was {c.winsError} wins. The favorite won the title {c.favoriteWon} times, and the champion came from its top three {c.topThreeWon} times.</p><p className="mt-3 max-w-3xl">It knows results, opponents and home court. It does not know about trades, new injuries or teams resting players late in the year. Tiebreakers are simplified to head-to-head, then conference record, then a coin flip.</p></Panel></Section>}
    </div>
  );
}
