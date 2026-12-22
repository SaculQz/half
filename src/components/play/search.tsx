"use client";
import { useEffect, useId, useMemo, useRef, useState } from "react";
import { loadNames, type NameRow } from "./store";

const plain = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[.'’-]/g, "");
/** Name box for the guessing games: type a few letters, pick with a tap or the arrow keys. */
export function PlayerSearch({ onPick, busy, used, label = "Name a player", autoFocus = false }: { onPick: (id: number, name: string) => void; busy: boolean; used: Set<number>; label?: string; autoFocus?: boolean }) {
  const [all, setAll] = useState<(NameRow & { k?: string })[] | null>(null);
  const [bad, setBad] = useState(false);
  const [q, setQ] = useState("");
  const [at, setAt] = useState(0);
  const id = useId(), input = useRef<HTMLInputElement>(null);
  const get = () => { setBad(false); loadNames().then((r) => setAll(r)).catch(() => setBad(true)); };
  useEffect(get, []);
  useEffect(() => { if (autoFocus && matchMedia("(hover: hover)").matches) input.current?.focus({ preventScroll: true }); }, [autoFocus]);
  const keys = useMemo(() => (all ?? []).map((r) => plain(r[1])), [all]);
  const list = useMemo(() => {
    const s = plain(q.trim());
    if (s.length < 2 || !all) return [];
    const first: NameRow[] = [], rest: NameRow[] = [];
    for (let i = 0; i < all.length && first.length < 8; i++) { const k = keys[i]; if (k.startsWith(s) || k.includes(` ${s}`)) first.push(all[i]); else if (rest.length < 8 && k.includes(s)) rest.push(all[i]); }
    return [...first, ...rest].slice(0, 8);
  }, [q, all, keys]);
  const choose = (r: NameRow) => { if (used.has(r[0]) || busy) return; setQ(""); setAt(0); onPick(r[0], r[1]); input.current?.focus({ preventScroll: true }); };
  if (bad) return <p className="rounded-xl bg-panel px-4 py-3">The player list could not be loaded. <button type="button" className="link" onClick={get}>Try again</button></p>;
  return (
    <div className="relative">
      <input ref={input} value={q} disabled={!all} onChange={(e) => { setQ(e.target.value); setAt(0); }} placeholder={all ? label : "Loading players…"} aria-label={label} autoComplete="off" autoCorrect="off" spellCheck={false}
        role="combobox" aria-expanded={list.length > 0} aria-controls={id} aria-activedescendant={list.length ? `${id}-${at}` : undefined}
        onKeyDown={(e) => { if (e.key === "ArrowDown") { e.preventDefault(); setAt((x) => Math.min(list.length - 1, x + 1)); } else if (e.key === "ArrowUp") { e.preventDefault(); setAt((x) => Math.max(0, x - 1)); } else if (e.key === "Enter" && list[at]) { e.preventDefault(); choose(list[at]); } else if (e.key === "Escape") setQ(""); }}
        className="w-full rounded-2xl border-2 border-white/25 bg-night px-5 py-4 text-lg font-semibold placeholder:font-normal placeholder:text-dim focus:border-[var(--g)] focus:outline-none" />
      {list.length > 0 && <ul id={id} role="listbox" className="absolute inset-x-0 z-20 mt-2 max-h-80 overflow-y-auto rounded-2xl border border-rule bg-raised p-1.5 shadow-2xl">{list.map((r, i) => (
        <li key={r[0]} id={`${id}-${i}`} role="option" aria-selected={i === at} aria-disabled={used.has(r[0])} onPointerDown={(e) => e.preventDefault()} onClick={() => choose(r)} onPointerMove={() => setAt(i)}
          className={`num flex cursor-pointer items-baseline justify-between gap-3 rounded-xl px-4 py-2.5 ${i === at ? "bg-[var(--g)] text-[#0a0d20]" : ""} ${used.has(r[0]) ? "line-through opacity-50" : ""}`}><span className="font-bold">{r[1]}</span><span className="text-[14px] opacity-75">{r[2] - 1}–{String(r[3]).slice(2)}</span></li>))}</ul>}
      {q.trim().length >= 2 && all && !list.length && <p className="absolute inset-x-0 z-20 mt-2 rounded-2xl border border-rule bg-raised px-4 py-3 text-soft">No one by that name has played since 1996–97.</p>}
    </div>
  );
}
