"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import type { PlayerDoc, PlayerStat } from "@/lib/gems";
import { ordinal, signed } from "@/lib/format";
import { ProTag, useMe } from "../me";
import { call } from "../play/store";
import { Panel } from "../ui";

/** Three of the percentiles for everyone; the rest come from the server for Pro. */
export function LeagueProfile({ id, color, preview, total }: { id: number; color: string; preview: PlayerStat[]; total: number }) {
  const { me, ready } = useMe(), [doc, setDoc] = useState<PlayerDoc | null>(null), [error, setError] = useState<string | null>(null);
  useEffect(() => { if (!ready || !me.pro) return; let on = true; call<PlayerDoc>(`/api/player/${id}`).then((d) => on && setDoc(d)).catch((e) => on && setError((e as Error).message)); return () => { on = false; }; }, [id, ready, me.pro]);
  const stats = doc?.stats ?? preview, o = doc?.official;
  return (
    <Panel className="p-5 sm:p-6"><div className="grid gap-x-10 gap-y-4 md:grid-cols-2">{stats.map((s) => (
      <div key={s.key}><div className="num flex justify-between text-[16px]"><span>{s.label}</span><span><b>{s.value === null ? "–" : s.key === "io" || s.key === "id" ? signed(s.value) : `${s.value.toFixed(1)}${["ts", "fg3", "usage"].includes(s.key) ? "%" : ""}`}</b> <span className="text-dim">{s.pct === null ? "" : ordinal(Math.min(99, Math.max(1, s.pct)))}</span></span></div>
        <div className="mt-1.5 h-2.5 rounded-full bg-raised"><div className="grow h-full rounded-full" style={{ width: `${s.pct ?? 0}%`, background: color, opacity: (s.pct ?? 0) >= 50 ? 1 : 0.5 }} /></div></div>))}</div>
      {o?.net != null && <p className="num mt-6 border-t border-line pt-4 text-[15px] text-soft">With him on the floor his team scores {o.off} and allows {o.def} points per 100 possessions, a net of {signed(o.net)}. The team&rsquo;s overall net is {signed(o.teamNet)}.</p>}
      {error && <p className="mt-4 text-warn">{error}</p>}
      {ready && !me.pro && <p className="mt-5 border-t border-line pt-4 text-soft">Three of {total}. The rest, with his on-court numbers, are part of <Link href="/pricing" className="link">Pro</Link>.</p>}</Panel>
  );
}

export function ReportButton({ id }: { id: number }) {
  const { me, ready } = useMe(), [busy, setBusy] = useState(false), [error, setError] = useState<string | null>(null);
  const look = "inline-flex items-center gap-2 rounded-full bg-night/60 px-4 py-2 text-[15px] font-bold ring-1 ring-white/20 hover:bg-raised";
  if (ready && !me.pro) return <Link href="/pricing" className={look}>PDF report <ProTag /></Link>;
  const get = async () => {
    setBusy(true); setError(null);
    try {
      const r = await fetch(`/api/report/${id}`);
      if (!r.ok) throw new Error((await r.json().catch(() => ({}))).error ?? "The report could not be made. Try again.");
      const a = document.createElement("a"), url = URL.createObjectURL(await r.blob());
      a.href = url; a.download = /filename="(.+?)"/.exec(r.headers.get("content-disposition") ?? "")?.[1] ?? "report.pdf"; a.click(); setTimeout(() => URL.revokeObjectURL(url), 10_000);
    } catch (e) { setError((e as Error).message); } finally { setBusy(false); }
  };
  return <><button type="button" disabled={busy} onClick={() => void get()} className={look}>{busy ? "Making it…" : "PDF report"} <ProTag /></button>{error && <span role="alert" className="self-center text-[14px] text-warn">{error}</span>}</>;
}
