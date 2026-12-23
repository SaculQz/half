"use client";
import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";
import Link from "next/link";
import type { Prefs, Show } from "@/lib/account/rules";
import { DEFAULTS, type Limits, type Prices } from "@/lib/plans";

export interface Membership { status: "active" | "past_due" | "canceled" | "expired"; period: "month" | "year"; provider: "test" | "stripe"; until: string; ends: boolean; since: string }
export interface User {
  /** The @username, which other people may see. */ name: string; shown: string; first: string | null; email: string; pending: string | null; /** Signs in with a password, and not only with Google or Apple. */ password: boolean;
  plan: "free" | "pro"; code: string; membership: Membership | null; avatar: string; photo: string | null; banner: string; team: number | null; open: boolean; boards: boolean; show: Show; prefs: Prefs; asks: number; since: string; done: boolean; intro: boolean;
}
export interface Me { accounts: boolean; /** The emails carry a code to type, not only a link. */ codes?: boolean; google: boolean; apple: boolean; user: User | null; proOpen: boolean; pro: boolean; /** Extra games, for people whose own account has Pro. */ games: boolean; limits: Limits; prices: Prices; billingTest: boolean }
const NOBODY: Me = { accounts: false, google: false, apple: false, user: null, proOpen: true, pro: true, games: false, limits: { ...DEFAULTS.pro, practice: DEFAULTS.free.practice }, prices: { month: 999, year: 7999 }, billingTest: false };
const Ctx = createContext<{ me: Me; ready: boolean; refresh: () => Promise<Me | null> }>({ me: NOBODY, ready: false, refresh: async () => null });
export const useMe = () => useContext(Ctx);

export function MeProvider({ children }: { children: ReactNode }) {
  const [me, setMe] = useState<Me>(NOBODY);
  const [ready, setReady] = useState(false);
  const refresh = useCallback(async () => {
    try { const r = await fetch("/api/me", { cache: "no-store" }); if (r.ok) { const m = (await r.json()) as Me; setMe(m); return m; } } catch { /* offline: carry on as a guest */ } finally { setReady(true); }
    return null;
  }, []);
  useEffect(() => { void refresh(); try { document.documentElement.classList.toggle("calm", localStorage.getItem("halfcourt-calm-1") === "1"); } catch { /* storage is blocked */ } }, [refresh]);
  // ?as=free shows the site as a free member sees it, for this tab. It can only take access away; the server still decides what anyone gets.
  const [free, setFree] = useState(false);
  useEffect(() => { try { const as = new URLSearchParams(location.search).get("as"); if (as === "free") sessionStorage.setItem("halfcourt-as-free", "1"); setFree(sessionStorage.getItem("halfcourt-as-free") === "1"); } catch { /* storage is blocked */ } }, []);
  const seen = free ? { ...me, pro: false, games: false, proOpen: false, limits: DEFAULTS.free } : me;
  const stop = () => { try { sessionStorage.removeItem("halfcourt-as-free"); } catch { /* storage is blocked */ } location.assign(location.pathname); };
  return <Ctx.Provider value={{ me: seen, ready, refresh }}>{children}{free && <p className="fixed top-16 left-1/2 z-40 flex -translate-x-1/2 items-center gap-3 rounded-full bg-warn py-1.5 pr-1.5 pl-4 text-[14px] font-bold whitespace-nowrap text-[#050817] shadow-xl lg:top-20">Viewing as a free member<button type="button" onClick={stop} className="rounded-full bg-[#050817] px-3 py-1 text-white">Stop</button></p>}</Ctx.Provider>;
}

export const ProTag = () => <span className="rounded-md bg-gradient-to-r from-blue to-violet px-1.5 py-0.5 align-middle text-[12px] font-extrabold text-[#050817]">Pro</span>;

/** One quiet card in the place where a Pro feature would be. No pop-ups. */
export const ProCard = ({ what, children }: { what: string; children?: ReactNode }) => (
  <div className="rounded-2xl border border-violet/50 bg-[linear-gradient(120deg,#2a1c66,#11142c_70%)] p-6">
    <p className="text-lg font-bold">{what} <ProTag /></p>
    <p className="mt-1 max-w-xl text-soft">{children ?? "This is part of Halfcourt Pro."} <Link href="/pricing" className="link">See Free and Pro</Link></p>
  </div>
);

/** Hides a Pro section from free members. The data behind it is checked again on the server. */
export function ProOnly({ children, what, line }: { children: ReactNode; what: string; line?: string }) {
  const { me } = useMe();
  return me.pro ? <>{children}</> : <ProCard what={what}>{line}</ProCard>;
}
