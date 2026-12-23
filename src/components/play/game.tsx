"use client";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import type { Badge } from "@/lib/play/progress";
import { etDay, INFO, isCustom, parseRound, SETS } from "@/lib/play/rounds";
import { MODES, type Mode } from "@/lib/play/types";
import type { Team } from "@/lib/types";
import { useAuth } from "../auth/host";
import { useMe } from "../me";
import { BadgeArt, Confetti, GameArt } from "./art";
import { CareerBoard, DuelBoard, FiveBoard, GridBoard, holds, MysteryBoard, TriviaBoard } from "./boards";
import { ProLock } from "./lock";
import { freshRound, ShareRow } from "./share";
import { call, useResults, useRound } from "./store";

const long = (d: string) => new Intl.DateTimeFormat("en-US", { month: "long", day: "numeric", timeZone: "UTC" }).format(new Date(d));

export function Game({ mode, teams }: { mode: Mode; teams: Team[] }) {
  const q = useSearchParams(), router = useRouter();
  const [today, setToday] = useState<string | null>(null);
  useEffect(() => { setToday(etDay()); }, []);
  const asked = q.get("r"), given = asked && parseRound(asked) ? asked : null;
  // Survival has no daily, so it always starts a new round of its own.
  useEffect(() => { if (mode === "survival" && !given) router.replace(`/play/survival?r=${freshRound()}`); }, [mode, given, router]);
  const round = given ?? (mode === "survival" ? null : today);
  if (!today || !round) return <div className="skeleton h-[36rem] !rounded-3xl" role="status" aria-label="Loading" />;
  const beat = Number(q.get("beat")), sent = q.get("d");
  return <Board key={`${mode}${round}`} mode={mode} round={round} today={today} teams={teams} beat={Number.isInteger(beat) && beat > 0 && beat <= 100 && (!sent || sent === round) ? beat : null} late={sent && sent !== today && parseRound(sent)?.day ? sent : null} />;
}

