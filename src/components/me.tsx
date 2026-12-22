"use client";
import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";
import Link from "next/link";

export interface Me { accounts: boolean; user: { name: string; plan: "free" | "pro"; code: string } | null; proOpen: boolean; pro: boolean }
const NOBODY: Me = { accounts: false, user: null, proOpen: true, pro: true };
const Ctx = createContext<{ me: Me; ready: boolean; refresh: () => Promise<void> }>({ me: NOBODY, ready: false, refresh: async () => {} });
export const useMe = () => useContext(Ctx);

export function MeProvider({ children }: { children: ReactNode }) {
  const [me, setMe] = useState<Me>(NOBODY);
  const [ready, setReady] = useState(false);
  const refresh = useCallback(async () => {
    try { const r = await fetch("/api/me", { cache: "no-store" }); if (r.ok) setMe(await r.json()); } catch { /* offline: carry on as a guest */ } finally { setReady(true); }
  }, []);
  useEffect(() => { void refresh(); }, [refresh]);
  return <Ctx.Provider value={{ me, ready, refresh }}>{children}</Ctx.Provider>;
}

export const ProTag = () => <span className="rounded-md bg-gradient-to-r from-blue to-violet px-1.5 py-0.5 align-middle text-[12px] font-extrabold text-[#050817]">Pro</span>;

/** Shows Pro features to Pro members, or to everyone while Pro is in open preview. */
export function ProOnly({ children, what }: { children: ReactNode; what: string }) {
  const { me } = useMe();
  if (me.pro) return <>{children}</>;
  return (
    <div className="rounded-2xl border border-violet/50 bg-[linear-gradient(120deg,#2a1c66,#11142c_70%)] p-6">
      <p className="text-lg font-bold">{what} <ProTag /></p>
      <p className="mt-1 max-w-xl text-soft">This is part of Halfcourt Pro. <Link href="/play/pro" className="link">See what is free and what is Pro</Link></p>
    </div>
  );
}
