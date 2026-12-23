import Link from "next/link";
import type { ReactNode } from "react";
import type { Mode } from "@/lib/play/types";
import { GameArt } from "./art";

/* The one look for anything in Games that needs Pro. Nothing real sits behind the blur: every shape here is made up. */
export const Crown = ({ size = 24 }: { size?: number }) => <svg viewBox="0 0 24 20" width={size} height={size * 0.83} aria-hidden><path d="M1.500 4.500l5.600 4.700L12 1l4.900 8.200 5.600-4.700L20 16H4z" fill="url(#crown-gold)" /><path d="M4 17.200h16V19.500H4z" fill="url(#crown-gold)" /><defs><linearGradient id="crown-gold" x1="0" y1="0" x2=".5" y2="1"><stop stopColor="#fff1bd" /><stop offset=".5" stopColor="#ffd45c" /><stop offset="1" stopColor="#cf8f1c" /></linearGradient></defs></svg>;
export const GoldPro = () => <span className="rounded-md bg-gradient-to-r from-[#ffe08a] to-[#e5a72c] px-1.5 py-0.5 align-middle text-[11px] leading-none font-extrabold tracking-wide text-[#2a1c02]">PRO</span>;
export const goldButton = "inline-flex min-h-11 items-center justify-center rounded-full bg-gradient-to-r from-[#ffe08a] to-[#e5a72c] px-5 font-extrabold text-[#2a1c02] transition-transform duration-200 hover:scale-[1.03] active:scale-95";

export type Preview = "chart" | "list" | "cards" | "badges";
const bar = "block rounded-full bg-white/45";
const SHAPES: Record<Preview, ReactNode> = {
  chart: <div className="flex h-full items-end gap-2">{[45, 70, 55, 85, 60, 95, 75, 50, 88, 66, 78, 92].map((h, i) => <span key={i} className="flex-1 rounded-t-md" style={{ height: `${h}%`, background: ["#ffb52e", "#4bb4ff", "#2fd3a3", "#ff7ac0"][i % 4] }} />)}</div>,
  list: <div className="space-y-3">{[70, 55, 80, 60, 75].map((w, i) => <div key={i} className="flex items-center gap-4 rounded-xl bg-white/10 p-3"><span className="h-9 w-14 rounded-lg" style={{ background: ["#ffb52e", "#b57bff", "#2fd3a3", "#ff6b57", "#4bb4ff"][i] }} /><span className="flex-1 space-y-2"><span className={`${bar} h-3.5`} style={{ width: `${w}%` }} /><span className={`${bar} h-2.5 w-1/3 opacity-60`} /></span><span className="h-7 w-10 rounded-lg bg-white/60" /></div>)}</div>,
  cards: <div className="grid grid-cols-3 gap-3">{["#ff6b57", "#4bb4ff", "#ffb52e", "#2fd3a3", "#ffd84a", "#b57bff"].map((c) => <div key={c} className="rounded-2xl p-4" style={{ background: `linear-gradient(150deg, ${c}, #11142c)` }}><span className="block h-12 rounded-xl bg-white/35" /><span className={`${bar} mt-3 h-3 w-3/4`} /></div>)}</div>,
  badges: <div className="grid grid-cols-4 gap-4">{["#4bb4ff", "#ffb52e", "#ff7ac0", "#2fd3a3"].map((c) => <div key={c} className="grid justify-items-center gap-3"><span className="h-16 w-16 rounded-full" style={{ background: c }} /><span className={`${bar} h-3 w-full`} /><span className={`${bar} h-2 w-2/3 opacity-60`} /></div>)}</div>,
};

/** A whole section that needs Pro: what it would look like, what it is, and one way to get it. */
export function ProLock({ title, children, preview = "chart" }: { title: string; children: ReactNode; preview?: Preview }) {
  return (
    <div className="relative overflow-hidden rounded-3xl border border-[#e5a72c]/40 bg-[radial-gradient(30rem_16rem_at_50%_-20%,#c98f1f40,transparent_70%),linear-gradient(150deg,#1d1a45,#11142c_70%)]">
      <div aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden p-5 opacity-45 blur-[6px] select-none sm:p-7">{SHAPES[preview]}</div>
      <div className="fade-in relative flex min-h-64 flex-col items-center justify-center bg-night/50 px-5 py-8 text-center"><Crown size={46} /><p className="mt-3 text-xl leading-tight font-extrabold">{title} <GoldPro /></p><p className="mt-1.5 max-w-sm text-soft">{children}</p>
        <Link href="/pricing" className={`${goldButton} mt-5`}>Unlock with Pro</Link></div>
    </div>
  );
}

/** One way to play more, as a tile. Locked ones keep their name and line in plain sight, with the art blurred. */
export function PlayTile({ href, name, line, color, deep, mode, locked, pro, note }: { href: string; name: string; line: string; color: string; deep: string; mode: Mode; locked: boolean; pro: boolean; note?: string }) {
  return (
    <div className={`group relative flex flex-col overflow-hidden rounded-3xl border transition-colors duration-300 ${locked ? "border-[#e5a72c]/35" : "border-white/10"}`} style={{ background: `radial-gradient(16rem 10rem at 80% 0%, color-mix(in oklab, ${color} ${locked ? 30 : 60}%, transparent), transparent), linear-gradient(165deg, color-mix(in oklab, ${color} ${locked ? 16 : 38}%, ${deep}), ${deep})` }}>
      <div className="relative grid h-24 place-items-center overflow-hidden sm:h-28"><GameArt mode={mode} className={`h-20 w-full transition-[filter,opacity] duration-500 sm:h-24 ${locked ? "opacity-50 blur-[5px]" : ""}`} />{locked && <span className="absolute grid h-14 w-14 place-items-center rounded-full bg-night/75 ring-1 ring-[#e5a72c]/60"><Crown size={28} /></span>}</div>
      <div className="flex flex-1 flex-col p-3.5 sm:p-4"><h3 className="text-[17px] leading-tight font-extrabold sm:text-lg">{name} {pro && <GoldPro />}</h3><p className="mt-1 flex-1 text-[14px] leading-snug text-white/80">{line}</p>{note && <p className="num mt-1.5 text-[13px] font-semibold text-white/90">{note}</p>}
        <Link href={locked ? "/pricing" : href} aria-label={locked ? `${name}: unlock with Pro` : `Open ${name}`} className={locked ? `${goldButton} mt-3 !px-3 text-[14px] sm:text-[15px]` : "mt-3 inline-flex min-h-11 items-center justify-center rounded-full bg-white px-4 font-extrabold text-[#0a0d20] transition-transform active:scale-95"}>{locked ? "Unlock with Pro" : "Play"}</Link></div>
    </div>
  );
}
