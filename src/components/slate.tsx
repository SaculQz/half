"use client";
import Link from "next/link";
import { useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import type { Game, LiveGame, Team } from "@/lib/types";
import { matchColors } from "@/lib/color";
import { clockTime, confidence, dayParts, gameDay, longDay, ordinal, split, time } from "@/lib/format";
import { isLive, scoringShare, statusText } from "@/lib/live";
import { LiveBadge, Points, Share, Updated } from "./live-bits";
import { ProbBar } from "./prob-bar";
import { ProTag } from "./me";
import { TeamLogo } from "./team-logo";
import { Empty, Form, Outcome, statusColor } from "./ui";
import { useLive, useNow } from "./use-live";

type Teams = Record<number, Team>;

/** Best game of the day: the pair of teams with the highest combined winning percentage. */
const headliner = (games: Game[], teams: Teams) =>
  games.length < 3 ? null : [...games].sort((a, b) => quality(b, teams) - quality(a, teams))[0];
const quality = (g: Game, t: Teams) => (t[g.home].record.pct ?? 0) + (t[g.away].record.pct ?? 0);

export function Slate({ games, teams, now: built }: { games: Game[]; teams: Teams; now: string }) {
  const dates = useMemo(() => [...new Set(games.map((g) => g.date))].sort(), [games]);
  const now = useNow(built), today = gameDay(now);
  const [picked, setDate] = useState<string | null>(null); // until someone picks a day, follow the calendar
  const date = picked ?? dates.find((d) => d >= today) ?? dates.at(-1) ?? "";
  const shown = games.filter((g) => g.date === date);
  const live = useLive(date, shown.some((g) => !g.final) && date <= today);
  if (!dates.length) return <Empty title="No games scheduled">The next games appear here as soon as the league publishes them.</Empty>;

  const top = headliner(shown, teams);
  const inPlay = (g: Game) => Number(live.games[g.gameId]?.state === "in");
  const rest = shown.filter((g) => g !== top).sort((a, b) => inPlay(b) - inPlay(a)); // games in progress first
  const card = (g: Game, big = false) => (
    <GameCard key={g.gameId} game={g} live={live.games[g.gameId]} fresh={!live.failed} asOf={live.asOf} home={teams[g.home]} away={teams[g.away]} started={g.final || Date.parse(g.tip) <= now} big={big} />
  );
  const heading = date === today ? "Today’s games" : longDay(date);
  return (
    <div>
      <DateRail dates={dates} value={date} today={today} counts={games} onChange={setDate} />
      <div className="mt-6 mb-4 flex flex-wrap items-end justify-between gap-x-6 gap-y-1">
        <h1>{heading}</h1>
        <p className="text-[15px] text-dim">
          {live.failed || live.asOf ? <Updated live={live} /> : `${shown.length} ${shown.length === 1 ? "game" : "games"}`}
        </p>
      </div>
      {top && <div className="mb-4">{card(top, true)}</div>}
      <div className="grid gap-4 lg:grid-cols-2 lg:[&>:last-child:nth-child(odd)]:col-span-2">{rest.map((g) => card(g))}</div>
    </div>
  );
}

function DateRail({ dates, value, today, counts, onChange }: { dates: string[]; value: string; today: string; counts: Game[]; onChange: (d: string) => void }) {
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => { // centre the chosen day without moving the page
    const el = box.current, on = el?.querySelector<HTMLElement>("[aria-pressed=true]");
    if (el && on) el.scrollTo({ left: on.offsetLeft - el.offsetLeft - (el.clientWidth - on.offsetWidth) / 2, behavior: "smooth" });
  }, [value]);
  const i = dates.indexOf(value);
  const arrow = (step: number, label: string, glyph: string) => (
    <button type="button" aria-label={label} disabled={!dates[i + step]} onClick={() => onChange(dates[i + step])}
      className="hidden h-16 w-10 shrink-0 place-items-center rounded-xl bg-panel text-xl text-soft ring-1 ring-line enabled:hover:bg-raised disabled:opacity-30 sm:grid">{glyph}</button>
  );
  return (
    <div className="flex items-center gap-2">
      {arrow(-1, "Previous day", "‹")}
      <div ref={box} role="group" aria-label="Choose a day" className="rail -mx-4 flex flex-1 gap-2 px-4 sm:mx-0 sm:px-0">
        {dates.map((d) => {
          const p = dayParts(d);
          const on = d === value;
          const n = counts.filter((g) => g.date === d).length;
          return (
            <button key={d} type="button" aria-pressed={on} onClick={() => onChange(d)} aria-label={`${longDay(d)}, ${n} games`}
              className={`flex h-16 min-w-[4.75rem] flex-1 shrink-0 flex-col items-center justify-center rounded-xl px-2 transition-colors ${on ? "bg-linear-to-br from-blue to-violet text-[#050817]" : "bg-panel text-soft ring-1 ring-line ring-inset hover:bg-raised hover:text-ink"}`}>
              <span className="text-[13px] font-semibold">{d === today ? "Today" : p.weekday}</span>
              <span className="score text-xl">{p.num}</span>
            </button>
          );
        })}
      </div>
      {arrow(1, "Next day", "›")}
    </div>
  );
}

