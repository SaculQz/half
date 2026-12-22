"use client";
import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import type { Game, LiveGame, Team } from "@/lib/types";
import { matchColors } from "@/lib/color";
import { day, etDate, longDay, split, time } from "@/lib/format";
import { ProbBar } from "./prob-bar";
import { TeamLogo } from "./team-logo";
import { Empty, Outcome } from "./ui";

const POLL_MS = 60_000;

/** Polls live scores, but only while the visible day could have a game in progress. */
function useLive(date: string, enabled: boolean) {
  const [state, setState] = useState<{ games: Record<number, LiveGame>; failed: boolean; at: string | null }>({ games: {}, failed: false, at: null });
  useEffect(() => {
    if (!enabled) return;
    let stop = false;
    const load = async () => {
      if (document.hidden) return;
      try {
        const res = await fetch(`/api/live?date=${date}`);
        if (!res.ok) throw new Error(String(res.status));
        const doc = (await res.json()) as { games: LiveGame[]; fetchedAt: string };
        if (!stop) setState({ games: Object.fromEntries(doc.games.map((g) => [g.gameId, g])), failed: false, at: doc.fetchedAt });
      } catch {
        if (!stop) setState((s) => ({ ...s, failed: true }));
      }
    };
    load();
    const t = setInterval(load, POLL_MS);
    document.addEventListener("visibilitychange", load);
    return () => { stop = true; clearInterval(t); document.removeEventListener("visibilitychange", load); };
  }, [date, enabled]);
  return state;
}

export function Slate({ games, teams, now }: { games: Game[]; teams: Record<number, Team>; now: string }) {
  const dates = useMemo(() => [...new Set(games.map((g) => g.date))].sort(), [games]);
  const today = etDate(new Date(now));
  const [date, setDate] = useState(() => dates.find((d) => d >= today) ?? dates.at(-1) ?? "");
  const shown = games.filter((g) => g.date === date);
  const tabs = useRef<HTMLDivElement>(null);
  useEffect(() => { // bring the chosen day into view on narrow screens, without moving the page
    const box = tabs.current, on = box?.querySelector<HTMLElement>("[aria-pressed=true]");
    if (box && on) box.scrollLeft = on.offsetLeft - box.offsetLeft - (box.clientWidth - on.offsetWidth) / 2;
  }, [date]);
  const live = useLive(date, shown.some((g) => !g.final) && date <= today);
  if (!dates.length) return <Empty title="No games scheduled">The next slate appears here as soon as the league publishes it.</Empty>;

  return (
    <div>
      <div ref={tabs} className="-mx-4 flex overflow-x-auto border-b border-line px-4 sm:mx-0 sm:px-0" role="group" aria-label="Choose a day">
        {dates.map((d) => (
          <button key={d} type="button" onClick={() => setDate(d)} aria-pressed={d === date}
            className={`shrink-0 px-3.5 py-2.5 text-sm whitespace-nowrap ${d === date ? "text-ink shadow-[inset_0_-2px_0_var(--color-turf)]" : "text-dim hover:text-ink"}`}>
            {d === today ? "Today" : day(d)}
          </button>
        ))}
      </div>
      <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1 py-4">
        <p className="text-soft">{longDay(date)}, {shown.length} {shown.length === 1 ? "game" : "games"}</p>
        {live.failed ? <p className="text-sm text-warn">Live scores are unavailable right now. Retrying every minute.</p>
          : live.at && <p className="text-sm text-dim">Scores updated {time(live.at)}</p>}
      </div>
      <ul className="-mx-4 divide-y divide-line border-y border-line bg-panel sm:mx-0 sm:border-x">
        {shown.map((g) => <Row key={g.gameId} game={g} live={live.games[g.gameId]} home={teams[g.home]} away={teams[g.away]} started={g.final || new Date(g.tip) <= new Date(now)} />)}
      </ul>
    </div>
  );
}

function Row({ game: g, live, home, away, started }: { game: Game; live?: LiveGame; home: Team; away: Team; started: boolean }) {
  const colors = matchColors(home, away);
  const state = g.final ? "post" : live?.state ?? "pre";
  const hs = g.final ? g.homeScore : live?.homeScore ?? null;
  const as = g.final ? g.awayScore : live?.awayScore ?? null;
  const p = g.homeProb;
  const odds = p === null ? null : split(p);
  const status = state === "post" ? "Final" : state === "in" ? live!.detail : started ? "Started" : time(g.tip);

  const side = (t: Team, record: string, score: number | null, prob: number | null, shown: string, end: boolean) => {
    const fav = prob !== null && prob >= 0.5;
    return (
      <div className={`flex min-w-0 items-center gap-3 ${end ? "md:flex-row-reverse md:text-right" : ""}`}>
        <TeamLogo team={t} size={34} />
        <div className="min-w-0 flex-1">
          <div className="truncate font-medium">{t.name}</div>
          <div className="num text-[13px] text-dim">{record}</div>
        </div>
        {score !== null && <div className="figure w-10 text-center text-lg text-soft">{score}</div>}
        <div className={`figure w-14 text-right text-2xl ${end ? "md:text-left" : ""} ${fav ? "text-ink" : "text-dim"}`}>{shown}</div>
      </div>
    );
  };

  const label = `${away.name} at ${home.name}, ${status}${p === null ? "" : `, ${p >= 0.5 ? home.name : away.name} ${p >= 0.5 ? odds!.home : odds!.away}`}`;
  const body = (
    <div className="grid grid-cols-1 items-center gap-x-5 gap-y-2.5 py-4 md:grid-cols-[6.5rem_minmax(0,1fr)_minmax(9rem,1.1fr)_minmax(0,1fr)]">
      <div className="flex items-baseline justify-between gap-2 text-sm md:block">
        <span className={state === "in" ? "font-medium text-turf" : "text-soft"}>{status}</span>
        <span className="block truncate text-[13px] text-dim">{g.note || g.tv}</span>
      </div>
      {side(away, g.awayRecord, as, p === null ? null : 1 - p, odds?.away ?? "", false)}
      <div className="order-last md:order-none">
        {p === null
          ? <p className="text-[13px] text-dim md:text-center">No forecast was recorded before tip-off</p>
          : <ProbBar homeProb={p} homeColor={colors.home} awayColor={colors.away} />}
        {p !== null && state === "post" && hs !== null && as !== null && (
          <p className="mt-2 text-[13px] text-dim md:text-center">
            <Outcome correct={p > 0.5 === hs > as} />{g.probKind === "simulated" && <span> (backtest)</span>}
          </p>
        )}
      </div>
      {side(home, g.homeRecord, hs, p, odds?.home ?? "", true)}
    </div>
  );
  const linked = g.probKind === "recorded" || g.probKind === "preview";
  return (
    <li>
      {linked ? <Link href={`/games/${g.gameId}`} aria-label={label} className="block px-4 hover:bg-raised">{body}</Link> : <div className="px-4">{body}</div>}
    </li>
  );
}
