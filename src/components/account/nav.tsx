"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { ProTag, useMe } from "../me";

const TABS = [["/account", "Overview"], ["/account/saved", "Saved"], ["/account/membership", "Membership"], ["/account/settings", "Settings"], ["/play/profile", "Games progress"]] as const;
export function AccountNav() {
  const path = usePathname();
  return <nav aria-label="Account" className="rail -mx-4 flex gap-2 px-4 sm:mx-0 sm:px-0">{TABS.map(([h, l]) => <Link key={h} href={h} aria-current={path === h ? "page" : undefined} className={`shrink-0 rounded-full px-4 py-2 text-[15px] font-semibold ${path === h ? "bg-gradient-to-r from-blue to-violet text-[#050817]" : "bg-panel text-soft ring-1 ring-line hover:text-ink"}`}>{l}</Link>)}</nav>;
}
export function AccountTitle({ title }: { title?: string }) {
  const { me } = useMe();
  return <div className="flex flex-wrap items-center gap-x-4 gap-y-1"><h1>{title ?? me.user?.name ?? "Your Halfcourt"}</h1>{me.user?.plan === "pro" && <ProTag />}</div>;
}
/** The way in from the header, on every page. */
export function AccountLink() {
  const { me, ready } = useMe();
  return (
    <Link href="/account" aria-label={me.user ? `Your account, ${me.user.name}` : "Your account"} className="ml-auto flex shrink-0 items-center gap-2 rounded-full bg-white/8 p-1 pr-3 text-[15px] font-semibold hover:bg-white/15 lg:ml-0 lg:pr-1">
      <span className="grid h-8 w-8 place-items-center rounded-full bg-gradient-to-br from-blue to-violet text-[15px] font-extrabold text-[#050817]">{ready && me.user ? me.user.name[0].toUpperCase() : <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.400" strokeLinecap="round" aria-hidden><circle cx="12" cy="8" r="4" /><path d="M4 21c1-4.500 4-6.500 8-6.500s7 2 8 6.500" /></svg>}</span>
      <span className="lg:hidden">{ready && me.accounts && !me.user ? "Sign in" : "You"}</span>
    </Link>
  );
}
