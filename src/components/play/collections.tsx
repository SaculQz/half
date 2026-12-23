"use client";
import { useRouter } from "next/navigation";
import { newSeed, roundId, SETS } from "@/lib/play/rounds";
import { useMe } from "../me";
import { ProLock } from "./lock";

/** Trivia by era. Each press deals ten new questions. */
export function Collections() {
  const { me, ready } = useMe(), router = useRouter();
  if (!ready) return <div className="skeleton h-72 !rounded-3xl" role="status" aria-label="Loading" />;
  if (!me.games) return <ProLock title="NBA history collections" preview="cards">Trivia from the late ’90s, the 2000s, the 2010s and today, plus sets on the Finals and the biggest scoring nights.</ProLock>;
  return <ul className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-3">{SETS.map((s) => (
    <li key={s.key}><button type="button" onClick={() => router.push(`/play/trivia?r=${roundId(newSeed(), { set: s.key })}`)} className="flex h-full min-h-40 w-full flex-col justify-end rounded-3xl p-4 text-left transition-transform hover:scale-[1.02] active:scale-[.98] sm:p-5" style={{ background: `radial-gradient(14rem 10rem at 90% 0%, color-mix(in oklab, ${s.color} 75%, transparent), transparent), linear-gradient(165deg, color-mix(in oklab, ${s.color} 35%, #11142c), #11142c)` }}><span className="text-xl leading-tight font-extrabold sm:text-2xl">{s.name}</span><span className="num mt-1 text-[15px] text-white/85">{s.line}</span></button></li>))}</ul>;
}
