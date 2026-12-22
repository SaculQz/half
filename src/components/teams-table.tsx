"use client";
import Link from "next/link";
import { useState } from "react";
import type { Team } from "@/lib/types";
import { signed } from "@/lib/format";
import { TeamLogo } from "./team-logo";
import { Segmented } from "./ui";

type Col = { key: string; label: string; title: string; get: (t: Team) => number | string; sort: (t: Team) => number; asc?: boolean };
const v = (key: string, label: string, title: string, asc = false, plus = false): Col => ({
  key, label, title, asc, sort: (t) => t.values[key] ?? (asc ? 1e9 : -1e9),
  get: (t) => (t.values[key] == null ? "–" : plus ? signed(t.values[key]) : t.values[key]!.toFixed(1)),
});
const RATINGS: Col[] = [
  v("net", "Net", "Net rating: point margin per 100 possessions", false, true),
  v("ortg", "Off", "Offensive rating: points scored per 100 possessions"),
  v("drtg", "Def", "Defensive rating: points allowed per 100 possessions", true),
  v("pace", "Pace", "Possessions per 48 minutes"), v("efg", "eFG%", "Effective field goal percentage"),
  v("tov", "TOV%", "Turnovers per 100 possessions", true), v("orb", "ORB%", "Share of own misses rebounded"),
  v("netL10", "Last 10", "Net rating over the last 10 games", false, true), v("sos", "Sched", "Average net rating of opponents faced", false, true),
  { key: "elo", label: "Elo", title: "Elo rating: 1500 is average", get: (t) => t.values.elo ?? "–", sort: (t) => t.values.elo ?? 0 },
];

function Form({ form }: { form: boolean[] }) {
  return (
    <span className="inline-flex items-center gap-[3px]" role="img" aria-label={`Last ${form.length}: ${form.map((w) => (w ? "win" : "loss")).join(", ")}`}>
      {form.map((w, i) => <span key={i} className={`w-[5px] ${w ? "h-3.5 -translate-y-[3px] bg-turf" : "h-2 translate-y-[3px] bg-[#5b635b]"}`} />)}
    </span>
  );
}
const Name = ({ t, short }: { t: Team; short?: boolean }) => (
  <Link href={`/teams/${t.slug}`} className="flex items-center gap-3 py-2 font-medium hover:underline"><TeamLogo team={t} size={24} />{short ? t.name : <><span className="hidden sm:inline">{t.fullName}</span><span className="sm:hidden">{t.name}</span></>}</Link>
);

export function TeamsTable({ teams }: { teams: Team[] }) {
  const [view, setView] = useState<"standings" | "ratings">("standings");
  const [sort, setSort] = useState<{ key: string; flip: boolean }>({ key: "net", flip: false });
  const col = RATINGS.find((c) => c.key === sort.key)!;
  const dir = (col.asc ? 1 : -1) * (sort.flip ? -1 : 1);
  const ranked = [...teams].sort((a, b) => dir * (col.sort(a) - col.sort(b)));
  return (
    <div>
      <Segmented label="View" value={view} onChange={setView} options={[{ value: "standings", label: "Standings" }, { value: "ratings", label: "Ratings and rankings" }]} />
      {view === "standings" ? (
        <div className="mt-6 grid gap-x-10 gap-y-10 xl:grid-cols-2">
          {(["East", "West"] as const).map((conf) => (
            <div key={conf} className="overflow-x-auto"><h2 className="mb-1">{conf}ern Conference</h2>
              <table className="num text-sm whitespace-nowrap"><thead><tr className="border-b border-line text-right"><th className="w-7 py-2 text-left"></th><th className="text-left">Team</th><th className="px-2">W</th><th className="px-2">L</th><th className="px-2">GB</th><th className="hidden px-2 sm:table-cell">Home</th><th className="hidden px-2 sm:table-cell">Road</th><th className="px-2">Streak</th><th className="hidden pl-2 min-[420px]:table-cell">Last 10</th></tr></thead>
                <tbody>{teams.filter((t) => t.conference === conf).sort((a, b) => a.record.seed - b.record.seed).map((t) => (
                  <tr key={t.id} className={`text-right text-soft ${t.record.seed === 6 || t.record.seed === 10 ? "border-b border-rule" : "border-b border-line"}`}>
                    <td className="text-left text-dim">{t.record.seed}</td><td className="text-left text-ink"><Name t={t} short /></td><td className="px-2 text-ink">{t.record.w}</td><td className="px-2 text-ink">{t.record.l}</td><td className="px-2">{t.record.gb === 0 ? "–" : t.record.gb}</td>
                    <td className="hidden px-2 sm:table-cell">{t.record.home}</td><td className="hidden px-2 sm:table-cell">{t.record.away}</td><td className="px-2">{t.record.streak}</td><td className="hidden pl-2 min-[420px]:table-cell"><Form form={t.form} /></td>
                  </tr>))}</tbody></table></div>))}
          <p className="text-[13px] text-dim xl:col-span-2">Seeds 1–6 go straight to the playoffs and 7–10 enter the play-in. Ties are ordered by wins only; the league&rsquo;s full tiebreakers are not applied.</p>
        </div>
      ) : (
        <div className="mt-6 overflow-x-auto">
          <table className="num text-sm whitespace-nowrap"><thead><tr className="border-b border-line text-right"><th className="w-8 py-2 text-left"></th><th className="text-left">Team</th>
            {RATINGS.map((c) => (
              <th key={c.key} aria-sort={sort.key === c.key ? (dir === 1 ? "ascending" : "descending") : undefined}>
                <button type="button" title={c.title} onClick={() => setSort((s) => ({ key: c.key, flip: s.key === c.key ? !s.flip : false }))}
                  className={`px-2 py-2 hover:text-ink ${sort.key === c.key ? "text-ink shadow-[inset_0_-2px_0_var(--color-turf)]" : ""}`}>{c.label}</button></th>))}</tr></thead>
            <tbody>{ranked.map((t, i) => (
              <tr key={t.id} className="border-b border-line text-right"><td className="text-left text-dim">{i + 1}</td><td className="text-left"><Name t={t} /></td>
                {RATINGS.map((c) => <td key={c.key} className={`px-2 ${sort.key === c.key ? "font-medium text-ink" : "text-soft"}`}>{c.get(t)}</td>)}</tr>))}</tbody></table>
          <p className="mt-3 text-[13px] text-dim">Possessions are estimated from box scores, so ratings can differ slightly from NBA.com.</p>
        </div>
      )}
    </div>
  );
}
