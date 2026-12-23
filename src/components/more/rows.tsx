"use client";
import Link from "next/link";
import type { ReactNode } from "react";
import { useMe } from "../me";
import { useSaves } from "../use-saves";
import { useFavorites } from "../favorites";

const art = (d: ReactNode) => <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>{d}</svg>;
interface Row { href: string; name: string; line: string; tint: string; svg: ReactNode; note?: "saved" | "following" | "plan" }
const GROUPS: { title: string; rows: Row[] }[] = [
  { title: "Tools", rows: [
    { href: "/trade", name: "Trade Lab", line: "Build a trade and grade each side", tint: "#ff8370", svg: art(<path d="M4 8h15M15 4l4 4-4 4M20 16H5M9 12l-4 4 4 4" />) },
    { href: "/compare", name: "Player Comparison", line: "Put players side by side", tint: "#5fe9cf", svg: art(<><circle cx="7.5" cy="7" r="3" /><circle cx="16.500" cy="7" r="3" /><path d="M2.500 20c.4-4 2-6.500 5-6.500 1.900 0 3.400 1 4.500 3 1.100-2 2.600-3 4.500-3 3 0 4.600 2.500 5 6.500" /></>) },
  ] },
  { title: "Around the league", rows: [
    { href: "/players", name: "Player Directory", line: "Every player on a roster", tint: "#6ba0ff", svg: art(<><rect x="4" y="3" width="16" height="18" rx="3" /><circle cx="12" cy="10" r="2.600" /><path d="M7.500 17.500c.7-2.300 2.300-3.300 4.500-3.300s3.800 1 4.500 3.300" /></>) },
    { href: "/teams/directory", name: "Team Directory", line: "All 30 teams by division", tint: "#b08bff", svg: art(<path d="M12 3l8 3v6c0 4.500-3.200 7.600-8 9-4.800-1.400-8-4.500-8-9V6zM8.500 12l2.500 2.500 4.500-5" />) },
    { href: "/history", name: "NBA History", line: "Champions and seasons since 1996–97", tint: "#ffc857", svg: art(<path d="M7 4h10v5a5 5 0 0 1-10 0zM7 5H3.500c0 3.500 1.200 5 3.800 5.300M17 5h3.500c0 3.500-1.200 5-3.800 5.300M12 14v4M8 21h8M9.500 18h5" />) },
    { href: "/leaders", name: "Leaderboards", line: "This season’s leaders in eight stats", tint: "#ff8fc7", svg: art(<path d="M3 21v-6h6v6M9 21V8h6v13M15 21v-9h6v9M2 21h20M12 2.500v2" />) },
  ] },
  { title: "Yours", rows: [
    { href: "/profile", name: "My Profile", line: "Level, badges and personal bests", tint: "#6ba0ff", svg: art(<><circle cx="12" cy="8" r="4" /><path d="M4 21c1-4.500 4-6.500 8-6.500s7 2 8 6.500" /></>) },
    { href: "/account", name: "Favorites", line: "Teams and players you follow", note: "following", tint: "#ffc857", svg: art(<path d="M12 2.500l2.900 6.200 6.800.8-5 4.600 1.400 6.700L12 17.400l-6.100 3.400 1.400-6.700-5-4.600 6.800-.8z" />) },
    { href: "/account/saved", name: "Saved Trades and Comparisons", line: "Pick up where you left off", note: "saved", tint: "#5fe9cf", svg: art(<path d="M6 3h12v18l-6-4.500L6 21z" />) },
  ] },
  { title: "Membership and help", rows: [
    { href: "/account/membership", name: "Manage Membership", line: "Your plan and what it includes", note: "plan", tint: "#ffc857", svg: art(<path d="M3 7l4.500 4L12 4.500 16.500 11 21 7l-1.800 11H4.800zM5 21h14" />) },
    { href: "/account/settings", name: "Settings", line: "Profile, privacy, motion and account", tint: "#c0c5e4", svg: art(<><path d="M4 7h9M17 7h3M4 17h3M11 17h9" /><circle cx="15" cy="7" r="2.200" /><circle cx="9" cy="17" r="2.200" /></>) },
    { href: "/support", name: "Feedback & Support", line: "Quick answers, or report a problem", tint: "#ff8370", svg: art(<path d="M4 4h16v12h-8l-5 4.500V16H4zM8.500 8.500h7M8.500 12h4" />) },
  ] },
];

export function MoreRows() {
  const { me, ready } = useMe(), { fav } = useFavorites(), t = useSaves("trade"), c = useSaves("comparison");
  const following = (fav?.teams.length ?? 0) + (fav?.players.length ?? 0), saved = (t.items?.length ?? 0) + (c.items?.length ?? 0);
  const note = { following: following ? String(following) : null, saved: saved ? String(saved) : null, plan: !ready || me.proOpen ? null : me.user?.plan === "pro" ? "Pro" : "Free" };
  return (
    <div className="grid items-start gap-x-6 gap-y-7 md:grid-cols-2">{GROUPS.map((g) => (
      <section key={g.title} aria-label={g.title}><h2 className="mb-2.5 px-1 !text-lg">{g.title}</h2>
        <ul className="overflow-hidden rounded-3xl border border-line bg-panel">{g.rows.map((r) => { const n = r.note && note[r.note]; return (
          <li key={r.href} className="group"><Link href={r.href} className="flex min-h-[4.500rem] items-center gap-4 pl-4 transition-colors hover:bg-raised active:bg-raised">
            <span className="grid h-11 w-11 shrink-0 place-items-center rounded-[14px]" style={{ color: r.tint, background: `color-mix(in oklab, ${r.tint} 17%, var(--color-night))` }}>{r.svg}</span>
            <span className="flex min-w-0 flex-1 items-center gap-3 self-stretch border-b border-line py-3 pr-4 group-last:border-0"><span className="min-w-0 flex-1"><span className="block text-[17px] leading-tight font-bold">{r.name}</span><span className="mt-0.5 block text-[14px] leading-snug text-dim">{r.line}</span></span>
              {n && <span className="num rounded-full bg-raised px-2.5 py-0.5 text-[14px] font-bold text-soft group-hover:bg-line">{n}</span>}
              <svg width="9" height="16" viewBox="0 0 9 16" fill="none" stroke="currentColor" strokeWidth="2.200" strokeLinecap="round" strokeLinejoin="round" className="shrink-0 text-dim" aria-hidden><path d="M1.500 1.500L7.500 8l-6 6.500" /></svg></span></Link></li>); })}</ul></section>))}
    </div>
  );
}
