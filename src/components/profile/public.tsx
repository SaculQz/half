"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { progress } from "@/lib/play/progress";
import type { Mode } from "@/lib/play/types";
import { useTeams } from "../auth/look";
import { useMe } from "../me";
import { call } from "../play/store";
import { TeamLogo } from "../team-logo";
import { Empty, Section } from "../ui";
import { Badges, Hero, Ranks, Scores, Stats, type Standing } from "./parts";

interface Open { name: string; shown: string; avatar: string; photo: string | null; banner: string; pro: boolean; team: number | null; since: string | null; stats: { level: number; streak: number; best: number; quizzes: number; asked: number; right: number } | null; badges: string[] | null; scores: Record<Mode, number | null> | null; ranks: Standing | null; teams: number[] | null }
/** Somebody else's profile. The server sends only what they chose to show. */
export function PublicProfile({ name }: { name: string }) {
  const { me } = useMe(), [x, setX] = useState<Open | null>(null), [bad, setBad] = useState<{ message: string; status: number } | null>(null), teams = useTeams(Boolean(x?.team || x?.teams?.length));
  useEffect(() => { let on = true; call<Open>(`/api/u/${encodeURIComponent(name)}`).then((r) => on && setX(r)).catch((e) => on && setBad(e)); return () => { on = false; }; }, [name]);
  if (bad) return <Empty title={bad.status === 404 ? "This profile is private or does not exist" : "This profile could not be loaded"}>{bad.status === 404 ? "Profiles are private unless their owner opens them." : bad.message} <Link href="/play/leaderboard" className="link">See the leaderboards</Link></Empty>;
  if (!x) return <div className="space-y-4" role="status" aria-label="Loading"><div className="skeleton h-72 !rounded-3xl" /><div className="skeleton h-40 !rounded-3xl" /></div>;
  const have = new Set(x.badges), list = x.badges ? progress([], "2026-12-22").badges.filter((b) => have.has(b.key)).map((b) => ({ ...b, earned: true, have: b.need })) : [];
  return (
    <div className="space-y-12"><Hero who={x} team={teams?.find((t) => t.id === x.team) ?? null} note={me.user?.name === x.name && <>This is how other people see you. <Link href="/account/settings#privacy" className="link">Change what shows</Link></>} />
      {x.stats && <Section title="By the numbers"><Stats {...x.stats} /></Section>}
      {x.badges && <Section title="Achievements">{list.length ? <Badges list={list} /> : <p className="rounded-2xl border border-line bg-panel p-5 text-soft">No badges yet.</p>}</Section>}
      {x.scores && <Section title="High scores"><Scores of={(m) => (x.scores![m] === null ? null : { best: x.scores![m]! })} /></Section>}
      {x.ranks && <Section title="Leaderboard rankings"><Ranks r={x.ranks} /></Section>}
      {x.teams && x.teams.length > 0 && teams && <Section title="Teams they follow"><div className="flex flex-wrap gap-2.5">{x.teams.map((id) => { const t = teams.find((y) => y.id === id); return t && <Link key={id} href={`/teams/${t.slug}`} className="flex min-h-12 items-center gap-2.5 rounded-full border border-line bg-panel py-1.5 pr-4 pl-2 font-bold hover:bg-raised"><TeamLogo team={t} size={32} />{t.name}</Link>; })}</div></Section>}
    </div>
  );
}