function Board({ mode, round, today, teams, beat, late }: { mode: Mode; round: string; today: string; teams: Team[]; beat: number | null; late: string | null }) {
  const i = INFO[mode], r = parseRound(round)!, by = useMemo(() => Object.fromEntries(teams.map((t) => [t.id, t])), [teams]);
  const { me, ready } = useMe(), { ask } = useAuth();
  const { view: v, problem, note, setNote, busy, saved, fresh, earned, send, retry } = useRound(mode, round);
  const { progress: p, reload } = useResults();
  const [read, setRead] = useState(false);
  useEffect(() => { if (note) { const t = setTimeout(() => setNote(null), 4000); return () => clearTimeout(t); } }, [note, setNote]);
  useEffect(() => { if (fresh) reload(); }, [fresh, reload]);
  // Trivia and Higher or Lower keep the last answer on screen until the player asks for the result.
  const moves = v ? v.marks.length : 0;
  const over = Boolean(v?.done) && (!fresh || !holds(v!) || read);
  const title = r.day ? (r.day === today ? "Today" : long(r.day)) : mode === "survival" ? null : SETS.find((s) => s.key === r.options.set)?.name ?? (isCustom(r.options) ? "Custom quiz" : "Practice round");
  const B = { trivia: TriviaBoard, survival: TriviaBoard, mystery: MysteryBoard, grid: GridBoard, duel: DuelBoard, career: CareerBoard, five: FiveBoard }[mode];
  return (
    <div style={{ ["--g" as string]: i.color }}>
      {over && fresh && v!.score >= (mode === "survival" ? 10 : 70) && <Confetti />}
      <section className="relative -mx-4 -mt-5 overflow-hidden p-4 pb-8 sm:mx-0 sm:mt-0 sm:rounded-3xl sm:p-8" style={{ background: `radial-gradient(50rem 24rem at 100% 0%, color-mix(in oklab, ${i.color} 45%, transparent), transparent 70%), linear-gradient(165deg, ${i.deep}, #0e1026 85%)` }}>
        <header className="mb-6 flex items-center gap-4 sm:gap-6">
          <Link href="/play" aria-label="All games" className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-night/60 text-2xl hover:bg-night">‹</Link>
          <GameArt mode={mode} className="h-14 w-20 shrink-0 max-sm:hidden sm:h-20 sm:w-32" />
          <div className="min-w-0"><h1 className="!text-2xl sm:!text-4xl">{i.name}</h1>{title && <p className="text-white/80">{title}</p>}</div>
        </header>
        {late && !v?.done && <p className="mb-5 rounded-xl bg-night/60 px-4 py-3">That challenge was for {long(late)}. Here is today&rsquo;s instead.</p>}
        {beat !== null && <p className="num mb-5 w-fit rounded-xl bg-[var(--g)] px-4 py-2.5 text-lg font-extrabold text-[#0a0d20]">Your friend scored {beat}. {v?.done ? (v.score > beat ? "You beat it." : v.score === beat ? "Dead level." : "Not this time.") : "Beat it."}</p>}
        {problem?.status === 402 ? <ProLock title={mode === "survival" ? "Survival mode" : r.day ? "Past challenges" : isCustom(r.options) ? "Custom and history quizzes" : "Unlimited practice"} preview={mode === "survival" ? "chart" : "list"}>{problem.message}</ProLock> : problem ? (
          <div className="rounded-2xl bg-night/65 p-6"><p className="text-xl font-bold">{problem.message}</p><div className="mt-4 flex flex-wrap gap-3">{problem.status === 401 && <button type="button" onClick={() => ask("signin", "Practice and friend rounds need a free account.")} className="rounded-full bg-[var(--g)] px-6 py-3 font-extrabold text-[#0a0d20]">Sign in</button>}{(problem.status === 0 || problem.status >= 500 || problem.status === 409) && <button type="button" onClick={() => void retry()} className="rounded-full bg-[var(--g)] px-6 py-3 font-extrabold text-[#0a0d20]">Try again</button>}<Link href="/play" className="rounded-full bg-white/15 px-6 py-3 font-bold">All games</Link></div></div>
        ) : !v ? <div className="space-y-3" role="status" aria-label="Loading"><div className="skeleton h-10 w-2/3" /><div className="skeleton h-40" /><div className="skeleton h-24" /></div> : (
          <>
            {!over && moves === 0 && <p className="mb-6 max-w-2xl text-lg text-white/85">{i.how}</p>}
            {(mode === "trivia" || mode === "career") && !over && <div className="mb-6 flex gap-1.5" aria-hidden>{Array.from({ length: mode === "trivia" ? 10 : 5 }, (_, k) => { const m = v.marks[k]; return <span key={k} className={`h-2.5 flex-1 rounded-full ${m === "hit" ? "bg-good" : m === "part" ? "bg-warn" : m === "miss" ? "bg-bad" : k === v.marks.length ? "bg-white/45" : "bg-white/15"}`} />; })}</div>}
            {over && <Result {...{ mode, round, v, saved, fresh, today }} streak={p?.streak ?? 0} who={me.user?.name} accounts={me.accounts} onNote={setNote} played={p?.playedToday ?? []} badges={ready && (!me.user || me.user.prefs.badges) ? (p?.badges ?? []).filter((b) => earned.includes(b.key)) : []} />}
            {!(over && holds(v)) && <B v={v} send={send} busy={busy} teams={by} onDone={() => setRead(true)} />}
            {over && v.trivia && <Review v={v} />}
            {over && v.duel && <ul className="num mt-6 space-y-1.5">{v.duel.past.map((x, k) => { const f = (n: number) => n.toLocaleString("en-US", { minimumFractionDigits: x.dec, maximumFractionDigits: x.dec }); return <li key={k} className="grid grid-cols-[1.500rem_1fr] gap-2 rounded-xl bg-night/55 px-4 py-2.5"><span className={x.right ? "font-bold text-good" : "font-bold text-bad"}>{x.right ? "✓" : "✕"}</span><span><b>{x.a.name}</b> {f(x.a.value)}, <b>{x.b.name}</b> {f(x.b.value!)} <span className="text-white/65">{x.label}</span></span></li>; })}</ul>}
          </>
        )}
      </section>
      {note && <p role="status" className="pop fixed inset-x-4 bottom-24 z-40 mx-auto w-fit max-w-md rounded-2xl bg-white px-5 py-3 text-center font-bold text-[#0a0d20] shadow-2xl lg:bottom-8">{note}</p>}
    </div>
  );
}

