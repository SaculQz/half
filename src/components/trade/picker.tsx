"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import type { Team } from "@/lib/types";
import type { TradeCard } from "@/lib/trade/types";
import { mainPosition } from "@/lib/trade/share";
import { deepColor } from "@/lib/color";
import { TeamLogo } from "../team-logo";
import { Segmented } from "../ui";
import { impact, PlayerTile } from "./bits";

export const plain = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
type Sort = "min" | "pay" | "impact" | "age" | "ppg";

export function Picker({ team, roster, chosen, replacing, onPick, onClose }: { team: Team; roster: TradeCard[]; chosen: Set<number>; replacing: TradeCard | null; onPick: (id: number) => void; onClose: () => void }) {
  const box = useRef<HTMLDialogElement>(null);
  const [q, setQ] = useState(""), [pos, setPos] = useState<"" | "G" | "F" | "C">(""), [sort, setSort] = useState<Sort>("min");
  useEffect(() => { const d = box.current; d?.showModal(); document.body.style.overflow = "hidden"; return () => { document.body.style.overflow = ""; d?.close(); }; }, []);
  const list = useMemo(() => {
    const by: Record<Sort, (p: TradeCard) => number> = { min: (p) => p.s?.mpg ?? -1, pay: (p) => p.pay ?? -1, impact: (p) => impact(p) ?? -99, age: (p) => -(p.age ?? 99), ppg: (p) => p.s?.ppg ?? -1 };
    return roster.filter((p) => (!pos || mainPosition(p.pos) === pos) && plain(p.name).includes(plain(q.trim())) && p.id !== replacing?.id).sort((a, b) => by[sort](b) - by[sort](a));
  }, [roster, q, pos, sort, replacing]);
  return (
    <dialog ref={box} onClose={onClose} onClick={(e) => { if (e.target === box.current) onClose(); }} aria-label={`${team.name} players`}
      className="m-0 mt-auto flex h-[88dvh] max-h-none w-full max-w-none flex-col overflow-hidden rounded-t-3xl border border-line bg-panel p-0 text-ink backdrop:bg-black/70 sm:m-auto sm:h-[80dvh] sm:max-w-4xl sm:rounded-3xl">
      <header className="p-4 sm:p-6" style={{ background: `linear-gradient(120deg, ${deepColor(team)}, var(--color-panel))` }}>
        <div className="flex items-center gap-3"><TeamLogo team={team} size={48} /><h2 className="flex-1">{replacing ? `Replace ${replacing.name}` : `Who do the ${team.name} send?`}</h2><button type="button" onClick={onClose} className="rounded-full bg-white px-5 py-2 font-extrabold text-[#050817]">Done</button></div>
        <div className="mt-4 flex flex-wrap gap-2">
          <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search players" aria-label="Search players" className="min-w-40 flex-1 rounded-full border border-white/20 bg-night/70 px-4 py-2 text-[16px]" />
          <Segmented label="Position" value={pos} onChange={setPos} options={[{ value: "", label: "All" }, { value: "G", label: "G" }, { value: "F", label: "F" }, { value: "C", label: "C" }]} />
          <select aria-label="Sort" value={sort} onChange={(e) => setSort(e.target.value as Sort)} className="rounded-full border border-white/20 bg-night/70 px-4 py-2 text-[16px]"><option value="min">Most minutes</option><option value="pay">Highest paid</option><option value="impact">Most impact</option><option value="ppg">Top scorers</option><option value="age">Youngest</option></select>
        </div>
      </header>
      <div className="grid flex-1 auto-rows-min gap-3 overflow-y-auto overscroll-contain p-4 sm:grid-cols-2 sm:p-6">
        {list.map((p) => <PlayerTile key={p.id} p={p} team={team} on={chosen.has(p.id)} action={replacing ? "Swap in" : chosen.has(p.id) ? "Keep" : "Trade"} onClick={() => { onPick(p.id); if (replacing) onClose(); }} />)}
        {!list.length && <p className="text-soft">Nobody on this roster matches. Clear the search or try another position.</p>}
      </div>
    </dialog>
  );
}
