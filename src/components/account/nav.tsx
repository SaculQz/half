"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef } from "react";
import { ProTag, useMe } from "../me";

const TABS = [["/account", "Overview"], ["/account/saved", "Saved"], ["/account/membership", "Membership"], ["/account/settings", "Settings"], ["/play/profile", "Games progress"]] as const;
export function AccountNav() {
  const path = usePathname(), box = useRef<HTMLElement>(null);
  useEffect(() => { const el = box.current, a = el?.querySelector<HTMLElement>("[aria-current]"); if (el && a) el.scrollLeft = a.offsetLeft - (el.clientWidth - a.offsetWidth) / 2; }, [path]);
  return <nav ref={box} aria-label="Account" className="rail relative -mx-4 flex gap-2 px-4 sm:mx-0 sm:px-0">{TABS.map(([h, l]) => <Link key={h} href={h} aria-current={path === h ? "page" : undefined} className={`shrink-0 rounded-full px-4 py-2 text-[15px] font-semibold ${path === h ? "bg-gradient-to-r from-blue to-violet text-[#050817]" : "bg-panel text-soft ring-1 ring-line hover:text-ink"}`}>{l}</Link>)}</nav>;
}
export function AccountTitle({ title }: { title?: string }) {
  const { me } = useMe();
  return <div className="flex flex-wrap items-center gap-x-4 gap-y-1"><h1>{title ?? me.user?.name ?? "Your Halfcourt"}</h1>{me.user?.plan === "pro" && <ProTag />}</div>;
}
/** The way in from the header, on every page. */
export function AccountLink() {
  const { me, ready } = useMe();
  return (
    <Link href="/account" aria-label={me.user ? `Your profile, ${me.user.name}` : "Your profile"} className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-gradient-to-br from-blue to-violet text-lg font-extrabold text-[#050817] ring-2 ring-white/15 transition-transform hover:scale-105 active:scale-95">
      {ready && me.user ? me.user.name[0].toUpperCase() : <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.400" strokeLinecap="round" aria-hidden><circle cx="12" cy="8" r="4" /><path d="M4 21c1-4.500 4-6.500 8-6.500s7 2 8 6.500" /></svg>}
    </Link>
  );
}