function Review({ v }: { v: NonNullable<ReturnType<typeof useRound>["view"]> }) {
  return <ol className="mt-6 space-y-2">{v.trivia!.past.map((p, k) => <li key={k} className="grid grid-cols-[1.500rem_1fr] gap-2 rounded-xl bg-night/55 px-4 py-3"><span className={`font-bold ${p.picked === p.answer ? "text-good" : "text-bad"}`}>{p.picked === p.answer ? "✓" : "✕"}</span><span><span className="block text-white/85">{p.q}</span><b>{p.options[p.answer]}</b>{p.picked !== p.answer && <span className="text-white/65"> (you said {p.options[p.picked]})</span>}</span></li>)}</ol>;
}

function Result({ mode, round, v, saved, fresh, today, streak, who, accounts, onNote, played, badges }: { mode: Mode; round: string; v: NonNullable<ReturnType<typeof useRound>["view"]>; saved: boolean; fresh: boolean; today: string; streak: number; who?: string; accounts: boolean; onNote: (s: string) => void; played: Mode[]; badges: Badge[] }) {
  const daily = round === today, next = MODES.find((m) => m !== mode && !played.includes(m));
  const [board, setBoard] = useState<{ name: string; score: number; me: boolean }[]>([]);
  useEffect(() => { if (saved && !parseRound(round)?.day) call<typeof board>(`/api/play/round?mode=${mode}&round=${round}`).then(setBoard).catch(() => {}); }, [saved, mode, round]);
  const { ask } = useAuth();
  const points = daily ? 20 + v.score : 0;
  return (
    <div className="mb-8" aria-live="polite">
      <div className={`flex flex-wrap items-end gap-x-8 gap-y-4 ${fresh ? "pop" : ""}`}>
        <p className="score text-8xl sm:text-9xl">{v.score}</p>
        <div className="pb-2"><p className="text-2xl font-extrabold">{v.mystery?.answer && !v.marks.includes("hit") ? `It was ${v.mystery.answer.name}` : v.summary}</p><p className="num text-white/80">{mode === "survival" ? "right answers before a miss" : "points out of 100"}{daily && `, +${points} XP`}{daily && streak > 1 && `, ${streak}-day streak`}</p></div>
        <p className={`ml-auto grid gap-1.5 pb-2 ${mode === "grid" ? "grid-cols-3" : "auto-cols-max grid-flow-col"}`} aria-hidden>{v.marks.slice(0, 20).map((m, k) => <span key={k} className={`h-6 rounded-md ${v.marks.length > 10 ? "w-2.5" : "w-6"} ${m === "hit" ? "bg-good" : m === "part" ? "bg-warn" : "bg-bad"}`} />)}</p>
      </div>
      {badges.length > 0 && <ul className="mt-6 flex flex-wrap gap-3">{badges.map((b) => <li key={b.key} className="pop flex items-center gap-3 rounded-2xl bg-night/65 py-2.5 pr-5 pl-3"><BadgeArt id={b.key} earned size={50} /><span><span className="block text-[14px] text-white/75">New badge</span><b className="text-lg leading-tight">{b.name}</b></span></li>)}</ul>}
      <div className="mt-6"><ShareRow mode={mode} round={round} view={v} streak={daily ? streak : 0} who={who} onNote={onNote} /></div>
      {board.length > 1 && <ol className="num mt-5 max-w-md space-y-1.5">{board.map((b, k) => <li key={b.name} className={`flex justify-between rounded-xl px-4 py-2 ${b.me ? "bg-[var(--g)] font-extrabold text-[#0a0d20]" : "bg-night/60"}`}><span>{k + 1}. {b.name}</span><span className="font-bold">{b.score}</span></li>)}</ol>}
      <div className="mt-6 flex flex-wrap gap-x-6 gap-y-2 text-lg font-bold">
        {daily && next && <Link href={`/play/${next}`} className="link">Next up: {INFO[next].name}</Link>}
        {mode === "survival" ? <a href="/play/survival" className="link">Play again</a> : <Link href={`/play/${mode}?r=${freshRound()}`} className="link">Play another round</Link>}
        {daily && accounts && <Link href="/play/leaderboard" className="link">Leaderboard</Link>}
      </div>
      {daily && !saved && accounts && <p className="mt-4 text-white/75">This result is saved on this device. <button type="button" className="link tap font-bold" onClick={() => ask("signup", "Your streak, badges and results from this device come with you. Leaderboards start with the next game you play.")}>Create a free account</button> to keep your progress and join the leaderboards.</p>}
    </div>
  );
}
