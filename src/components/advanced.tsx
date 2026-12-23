"use client";
import { useEffect, useState } from "react";
import type { Advanced, Phase } from "@/lib/advanced";
import type { Team } from "@/lib/types";
import { matchColors } from "@/lib/color";
import { ordinal, signed } from "@/lib/format";
import { ProCard, useMe } from "./me";
import { call } from "./play/store";
import { TeamLogo } from "./team-logo";
import { Panel } from "./ui";

const verdict = (e: number) => (e >= 1 ? "Big edge" : e >= 0.35 ? "Edge" : e > -0.35 ? "Even" : e > -1 ? "Tough" : "Very tough");
export function AdvancedMatchup({ id, home, away }: { id: number; home: Team; away: Team }) {
  const { me, ready } = useMe(), [d, setD] = useState<Advanced | null>(null), [error, setError] = useState<string | null>(null), [n, setN] = useState(0);
  useEffect(() => { if (!ready || !me.pro) return; let on = true; setError(null); call<Advanced>(`/api/matchup/${id}`).then((x) => on && setD(x)).catch((e) => on && setError((e as Error).message)); return () => { on = false; }; }, [id, ready, me.pro, n]);
  if (ready && !me.pro) return <ProCard what="Advanced matchup analysis">How each attack fits the other defense, what has changed lately, and how much every key player moves the odds.</ProCard>;
  if (error) return <p className="rounded-2xl border border-line bg-panel p-5">{error} <button type="button" className="link" onClick={() => setN(n + 1)}>Try again</button></p>;
  if (!d) return <div className="space-y-3" role="status" aria-label="Loading"><div className="skeleton h-56" /><div className="skeleton h-56" /></div>;
  const c = matchColors(home, away), color = { [home.id]: c.home, [away.id]: c.away };
  const top = Math.max(0.05, ...d.swings.map((s) => Math.abs(s.change)));
  const attack = (t: Team, other: Team, xs: Phase[]) => (
    <Panel key={t.id} className="p-4 sm:p-6"><h3 className="flex items-center gap-2.5 text-lg"><TeamLogo team={t} size={32} />When the {t.name} attack</h3>
      <ul className="mt-4 space-y-4">{xs.map((x) => <li key={x.key}>
        <div className="num flex items-baseline justify-between gap-3"><span className="font-bold">{x.label}</span><span className={`font-bold ${x.edge >= 0.35 ? "text-good" : x.edge <= -0.35 ? "text-bad" : "text-soft"}`}>{verdict(x.edge)}</span></div>
        <div aria-hidden className="relative mt-1.5 h-3 rounded-full bg-raised"><i className="absolute -inset-y-0.5 left-1/2 w-0.5 bg-rule" /><i className="reveal absolute inset-y-0 rounded-full" style={{ left: x.edge >= 0 ? "50%" : `${50 + (x.edge / 3) * 50}%`, width: `${Math.max(1, (Math.abs(x.edge) / 3) * 50)}%`, transformOrigin: x.edge >= 0 ? "left" : "right", background: x.edge >= 0 ? color[t.id] : "var(--color-loss)" }} /></div>
        <p className="num mt-1.5 text-[14px] text-soft">{t.abbr} {ordinal(x.rank)}, {other.abbr} defense {ordinal(x.allowedRank)}. Expect about <b className="text-ink">{x.expected.toFixed(1)}{x.unit}</b>; the average is {x.league.toFixed(1)}{x.unit}.</p></li>)}</ul></Panel>);
  return (
    <div className="space-y-4">
      <div className="grid gap-4 lg:grid-cols-2">{attack(away, home, d.phases.filter((x) => x.attack === away.id))}{attack(home, away, d.phases.filter((x) => x.attack === home.id))}</div>
      {d.swings.length > 0 && <Panel className="p-4 sm:p-6"><h3 className="text-lg">Who moves the odds</h3><p className="mt-1 text-[15px] text-dim">How his team&rsquo;s win chance would change if he sat out, or came back if he is out. Only players our ratings say help their team are listed.</p>
        <div className="mt-4 grid gap-x-10 gap-y-6 lg:grid-cols-2">{[away, home].map((t) => <ul key={t.id} className="space-y-3">{d.swings.filter((s) => s.team === t.id).map((s) => <li key={s.id} className="num grid grid-cols-[1.750rem_minmax(0,1fr)_3.750rem] items-center gap-3"><TeamLogo team={t} size={28} /><span className="min-w-0"><span className="flex items-baseline justify-between gap-2"><span className="truncate font-bold">{s.name}</span><span className="shrink-0 text-[13px] text-dim">{s.out ? "if he returns" : "if he sits"}</span></span><span aria-hidden className="mt-1 block h-2 rounded-full bg-raised"><span className="block h-full rounded-full" style={{ width: `${Math.max(2, (Math.abs(s.change) / top) * 100)}%`, background: s.change >= 0 ? "var(--color-win)" : "var(--color-loss)" }} /></span></span><span className={`text-right text-lg font-extrabold ${s.change >= 0 ? "text-good" : "text-bad"}`}>{signed(s.change * 100, 0)}%</span></li>)}</ul>)}</div></Panel>}
      {d.trends.length > 0 && <Panel className="p-4 sm:p-6"><h3 className="text-lg">What has changed lately</h3><p className="mt-1 text-[15px] text-dim">Last 10 games against the whole season.</p>
        <div className="mt-3 grid gap-x-10 gap-y-4 lg:grid-cols-2">{[away, home].map((t) => <div key={t.id}><p className="flex items-center gap-2 pb-2 font-bold"><TeamLogo team={t} size={24} />{t.name}</p><ul className="num">{d.trends.filter((x) => x.team === t.id).map((x) => <li key={x.label} className="flex items-center gap-3 border-t border-line py-2 text-[15px]"><span className="min-w-0 flex-1">{x.label}</span><span className="text-dim">{x.season.toFixed(1)}{x.unit}</span><span className={`w-24 text-right font-bold ${x.good ? "text-good" : "text-bad"}`}>{x.last10.toFixed(1)}{x.unit} <span role="img" aria-label={x.good ? "better" : "worse"}>{x.good ? "▲" : "▼"}</span></span></li>)}</ul></div>)}</div></Panel>}
      <p className="text-[14px] text-dim">Worked out from season numbers and our player ratings, and rounded. Single games swing by about 13 points either way, so read these as tilts, not promises.</p>
    </div>
  );
}
