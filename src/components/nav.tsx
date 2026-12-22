"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState, type ReactNode } from "react";

const icon = (d: ReactNode) => <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>{d}</svg>;
const LINKS: [string, string, string, ReactNode][] = [
  ["/", "Matchups", "Matchups", icon(<><circle cx="12" cy="12" r="9" /><path d="M3 12h18M12 3v18M5.600 5.600c3.600 3.600 3.600 9.200 0 12.800M18.400 5.600c-3.600 3.600-3.600 9.200 0 12.800" /></>)],
  ["/gems", "Hidden Gems", "Gems", icon(<path d="M6 4h12l4 6-10 11L2 10zM2 10h20M9 4l-2 6 5 11 5-11-2-6" />)],
  ["/trade", "Trade Lab", "Trades", icon(<path d="M4 8h14l-4-4M20 16H6l4 4" />)],
  ["/simulator", "Simulator", "Simulator", icon(<path d="M3 5h5v5h5M3 15h5v-5M13 10h4M3 19h9M17 6l4 4-4 4" />)],
  ["/play", "NBA Games", "Games", icon(<><rect x="2" y="7" width="20" height="12" rx="5" /><path d="M7 11v4M5 13h4M16 12h.01M18.500 14.500h.01" /></>)],
  ["/standings", "Standings", "Standings", icon(<path d="M4 20V11h5v9M9.500 20V4h5v16M15 20v-6h5v6M2 20h20" />)],
  ["/teams", "Team stats", "Team stats", icon(<path d="M3 17l6-6 4 4 8-9M15 6h6v6" />)],
  ["/tracker", "Pick history", "Pick history", icon(<><path d="M9 11l3 3 8-8" /><path d="M20 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h9" /></>)],
  ["/model", "Model", "The model", icon(<><circle cx="6" cy="6" r="2.500" /><circle cx="18" cy="6" r="2.500" /><circle cx="12" cy="18" r="2.500" /><path d="M7.200 8.200l3.600 7.600M16.800 8.200l-3.600 7.600M8.500 6h7" /></>)],
  ["/pricing", "Free and Pro", "Free and Pro", icon(<path d="M12 3l2.700 5.700 6.300.8-4.600 4.300 1.200 6.200L12 17l-5.600 3 1.200-6.200L3 9.500l6.300-.8z" />)],
];
const useActive = () => {
  const path = usePathname();
  return (h: string) => (h === "/" ? path === "/" || path.startsWith("/games") : path.startsWith(h));
};

export function TopNav() {
  const on = useActive(), path = usePathname(), more = useRef<HTMLDetailsElement>(null);
  useEffect(() => { if (more.current) more.current.open = false; }, [path]);
  return (
    <nav aria-label="Main" className="hidden flex-1 justify-between lg:flex">
      {LINKS.slice(0, 7).map(([href, label]) => (
        <Link key={href} href={href} aria-current={on(href) ? "page" : undefined}
          className={`rounded-full px-2.5 py-2 text-[15px] font-semibold whitespace-nowrap transition-colors xl:px-3.5 ${on(href) ? "bg-white/12 text-ink" : "text-soft hover:bg-white/6 hover:text-ink"}`}>{label}</Link>
      ))}
      <details ref={more} className="relative" onBlur={(e) => { if (!e.currentTarget.contains(e.relatedTarget)) e.currentTarget.open = false; }}>
        <summary className={`cursor-pointer list-none rounded-full px-2.5 py-2 text-[15px] font-semibold xl:px-3.5 [&::-webkit-details-marker]:hidden ${LINKS.slice(7).some(([h]) => on(h)) ? "bg-white/12 text-ink" : "text-soft hover:bg-white/6 hover:text-ink"}`}>More <span aria-hidden className="text-dim">▾</span></summary>
        <div className="absolute right-0 top-full mt-2 w-52 rounded-2xl border border-line bg-panel p-2">{LINKS.slice(7).map(([href, label, , svg]) => <Link key={href} href={href} className="flex items-center gap-3 rounded-xl px-3 py-2.5 font-semibold hover:bg-raised">{svg}{label}</Link>)}</div>
      </details>
    </nav>
  );
}

/** Phones and tablets get the first five places within thumb reach, and the rest behind More. */
export function TabBar() {
  const on = useActive();
  const path = usePathname();
  const [open, setOpen] = useState(false);
  useEffect(() => setOpen(false), [path]);
  const rest = LINKS.slice(5);
  const cell = "flex flex-col items-center gap-0.5 pt-2 pb-1.5 text-[11px] font-semibold min-[400px]:text-[12px]";
  return (
    <>
      {open && (
        <div className="fixed inset-0 z-30 bg-black/60 lg:hidden" onClick={() => setOpen(false)}>
          <nav aria-label="More pages" id="more-pages" className="absolute inset-x-0 bottom-[calc(3.700rem+env(safe-area-inset-bottom))] grid grid-cols-2 gap-2 rounded-t-3xl border-t border-line bg-panel p-4" onClick={(e) => e.stopPropagation()}>
            {rest.map(([href, , name, svg]) => <Link key={href} href={href} onClick={() => setOpen(false)} className={`flex items-center gap-3 rounded-2xl px-4 py-4 text-lg font-bold ${on(href) ? "bg-blue text-[#050817]" : "bg-raised"}`}>{svg}{name}</Link>)}
          </nav>
        </div>
      )}
      <nav aria-label="Main" className="fixed inset-x-0 bottom-0 z-30 grid grid-cols-6 border-t border-line bg-night/95 pb-[env(safe-area-inset-bottom)] backdrop-blur lg:hidden">
        {LINKS.slice(0, 5).map(([href, , short, svg]) => (
          <Link key={href} href={href} aria-current={on(href) ? "page" : undefined} className={`${cell} ${on(href) ? "text-blue" : "text-dim"}`}>{svg}{short}</Link>
        ))}
        <button type="button" aria-expanded={open} aria-controls="more-pages" onClick={() => setOpen(!open)} className={`${cell} ${open || rest.some(([h]) => on(h)) ? "text-blue" : "text-dim"}`}>{icon(<path d="M4 7h16M4 12h16M4 17h16" />)}More</button>
      </nav>
    </>
  );
}
