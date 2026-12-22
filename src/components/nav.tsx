"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";

const icon = (d: ReactNode) => <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>{d}</svg>;
const LINKS: [string, string, string, ReactNode][] = [
  ["/", "Games", "Games", icon(<><circle cx="12" cy="12" r="9" /><path d="M3 12h18M12 3v18M5.6 5.6c3.6 3.6 3.6 9.2 0 12.8M18.400 5.600c-3.600 3.600-3.600 9.200 0 12.800" /></>)],
  ["/standings", "Standings", "Standings", icon(<path d="M4 20V11h5v9M9.500 20V4h5v16M15 20v-6h5v6M2 20h20" />)],
  ["/teams", "Team stats", "Stats", icon(<path d="M3 17l6-6 4 4 8-9M15 6h6v6" />)],
  ["/tracker", "Prediction history", "History", icon(<><path d="M9 11l3 3 8-8" /><path d="M20 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h9" /></>)],
  ["/model", "The model", "Model", icon(<><circle cx="6" cy="6" r="2.500" /><circle cx="18" cy="6" r="2.500" /><circle cx="12" cy="18" r="2.500" /><path d="M7.200 8.200l3.600 7.600M16.800 8.200l-3.600 7.600M8.500 6h7" /></>)],
];
const useActive = () => {
  const path = usePathname();
  return (h: string) => (h === "/" ? path === "/" || path.startsWith("/games") : path.startsWith(h));
};

export function TopNav() {
  const on = useActive();
  return (
    <nav aria-label="Main" className="hidden gap-1 md:flex">
      {LINKS.map(([href, label]) => (
        <Link key={href} href={href} aria-current={on(href) ? "page" : undefined}
          className={`rounded-full px-4 py-2 text-[15px] font-semibold transition-colors ${on(href) ? "bg-white/12 text-ink" : "text-soft hover:bg-white/6 hover:text-ink"}`}>{label}</Link>
      ))}
    </nav>
  );
}

/** Phones get the same five places within thumb reach. */
export function TabBar() {
  const on = useActive();
  return (
    <nav aria-label="Main" className="fixed inset-x-0 bottom-0 z-30 grid grid-cols-5 border-t border-line bg-night/95 pb-[env(safe-area-inset-bottom)] backdrop-blur md:hidden">
      {LINKS.map(([href, , short, svg]) => (
        <Link key={href} href={href} aria-current={on(href) ? "page" : undefined}
          className={`flex flex-col items-center gap-0.5 pt-2 pb-1.5 text-[12px] font-semibold ${on(href) ? "text-blue" : "text-dim"}`}>{svg}{short}</Link>
      ))}
    </nav>
  );
}
