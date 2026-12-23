"use client";
import { useEffect, useId, useRef, useState, type InputHTMLAttributes, type ReactNode } from "react";
import { AVATARS, nameProblem, strength } from "@/lib/account/rules";
import { useMe } from "../me";
import { call } from "../play/store";
import { AvatarArt, Avatar, type MiniTeam } from "./look";
import { Crop, readable } from "./crop";
import { TeamLogo } from "../team-logo";
import { teamColor } from "@/lib/color";
import type { Team } from "@/lib/types";

export const main = "inline-flex min-h-12 items-center justify-center gap-2.5 rounded-full bg-gradient-to-r from-blue to-violet px-7 text-[17px] font-extrabold text-[#050817] transition-transform active:scale-[.98] disabled:opacity-60";
export const quiet = "inline-flex min-h-12 items-center justify-center rounded-full bg-raised px-6 text-[16px] font-bold hover:bg-line";
export const Spin = () => <span aria-hidden className="h-5 w-5 animate-spin rounded-full border-[3px] border-current border-r-transparent" />;
export const Problem = ({ children }: { children: ReactNode }) => (children ? <p role="alert" className="pop rounded-2xl bg-loss/25 px-4 py-3 font-semibold text-[#ffc4cb]">{children}</p> : null);

/** A labelled box with room for a hint or a problem under it, tied together for screen readers. */
export function Field({ label, hint, problem, end, ...p }: { label: string; hint?: ReactNode; problem?: string | null; end?: ReactNode } & InputHTMLAttributes<HTMLInputElement>) {
  const id = useId();
  return (
    <div><label htmlFor={id} className="mb-1.5 block text-[15px] font-semibold text-soft">{label}</label>
      <div className={`flex items-center rounded-2xl border bg-night transition-colors focus-within:border-blue focus-within:ring-2 focus-within:ring-blue/40 ${problem ? "border-bad" : "border-rule"}`}><input id={id} aria-invalid={Boolean(problem)} aria-describedby={problem || hint ? `${id}-h` : undefined} {...p} className="min-h-12 w-full min-w-0 flex-1 rounded-2xl bg-transparent px-4 text-[16px] text-ink outline-none placeholder:text-dim" />{end}</div>
      {(problem || hint) && <div id={`${id}-h`} aria-live="polite" className={`mt-1.5 text-[14px] ${problem ? "font-semibold text-bad" : "text-dim"}`}>{problem || hint}</div>}</div>
  );
}
export function Password({ label = "Password", meter, own, ...p }: { label?: string; meter?: boolean; own?: string[]; problem?: string | null; hint?: ReactNode } & InputHTMLAttributes<HTMLInputElement>) {
  const [see, setSee] = useState(false), v = String(p.value ?? ""), s = strength(v, own), C = ["#ff7d8d", "#ff7d8d", "#ffbf4d", "#6ba0ff", "#3fd98a"];
  return (
    <div><Field {...p} label={label} type={see ? "text" : "password"} maxLength={72} autoCapitalize="none" spellCheck={false}
      end={<button type="button" aria-pressed={see} aria-label={see ? "Hide password" : "Show password"} onClick={() => setSee(!see)} className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl text-soft hover:text-ink"><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M2 12s3.600-6.500 10-6.500S22 12 22 12s-3.600 6.500-10 6.500S2 12 2 12z" /><circle cx="12" cy="12" r="3" />{!see && <path d="M4 4l16 16" />}</svg></button>} />
      {meter && v && <div className="mt-2" aria-live="polite"><div className="grid grid-cols-4 gap-1.5" aria-hidden>{[1, 2, 3, 4].map((n) => <span key={n} className="h-1.5 rounded-full transition-colors duration-300" style={{ background: n <= Math.max(1, s.score) ? C[s.score] : "var(--color-line)" }} />)}</div><p className="mt-1.5 text-[14px] text-soft"><b style={{ color: C[s.score] }}>{s.label}</b>{s.hint && `. ${s.hint}`}</p></div>}</div>
  );
}
export function Check({ checked, onChange, children }: { checked: boolean; onChange: (x: boolean) => void; children: ReactNode }) {
  return <label className="flex min-h-11 cursor-pointer items-center gap-3 text-[15px]"><input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} className="h-6 w-6 shrink-0 rounded accent-[#4b8bff]" /><span>{children}</span></label>;
}

