"use client";
import Link from "next/link";
import type { CSSProperties } from "react";
import type { Game, Team } from "@/lib/types";
import { matchColors } from "@/lib/color";
import { confidence, gameDay, longDay, ordinal, split, time } from "@/lib/format";
import { isLive, scoringShare, statusText } from "@/lib/live";
import { LiveBadge, Points, Share, Updated } from "./live-bits";
import { ProbBar } from "./prob-bar";
import { TeamLogo } from "./team-logo";
import { Back, Form, Outcome } from "./ui";
import { useLive, useNow } from "./use-live";

export function MatchHero({ game: g, home, away, now: built }: { game: Game; home: Team; away: Team; now: string }) {
  const c = matchColors(home, away);
  const now = useNow(built), started = Date.parse(g.tip) <= now;
  const feed = useLive(g.date, !g.final && g.date <= gameDay(now)), live = feed.games[g.gameId];
  const state = g.final ? "post" : live?.state ?? "pre";
  const hs = g.final ? g.homeScore : live?.homeScore ?? null;
  const as = g.final ? g.awayScore : live?.awayScore ?? null;
  const p = g.homeProb;
  const odds = p === null ? null : split(p);
  const fav = p === null ? null : p >= 0.5 ? home : away;
  const playing = !g.final && isLive(live), share = playing ? scoringShare(hs, as) : null;
  const vars = { "--a": c.away, "--h": c.home, "--ad": c.awayDeep, "--hd": c.homeDeep } as CSSProperties;

  const side = (t: Team, record: string, form: boolean[] | undefined, end: boolean) => (
    <div className={`relative flex min-w-0 flex-col items-center gap-2 text-center lg:gap-3 ${end ? "lg:items-end lg:text-right" : "lg:items-start lg:text-left"}`}>
      <TeamLogo team={t} size={168} eager className="drop-shadow-[0_10px_24px_rgba(0,0,0,.45)] max-sm:!h-24 max-sm:!w-24 max-sm:max-[359px]:!h-16 max-sm:max-[359px]:!w-16 max-lg:sm:!h-36 max-lg:sm:!w-36" />
      <Link href={`/teams/${t.slug}`} className="text-xl leading-none font-extrabold [font-stretch:114%] hover:underline sm:text-3xl lg:text-4xl"><span className="block text-[15px] font-semibold text-white/75 [font-stretch:100%] sm:text-lg">{t.city}</span>{t.name}</Link>
      <div className="num text-[15px] text-white/80">{record}<span className="hidden sm:inline">, {ordinal(t.record.seed)} in the {t.conference}</span></div>
      <Form games={form ?? t.form.slice(-5)} />
    </div>
  );
  return (
    <div style={vars} className="relative -mx-4 -mt-5 overflow-hidden bg-panel sm:mx-0 sm:mt-0 sm:rounded-3xl">
      <div aria-hidden className="absolute inset-0 bg-[linear-gradient(160deg,var(--ad),color-mix(in_oklab,var(--ad)_55%,#080a19))] [clip-path:polygon(0_0,56%_0,44%_100%,0_100%)]">
        <TeamLogo team={away} size={520} eager ghost className="absolute -top-16 -left-40 max-w-none opacity-15" /></div>
      <div aria-hidden className="absolute inset-0 bg-[linear-gradient(200deg,var(--hd),color-mix(in_oklab,var(--hd)_55%,#080a19))] [clip-path:polygon(calc(56%+4px)_0,100%_0,100%_100%,calc(44%+4px)_100%)]">
        <TeamLogo team={home} size={520} eager ghost className="absolute -top-16 -right-40 max-w-none opacity-15" /></div>
      <div className="relative p-4 sm:p-8">
        <div className="flex items-center justify-between gap-3"><Back href="/">All games</Back>
          <p className="text-right text-[15px] leading-snug text-white/85">{longDay(g.date)}<span className="block text-[14px] text-white/70">{g.venue}{g.tv ? `, ${g.tv}` : ""}</span></p></div>
        <h1 className="sr-only">{away.fullName} at {home.fullName}</h1>
        <div className="mt-6 grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-2 sm:gap-6">
          {side(away, g.awayRecord, g.awayForm, false)}
          <div className="rounded-2xl bg-night/70 px-2.5 py-3 text-center sm:px-6 sm:py-5">
            {hs !== null && as !== null ? (<>
              <div className="score flex items-center justify-center gap-1.5 text-2xl min-[400px]:text-3xl sm:gap-3 sm:text-6xl"><span className={as >= hs ? "" : "text-white/55"}><Points value={as} /></span><span className="text-xl text-white/50 sm:text-3xl">–</span><span className={hs >= as ? "" : "text-white/55"}><Points value={hs} /></span></div>
              <div className="num mt-2 flex flex-col items-center justify-center gap-x-2 gap-y-1 text-[15px] sm:flex-row font-semibold">{playing && <LiveBadge fresh={!feed.failed} />}<span className="whitespace-nowrap">{(live && statusText(live)) ?? "Final"}</span></div>
            </>) : <><div className="score text-2xl sm:text-4xl">{(live && statusText(live)) ?? (started ? (live ? "Starting soon" : "Started") : time(g.tip).replace(" ET", ""))}</div>{!started && state === "pre" && <div className="mt-1 text-[14px] text-white/70">Eastern time</div>}</>}
          </div>
          {side(home, g.homeRecord, g.homeForm, true)}
        </div>
        {(state !== "pre" || feed.failed) && (feed.asOf || feed.failed) && <p className="mt-4 text-center text-[13px] text-white/75"><Updated live={feed} /></p>}
        {playing ? (
          <div className="mt-5 rounded-2xl bg-night/70 p-4 sm:p-6">
            <div className="mb-3 flex items-end justify-between gap-3">
              <span className={`score text-[1.5rem] min-[360px]:text-[1.75rem] min-[400px]:text-[2rem] sm:text-7xl ${!share || share.away >= share.home ? "" : "text-white/55"}`}><Share value={share?.away ?? null} /></span>
              <span className="text-center leading-tight whitespace-nowrap sm:pb-2"><span className="block text-[15px] font-bold min-[400px]:text-lg sm:text-2xl">Scoring share</span><span className="text-[14px] text-white/75 sm:text-[15px]">{share ? "of all points" : "from the first basket"}</span></span>
              <span className={`score text-[1.5rem] min-[360px]:text-[1.75rem] min-[400px]:text-[2rem] sm:text-7xl ${!share || share.home >= share.away ? "" : "text-white/55"}`}><Share value={share?.home ?? null} /></span>
            </div>
            <ProbBar homeProb={share ? share.home / 100 : 0.5} homeColor={c.home} awayColor={c.away} height={20} />
            <p className="mt-3 text-center text-[14px] text-white/80">{fav ? <>Pre-game pick: <b className="text-white">{fav.name}, {fav === home ? odds!.home : odds!.away} to win</b>. Scoring share is not a win chance.</> : "Scoring share describes the score. It is not a win chance."}</p>
          </div>
        ) : p !== null ? (
          <div className="mt-7 rounded-2xl bg-night/70 p-4 sm:p-6">
            <div className="mb-3 flex items-end justify-between gap-3">
              <span className={`score text-4xl min-[360px]:text-5xl sm:text-8xl ${fav === away ? "" : "text-white/55"}`}>{odds!.away}</span>
              <span className="pb-1 text-center leading-tight sm:pb-3"><span className="block text-lg font-bold sm:text-2xl">{confidence(p) === "Toss-up" ? "Toss-up" : `${fav!.name} to win`}</span>
                <span className="text-[15px] text-white/75">{state === "post" && hs !== null && as !== null ? <Outcome correct={p > 0.5 === hs > as}>{p > 0.5 === hs > as ? "The pick was right" : "The pick was wrong"}</Outcome> : confidence(p) === "Toss-up" ? `Leaning ${fav!.name}` : state === "in" ? "Pre-game pick" : confidence(p)}</span></span>
              <span className={`score text-4xl min-[360px]:text-5xl sm:text-8xl ${fav === home ? "" : "text-white/55"}`}>{odds!.home}</span>
            </div>
            <ProbBar homeProb={p} homeColor={c.home} awayColor={c.away} height={20} />
            {g.probKind === "simulated" && <p className="mt-3 text-center text-[14px] text-white/75">This is a backtest worked out afterwards from pre-game information. It was not recorded live.</p>}
          </div>
        ) : <p className="mt-7 rounded-2xl bg-night/70 p-4 text-center text-white/85">This game started before a forecast was recorded, so there is no pick. Everything below is the pre-game picture.</p>}
      </div>
    </div>
  );
}
