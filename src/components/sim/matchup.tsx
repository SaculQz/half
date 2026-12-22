"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import { FULL_SEASON_DOUBT, playGame, project, seriesOdds, simulateMatchup, teamSide, type Venue } from "@/lib/sim/matchup";
import { seriesLengths, type SimModel } from "@/lib/sim/season";
import type { TeamYear } from "@/lib/sim/types";
import type { Team } from "@/lib/types";
import { matchColors } from "@/lib/color";
import { pct, seasonLabel, signed } from "@/lib/format";
import { TeamLogo } from "../team-logo";
import { Panel, Section, Segmented } from "../ui";
import { useMe } from "../me";
import { Court, Go, lookOf, Quiet, TeamPicker } from "./parts";

export function MatchupSim({ recent, now, teams, model }: { recent: TeamYear[]; now: TeamYear[]; teams: Team[]; model: SimModel }) {
  const by = useMemo(() => Object.fromEntries(teams.map((t) => [t.id, t])), [teams]);
  const { me, ready } = useMe();
  // Older seasons are fetched, because how far back someone can go depends on the plan.
  const [history, setHistory] = useState(recent);
  const all = useMemo(() => [...now, ...history], [now, history]);
  const touched = useRef(false);
  useEffect(() => {
    if (!ready || me.limits.past_seasons !== null) return;
    let on = true;
    fetch("/api/history/teams").then((r) => (r.ok ? r.json() : Promise.reject())).then((d: TeamYear[]) => { if (!on) return; setHistory(d); if (touched.current) return; const x = d.find((t) => t.y === 2017 && t.id === 9), y = d.find((t) => t.y === 1997 && t.id === 4); if (x && y) { setA(x); setB(y); } }).catch(() => { /* the last few seasons still work */ });
    return () => { on = false; };
  }, [ready, me.limits.past_seasons]);
  const [a, setA] = useState<TeamYear>(() => now[0]);
  const [b, setB] = useState<TeamYear>(() => recent.find((t) => t.fin === "champion") ?? now[1]);
  const [venue, setVenue] = useState<Venue>("neutral");
  const [era, setEra] = useState<"now" | "a" | "b">("now");
  const la = lookOf(a, by[a.id]), lb = lookOf(b, by[b.id]);
  const col = matchColors(lb, la);
  const calc = useMemo(() => {
    const e = era === "a" ? a : era === "b" ? b : now[0];
    const env = { o: e.lo, pace: e.lp };
    const A = teamSide(a, FULL_SEASON_DOUBT, model.drift), B = teamSide(b, FULL_SEASON_DOUBT, model.drift);
    const p = project(A, B, env, venue, model);
    const neutral = project(A, B, env, "neutral", model);
    return { p, res: simulateMatchup(p, model, 20_000, 11), series: seriesOdds(p, neutral.margin, model), lengths: seriesLengths(neutral.margin, model) };
  }, [a, b, venue, era, now, model]);
  const { res, p, series } = calc;
  const same = a.y === b.y && a.id === b.id;
  const nm = (t: TeamYear) => `${String(t.y - 1).slice(2)}–${String(t.y).slice(2)} ${t.name.split(" ").slice(-1)[0] === "Blazers" ? "Trail Blazers" : t.name.split(" ").slice(-1)[0]}`;

  // Playback of one game.
  const [game, setGame] = useState<ReturnType<typeof playGame> | null>(null);
  const [min, setMin] = useState(0);
  const timer = useRef<ReturnType<typeof setInterval> | null>(null);
  const halt = () => { if (timer.current) clearInterval(timer.current); timer.current = null; };
  useEffect(() => { halt(); setGame(null); setMin(0); }, [a, b, venue, era]);
  useEffect(() => halt, []);
  const start = () => {
    halt();
    setGame(playGame(p, model, Math.floor(Math.random() * 1e9)));
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) { setMin(48); return; }
    setMin(0);
    let m = 0;
    timer.current = setInterval(() => { m++; setMin(m); if (m >= 48) halt(); }, 110);
  };
  const done = game && min >= 48;
  const lead = game ? game.a.map((x, i) => x - game.b[i]) : [];
  const span = Math.max(12, ...lead.map(Math.abs));
  const clock = min >= 48 ? (game?.ot ? `Final, ${game.ot > 1 ? game.ot : ""}OT` : "Final") : `Q${Math.floor(min / 12) + 1}  ${12 - (min % 12)}:00`;
  const peak = Math.max(...res.hist.map((h) => h.n));
  const fav = res.winA >= 0.5 ? { t: a, l: la, w: res.winA, lo: res.lo, hi: res.hi } : { t: b, l: lb, w: 1 - res.winA, lo: 1 - res.hi, hi: 1 - res.lo };
  const L = (k: string, side: "a" | "b") => calc.lengths[side === "a" ? `4-${k}` : `${k}-4`] ?? 0;

  return (
    <div className="space-y-12">
      <div className="space-y-4">
        <div className="grid items-center gap-3 md:grid-cols-[1fr_auto_1fr]"><TeamPicker label="First team" all={all} teams={by} value={a} onChange={setA} /><button type="button" onClick={() => { setA(b); setB(a); setVenue(venue === "home" ? "away" : venue === "away" ? "home" : "neutral"); }} className="score mx-auto rounded-full bg-raised px-4 py-2 text-xl hover:bg-line" aria-label="Swap the teams">vs</button><TeamPicker label="Second team" all={all} teams={by} value={b} onChange={setB} /></div>
        <div className="flex flex-wrap gap-3"><Segmented label="Where" value={venue} onChange={setVenue} options={[{ value: "home", label: "First team home" }, { value: "neutral", label: "Neutral" }, { value: "away", label: "Second team home" }]} /><Segmented label="Style of play" value={era} onChange={setEra} options={[{ value: "now", label: "Today's pace" }, { value: "a", label: `${seasonLabel(a.y)} pace` }, ...(b.y !== a.y ? [{ value: "b" as const, label: `${seasonLabel(b.y)} pace` }] : [])]} /></div>
      </div>
      {same ? <Panel className="p-6 text-lg">Pick two different teams to see a matchup.</Panel> : <>
        <section aria-label="Result" className="overflow-hidden rounded-3xl border border-white/12" style={{ background: `linear-gradient(100deg, ${col.awayDeep}, #0e1230 48%, #0e1230 52%, ${col.homeDeep})` }}>
          <div className="p-5 sm:p-8">
            <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-3 sm:gap-8">
              {([[a, la, res.avgA, res.rangeA], [b, lb, res.avgB, res.rangeB]] as const).map(([t, l, avg, range], i) => <div key={i} className={`flex flex-col items-center gap-2 text-center ${i ? "order-3" : ""}`}><TeamLogo team={l} size={110} className="max-sm:!h-16 max-sm:!w-16" /><p className="font-extrabold sm:text-xl">{nm(t)}</p><p className="score text-5xl sm:text-7xl">{Math.round(avg)}</p><p className="num text-[14px] text-white/75">usually {range[0]}–{range[1]}</p></div>)}
              <p className="order-2 text-center text-[15px] text-white/75">Projected<br />score</p>
            </div>
            <div className="mt-7"><div className="num flex justify-between text-3xl sm:text-4xl"><span className="score">{pct(res.winA)}</span><span className="score">{pct(1 - Math.round(res.winA * 100) / 100)}</span></div><div className="mt-2 flex h-5 gap-1 overflow-hidden rounded-lg"><div style={{ flex: `0 0 ${res.winA * 100}%`, background: col.away }} /><div className="flex-1" style={{ background: col.home }} /></div>
              <p className="num mt-4 text-[16px] text-soft"><b className="text-ink">{nm(fav.t)}</b> win {pct(fav.w)} of {res.sims.toLocaleString("en-US")} simulated games. Allowing for doubt in the ratings, the true figure is probably between {pct(fav.lo)} and {pct(fav.hi)}.</p></div>
          </div>
        </section>

        <Section title="Watch one game" note="One draw from the simulation, minute by minute. The scoring order is made up; the final score follows the model." action={<span className="flex gap-2"><Go onClick={start}>{game ? "Play another" : "Tip off"}</Go>{game && !done && <Quiet onClick={() => { halt(); setMin(48); }}>Skip to the end</Quiet>}</span>}>
          <Court a={col.away} b={col.home}>
            <div className="absolute inset-0 grid grid-cols-[1fr_auto_1fr] items-center px-3 sm:px-10">
              <div className="flex flex-col items-center gap-1 sm:gap-3"><TeamLogo team={la} size={120} className="max-sm:!h-14 max-sm:!w-14" /><span className="score num text-5xl sm:text-8xl">{game ? game.a[min] : 0}</span></div>
              <span className="num self-start rounded-b-xl bg-night/85 px-3 py-1.5 text-[15px] font-bold whitespace-pre sm:px-5 sm:text-xl" aria-live={done ? "polite" : "off"}>{game ? clock : "Tip-off"}</span>
              <div className="flex flex-col items-center gap-1 sm:gap-3"><TeamLogo team={lb} size={120} className="max-sm:!h-14 max-sm:!w-14" /><span className="score num text-5xl sm:text-8xl">{game ? game.b[min] : 0}</span></div>
            </div>
          </Court>
          {game && <Panel className="mt-3 p-3 sm:p-4"><svg viewBox="0 0 480 110" className="w-full" role="img" aria-label="Lead during the game"><path d="M0 55H480" stroke="#5a63a5" /><path d="M120 0v110M240 0v110M360 0v110" stroke="#262c56" />
            {lead.slice(0, min + 1).map((v, i) => i > 0 && <rect key={i} x={(i - 1) * 10 + 1} width="8" rx="2" y={v >= 0 ? 55 - (v / span) * 50 : 55} height={Math.max(1.5, (Math.abs(v) / span) * 50)} fill={v >= 0 ? col.away : col.home} />)}</svg><div className="flex justify-between text-[14px] text-dim"><span>{nm(a)} lead upwards, {nm(b)} downwards</span>{done && <span className="num font-bold text-ink">Biggest lead {Math.max(...lead.map(Math.abs))}</span>}</div></Panel>}
        </Section>

        <div className="grid gap-x-6 gap-y-12 lg:grid-cols-2">
          <Section title="How the margin falls" note={`Each bar covers four points. ${pct(res.close)} of games are decided by five or fewer.`}>
            <Panel className="p-4 sm:p-6"><div className="flex h-52 items-end gap-[3px]" role="img" aria-label="Distribution of winning margins">{[...res.hist].reverse().map((h) => <span key={h.from} title={`${h.from >= 0 ? nm(a) : nm(b)} by ${h.from >= 0 ? `${h.from}–${h.from + 3}` : `${-h.from - 3}–${-h.from}`}: ${pct(h.n, 1)}`} className="grow flex-1 rounded-t" style={{ height: `${(h.n / peak) * 100}%`, background: h.from >= 0 ? col.away : col.home }} />)}</div>
              <div className="num mt-2 flex justify-between text-[14px] text-dim"><span>{nm(a)} by 40+</span><span>Even</span><span>{nm(b)} by 40+</span></div></Panel>
          </Section>
          <Section title="Best of seven" note={`${nm(a)} hold home court. Range allows for doubt in the ratings.`}>
            <Panel className="p-5 sm:p-6"><p className="num text-lg"><span className="score text-5xl">{pct(series.p)}</span> <span className="text-soft">for {nm(a)}, probably {pct(series.lo)} to {pct(series.hi)}</span></p>
              <div className="num mt-5 space-y-2">{["0", "1", "2", "3"].map((k) => <div key={k} className="grid grid-cols-[1fr_4.500rem_1fr] items-center gap-2 text-[15px]"><div className="flex items-center justify-end gap-2"><span>{pct(L(k, "a"))}</span><span className="h-4 rounded-l" style={{ width: `${L(k, "a") * 170}%`, maxWidth: "75%", background: col.away }} /></div><span className="text-center font-bold">in {4 + Number(k)}</span><div className="flex items-center gap-2"><span className="h-4 rounded-r" style={{ width: `${L(k, "b") * 170}%`, maxWidth: "75%", background: col.home }} /><span>{pct(L(k, "b"))}</span></div></div>)}</div></Panel>
          </Section>
        </div>
        <Section title="Where the edge comes from" note="Points per 100 possessions better than an average team in the same season.">
          <div className="num grid gap-3 sm:grid-cols-3">{([["Offense", a.o, b.o], ["Defense", a.d, b.d], ["Overall", a.o + a.d, b.o + b.d]] as const).map(([k, x, y]) => <Panel key={k} className="p-5"><p className="text-[15px] text-soft">{k}</p><div className="mt-2 flex items-center justify-between"><span className="flex items-center gap-2"><TeamLogo team={la} size={30} /><span className={`score text-3xl ${x < y ? "opacity-55" : ""}`}>{signed(x)}</span></span><span className="flex items-center gap-2"><span className={`score text-3xl ${y < x ? "opacity-55" : ""}`}>{signed(y)}</span><TeamLogo team={lb} size={30} /></span></div></Panel>)}</div>
          <p className="mt-4 max-w-3xl text-[15px] text-dim">Teams are judged by how far they stood above their own league, then dropped into the same style of play. The model cannot say whether players in general were better in one era than another, and rule changes are not modeled.{(a.fin === null || b.fin === null) && " This season's ratings are pulled towards average because they rest on only part of a season."}</p>
        </Section></>}
    </div>
  );
}