/** A username box that checks as you type, and offers close ones that are free. `onOk` hears whether the current one can be used. */
export function Username({ value, onChange, onOk, own }: { value: string; onChange: (v: string) => void; onOk: (ok: boolean) => void; own?: string }) {
  const [r, setR] = useState<{ name: string; free: boolean; problem: string | null; ideas: string[] } | null>(null), [err, setErr] = useState<string | null>(null), say = useRef(onOk);
  say.current = onOk;
  const n = value.trim(), local = n ? nameProblem(n) : null, same = Boolean(own) && n.toLowerCase() === own!.toLowerCase(), known = r?.name === n ? r : null, free = Boolean(n) && !local && (same || Boolean(known?.free));
  useEffect(() => { say.current(free); }, [free]);
  useEffect(() => {
    setErr(null);
    if (!n || local || same) return;
    let on = true;
    const t = setTimeout(() => call<NonNullable<typeof r>>(`/api/profile/name?n=${encodeURIComponent(n)}`).then((x) => on && setR(x)).catch((e) => on && setErr((e as Error).message)), 300);
    return () => { on = false; clearTimeout(t); };
  }, [n, local, same]);
  const state = !n ? null : local ? null : same ? "This is your username." : known ? (known.free ? "Available" : null) : err ? null : "Checking…";
  return (
    <div><div className="relative"><Field label="Username" value={value} onChange={(e) => onChange(e.target.value.replace(/^@/, ""))} autoComplete="username" autoCapitalize="none" spellCheck={false} maxLength={16} placeholder="dunk_king" problem={local ?? err ?? (known && !known.free && !same ? "That username is taken." : null)} hint={state ? <span className={free ? "font-semibold text-good" : ""}>{free && !same ? "✓ " : ""}{state}</span> : "3 to 16 letters, numbers or underscores"} /></div>
      {known && !known.free && !same && known.ideas.length > 0 && <div className="mt-2 flex flex-wrap items-center gap-2"><span className="text-[14px] text-soft">These are free:</span>{known.ideas.map((x) => <button key={x} type="button" onClick={() => onChange(x)} className="min-h-10 rounded-full bg-raised px-3.5 text-[15px] font-bold hover:bg-line">@{x}</button>)}</div>}</div>
  );
}

