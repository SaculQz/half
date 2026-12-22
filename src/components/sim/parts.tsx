"use client";
import Link from "next/link";
import { useEffect, useRef, useState, type ReactNode } from "react";
import type { Team } from "@/lib/types";
import type { TeamYear } from "@/lib/sim/types";
import { deepColor } from "@/lib/color";
import { seasonLabel } from "@/lib/format";
import { TOOLS } from "./tools";
import { TeamLogo, type LogoTeam } from "../team-logo";
import { ProTag, useMe } from "../me";
import { Segmented } from "../ui";


export function SimNav({ here }: { here: string }) {
  const box = useRef<HTMLElement>(null);
  useEffect(() => { const el = box.current, a = el?.querySelector<HTMLElement>("[aria-current]"); if (el && a) el.scrollLeft = a.offsetLeft - (el.clientWidth - a.offsetWidth) / 2; }, []);
  return (
    <nav ref={box} aria-label="Simulators" className="rail relative -mx-4 mb-6 flex gap-2 px-4 sm:mx-0 sm:px-0">
      {TOOLS.map((t) => <Link key={t.href} href={t.href} aria-current={t.href === here ? "page" : undefined} className={`shrink-0 rounded-full px-4 py-2 text-[15px] font-semibold ${t.href === here ? "bg-gradient-to-r from-blue to-violet text-[#050817]" : "bg-panel text-soft ring-1 ring-line hover:text-ink"}`}>{t.name}</Link>)}
    </nav>
  );
}

export const Go = ({ children, onClick, busy, disabled }: { children: ReactNode; onClick: () => void; busy?: boolean; disabled?: boolean }) => (
  <button type="button" onClick={onClick} disabled={busy || disabled} className="rounded-full bg-gradient-to-r from-blue to-violet px-6 py-3 text-lg font-extrabold text-[#050817] transition-transform hover:scale-[1.03] active:scale-95 disabled:opacity-60 disabled:hover:scale-100">{children}</button>
);
export const Quiet = ({ children, onClick, disabled }: { children: ReactNode; onClick: () => void; disabled?: boolean }) => (
  <button type="button" onClick={onClick} disabled={disabled} className="rounded-full bg-raised px-5 py-3 font-bold hover:bg-line disabled:opacity-50">{children}</button>
);

/** Free members get 1,000 runs. The 10,000-run setting is part of Pro. */
export function Runs({ value, onChange }: { value: number; onChange: (n: number) => void }) {
  const { me } = useMe();
  const most = me.limits.sim_runs ?? 10_000;
  useEffect(() => { if (value > most) onChange(most); }, [most, value, onChange]);
  return <span className="inline-flex items-center gap-2">{me.pro ? <Segmented label="How many seasons" value={String(value)} onChange={(v) => onChange(Number(v))} options={[{ value: "1000", label: "1,000" }, { value: "10000", label: "10,000" }]} /> : <span className="text-[15px] text-dim">1,000 runs. 10,000 with</span>}<ProTag /></span>;
}

export const Progress = ({ value }: { value: number | null }) => (
  <div aria-hidden className={`h-1.5 overflow-hidden rounded-full bg-raised transition-opacity ${value === null ? "opacity-0" : ""}`}><div className="h-full rounded-full bg-gradient-to-r from-[#7dfbe0] via-blue to-violet" style={{ width: `${(value ?? 0) * 100}%` }} /></div>
);

/** A team from any season, with the name and colours it used at the time. */
export const lookOf = (y: TeamYear, now: Team): LogoTeam & { name: string } => (y.color ? { abbr: y.abbr!, logo: "", color: y.color, altColor: "#c0c5e4", name: y.name } : { abbr: now.abbr, logo: now.logo, color: now.color, altColor: now.altColor, name: y.name });
export const FIN = { champion: "Champions", finals: "Lost in the Finals", playoffs: "Made the playoffs", missed: "Missed the playoffs" } as const;

