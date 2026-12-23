"use client";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import type { Dashboard } from "@/lib/dashboard";
import type { Team } from "@/lib/types";
import { deepColor, teamColor } from "@/lib/color";
import { day, ordinal, pct, signed, time } from "@/lib/format";
import { useFavorites } from "../favorites";
import { Jersey } from "../gems/art";
import { ProTag, useMe } from "../me";
import { call } from "../play/store";
import { TeamLogo } from "../team-logo";
import { plain } from "../trade/picker";
import { Section, statusColor } from "../ui";
import { AccountForm } from "./sign-in";

const MORE = [["/trade", "Trade Lab", "Build a trade and grade each side"], ["/teams", "Team stats", "Every number for all 30 teams"], ["/tracker", "Pick history", "Every forecast, right or wrong"], ["/model", "How forecasts work", "What the model looks at, and how it tests"]] as const;
const SAY: Record<string, string> = { google: "Google sign-in is not available right now. Use your email instead.", link: "That sign-in link did not work. It may have expired, or been opened in a different browser. Try again." };
export function Overview({ teams, players }: { teams: Team[]; players: { id: number; name: string; team: number }[] }) {
  const { me, ready } = useMe(), { fav, toggle, error } = useFavorites();
  const by = useMemo(() => Object.fromEntries(teams.map((t) => [t.id, t])) as Record<number, Team>, [teams]);
  const [data, setData] = useState<Dashboard | null>(null), [bad, setBad] = useState<string | null>(null), [q, setQ] = useState(""), [pick, setPick] = useState(false), [problem, setProblem] = useState<string | null>(null), [reset, setReset] = useState(false);
  const key = fav ? `${fav.teams.join(",")}|${fav.players.join(",")}` : null;
  useEffect(() => { const p = new URLSearchParams(location.search); setProblem(SAY[p.get("problem") ?? ""] ?? null); setReset(p.get("reset") === "1"); }, []);
  useEffect(() => {
    if (!fav || (!fav.teams.length && !fav.players.length)) { setData(null); return; }
    let on = true;
    const t = setTimeout(() => call<Dashboard>(`/api/dashboard?teams=${fav.teams.join(",")}&players=${fav.players.join(",")}`).then((d) => { if (on) { setData(d); setBad(null); } }).catch((e) => on && setBad((e as Error).message)), 250);
    return () => { on = false; clearTimeout(t); };
  }, [key, me.pro, me.user?.name]); // eslint-disable-line react-hooks/exhaustive-deps -- `key` stands for the favorites
  const found = q.trim().length > 1 ? players.filter((p) => plain(p.name).includes(plain(q.trim())) && !fav?.players.includes(p.id)).slice(0, 6) : [];
  if (!ready || !fav) return <div className="space-y-4" role="status" aria-label="Loading"><div className="skeleton h-40 !rounded-3xl" /><div className="skeleton h-64 !rounded-3xl" /></div>;
  const empty = !fav.teams.length, open = pick || empty;
  return (
    <div className="space-y-12">
      {problem && <p role="alert" className="rounded-2xl border border-warn/60 bg-panel p-4 font-semibold text-warn">{problem}</p>}
      {reset && me.user && <p className="rounded-2xl border border-blue/60 bg-panel p-4 text-lg">You are signed in. <Link href="/account/settings" className="link font-bold">Set your new password</Link></p>}
      {me.accounts && !me.user && <Section title="Make it yours" note="A free account keeps your teams, trades and game scores on every device."><AccountForm /></Section>}
      <Section title="Your teams" note={me.user ? undefined : "Kept on this device."} action={(!empty || pick) && <button type="button" onClick={() => setPick(!pick)} aria-expanded={open} className="rounded-full bg-raised px-5 py-2.5 font-bold hover:bg-line">{pick ? "Done" : "Change teams"}</button>}>
        {error && <p role="alert" className="mb-3 font-semibold text-warn">{error}</p>}
        {open && <div className="mb-5 rounded-3xl border border-line bg-panel p-4"><p className="mb-3 font-bold">Tap the teams you follow</p><div className="grid grid-cols-6 gap-2 sm:grid-cols-10 lg:grid-cols-[repeat(15,minmax(0,1fr))]">{[...teams].sort((a, b) => a.name.localeCompare(b.name)).map((t) => { const on = fav.teams.includes(t.id); return <button key={t.id} type="button" aria-pressed={on} aria-label={t.fullName} title={t.fullName} onClick={() => { setPick(true); void toggle("team", t.id); }} className={`grid place-items-center rounded-2xl py-2 ${on ? "bg-white/20 ring-2 ring-white" : "bg-night/60 opacity-75 hover:opacity-100"}`}><TeamLogo team={t} size={38} className="max-sm:!h-8 max-sm:!w-8" /></button>; })}</div></div>}
        {bad && <p className="text-warn">{bad}</p>}
        {!empty && !data && !bad && <div className="skeleton h-52 !rounded-3xl" />}
        <div className="grid gap-4 md:grid-cols-2">{data?.teams.map((x) => { const t = by[x.id], n = x.next, m = x.more; return (
          <article key={x.id} className="relative overflow-hidden rounded-3xl border border-white/12 p-5" style={{ background: `linear-gradient(140deg, ${deepColor(t)}, var(--color-panel) 80%)` }}>
            <TeamLogo team={t} size={220} ghost className="absolute -right-12 -bottom-14 max-w-none opacity-[.13]" />
            <div className="relative"><div className="flex items-center gap-4"><TeamLogo team={t} size={64} /><div className="num"><h3 className="text-2xl font-extrabold"><Link href={`/teams/${t.slug}`} className="hover:underline">{t.name}</Link></h3><p className="text-white/85">{t.record.w}-{t.record.l}, streak {t.record.streak}</p></div></div>
              {n ? <div className="num mt-4 flex items-center justify-between gap-3 rounded-2xl bg-night/60 p-4"><div><p className="text-[14px] text-white/75">{day(n.tip)}, {time(n.tip)}</p><p className="mt-0.5 flex items-center gap-2 font-bold">{n.home ? "Home to" : "At"} <TeamLogo team={by[n.opp]} size={24} /> {by[n.opp].name}</p>{n.gameId > 0 && <Link href={`/games/${n.gameId}`} className="link text-[15px]">Full matchup</Link>}</div>{n.prob !== null && <p className="text-right"><span className="score text-4xl">{pct(n.prob)}</span><span className="block text-[14px] text-white/75">to win</span></p>}</div> : <p className="mt-4 text-white/80">No game scheduled soon.</p>}
              {m && <><dl className="num mt-4 grid grid-cols-4 gap-2 text-center">{([["Net rating", signed(m.net)], ["Last 10", signed(m.last10)], ["Offense", m.offense ? ordinal(m.offense) : "–"], ["Defense", m.defense ? ordinal(m.defense) : "–"]] as const).map(([k, v]) => <div key={k} className="flex flex-col-reverse"><dt className="text-[13px] text-white/75">{k}</dt><dd className="score text-2xl">{v}</dd></div>)}</dl>
                {m.out.length > 0 && <p className="mt-3 text-[15px]">{m.out.map((p, i) => <span key={p.name}>{i > 0 && ", "}{p.name} <span className={statusColor(p.status)}>{p.status.toLowerCase()}</span></span>)}</p>}</>}</div></article>); })}</div>
        {data && !data.pro && !empty && <p className="mt-4 text-soft">Win chances, team ranks and injuries for your teams are part of <Link href="/pricing" className="link">Pro</Link>.</p>}
      </Section>

      <Section title="Your players" action={<div className="relative w-full sm:w-72"><input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Follow a player" aria-label="Follow a player" className="w-full rounded-full border border-line bg-panel px-5 py-2.5 text-[16px]" />{found.length > 0 && <ul className="absolute inset-x-0 top-full z-20 mt-2 overflow-hidden rounded-2xl border border-rule bg-raised">{found.map((p) => <li key={p.id}><button type="button" onClick={() => { void toggle("player", p.id); setQ(""); }} className="flex w-full items-center gap-3 px-4 py-2.5 text-left font-bold hover:bg-line"><TeamLogo team={by[p.team]} size={26} />{p.name}</button></li>)}</ul>}</div>}>
        {!fav.players.length ? <p className="rounded-2xl border border-line bg-panel p-5 text-soft">Search for a player above, or press Follow on any player page in <Link href="/gems" className="link">Hidden Gems</Link>.</p>
          : <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{data?.players.map((p) => { const t = by[p.team], m = p.more, top = Math.max(20, ...(m?.last.map((g) => g.pts) ?? [])); return (
            <article key={p.id} className="overflow-hidden rounded-3xl border border-line bg-panel"><div className="flex items-center gap-3 p-4" style={{ background: `linear-gradient(115deg, ${deepColor(t)}, var(--color-panel) 85%)` }}><Jersey team={t} number={p.jersey} name={p.name} size={64} className="shrink-0" /><div className="num min-w-0 flex-1"><h3 className="text-xl leading-tight font-extrabold"><Link href={`/gems/${p.id}`} className="hover:underline">{p.name}</Link></h3><p className="text-[15px] text-white/85">{p.ppg.toFixed(1)} pts, {p.rpg.toFixed(1)} reb, {p.apg.toFixed(1)} ast</p></div><button type="button" aria-label={`Unfollow ${p.name}`} onClick={() => void toggle("player", p.id)} className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-night/50 hover:bg-night">✕</button></div>
              {m && <div className="num p-4"><div className="flex h-24 items-end gap-2">{m.last.map((g) => <div key={g.d} className="flex flex-1 flex-col items-center justify-end" title={`${day(g.d)}: ${g.pts} points, ${g.reb} rebounds, ${g.ast} assists`}><span className="text-[14px] font-bold">{g.pts}</span><span className="w-full rounded-t-md" style={{ height: `${Math.max(3, (g.pts / top) * 58)}px`, background: g.w ? teamColor(t) : "var(--color-rule)" }} /><span className="mt-1 text-[12px] text-dim">{g.o ? by[g.o]?.abbr : ""}</span></div>)}</div><p className="mt-2 text-[15px] text-soft">Points in his last five. {Math.abs(m.recent - m.earlier) < 0.5 ? "Scoring at his usual level lately." : `Averaging ${m.recent.toFixed(1)} over his last ten, ${m.recent > m.earlier ? "up" : "down"} from ${m.earlier.toFixed(1)}.`}</p></div>}</article>); })}</div>}
        {data && !data.pro && fav.players.length > 0 && <p className="mt-4 text-soft">Recent games and form for your players are part of <Link href="/pricing" className="link">Pro</Link>.</p>}
      </Section>
      <Section title="More to explore"><ul className="grid gap-3 sm:grid-cols-2">{MORE.map(([href, name, line]) => <li key={href}><Link href={href} className="flex items-center justify-between gap-4 rounded-2xl border border-line bg-panel p-4 hover:bg-raised"><span><span className="block text-lg font-extrabold">{name}</span><span className="text-[15px] text-soft">{line}</span></span><span aria-hidden className="text-2xl text-dim">›</span></Link></li>)}</ul></Section>
      {data?.pro && <p className="text-[14px] text-dim">Your dashboard is a <ProTag /> feature.{me.proOpen && " It is open to everyone for now."}</p>}
    </div>
  );
}
