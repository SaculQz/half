"use client";
import Link from "next/link";
import { useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import type { Game, LiveGame, Team } from "@/lib/types";
import type { Performance } from "@/lib/performance";
import { matchColors } from "@/lib/color";
import { confidence, dayParts, gameDay, longDay, split } from "@/lib/format";
import { isLive, statusText } from "@/lib/live";
import { LiveBadge, Points, Share, Updated } from "./live-bits";
import { ProbBar } from "./prob-bar";
import { ProTag, useMe } from "./me";
import { LockedTracker } from "./locked";
import { TeamLogo } from "./team-logo";
import { Clock, useTip } from "./tip";
import { Empty, Form, Outcome, statusColor } from "./ui";
import { useLive, useNow, usePerformance } from "./use-live";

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
  const { me, ready } = useMe(), perf = usePerformance(date, ready && me.pro && shown.some((g) => !g.final && isLive(live.games[g.gameId])));
  if (!dates.length) return <Empty title="No games scheduled">The next games appear here as soon as the league publishes them.</Empty>;

  const top = headliner(shown, teams);
  const inPlay = (g: Game) => Number(live.games[g.gameId]?.state === "in");
  const rest = shown.filter((g) => g !== top).sort((a, b) => inPlay(b) - inPlay(a)); // games in progress first
  const card = (g: Game, big = false) => (
    <GameCard key={g.gameId} game={g} live={live.games[g.gameId]} fresh={!live.failed} perf={perf.games[g.gameId]} perfAt={perf.asOf} pro={ready ? me.pro : null} home={teams[g.home]} away={teams[g.away]} started={g.final || Date.parse(g.tip) <= now} big={big} />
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

function GameCard({ game: g, live, fresh, perf, perfAt, pro, home, away, started, big }: { game: Game; live?: LiveGame; fresh: boolean; perf?: Performance; perfAt: string | null; /** Null until we know. */ pro: boolean | null; home: Team; away: Team; started: boolean; big: boolean }) {
  const c = matchColors(home, away);
  const state = g.final ? "post" : live?.state ?? "pre";
  const hs = g.final ? g.homeScore : live?.homeScore ?? null;
  const as = g.final ? g.awayScore : live?.awayScore ?? null;
  const p = g.homeProb;
  const odds = p === null ? null : split(p);
  const fav = p === null ? null : p >= 0.5 ? home : away;
  const tip = useTip(live?.tip ?? g.tip, g.date), when = tip.time ? `${tip.time} ${tip.zone}` : "Time TBD";
  const waiting = state === "pre" && !started, scored = hs !== null && as !== null, over = state === "post" && scored, won = over && hs !== as ? (hs! > as! ? home : away) : null;
  const status = (live && (!g.final || live.state === "post") && statusText(live)) || (state === "post" ? "Final" : started ? (live ? "Starting soon" : "Started") : when);
  const playing = !g.final && isLive(live);
  const vars = { "--a": c.away, "--h": c.home, "--ad": c.awayDeep, "--hd": c.homeDeep } as CSSProperties;
  const label = `${away.name} at ${home.name}, ${status}${hs !== null && as !== null ? `, ${as} to ${hs}` : ""}${fav ? `, ${playing ? "pregame prediction " : ""}${fav.name} ${fav === home ? odds!.home : odds!.away} to win` : ""}`;

  const side = (t: Team, record: string, form: boolean[] | undefined, end: boolean) => (
    <div className={`flex min-w-0 flex-col items-center gap-2 text-center transition-opacity ${big ? "md:flex-row md:gap-4 md:text-left lg:gap-6" : ""} ${big && end ? "md:flex-row-reverse md:text-right" : ""}`}>
      <TeamLogo team={t} size={big ? 128 : 76} eager={big} className={`${big ? "!h-16 !w-16 min-[375px]:!h-20 min-[375px]:!w-20 md:!h-24 md:!w-24 lg:!h-32 lg:!w-32" : "max-[374px]:!h-14 max-[374px]:!w-14"} ${won && won !== t ? "opacity-55 saturate-50" : ""}`} />
      <div className={`flex min-w-0 flex-col items-center gap-1.5 ${big ? (end ? "md:items-end" : "md:items-start") : ""}`}>
        <div className={`leading-tight font-bold ${t.name.length > 9 ? "text-[14px] [font-stretch:86%] min-[375px]:text-[15px] min-[430px]:text-[17px]" : "text-[15px] min-[375px]:text-[17px] min-[375px]:[font-stretch:108%] min-[430px]:text-lg"} ${big ? "md:text-2xl lg:text-3xl lg:[font-stretch:108%]" : "sm:text-lg"} ${won && won !== t ? "text-soft" : ""}`}>{t.name}</div>
        <div className="num text-[15px] text-soft">{record}</div>
        <Form games={form ?? t.form.slice(-5)} size="xs" />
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
    <article style={vars} className="card duel group relative overflow-hidden rounded-2xl border border-line">
      <Link href={`/games/${g.gameId}`} aria-label={label} className="absolute inset-0 z-[1] rounded-2xl" />
      <div className={big ? "p-4 sm:p-6" : "p-4"}>
        <div className="flex items-center justify-between gap-3 text-[15px]">
          <span className="flex items-center gap-2 font-semibold">
            {playing && <LiveBadge fresh={fresh} />}
            {over ? <span className="rounded-full bg-white/90 px-2.5 py-0.5 text-[12px] leading-5 font-extrabold tracking-wide text-[#0a0d20]">{status.toUpperCase()}</span> : waiting ? <span className="text-soft">{tip.day ?? "Upcoming"}</span> : <span className="num whitespace-nowrap text-white">{status}</span>}
            {(g.tv || g.note) && <span className="hidden truncate font-normal text-soft sm:inline">{g.note || g.tv}</span>}
          </span>
          {big && <span className="rounded-full bg-night/60 px-3 py-1 text-[14px] font-semibold">Matchup of the day</span>}
        </div>
        <div className={`mt-3 grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-2 ${big ? "md:gap-6 md:py-3" : ""}`}>
          {side(away, g.awayRecord, g.awayForm, false)}
          <div className="text-center">
            {scored ? (
              <div className={`score flex items-center justify-center gap-1 min-[430px]:gap-2 ${big ? "text-[1.250rem] min-[375px]:text-[1.625rem] min-[430px]:text-3xl md:text-4xl lg:text-6xl" : "text-[1.250rem] min-[375px]:text-[1.625rem] sm:text-3xl"}`}>
                <Score value={as!} win={won === away} dim={as! < hs!} /><span className="text-base text-dim md:text-xl">–</span><Score value={hs!} win={won === home} dim={hs! < as!} />
              </div>
            ) : waiting ? <p className="num"><span className={`score block whitespace-nowrap ${big ? "text-xl min-[375px]:text-2xl min-[430px]:text-[1.750rem] md:text-4xl lg:text-5xl" : "text-xl min-[375px]:text-2xl sm:text-[1.750rem]"}`}>{tip.time ?? "TBD"}</span><span className="mt-1 block text-[13px] font-semibold text-soft">{tip.time ? tip.zone : "Time not set"}</span></p>
              : <div className={`score text-dim ${big ? "text-4xl md:text-5xl" : "text-2xl"}`}>at</div>}
            {g.h2h && g.h2h.home + g.h2h.away > 0 && (
              <div className="num mt-3 text-[12px] leading-tight text-soft min-[375px]:text-[13px]">Last {g.h2h.home + g.h2h.away}<span className="max-[374px]:hidden"> meetings</span><br />
                <span className="text-[15px] font-bold text-ink">{g.h2h.away}–{g.h2h.home}{g.h2h.away !== g.h2h.home && ` ${g.h2h.away > g.h2h.home ? away.abbr : home.abbr}`}</span></div>
            )}
          </div>
          {side(home, g.homeRecord, g.homeForm, true)}
        </div>
        {p !== null ? (
          <div className="mt-4">
            {playing && <p className="mb-1 flex items-baseline justify-between gap-3 text-[14px] font-bold"><span>Pregame win probability</span><span className="shrink-0 font-normal text-soft max-[359px]:hidden">Set before tip-off</span></p>}
            <div className="mb-2 flex items-end justify-between gap-2">
              <span className={`score ${big ? "text-[2rem] min-[360px]:text-[2.500rem] min-[430px]:text-5xl md:text-7xl" : "text-[2.125rem] min-[360px]:text-[2.5rem]"} ${fav === away ? "" : "text-soft/70"}`}>{odds!.away}</span>
              <span className="pb-1 text-center text-[15px] leading-tight font-semibold text-soft">
                {state === "post" && hs !== null && as !== null
                  ? <><Outcome correct={p > 0.5 === hs > as}>{p > 0.5 === hs > as ? "Right" : "Wrong"} pick</Outcome><span className="block text-[13px] font-normal text-soft">{fav!.name}</span>{g.probKind === "simulated" && <span className="block text-[13px] font-normal text-dim">Backtest, not recorded live</span>}</>
                  : confidence(p) === "Toss-up" ? "Toss-up" : <>{fav!.name}<span className="block text-[13px] font-normal text-soft">{confidence(p)}</span></>}
              </span>
              <span className={`score ${big ? "text-[2rem] min-[360px]:text-[2.500rem] min-[430px]:text-5xl md:text-7xl" : "text-[2.125rem] min-[360px]:text-[2.5rem]"} ${fav === home ? "" : "text-soft/70"}`}>{odds!.home}</span>
            </div>
            <ProbBar homeProb={p} homeColor={c.home} awayColor={c.away} height={big ? 18 : 12} />
          </div>
        ) : <p className="mt-4 rounded-lg bg-night/50 px-3 py-2.5 text-center text-[14px] text-soft">This game started before a forecast was recorded</p>}
        {playing && <LiveSection perf={perf} at={perfAt} pro={pro} home={home} away={away} color={c} />}
        {g.injuries && <div className="mt-3 grid grid-cols-2 gap-4">{injuries(away, false)}{injuries(home, true)}</div>}
      </div>
    </article>
  );
}

/** A final score. The winner's is underlined as well as brighter, so it does not depend on color alone. */
const Score = ({ value, win, dim }: { value: number; win: boolean; dim: boolean }) => <span className={`relative ${dim ? "text-soft/70" : ""}`}><Points value={value} />{win && <span aria-hidden className="absolute -bottom-2 left-1/2 h-[3px] w-[80%] -translate-x-1/2 rounded-full bg-warn" />}</span>;

/** Under the prediction while a game is on. Members get live percentages; everyone else gets a locked preview with nothing real in it. */
function LiveSection({ perf, at, pro, home, away, color }: { perf?: Performance; at: string | null; pro: boolean | null; home: Team; away: Team; color: { home: string; away: string } }) {
  if (pro === null) return <div className="skeleton mt-4 h-44 !rounded-2xl" />;
  if (!pro) return <div className="relative mt-4"><p className="mb-2 font-extrabold">Live Game Tracker <ProTag /></p><LockedTracker>Live percentages, momentum and every player</LockedTracker></div>;
  const s = perf?.share ?? null, rows = ([["Field goals", "fg"], ["Threes", "three"]] as const).filter(([, k]) => perf?.home && perf.away && perf.home[k] !== null && perf.away[k] !== null);
  return (
    <div className="mt-4 rounded-2xl border border-white/12 bg-night/60 p-3.5 sm:p-4">
      <p className="flex flex-wrap items-center justify-between gap-x-3"><span className="font-extrabold">Live Game Tracker <ProTag /></span>{at && <span className="num text-[13px] text-soft">Updated <Clock iso={at} /></span>}</p>
      <div className="mt-3 mb-1.5 flex items-end justify-between gap-2"><span className={`score text-2xl ${s && s.away < s.home ? "text-soft/75" : ""}`}><Share value={s?.away ?? null} /></span><span className="text-center text-[14px] leading-tight font-semibold">Scoring share<span className="block text-[12px] font-normal text-soft">part of all points, not a win chance</span></span><span className={`score text-2xl ${s && s.home < s.away ? "text-soft/75" : ""}`}><Share value={s?.home ?? null} /></span></div>
      <div aria-hidden className="flex h-2 gap-1"><span className="rounded-full transition-[width] duration-500" style={{ width: `${s?.away ?? 50}%`, background: color.away, opacity: s ? 1 : 0.4 }} /><span className="rounded-full transition-[width] duration-500" style={{ width: `${s?.home ?? 50}%`, background: color.home, opacity: s ? 1 : 0.4 }} /></div>
      {rows.length > 0 && <dl className="num mt-3 grid gap-1 text-[14px]">{rows.map(([k, f]) => { const a = perf!.away![f]!, h = perf!.home![f]!; return <div key={k} className="grid grid-cols-[1fr_auto_1fr] items-center"><dd className={a >= h ? "font-bold" : "text-soft"}><Share value={a} /></dd><dt className="text-dim">{k}</dt><dd className={`text-right ${h >= a ? "font-bold" : "text-soft"}`}><Share value={h} /></dd></div>; })}</dl>}
      <p className="mt-3 flex items-center justify-between border-t border-white/10 pt-2.5 text-[15px] font-bold"><span>Momentum graph, runs and players</span><span aria-hidden className="text-xl leading-none text-soft">›</span></p>
    </div>
  );
}