export function TeamPicker({ all, teams, value, onChange, label }: { all: TeamYear[]; teams: Record<number, Team>; value: TeamYear; onChange: (t: TeamYear) => void; label: string }) {
  const { me } = useMe();
  const seasons = [...new Set(all.map((t) => t.y))].sort((a, b) => b - a);
  const open = me.limits.past_seasons === null ? seasons : seasons.slice(0, me.limits.past_seasons);
  const list = all.filter((t) => t.y === value.y).sort((a, b) => a.name.localeCompare(b.name));
  const look = lookOf(value, teams[value.id]);
  const box = "w-full rounded-xl border border-white/20 bg-night/70 px-3 py-2.5 text-[16px] font-semibold text-ink";
  return (
    <div className="relative overflow-hidden rounded-3xl p-4 sm:p-6" style={{ background: `linear-gradient(150deg, ${deepColor(look)}, var(--color-panel) 95%)` }}>
      <TeamLogo team={look} size={260} ghost className="absolute -right-14 -bottom-16 max-w-none opacity-15" />
      <div className="relative">
        <div className="flex items-center gap-4"><TeamLogo team={look} size={88} className="max-sm:!h-14 max-sm:!w-14" />
          <div className="min-w-0"><p className="text-[15px] text-white/80">{seasonLabel(value.y)}</p><p className="text-2xl leading-tight font-extrabold [font-stretch:112%]">{value.name}</p><p className="num text-[15px] text-white/85">{value.w}-{value.l}{value.fin ? `, ${FIN[value.fin].toLowerCase()}` : " so far"}</p></div></div>
        <p className="num mt-3 text-[15px] text-white/85">{value.top.map(([n, p]) => `${n} ${p.toFixed(1)}`).join(", ")}</p>
        <div className="mt-4 grid grid-cols-[7.500rem_1fr] gap-2">
          <select aria-label={`${label} season`} className={box} value={value.y} onChange={(e) => { const y = Number(e.target.value); const same = all.find((t) => t.y === y && t.id === value.id); onChange(same ?? all.filter((t) => t.y === y)[0]); }}>{open.map((y) => <option key={y} value={y}>{seasonLabel(y)}</option>)}</select>
          <select aria-label={`${label} team`} className={box} value={value.id} onChange={(e) => onChange(list.find((t) => t.id === Number(e.target.value))!)}>{list.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}</select>
        </div>
      </div>
    </div>
  );
}

/** Loads a season's players once. The current season comes from the live data, older ones from the archive. */
const cacheBox = new Map<number, unknown>();
export function useSeasonPlayers<T>(y: number, current: { season: number; rows: T[] }): { rows: T[] | null; error: boolean } {
  const [, bump] = useState(0);
  const [bad, setBad] = useState<number | null>(null);
  useEffect(() => {
    if (y === current.season || cacheBox.has(y)) return;
    let on = true;
    fetch(`/api/history/players-${y}`).then((r) => (r.ok ? r.json() : Promise.reject())).then((d) => { cacheBox.set(y, d.rows); if (on) bump((x) => x + 1); }).catch(() => on && setBad(y));
    return () => { on = false; };
  }, [y, current.season]);
  return { rows: y === current.season ? current.rows : ((cacheBox.get(y) as T[]) ?? null), error: bad === y };
}

/** A basketball floor seen from above, drawn with the two teams' colours in the paint. */
export function Court({ a, b, children, className = "" }: { a: string; b: string; children?: ReactNode; className?: string }) {
  const L = { fill: "none", stroke: "#ffffff", strokeOpacity: 0.38, strokeWidth: 0.6 } as const;
  return (
    <div className={`relative overflow-hidden rounded-2xl ${className}`}>
      <svg viewBox="0 0 188 100" className="block w-full" aria-hidden>
        <defs><linearGradient id="floor" x1="0" x2="1"><stop stopColor={a} stopOpacity=".5" /><stop offset=".5" stopColor="#1a1f42" /><stop offset="1" stopColor={b} stopOpacity=".5" /></linearGradient></defs>
        <rect width="188" height="100" fill="#0d1026" /><rect x="3" y="3" width="182" height="94" fill="url(#floor)" {...{ stroke: L.stroke, strokeOpacity: L.strokeOpacity, strokeWidth: L.strokeWidth }} />
        <path d="M94 3v94" {...L} /><circle cx="94" cy="50" r="12" {...L} />
        {[false, true].map((flip) => <g key={String(flip)} transform={flip ? "translate(188 0) scale(-1 1)" : undefined}><rect x="3" y="34" width="38" height="32" {...L} fill={flip ? b : a} fillOpacity=".5" /><circle cx="41" cy="50" r="12" {...L} /><path d="M3 6h28a47.500 47.500 0 0 1 0 88H3" {...L} /><path d="M11 44v12" stroke="#fff" strokeWidth=".8" /><circle cx="13.500" cy="50" r="1.800" {...L} stroke="#ffbf4d" strokeOpacity="1" /></g>)}
      </svg>
      {children}
    </div>
  );
}
