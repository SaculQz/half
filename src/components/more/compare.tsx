"use client";
import { useEffect, useMemo, useState } from "react";
import type { GemCard } from "@/lib/gems";
import type { Team } from "@/lib/types";
import { Compare } from "../gems/compare";
import { Jersey } from "../gems/art";
import { useMe } from "../me";
import { plain } from "../trade/picker";

export function ComparePage({ players, teams }: { players: GemCard[]; teams: Team[] }) {
  const { me } = useMe(), [ids, setIds] = useState<number[]>([]), [q, setQ] = useState(""), [read, setRead] = useState(false);
  const by = useMemo(() => Object.fromEntries(teams.map((t) => [t.id, t])) as Record<number, Team>, [teams]);
  const most = me.pro ? 3 : 2;
  useEffect(() => { const x = (new URLSearchParams(location.search).get("compare") ?? "").split(",").map(Number).filter((id, i, a) => a.indexOf(id) === i && players.some((p) => p.id === id)); setIds(x.slice(0, 3)); setRead(true); }, [players]);
  useEffect(() => { if (read) history.replaceState(history.state, "", ids.length ? `?compare=${ids.join(",")}` : location.pathname); }, [ids, read]);
  const known = useMemo(() => [...players].sort((a, b) => b.ppg - a.ppg), [players]);
  const list = known.filter((p) => !ids.includes(p.id) && (!q.trim() || plain(p.name).includes(plain(q.trim())))).slice(0, 8);
  const add = (id: number) => { setIds([...ids, id]); setQ(""); };
  return (
    <div className="space-y-6">
      {ids.length > 0 && <Compare ids={ids} players={players} teams={by} onChange={setIds} search />}
      {ids.length < most && <section aria-label="Choose players" className="space-y-3">
        <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder={ids.length ? "Add another player" : "Search for a player"} aria-label="Search for a player" className="block w-full rounded-2xl border border-line bg-panel px-5 py-3.5 text-[17px] sm:max-w-md" />
        {!q.trim() && ids.length < 2 && <p className="text-[15px] text-dim">{ids.length === 1 ? "Pick one more to compare. Top scorers first." : "Top scorers this season"}</p>}
        {ids.length > 1 && !q.trim() ? null : list.length ? <ul className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">{list.map((p) => <li key={p.id}><button type="button" onClick={() => add(p.id)} className="flex h-full w-full items-center gap-3 rounded-2xl border border-line bg-panel p-3 text-left hover:bg-raised"><Jersey team={by[p.team]} number={p.jersey} name={p.name} size={44} className="shrink-0" /><span className="min-w-0"><span className="block leading-tight font-bold">{p.name}</span><span className="num text-[14px] text-dim">{by[p.team].abbr}, {p.ppg.toFixed(1)} pts</span></span></button></li>)}</ul>
          : <p className="rounded-2xl border border-line bg-panel p-5 text-soft">No match. Comparisons cover the {players.length} players with regular minutes this season.</p>}
      </section>}
    </div>
  );
}
