import type { Game, Team } from "@/lib/types";
import { clockTime, day } from "@/lib/format";
import { headline, lead, missed, project } from "@/lib/projection";

/** The estimate, what drives it and how old its numbers are. Written before tip-off and not touched again. */
export function ProjectionBox({ game: g, home, away, full = false, over }: { game: Game; home: Team; away: Team; full?: boolean; over: { home: number; away: number } | null }) {
  if (!g.margin && !g.why?.length && !g.basis) return null;
  const p = g.margin ? project(g.margin) : null, soft = full ? "text-white/75" : "text-soft";
  return (
    <div className={`num mt-3 rounded-xl bg-night/50 px-3.5 py-3 ${full ? "text-[15px] sm:px-5 sm:py-4" : "text-[14px]"}`}>
      {p && <><p className="flex items-baseline justify-between gap-3"><span className={soft}>Projected margin <span className="ml-1 rounded-md bg-white/12 px-1.5 py-0.5 text-[12px] font-bold text-ink">Estimate</span></span><b className={`shrink-0 whitespace-nowrap ${full ? "text-lg sm:text-2xl" : "text-[16px]"}`}>{headline(p, home.name, away.name)}</b></p>
        <p className={`mt-1 ${soft} ${full ? "" : "text-[13px]"}`}>{over ? `It finished ${lead(over.home - over.away, home.name, away.name)}, ${missed(g.margin!, over.home, over.away)}.` : full ? `Upsets are common. About 8 in 10 games finish between ${lead(p.low, home.name, away.name)} and ${lead(p.high, home.name, away.name)}.` : `About 8 in 10 games land within ${p.within} points of this`}</p></>}
      {g.why && g.why.length > 0 && <div className={p ? "mt-2.5 border-t border-white/10 pt-2.5" : ""}><p className={soft}>Biggest factors, and who they help</p><ul className="mt-1 flex flex-wrap gap-1.5">{g.why.map((w) => { const t = w.side === "home" ? home : away; return <li key={w.name} className="rounded-full bg-white/10 px-2 py-0.5 text-[13px] font-semibold whitespace-nowrap">{w.name} <span className={soft}>{t.abbr}</span></li>; })}</ul></div>}
      {g.basis && <p className={`mt-2.5 text-[13px] ${soft}`}>Statistics through {day(g.basis.stats)}. Injuries checked {day(g.basis.checked)}, {clockTime(g.basis.checked).replace(/:\d\d (AM|PM)/, " $1")}.</p>}
    </div>
  );
}
