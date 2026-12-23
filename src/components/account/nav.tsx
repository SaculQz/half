"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef } from "react";
import { ProTag, useMe } from "../me";

const TABS = [["/profile", "Profile"], ["/account", "Favorites"], ["/account/saved", "Saved"], ["/account/membership", "Membership"], ["/account/settings", "Settings"]] as const;
export function AccountNav() {
  const path = usePathname(), box = useRef<HTMLElement>(null);
  useEffect(() => { const el = box.current, a = el?.querySelector<HTMLElement>("[aria-current]"); if (el && a) el.scrollLeft = a.offsetLeft - (el.clientWidth - a.offsetWidth) / 2; }, [path]);
  return <nav ref={box} aria-label="Account" className="rail relative -mx-4 flex gap-2 px-4 sm:mx-0 sm:px-0">{TABS.map(([h, l]) => <Link key={h} href={h} aria-current={path === h ? "page" : undefined} className={`shrink-0 rounded-full px-4 py-2 text-[15px] font-semibold ${path === h ? "bg-gradient-to-r from-blue to-violet text-[#050817]" : "bg-panel text-soft ring-1 ring-line hover:text-ink"}`}>{l}</Link>)}</nav>;
}
export function AccountTitle({ title }: { title?: string }) {
  const { me } = useMe();
  return <div className="flex flex-wrap items-center gap-x-4 gap-y-1"><h1>{title}</h1>{me.user?.plan === "pro" && <ProTag />}</div>;
}
