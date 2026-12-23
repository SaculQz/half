"use client";
import Link from "next/link";
import { useState } from "react";
import type { Leader } from "@/lib/leaders";
import type { Team } from "@/lib/types";
import { deepColor, teamColor } from "@/lib/color";
import { signed } from "@/lib/format";
import { Jersey } from "../gems/art";
import { useMe } from "../me";
import { TeamLogo } from "../team-logo";

export interface Shown { key: string; label: string; unit: string; note: string; plus: boolean; rows: Leader[] }
export function Leaders({ boards, teams, nums }: { boards: Shown[]; teams: Record<number, Team>; nums: Record<number, string | null> }) {
  const [key, setKey] = useState(boards[0].key), [all, setAll] = useState(false), { me } = useMe();
  const b = boards.find((x) => x.key === key)!, [first, ...rest] = b.rows, say = (v: number) => (b.plus ? signed(v) : v.toFixed(1)), t = first && teams[first.team];
  const name = (p: Leader, c = "") => (p.nba ? <Link href={`/gems/${p.nba}`} className={`hover:underline ${c}`}>{p.name}</Link> : <span className={c}>{p.name}</span>);
  return (
    <div className="space-y-5">
      <div className="rail -mx-4 flex gap-2 px-4 sm:mx-0 sm:flex-wrap sm:px-0" role="group" aria-label="Statistic">{boards.map((x) => <button key={x.key} type="button" aria-pressed={x.key === key} onClick={() => { setKey(x.key); setAll(false); }} className={`shrink-0 rounded-full px-4 py-2 text-[15px] font-semibold ${x.key === key ? "bg-gradient-to-r from-blue to-violet text-[#050817]" : "bg-panel text-soft ring-1 ring-line hover:text-ink"}`}>{x.label}</button>)}</div>
      {!first ? <p className="rounded-2xl border border-line bg-panel p-5 text-soft">Nobody has played enough games yet.</p> : <>
        <div className="flex items-center gap-4 rounded-3xl p-5" style={{ background: `linear-gradient(115deg, ${deepColor(t)}, var(--color-panel) 90%)` }}><Jersey team={t} number={nums[first.id]} name={first.name} size={84} className="shrink-0" /><div className="min-w-0 flex-1"><p className="text-xl leading-tight font-extrabold">{name(first)}</p><p className="text-[15px] text-white/80">{t.name}, {first.gp} games</p></div><p className="text-right"><span className="score block text-5xl">{say(first.value)}</span><span className="text-[14px] text-white/80">{b.unit}</span></p></div>
        <ol className="overflow-hidden rounded-3xl border border-line bg-panel">{rest.slice(0, all ? 24 : 9).map((p) => { const x = teams[p.team]; return (
          <li key={p.id} className="num border-t border-line px-4 py-2.5 first:border-0"><div className="flex items-center gap-3"><span className="w-6 text-right text-dim">{p.rank}</span><TeamLogo team={x} size={32} /><span className="min-w-0 flex-1 truncate font-bold">{name(p)}</span><span className="score text-xl">{say(p.value)}</span></div>
            <div aria-hidden className="mt-2 ml-9 h-1 rounded-full bg-raised"><div className="grow h-full rounded-full" style={{ width: `${(p.value / first.value) * 100}%`, background: teamColor(x) }} /></div></li>); })}</ol>
        {rest.length > 9 && !all && <button type="button" onClick={() => setAll(true)} className="mx-auto block rounded-full bg-raised px-6 py-3 font-bold hover:bg-line">Show the top {b.rows.length}</button>}</>}
      <p className="text-[14px] text-dim">{b.note && `${b.note} `}Players on a roster today who have appeared in at least 70% of their team&rsquo;s games. The official list uses slightly different minimums.</p>
      {me.accounts && <Link href="/play/leaderboard" className="flex items-center justify-between gap-4 rounded-2xl border border-line bg-panel p-4 hover:bg-raised"><span><span className="block text-lg font-extrabold">Daily game leaderboards</span><span className="text-[15px] text-soft">See how your scores compare with other players</span></span><span aria-hidden className="text-2xl text-dim">›</span></Link>}
    </div>
  );
}