/** Upload a picture or pick a drawn one. Changes are saved as they are made. */
export function PickAvatar({ onError }: { onError: (e: string | null) => void }) {
  const { me, refresh } = useMe(), [file, setFile] = useState<File | null>(null), [busy, setBusy] = useState<string | null>(null), input = useRef<HTMLInputElement>(null), u = me.user;
  if (!u) return null;
  const pick = async (key: string) => { setBusy(key); onError(null); try { await call("/api/profile", { avatar: key }); await refresh(); } catch (e) { onError((e as Error).message); } finally { setBusy(null); } };
  const upload = async (b: Blob) => { let r: Response; try { r = await fetch("/api/profile/photo", { method: "POST", headers: { "Content-Type": "image/jpeg" }, body: b }); } catch { throw new Error("You seem to be offline. Try again when you are back."); } const d = await r.json().catch(() => ({})); if (!r.ok) throw new Error(d.error ?? "The picture could not be saved."); await refresh(); setFile(null); };
  const remove = async () => { setBusy("photo"); onError(null); try { const r = await fetch("/api/profile/photo", { method: "DELETE" }); if (!r.ok) throw new Error(); await refresh(); } catch { onError("The picture could not be removed. Try again."); } finally { setBusy(null); } };
  if (file) return <Crop file={file} onDone={upload} onCancel={() => setFile(null)} />;
  return (
    <div><div className="flex items-center gap-4"><Avatar avatar={u.avatar} photo={u.photo} size={84} className="ring-3 ring-white/25" />
      <div className="flex flex-wrap gap-2"><input ref={input} type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" tabIndex={-1} aria-label="Choose a picture" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; if (!f) return; const p = readable(f); onError(p); if (!p) setFile(f); }} />
        <button type="button" onClick={() => input.current?.click()} className="min-h-11 rounded-full bg-raised px-5 font-bold hover:bg-line">{u.photo ? "Change picture" : "Upload a picture"}</button>{u.photo && u.avatar === "photo" && <button type="button" onClick={() => void remove()} className="min-h-11 px-3 font-semibold text-soft hover:text-ink">Remove</button>}</div></div>
      <div role="group" aria-label="Drawn avatars" className="mt-4 grid grid-cols-6 gap-2.5 sm:gap-3">{AVATARS.map((a) => { const on = u.avatar === a.key, shut = a.pro && !me.games; return (
        <button key={a.key} type="button" aria-pressed={on} disabled={shut || busy !== null} title={a.name} aria-label={`${a.name}${a.pro ? ", Pro" : ""}`} onClick={() => void pick(a.key)} className={`relative aspect-square rounded-full transition-transform ${on ? "ring-3 ring-white" : shut ? "" : "hover:scale-105"}`}>
          <span className={`block overflow-hidden rounded-full [&_svg]:h-auto [&_svg]:w-full ${shut ? "opacity-35" : ""}`}><AvatarArt id={a.key} size={64} /></span>{a.pro && <span className="absolute -right-1 -bottom-1 rounded-md bg-gradient-to-r from-[#ffe08a] to-[#e5a72c] px-1 text-[11px] font-extrabold text-[#2a1c02]">Pro</span>}</button>); })}</div></div>
  );
}

/** All 30 teams, with a search box. The picked one takes on its own colors. */
export function PickTeam({ teams, value, onPick }: { teams: MiniTeam[] | null; value: number | null; onPick: (id: number | null) => void }) {
  const [q, setQ] = useState(""), k = q.trim().toLowerCase(), list = teams ? [...teams].sort((a, b) => a.fullName.localeCompare(b.fullName)).filter((t) => !k || t.fullName.toLowerCase().includes(k) || t.abbr.toLowerCase() === k) : null;
  return (
    <div><input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search teams" aria-label="Search teams" className="min-h-12 w-full rounded-full border border-rule bg-night px-5 text-[16px] outline-none focus:border-blue focus:ring-2 focus:ring-blue/40" />
      {!list ? <div className="skeleton mt-4 h-72 !rounded-3xl" role="status" aria-label="Loading teams" /> : !list.length ? <p className="mt-4 rounded-2xl bg-night/60 p-4 text-soft">No team matches that. Try a city or a nickname.</p>
        : <ul className="mt-4 grid grid-cols-3 gap-2.5 sm:grid-cols-5">{list.map((t) => { const on = t.id === value, c = teamColor(t as Team); return (
          <li key={t.id}><button type="button" aria-pressed={on} aria-label={t.fullName} onClick={() => onPick(on ? null : t.id)} className="flex h-full w-full flex-col items-center gap-1.5 rounded-2xl border px-1 py-2.5 text-center transition-[transform,background,border-color] duration-200 hover:border-white/40 active:scale-95" style={on ? { background: `linear-gradient(160deg, color-mix(in oklab, ${c} 70%, #080a19), color-mix(in oklab, ${c} 30%, #080a19))`, borderColor: c, boxShadow: `0 0 0 2px ${c}` } : { background: "var(--color-night)", borderColor: "var(--color-line)" }}>
            <TeamLogo team={t} size={44} /><span className="max-w-full text-[12px] leading-tight font-bold [font-stretch:88%] min-[375px]:text-[13px] min-[375px]:[font-stretch:100%]">{t.name}</span></button></li>); })}</ul>}</div>
  );
}