function GameCard({ game: g, live, fresh, asOf, home, away, started, big }: { game: Game; live?: LiveGame; fresh: boolean; asOf: string | null; home: Team; away: Team; started: boolean; big: boolean }) {
  const c = matchColors(home, away);
  const state = g.final ? "post" : live?.state ?? "pre";
  const hs = g.final ? g.homeScore : live?.homeScore ?? null;
  const as = g.final ? g.awayScore : live?.awayScore ?? null;
  const p = g.homeProb;
  const odds = p === null ? null : split(p);
  const fav = p === null ? null : p >= 0.5 ? home : away;
  const status = (live && statusText(live)) ?? (state === "post" ? "Final" : started ? (live ? "Starting soon" : "Started") : time(g.tip));
  const playing = !g.final && isLive(live), share = playing ? scoringShare(hs, as) : null;
  const vars = { "--a": c.away, "--h": c.home, "--ad": c.awayDeep, "--hd": c.homeDeep } as CSSProperties;
  const label = `${away.name} at ${home.name}, ${status}${hs !== null && as !== null ? `, ${as} to ${hs}` : ""}${share ? `, scoring share ${away.name} ${share.away}%, ${home.name} ${share.home}%` : ""}${fav ? `, ${playing ? "pre-game pick " : ""}${fav.name} ${fav === home ? odds!.home : odds!.away} to win` : ""}`;

  const side = (t: Team, record: string, form: boolean[] | undefined, end: boolean) => (
    <div className={`flex min-w-0 flex-col items-center gap-2 text-center ${big ? "md:flex-row md:gap-6 md:text-left" : ""} ${big && end ? "md:flex-row-reverse md:text-right" : ""}`}>
      <TeamLogo team={t} size={big ? 128 : 76} eager={big} className={big ? "max-md:!h-24 max-md:!w-24" : ""} />
      <div className={`flex min-w-0 flex-col items-center gap-1.5 ${big ? (end ? "md:items-end" : "md:items-start") : ""}`}>
        <div className={`leading-tight font-bold [font-stretch:108%] ${big ? "text-xl md:text-3xl" : "text-lg"}`}>{t.name}</div>
        <div className="num text-[15px] text-soft">{record}</div>
        <Form games={form ?? t.form.slice(-5)} size={big ? "md" : "sm"} />
      </div>
    </div>
  );
  const out = (t: Team) => (g.injuries ?? []).filter((i) => i.team === t.id);
  const injuries = (t: Team, end: boolean) => {
    const xs = out(t);
    return (
      <div className={`min-w-0 ${end ? "text-right" : ""}`}>
        {xs.length ? xs.slice(0, 2).map((i) => (
          <div key={i.name} className="truncate text-[14px] text-soft">{i.name.replace(/^(\S)\S* /, "$1. ")} <span className={`font-semibold ${statusColor(i.status)}`}>{i.status === "Day-To-Day" ? "Day to day" : i.status}</span></div>
        )) : <div className="text-[14px] text-dim">No key injuries</div>}
        {xs.length > 2 && <div className="text-[14px] text-dim">+{xs.length - 2} more</div>}
      </div>
    );
  };

  return (
    <Link href={`/games/${g.gameId}`} aria-label={label} style={vars} className="card duel group relative block overflow-hidden rounded-2xl border border-line">
      <div className={big ? "p-4 sm:p-6" : "p-4"}>
        <div className="flex items-center justify-between gap-3 text-[15px]">
          <span className="flex items-center gap-2 font-semibold">
            {playing && <LiveBadge fresh={fresh} />}
            <span className={`num whitespace-nowrap ${state === "in" ? "text-white" : ""}`}>{status}</span>
            {(g.tv || g.note) && <span className="hidden truncate font-normal text-soft sm:inline">{g.note || g.tv}</span>}
          </span>
          {big && <span className="rounded-full bg-night/60 px-3 py-1 text-[14px] font-semibold">Matchup of the day</span>}
        </div>
        <div className={`mt-3 grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-2 ${big ? "md:gap-6 md:py-3" : ""}`}>
          {side(away, g.awayRecord, g.awayForm, false)}
          <div className="text-center">
            {hs !== null && as !== null ? (
              <div className={`score flex items-center gap-2 ${big ? "text-3xl min-[360px]:text-4xl md:text-6xl" : "text-2xl min-[400px]:text-3xl"}`}>
                <span className={as >= hs ? "" : "text-soft/70"}><Points value={as} /></span><span className="text-dim text-xl">–</span><span className={hs >= as ? "" : "text-soft/70"}><Points value={hs} /></span>
              </div>
            ) : <div className={`score text-dim ${big ? "text-4xl md:text-5xl" : "text-2xl"}`}>at</div>}
            {g.h2h && g.h2h.home + g.h2h.away > 0 && (
              <div className="num mt-2 text-[13px] leading-tight text-soft">Last {g.h2h.home + g.h2h.away} meetings<br />
                <span className="text-[15px] font-bold text-ink">{g.h2h.away}–{g.h2h.home}{g.h2h.away !== g.h2h.home && ` ${g.h2h.away > g.h2h.home ? away.abbr : home.abbr}`}</span></div>
            )}
          </div>
          {side(home, g.homeRecord, g.homeForm, true)}
        </div>
        {playing ? (
          <div className="mt-4">
            <div className="mb-2 flex items-end justify-between gap-2">
              <span className={`score ${big ? "text-3xl md:text-6xl" : "text-[1.625rem] min-[400px]:text-3xl"} ${!share || share.away >= share.home ? "" : "text-soft/70"}`}><Share value={share?.away ?? null} /></span>
              <span className="pb-0.5 text-center text-[15px] leading-tight font-semibold whitespace-nowrap">Scoring share<span className="block text-[13px] font-normal text-soft">{share ? "of all points" : "from the first basket"}</span></span>
              <span className={`score ${big ? "text-3xl md:text-6xl" : "text-[1.625rem] min-[400px]:text-3xl"} ${!share || share.home >= share.away ? "" : "text-soft/70"}`}><Share value={share?.home ?? null} /></span>
            </div>
            <ProbBar homeProb={share ? share.home / 100 : 0.5} homeColor={c.home} awayColor={c.away} height={big ? 18 : 12} />
            <p className="num mt-2.5 flex flex-wrap justify-between gap-x-4 gap-y-0.5 text-[13px] text-soft"><span>{fav ? `Pre-game pick: ${fav.name}, ${fav === home ? odds!.home : odds!.away} to win` : "No pre-game pick"}</span>{asOf && <span>Updated {clockTime(asOf)}</span>}</p>
            <p className="mt-3 flex items-center justify-between rounded-xl bg-night/55 px-3.5 py-2.5 text-[15px] font-bold"><span>Live Game Tracker <ProTag /></span><span aria-hidden className="text-xl leading-none text-soft">›</span></p>
          </div>
        ) : p !== null ? (
          <div className="mt-4">
            <div className="mb-2 flex items-end justify-between gap-2">
              <span className={`score ${big ? "text-5xl md:text-7xl" : "text-[2.5rem]"} ${fav === away ? "" : "text-soft/70"}`}>{odds!.away}</span>
              <span className="pb-1 text-center text-[15px] leading-tight font-semibold text-soft">
                {state === "post" && hs !== null && as !== null
                  ? <><Outcome correct={p > 0.5 === hs > as}>{p > 0.5 === hs > as ? "Right" : "Wrong"} pick</Outcome><span className="block text-[13px] font-normal text-soft">{fav!.name}</span>{g.probKind === "simulated" && <span className="block text-[13px] font-normal text-dim">Backtest, not recorded live</span>}</>
                  : confidence(p) === "Toss-up" ? "Toss-up" : <>{fav!.name}<span className="block text-[13px] font-normal text-soft">{state === "in" ? "Pre-game pick" : confidence(p)}</span></>}
              </span>
              <span className={`score ${big ? "text-5xl md:text-7xl" : "text-[2.5rem]"} ${fav === home ? "" : "text-soft/70"}`}>{odds!.home}</span>
            </div>
            <ProbBar homeProb={p} homeColor={c.home} awayColor={c.away} height={big ? 18 : 12} />
          </div>
        ) : <p className="mt-4 rounded-lg bg-night/50 px-3 py-2.5 text-center text-[14px] text-soft">This game started before a forecast was recorded</p>}
        {state === "pre" && home.ranks.ortg && away.ranks.ortg && (
          <dl className="num mt-3 grid gap-1 rounded-xl bg-night/45 px-3 py-2 text-[14px]">{([["Offense", "ortg"], ["Defense", "drtg"]] as const).map(([k, m]) => (
            <div key={k} className="grid grid-cols-[1fr_auto_1fr] items-center"><dd className={away.ranks[m] < home.ranks[m] ? "font-bold" : "text-soft"}>{ordinal(away.ranks[m])}</dd><dt className="text-dim">{k} rank</dt><dd className={`text-right ${home.ranks[m] < away.ranks[m] ? "font-bold" : "text-soft"}`}>{ordinal(home.ranks[m])}</dd></div>))}</dl>)}
        {g.injuries && <div className="mt-3 grid grid-cols-2 gap-4">{injuries(away, false)}{injuries(home, true)}</div>}
      </div>
    </Link>
  );
}
