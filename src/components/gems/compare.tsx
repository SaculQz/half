"use client";
import { useEffect, useState } from "react";
import type { GemCard, PlayerDoc } from "@/lib/gems";
import type { Team } from "@/lib/types";
import { teamColor } from "@/lib/color";
import { signed } from "@/lib/format";
import Link from "next/link";
import { useMe } from "../me";
import { call } from "../play/store";
import { TeamLogo } from "../team-logo";
import { useSaves } from "../use-saves";

const SHOW = ["pts36", "reb36", "ast36", "stl36", "blk36", "tov36", "ts", "usage", "io", "id"];
const one = (x: number) => x.toFixed(1), rate = (x: number) => `${x.toFixed(1)}%`;
const BASIC: [string, (p: GemCard) => number, (x: number) => string][] = [["Points a game", (p) => p.ppg, one], ["Rebounds a game", (p) => p.rpg, one], ["Assists a game", (p) => p.apg, one], ["Minutes a game", (p) => p.mpg, one], ["True shooting", (p) => p.ts, rate], ["Impact", (p) => p.impact, (x) => signed(x)]];
const fmt = (k: string, v: number | null) => (v === null ? "–" : k === "io" || k === "id" ? signed(v) : `${v.toFixed(1)}${k === "ts" || k === "usage" ? "%" : ""}`);

export function Compare({ ids, players, teams, onChange, search = false }: { /** The page has its own search box, so no menu here. */ search?: boolean; ids: number[]; players: GemCard[]; teams: Record<number, Team>; onChange: (ids: number[]) => void }) {
  const { me, ready } = useMe(), saves = useSaves("comparison"), [saved, setSaved] = useState(false);
  const most = me.pro ? 3 : 2, query = `compare=${ids.join(",")}`;
  useEffect(() => setSaved(false), [query]);
  const [docs, setDocs] = useState<Record<number, PlayerDoc | "error">>({});
  useEffect(() => {
    if (ready && me.pro) for (const id of ids) if (!docs[id]) call<PlayerDoc>(`/api/player/${id}`).then((d) => setDocs((o) => ({ ...o, [id]: d }))).catch(() => setDocs((o) => ({ ...o, [id]: "error" })));
  }, [ids, docs, ready, me.pro]);
  const others = players.filter((p) => !ids.includes(p.id)).sort((a, b) => a.name.localeCompare(b.name));
  const colors = ["#4b8bff", "#ffbf4d", "#3fd98a"];
  return (
    <section aria-label="Player comparison" className="rounded-2xl border border-line bg-panel p-4 sm:p-6">
      <div className="flex flex-wrap items-center gap-2">
        {ids.map((id, i) => { const p = players.find((x) => x.id === id)!; const t = teams[p.team]; return (
          <span key={id} className="inline-flex items-center gap-2 rounded-full bg-raised py-1.5 pr-2 pl-3 font-bold"><span aria-hidden className="h-3 w-3 rounded-full" style={{ background: colors[i] }} /><TeamLogo team={t} size={24} />{p.name}
            <button type="button" aria-label={`Remove ${p.name}`} onClick={() => onChange(ids.filter((x) => x !== id))} className="grid h-7 w-7 place-items-center rounded-full hover:bg-line">✕</button></span>); })}
        {!search && ids.length < most && <select aria-label="Add a player" value="" onChange={(e) => onChange([...ids, Number(e.target.value)])} className="max-w-52 rounded-full border border-line bg-night px-4 py-2 text-[16px]"><option value="">Add any player</option>{others.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select>}
        {ids.length > 1 && <button type="button" onClick={async () => setSaved(await saves.save(ids.map((i) => players.find((p) => p.id === i)!.name).join(" and "), query))} className="ml-auto rounded-full bg-raised px-5 py-2 font-bold hover:bg-line">{saved ? "Saved" : "Save"}</button>}
      </div>
      {saves.error && <p role="alert" className="mt-3 text-warn">{saves.error}</p>}
      {!me.pro ? <><div className="mt-5 grid gap-x-10 gap-y-4 md:grid-cols-2">{BASIC.map(([label, get, d]) => { const v = ids.map((i) => get(players.find((p) => p.id === i)!)), hi = Math.max(...players.map(get)), lo = Math.min(0, ...players.map(get)); return (
        <div key={label}><h3 className="mb-1.5 text-[15px]">{label}</h3>{ids.map((id, i) => <div key={id} className="num mb-1 flex items-center gap-3"><div className="h-3 flex-1 overflow-hidden rounded-full bg-raised"><div className="grow h-full rounded-full" style={{ width: `${((v[i] - lo) / (hi - lo)) * 100}%`, background: colors[i] }} /></div><span className="w-14 text-right font-bold">{d(v[i])}</span></div>)}</div>); })}</div>
        <p className="mt-4 text-soft">A third player and every percentile against the league are part of <Link href="/pricing" className="link">Pro</Link>.</p></> : <>
      <p className="mt-4 text-[14px] text-dim">Bars show the percentile among {players.length} regulars. Counting stats are per 36 minutes; impact is points per 100 possessions.</p>
      <div className="mt-3 grid gap-x-10 gap-y-4 md:grid-cols-2">
        {SHOW.map((k) => (
          <div key={k}>
            <h3 className="mb-1.5 text-[15px]">{Object.values(docs).flatMap((d) => (d === "error" ? [] : d.stats)).find((s) => s.key === k)?.label ?? " "}</h3>
            {ids.map((id, i) => { const d = docs[id]; const s = d && d !== "error" ? d.stats.find((x) => x.key === k) : null; return (
              <div key={id} className="num mb-1 flex items-center gap-3"><div className="h-3 flex-1 overflow-hidden rounded-full bg-raised"><div className="grow h-full rounded-full" style={{ width: `${s?.pct ?? 0}%`, background: colors[i] }} /></div><span className="w-14 text-right font-bold">{d === "error" ? "–" : s ? fmt(k, s.value) : "…"}</span></div>); })}
          </div>))}
      </div>
      </>}
      {Object.values(docs).includes("error") && <p className="mt-3 text-warn">Some numbers could not be loaded. Remove the player and add him again to retry.</p>}
    </section>
  );
}
