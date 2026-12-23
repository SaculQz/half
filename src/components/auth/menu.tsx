"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { ProTag, useMe } from "../me";
import { call } from "../play/store";
import { useAuth } from "./host";
import { Avatar } from "./look";

const i = (d: ReactNode) => <svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>{d}</svg>;
const ROWS: [string, string, ReactNode][][] = [[
  ["/profile", "My Profile", i(<><circle cx="12" cy="8" r="4" /><path d="M4 21c1-4.500 4-6.500 8-6.500s7 2 8 6.500" /></>)],
  ["/account/settings#profile", "Edit Profile", i(<path d="M4 20l1-4.500L16.500 4l3.500 3.500L8.500 19zM14 6.500l3.500 3.500" />)],
  ["/account", "My Favorites", i(<path d="M12 3l2.800 5.900 6.400.8-4.700 4.400 1.300 6.400L12 17.300l-5.800 3.200 1.300-6.400L2.800 9.700l6.400-.8z" />)],
  ["/profile#badges", "Achievements", i(<path d="M7 4h10v5a5 5 0 0 1-10 0zM7 5H3.500c0 3.500 1.200 5 3.800 5.300M17 5h3.500c0 3.500-1.200 5-3.800 5.300M12 14v4M8 21h8M9.500 18h5" />)],
  ["/profile#history", "Game History", i(<><path d="M3.500 12a8.500 8.500 0 1 0 2.700-6.200L3.500 8.300M3.500 3.500v4.800h4.800" /><path d="M12 7.500V12l3 2" /></>)],
], [
  ["/account/membership", "Membership", i(<path d="M3 7l4.500 4L12 4.500 16.500 11 21 7l-1.800 11H4.800zM5 21h14" />)],
  ["/account/settings", "Account Settings", i(<><path d="M4 7h9M17 7h3M4 17h3M11 17h9" /><circle cx="15" cy="7" r="2.200" /><circle cx="9" cy="17" r="2.200" /></>)],
  ["/support", "Help & Feedback", i(<path d="M4 4h16v12h-8l-5 4.500V16H4zM8.500 8.500h7M8.500 12h4" />)],
]];

/** The top-right corner of every page: Sign In for visitors, and a picture that opens the menu for members. */
export function AccountCorner() {
  const { me, ready, refresh } = useMe(), { ask, finish, toast } = useAuth(), path = usePathname(), [open, setOpen] = useState(false), [busy, setBusy] = useState(false), box = useRef<HTMLDivElement>(null), btn = useRef<HTMLButtonElement>(null), u = me.user;
  useEffect(() => setOpen(false), [path]);
  useEffect(() => {
    if (!open) return;
    const out = (e: PointerEvent) => { if (!box.current?.contains(e.target as Node)) setOpen(false); }, esc = (e: KeyboardEvent) => { if (e.key === "Escape") { setOpen(false); btn.current?.focus(); } };
    addEventListener("pointerdown", out); addEventListener("keydown", esc);
    return () => { removeEventListener("pointerdown", out); removeEventListener("keydown", esc); };
  }, [open]);
  if (!ready) return <span aria-hidden className="skeleton h-10 w-24 !rounded-full" />;
  if (!u) return <button type="button" onClick={() => ask("signin")} className="min-h-10 shrink-0 rounded-full bg-gradient-to-r from-blue to-violet px-5 text-[16px] font-extrabold whitespace-nowrap text-[#050817] transition-transform hover:scale-[1.03] active:scale-95">Sign In</button>;
  const out = async () => { setBusy(true); try { await call("/api/auth", { action: "signout" }); setOpen(false); await refresh(); toast("You are signed out."); } catch (e) { toast((e as Error).message); } finally { setBusy(false); } };
  const asks = u.prefs.friends ? u.asks : 0, row = "flex min-h-11 w-full items-center gap-3.5 rounded-xl px-3 text-left text-[16px] font-semibold hover:bg-line";
  return (
    <div ref={box} className="relative">
      <button ref={btn} type="button" aria-expanded={open} aria-haspopup="true" aria-label={`Account menu, ${u.shown}${asks ? `, ${asks} friend request${asks === 1 ? "" : "s"}` : ""}`} onClick={() => setOpen(!open)} className="relative block rounded-full ring-2 ring-white/25 transition-transform hover:scale-105 active:scale-95"><Avatar avatar={u.avatar} photo={u.photo} size={42} />{(asks > 0 || !u.done) && <span aria-hidden className="absolute -top-0.5 -right-0.5 h-3.5 w-3.5 rounded-full bg-live ring-2 ring-night" />}</button>
      {open && <div className="menu-in absolute top-full right-0 z-40 mt-2.5 max-h-[calc(100dvh-10rem)] w-[min(18.500rem,calc(100vw-2rem))] overflow-y-auto rounded-3xl border border-rule bg-raised p-2 shadow-[0_24px_70px_-10px_#000]">
        <div className="flex items-center gap-3 px-3 pt-2 pb-3"><Avatar avatar={u.avatar} photo={u.photo} size={48} /><div className="min-w-0"><p className="truncate text-[17px] leading-tight font-extrabold">{u.shown} {u.plan === "pro" && <ProTag />}</p><p className="truncate text-[14px] text-soft">@{u.name}</p></div></div>
        {!u.done && <button type="button" onClick={() => { setOpen(false); finish(); }} className="mb-1 min-h-11 w-full rounded-xl bg-blue px-3 text-left font-extrabold text-[#050817]">Finish setting up your profile</button>}
        {asks > 0 && <Link href="/profile#friends" onClick={() => setOpen(false)} className={`${row} bg-live/15`}>{asks} friend request{asks === 1 ? "" : "s"}</Link>}
        <nav aria-label="Account menu">{ROWS.map((g, k) => <ul key={k} className="border-t border-line py-1.5">{g.map(([href, name, art]) => <li key={href}><Link href={href} onClick={() => setOpen(false)} className={row}><span className="text-soft">{art}</span>{name}</Link></li>)}</ul>)}</nav>
        <div className="border-t border-line pt-1.5"><button type="button" disabled={busy} onClick={() => void out()} className={row}><span className="text-soft">{i(<path d="M14 4H6a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h8M16 8l4 4-4 4M20 12H9.500" />)}</span>{busy ? "Signing out…" : "Sign Out"}</button></div>
      </div>}
    </div>
  );
}
/** The quiet version for inside pages: one line on what an account adds, and two buttons. */
export function JoinCard({ title, children }: { title: string; children?: ReactNode }) {
  const { me, ready } = useMe(), { ask } = useAuth();
  if (!ready || me.user) return null;
  return <div className="rounded-3xl border border-violet/50 bg-[linear-gradient(120deg,#1c2f7a,#11142c_75%)] p-5 sm:p-6"><h2>{title}</h2><p className="mt-1 max-w-xl text-soft">{me.accounts ? children : "Accounts are not open yet. Until then everything here is kept on this device, and can move into an account later."}</p>{me.accounts && <div className="mt-4 flex flex-wrap gap-3"><button type="button" onClick={() => ask("signup")} className="min-h-12 rounded-full bg-gradient-to-r from-blue to-violet px-6 font-extrabold text-[#050817]">Create free account</button><button type="button" onClick={() => ask("signin")} className="min-h-12 rounded-full bg-raised px-6 font-bold hover:bg-line">Sign in</button></div>}</div>;
}
