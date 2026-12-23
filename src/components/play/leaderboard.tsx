"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { INFO } from "@/lib/play/rounds";
import { MODES } from "@/lib/play/types";
import { JoinCard } from "../auth/menu";
import { useMe } from "../me";
import { Segmented } from "../ui";
import { call } from "./store";

interface Row { rank: number; name: string; open?: boolean; score: number; games: number; me: boolean }
interface Board { off?: boolean; players: number; rows: Row[]; me: Row | null }
type Range = "day" | "week" | "all";
const MEDAL = ["#ffd84a", "#c9d2ea", "#e0935a"];

export function Leaderboard() {
  const { me, ready } = useMe();
  const [range, setRange] = useState<Range>("day");
  const [mode, setMode] = useState("");
  const [circle, setCircle] = useState<"all" | "friends">("all");
  const [b, setB] = useState<Board | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [n, setN] = useState(0);
  useEffect(() => {
    if (!ready) return;
    let on = true;
    setB(null); setError(null);
    call<Board>(`/api/play/board?range=${range}${mode && `&mode=${mode}`}${circle === "friends" ? "&friends=1" : ""}`).then((x) => on && setB(x)).catch((e) => on && setError(e.message));
    return () => { on = false; };
  }, [range, mode, circle, ready, n]);
  const row = (r: Row) => <li key={r.name} className={`num grid grid-cols-[2.500rem_1fr_auto] items-center gap-3 px-4 py-3 sm:px-6 ${r.me ? "bg-blue font-extrabold text-[#050817]" : "border-t border-line first:border-0"}`}><span className="score text-xl" style={!r.me && r.rank <= 3 ? { color: MEDAL[r.rank - 1] } : undefined}>{r.rank}</span><span className="truncate text-lg font-bold">{r.open ? <Link href={`/u/${r.name}`} className="underline decoration-white/30 underline-offset-4 hover:decoration-current">{r.name}</Link> : r.name}{r.me && " (you)"}</span><span className="text-right"><span className="score text-2xl">{r.score.toLocaleString("en-US")}</span><span className={`ml-2 text-[14px] ${r.me ? "" : "text-dim"}`}>{r.games} game{r.games === 1 ? "" : "s"}</span></span></li>;
  if (b?.off) return <div className="rounded-3xl border border-line bg-panel p-6"><p className="text-xl font-extrabold">Leaderboards open with accounts</p><p className="mt-1 max-w-xl text-soft">Accounts are not switched on yet. You can still play every daily, and your progress is kept on this device.</p><Link href="/play" className="link mt-4 inline-block font-bold">Back to the games</Link></div>;
  return (
    <div className="space-y-5">
      <JoinCard title="Get on the board">A free account puts your daily scores here, under the username you pick.</JoinCard>
      <div className="flex flex-wrap gap-3"><Segmented label="Period" value={range} onChange={setRange} options={[{ value: "day", label: "Today" }, { value: "week", label: "This week" }, { value: "all", label: "All time" }]} />{me.user && <Segmented label="Who" value={circle} onChange={setCircle} options={[{ value: "all", label: "Everyone" }, { value: "friends", label: "Friends" }]} />}
        <select aria-label="Game" value={mode} onChange={(e) => setMode(e.target.value)} className="rounded-full border border-line bg-panel px-4 py-2.5 text-[16px] font-semibold"><option value="">All six games</option>{MODES.map((m) => <option key={m} value={m}>{INFO[m].name}</option>)}</select></div>
      {error ? <p className="rounded-2xl border border-line bg-panel p-5">{error} <button type="button" className="link" onClick={() => setN(n + 1)}>Try again</button></p> : !b ? <div className="space-y-2" role="status" aria-label="Loading">{Array.from({ length: 8 }, (_, i) => <div key={i} className="skeleton h-14" />)}</div>
        : b.rows.length === 0 ? <div className="rounded-3xl border border-line bg-panel p-6"><p className="text-xl font-extrabold">{circle === "friends" ? "None of your friends have played yet" : "Nobody is on the board yet"}</p><p className="mt-1 text-soft">Finish a daily to take first place.</p><Link href="/play" className="link mt-3 inline-block font-bold">Play now</Link></div>
        : <><ol className="overflow-hidden rounded-3xl border border-line bg-panel">{b.rows.map(row)}</ol>{b.me && !b.rows.some((r) => r.me) && <ol className="overflow-hidden rounded-3xl border border-line">{row(b.me)}</ol>}<p className="text-[15px] text-dim">{b.players.toLocaleString("en-US")} player{b.players === 1 ? "" : "s"}. Only dailies played on their own day count, once each. Ties share a place. Days change at midnight Eastern and weeks start on Monday.</p></>}
    </div>
  );
}
