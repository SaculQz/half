"use client";
import Link from "next/link";
import { useState } from "react";
import type { Team } from "@/lib/types";
import { deepColor } from "@/lib/color";
import { TeamLogo } from "./team-logo";
import { Form, Segmented } from "./ui";

type Conf = "East" | "West";
const share = (t: Team) => (t.record.pct == null ? "–" : t.record.pct.toFixed(3).replace(/^0/, ""));
const Streak = ({ t }: { t: Team }) => <span className={`font-bold ${t.record.streak.startsWith("W") ? "text-good" : "text-bad"}`}>{t.record.streak}</span>;
const zone = (s: number) => (s <= 6 ? "bg-blue" : s <= 10 ? "bg-violet" : "");

/** One conference at a time on phones, side by side on wide screens. */
export function Standings({ teams }: { teams: Team[] }) {
  const [on, setOn] = useState<Conf>("East");
  return (
    <div className="space-y-4">
      <div className="xl:hidden [&>div]:grid [&>div]:grid-cols-2"><Segmented label="Conference" value={on} onChange={setOn} options={[{ value: "East", label: "Eastern" }, { value: "West", label: "Western" }]} /></div>
      <div className="grid gap-6 xl:grid-cols-2">{(["East", "West"] as const).map((c) => <div key={c} className={c === on ? "" : "hidden xl:block"}><Conference name={c} teams={teams.filter((t) => t.conference === c).sort((a, b) => a.record.seed - b.record.seed)} /></div>)}</div>
    </div>
  );
}

const COLS = "grid grid-cols-[1.250rem_2.500rem_minmax(0,1fr)_3.250rem_2.750rem_2.500rem] sm:grid-cols-[1.500rem_2.500rem_minmax(0,1fr)_3.750rem_3.250rem_3rem] items-center gap-x-1.5 sm:gap-x-2";
function Conference({ name, teams }: { name: Conf; teams: Team[] }) {
  const lead = teams[0];
  return (
    <section aria-label={`${name}ern Conference`} className="overflow-hidden rounded-3xl border border-line bg-panel">
      <div className="relative flex items-center overflow-hidden px-4 py-4 sm:px-5" style={{ background: `linear-gradient(100deg, ${deepColor(lead)}, var(--color-panel) 80%)` }}>
        <h2>{name}ern Conference</h2><TeamLogo team={lead} size={110} ghost className="absolute -top-5 right-2 opacity-30" /></div>
      <div aria-hidden className={`${COLS} num px-3 py-2 text-right text-[13px] font-semibold text-dim`}><span /><span /><span className="text-left">Team</span><span>W-L</span><span>Win %</span><span>Strk</span></div>
      <ol>{teams.map((t) => { const s = t.record.seed, r = t.record; return (
        <li key={t.id} className={s === 7 || s === 11 ? "border-t-2 border-rule" : "border-t border-line"}>
          <Link href={`/teams/${t.slug}`} className={`${COLS} num relative px-3 py-2.5 text-right transition-colors hover:bg-raised active:bg-raised`}>
            <i aria-hidden className={`absolute inset-y-2 left-0 w-1.5 rounded-r-full ${zone(s)}`} />
            <span className="row-span-2 font-bold text-soft">{s}</span><TeamLogo team={t} size={40} className="row-span-2" />
            <span className="truncate pl-0.5 text-left text-[15px] min-[390px]:text-[16px] sm:text-[17px] font-extrabold">{t.name}</span>
            <span className="text-[16px] font-extrabold whitespace-nowrap sm:text-[17px]">{r.w}-{r.l}</span><span className="text-[15px] text-soft">{share(t)}</span><Streak t={t} />
            <span className="col-span-4 col-start-3 mt-1 flex items-center justify-between gap-3 pl-0.5 text-[12px] text-dim sm:text-[13px]"><span className="truncate">Home {r.home}, away {r.away}</span><Form games={t.form.slice(-5)} size="sm" /></span>
          </Link></li>); })}</ol>
    </section>
  );
}
