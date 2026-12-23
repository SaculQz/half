"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import type { CSSProperties, ReactNode } from "react";

const icon = (d: ReactNode) => <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>{d}</svg>;
/** The five places, each with its own color. `also` lists pages that belong to it without a tab of their own. */
const TABS: { href: string; label: string; color: string; also: string[]; svg: ReactNode }[] = [
  { href: "/", label: "Matchups", color: "#6ba0ff", also: ["/games", "/tracker", "/model"], svg: icon(<><path d="M3.500 3.500h3L17 14l-3 3L3.500 6.500z" /><path d="M20.500 3.500h-3l-4 4M10 14l-3-3M7 11l-0 0M7 14l3 3 1.800-1.800" /><path d="M12.500 19l6.500-6.500M16.500 16.500l4 4M11.500 19L5 12.500M7.500 16.500l-4 4M20.500 3.500v3L16 11" /></>) },
  { href: "/standings", label: "Standings", color: "#b08bff", also: ["/teams"], svg: icon(<path d="M4 21v-8h5v8M9.500 21V4h5v17M15 21V9h5v12M2 21h20" />) },
  { href: "/gems", label: "Gems", color: "#5fe9cf", also: [], svg: icon(<path d="M6 4h12l4 6-10 11L2 10zM2 10h20M9 4l-2 6 5 11 5-11-2-6" />) },
  { href: "/play", label: "Games", color: "#ff8370", also: [], svg: icon(<><path d="M7.500 6.500h9a5.500 5.500 0 0 1 5.400 4.600l.9 5.100a2.400 2.400 0 0 1-4.200 2l-2-2.400H7.400l-2 2.400a2.400 2.400 0 0 1-4.200-2l.9-5.100a5.500 5.500 0 0 1 5.400-4.600z" /><path d="M8 9.500v3M6.500 11h3M15.200 11h.01M17.700 11h.01" /></>) },
  { href: "/pricing", label: "Free & Pro", color: "#ffc857", also: [], svg: icon(<path d="M3 7l4.500 4L12 4.500 16.500 11 21 7l-1.800 11H4.800zM5 21h14" />) },
  { href: "/more", label: "More", color: "#ff8fc7", also: ["/trade", "/compare", "/players", "/teams/directory", "/history", "/leaders", "/support", "/account", "/profile", "/u", "/confirm", "/terms", "/privacy", "/play/leaderboard"], svg: icon(<><rect x="3.5" y="3.5" width="7" height="7" rx="2.2" /><rect x="13.5" y="3.5" width="7" height="7" rx="2.2" /><rect x="3.5" y="13.5" width="7" height="7" rx="2.2" /><path d="M17 14v6M14 17h6" /></>) },
];
const within = (path: string, base: string) => (base === "/" ? path === "/" : path === base || path.startsWith(`${base}/`));

/** The tab a page belongs to. The most specific address wins, so /teams is Standings but /teams/directory is More. */
export function current(path: string): number {
  let at = -1, best = 0;
  TABS.forEach((t, i) => { for (const b of [t.href, ...t.also]) if (within(path, b) && b.length > best) { best = b.length; at = i; } });
  return at;
}

/** Always at the bottom of the screen. Edge to edge on phones, a floating bar on wide screens. */
export function TabBar() {
  const path = usePathname(), at = current(path);
  return (
    <nav data-dock aria-label="Main" className="dock fixed inset-x-0 bottom-0 z-30 border-t border-white/10 bg-night/92 backdrop-blur-xl md:inset-x-auto md:bottom-4 md:left-1/2 md:w-[41rem] md:-translate-x-1/2 md:rounded-[1.75rem] md:border md:shadow-[0_20px_60px_-12px_#000]">
      <ul className="relative mx-auto grid h-16 max-w-2xl grid-cols-6 px-1">
        <li aria-hidden className="pointer-events-none absolute inset-y-1.5 left-1 w-[calc((100%-.5rem)/6)] px-0.5 min-[375px]:px-1 transition-[transform,opacity] duration-300 ease-out" style={{ transform: `translateX(${Math.max(0, at) * 100}%)`, opacity: at < 0 ? 0 : 1 }}>
          <span className="block h-full rounded-2xl transition-colors duration-300" style={{ background: `color-mix(in oklab, ${TABS[Math.max(0, at)].color} 20%, transparent)` }} /></li>
        {TABS.map((t, i) => (
          <li key={t.href}><Link href={t.href} aria-current={i === at ? "page" : undefined} style={{ "--t": t.color } as CSSProperties}
            className={`relative flex h-full flex-col items-center justify-center gap-0.5 text-[10.5px] font-bold whitespace-nowrap transition-colors [font-stretch:88%] active:scale-95 min-[375px]:text-[11.5px] min-[430px]:text-[12px] min-[430px]:[font-stretch:96%] ${i === at ? "text-[var(--t)]" : "text-soft hover:text-ink"}`}>
            <span className={`transition-transform duration-300 ${i === at ? "-translate-y-px scale-110" : ""}`}>{t.svg}</span>{t.label}</Link></li>))}
      </ul>
    </nav>
  );
}
