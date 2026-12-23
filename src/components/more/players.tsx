"use client";
import Link from "next/link";
import { useMemo, useState } from "react";
import type { Team } from "@/lib/types";
import { statusColor } from "../ui";
import { TeamLogo } from "../team-logo";
import { plain } from "../trade/picker";

export interface Entry { id: number; name: string; team: number; pos: string; age: number | null; num: string | null; status: string | null; page: number | null; s: { last: boolean; ppg: number; rpg: number; apg: number } | null }
const box = "min-w-0 rounded-xl border border-line bg-panel px-2.5 py-2.5 text-[16px] font-semibold", PAGE = 40;
const SORTS: Record<string, (a: Entry, b: Entry) => number> = {
  name: (a, b) => a.name.localeCompare(b.name),
  ...Object.fromEntries((["ppg", "rpg", "apg"] as const).map((k) => [k, (a: Entry, b: Entry) => (b.s && !b.s.last ? b.s[k] : -1) - (a.s && !a.s.last ? a.s[k] : -1) || a.name.localeCompare(b.name)])),
};
export function Players({ players, teams }: { players: Entry[]; teams: Team[] }) {
  const [q, setQ] = useState(""), [team, setTeam] = useState(0), [pos, setPos] = useState(""), [sort, setSort] = useState("name"), [n, setN] = useState(PAGE);
  const by = useMemo(() => Object.fromEntries(teams.map((t) => [t.id, t])) as Record<number, Team>, [teams]);
  const list = useMemo(() => players.filter((p) => (!team || p.team === team) && (!pos || p.pos.includes(pos)) && (!q.trim() || plain(p.name).includes(plain(q.trim())))).sort(SORTS[sort]), [players, q, team, pos, sort]);
  const change = (f: () => void) => { f(); setN(PAGE); };
  return (
    <div className="space-y-4">
      <input type="search" value={q} onChange={(e) => change(() => setQ(e.target.value))} placeholder="Search by name" aria-label="Search by name" className="block w-full rounded-2xl border border-line bg-panel px-5 py-3.5 text-[17px]" />
      <div className="grid grid-cols-2 gap-2 max-[399px]:[&>:first-child]:col-span-2 min-[400px]:grid-cols-[1.25fr_1.15fr_1fr] sm:flex">
        <select aria-label="Team" className={box} value={team} onChange={(e) => change(() => setTeam(Number(e.target.value)))}><option value={0}>All teams</option>{[...teams].sort((a, b) => a.fullName.localeCompare(b.fullName)).map((t) => <option key={t.id} value={t.id}>{t.fullName}</option>)}</select>
        <select aria-label="Position" className={box} value={pos} onChange={(e) => change(() => setPos(e.target.value))}><option value="">Position</option><option value="G">Guards</option><option value="F">Forwards</option><option value="C">Centers</option></select>
        <select aria-label="Sort by" className={box} value={sort} onChange={(e) => change(() => setSort(e.target.value))}><option value="name">A to Z</option><option value="ppg">Points</option><option value="rpg">Rebounds</option><option value="apg">Assists</option></select></div>
      <p className="num text-[15px] text-dim" aria-live="polite">{list.length} player{list.length === 1 ? "" : "s"}</p>
      {!list.length ? <div className="rounded-2xl border border-line bg-panel p-5"><p className="font-bold">Nobody matches that</p><button type="button" className="link mt-1" onClick={() => { setQ(""); setTeam(0); setPos(""); }}>Show everyone</button></div>
        : <ul className="overflow-hidden rounded-3xl border border-line bg-panel lg:grid lg:grid-cols-2">{list.slice(0, n).map((p) => { const t = by[p.team], row = <>
          <TeamLogo team={t} size={36} /><span className="min-w-0 flex-1"><span className="block truncate font-bold">{p.name}</span><span className="block text-[14px] text-dim">{[p.num && `#${p.num}`, p.pos, p.age && `age ${p.age}`].filter(Boolean).join(", ")}{p.status && <span className={`ml-2 font-semibold whitespace-nowrap ${statusColor(p.status)}`}>{p.status}</span>}</span></span>
          {p.s ? <span className="num grid shrink-0 grid-cols-3 gap-1 text-center max-[359px]:grid-cols-1">{([["PTS", p.s.ppg], ["REB", p.s.rpg], ["AST", p.s.apg]] as const).map(([k, v], i) => <span key={k} className={`w-10 ${i ? "max-[359px]:hidden" : ""} ${p.s!.last ? "text-dim" : ""}`}><span className="block leading-tight font-bold">{v.toFixed(1)}</span><span className="block text-[11px] text-dim">{k}</span></span>)}{p.s.last && <span className="col-span-full text-[11px] text-dim">last season</span>}</span> : <span className="shrink-0 text-[14px] text-dim">No recent games</span>}</>;
          const c = "flex min-h-16 items-center gap-3 px-4 py-2.5";
          return <li key={p.id} className="min-w-0 border-t border-line first:border-0 lg:odd:border-r">{p.page ? <Link href={`/gems/${p.page}`} className={`${c} hover:bg-raised`}>{row}</Link> : <div className={c}>{row}</div>}</li>; })}</ul>}
      {list.length > n && <button type="button" onClick={() => setN(n + PAGE * 2)} className="mx-auto block rounded-full bg-raised px-6 py-3 font-bold hover:bg-line">Show more</button>}
      <p className="text-[14px] text-dim">Tap a player with regular minutes this season to open his full page.</p>
    </div>
  );
}
