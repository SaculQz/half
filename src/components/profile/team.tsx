"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { deepColor } from "@/lib/color";
import { day, etDate, ordinal, seasonLabel } from "@/lib/format";
import { newSeed, roundId } from "@/lib/play/rounds";
import type { Team } from "@/lib/types";
import { useTeams } from "../auth/look";
import { useMe } from "../me";
import { GoldPro } from "../play/lock";
import { call } from "../play/store";
import { TipText } from "../tip";
import { TeamLogo } from "../team-logo";
import { Section, statusColor } from "../ui";

interface Info { record: string; seed: number; conference: string; streak: string; last: { gameId: number; date: string; home: boolean; opp: number; won: boolean; pf: number; pa: number } | null; next: { gameId: number; tip: string; home: boolean; opp: number } | null; hurt: { name: string; status: string }[]; titles: number[]; finals: number; best: { y: number; name: string; w: number; l: number } | null; since: number }
/** The favorite team's corner of a profile: news from the numbers, a quiz, and its history. */
export function TeamCorner({ team: t }: { team: Pick<Team, "id" | "name" | "fullName" | "slug" | "abbr" | "logo" | "color" | "altColor"> }) {
  const [x, setX] = useState<Info | null>(null), [bad, setBad] = useState(false), [quiz, setQuiz] = useState("/play/practice"), teams = useTeams(), { me } = useMe();
  useEffect(() => { let on = true; setX(null); setBad(false); call<Info>(`/api/team/${t.id}`).then((r) => on && setX(r)).catch(() => on && setBad(true)); setQuiz(`/play/trivia?r=${roundId(newSeed(), { team: t.id })}`); return () => { on = false; }; }, [t.id]);
  const opp = (id: number) => teams?.find((o) => o.id === id);
  const box = "rounded-2xl bg-night/60 p-4";
  return (
    <Section title={`Your ${t.name}`} action={<Link href={`/teams/${t.slug}`} className="link font-semibold">Team page</Link>}>
      <div className="relative overflow-hidden rounded-3xl border border-white/12 p-4 sm:p-6" style={{ background: `linear-gradient(130deg, ${deepColor(t)}, var(--color-panel) 85%)` }}>
        <TeamLogo team={t} size={300} ghost className="absolute -right-16 -bottom-20 max-w-none opacity-[.12]" />
        <div className="relative">{bad ? <p>This could not be loaded. Reload to try again.</p> : !x ? <div className="skeleton h-44 !rounded-2xl" role="status" aria-label="Loading" /> : <>
          <p className="num text-lg font-bold">{x.record}, {ordinal(x.seed)} in the {x.conference}</p>
          <div className="num mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div className={box}><h3 className="text-[15px] text-white/75">Last game</h3>{x.last ? <><p className="mt-1 text-lg font-extrabold"><span className={x.last.won ? "text-good" : "text-bad"}>{x.last.won ? "Won" : "Lost"}</span> {x.last.pf}-{x.last.pa}</p><p className="text-[15px] text-white/85">{x.last.home ? "vs" : "at"} {opp(x.last.opp)?.name ?? ""}, {day(x.last.date)}</p></> : <p className="mt-1">No games yet</p>}</div>
            <div className={box}><h3 className="text-[15px] text-white/75">Next game</h3>{x.next ? <><p className="mt-1 text-lg font-extrabold">{x.next.home ? "vs" : "at"} {opp(x.next.opp)?.name ?? ""}</p><p className="text-[15px] text-white/85">{day(x.next.tip)}, <TipText iso={x.next.tip} date={etDate(new Date(x.next.tip))} /></p>{x.next.gameId > 0 && <Link href={`/games/${x.next.gameId}`} className="link inline-block py-1.5 text-[15px]">Matchup</Link>}</> : <p className="mt-1">Nothing scheduled soon</p>}</div>
            <div className={box}><h3 className="text-[15px] text-white/75">Injuries</h3>{x.hurt.length ? <ul className="mt-1 text-[15px]">{x.hurt.map((p) => <li key={p.name}>{p.name} <span className={statusColor(p.status)}>{p.status.toLowerCase()}</span></li>)}</ul> : <p className="mt-1">Nobody listed</p>}</div>
            <div className={box}><h3 className="text-[15px] text-white/75">History since {seasonLabel(x.since)}</h3><p className="mt-1 text-lg font-extrabold">{x.titles.length ? `${x.titles.length} title${x.titles.length === 1 ? "" : "s"}` : x.finals ? "Reached the Finals" : "Still chasing a title"}</p>{x.titles.length > 0 && <p className="text-[15px] text-white/85">{x.titles.join(", ")}</p>}{x.best && <Link href={`/history/${x.best.y}`} className="link inline-block py-1.5 text-[15px]">Best season: {x.best.w}-{x.best.l} in {seasonLabel(x.best.y)}</Link>}</div>
          </div></>}
          <Link href={me.games ? quiz : "/pricing"} className="mt-4 inline-flex min-h-12 items-center gap-2 rounded-full bg-white px-6 font-extrabold text-[#0a0d20] transition-transform active:scale-95">Play a {t.name} quiz <GoldPro /></Link></div>
      </div>
    </Section>
  );
}
