"use client";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { Team } from "@/lib/types";
import type { CapRules, Trade, TradeCard, TradeCheck, TradeResult } from "@/lib/trade/types";
import { clean, money, readTrade, tradeQuery } from "@/lib/trade/share";
import { deepColor, teamColor } from "@/lib/color";
import { day } from "@/lib/format";
import { Jersey } from "../gems/art";
import { ProTag, useMe } from "../me";
import { call } from "../play/store";
import { TeamLogo } from "../team-logo";
import { Section } from "../ui";
import { useSaves } from "../use-saves";
import { payText, POS } from "./bits";
import { Picker, plain } from "./picker";
import { Results } from "./results";

const surname = (n: string) => { const w = n.replace(/ (Jr\.|Sr\.|II|III|IV)$/, "").split(" "); return w.slice(1).join(" ") || w[0]; };

export function TradeLab({ cards, teams, rules, season, check }: { check: TradeCheck; cards: TradeCard[]; teams: Team[]; rules: CapRules | null; season: number }) {
  const { me } = useMe();
  const by = useMemo(() => new Map(cards.map((p) => [p.id, p])), [cards]);
  const team = useMemo(() => Object.fromEntries(teams.map((t) => [t.id, t])) as Record<number, Team>, [teams]);
  const [trade, setTrade] = useState<Trade>({ teams: [], moves: [] });
  const [waiting, setWaiting] = useState<number[]>([]);                 // players picked before there is a second team
  const [picker, setPicker] = useState<{ team: number; replace: number | null } | null>(null);
  const [result, setResult] = useState<{ key: string; data: TradeResult } | null>(null);
  const [error, setError] = useState<string | null>(null), [busy, setBusy] = useState(false), [note, setNote] = useState<string | null>(null);
  const saves = useSaves("trade");
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    const p = new URLSearchParams(location.search), t = readTrade(p.get("t"), p.get("m"));
    if (t) { const c = clean(t, by); setTrade(c); if (c.moves.length < t.moves.length) setNote("Some players in this link have changed teams since, so they were left out."); }
    setLoaded(true);
  }, [by]);
  useEffect(() => { if (loaded) history.replaceState(null, "", trade.teams.length > 1 ? `?${tradeQuery(trade)}` : location.pathname); }, [trade, loaded]);

  const key = tradeQuery(trade), sends = (t: number) => trade.moves.filter((m) => by.get(m.id)!.team === t), gets = (t: number) => trade.moves.filter((m) => m.to === t);
  const ready = trade.teams.length > 1 && trade.teams.every((t) => sends(t).length && gets(t).length);
  useEffect(() => {
    if (!ready) { setResult(null); setError(null); return; }
    let on = true;
    const t = setTimeout(async () => {
      setBusy(true); setError(null);
      try { const data = await call<TradeResult>("/api/trade", trade); if (on) setResult({ key, data }); } catch (e) { if (on) { setError((e as Error).message); setResult(null); } } finally { if (on) setBusy(false); }
    }, 350);
    return () => { on = false; clearTimeout(t); };
  }, [key, ready, me.pro]); // eslint-disable-line react-hooks/exhaustive-deps -- `key` stands for the whole trade

  const addTeam = (id: number) => { setNote(null); setTrade((t) => {
    if (t.teams.includes(id) || t.teams.length > 3) return t;
    const next = { teams: [...t.teams, id], moves: t.moves };
    if (next.teams.length === 2 && waiting.length) { next.moves = waiting.map((p) => ({ id: p, to: next.teams.find((x) => x !== by.get(p)!.team)! })); setWaiting([]); }
    return next; }); };
  const swapTeam = (old: number, id: number) => setTrade((t) => (t.teams.includes(id) ? t : { teams: t.teams.map((x) => (x === old ? id : x)), moves: t.moves.filter((m) => by.get(m.id)!.team !== old).map((m) => (m.to === old ? { ...m, to: id } : m)) }));
  const dropTeam = (id: number) => setTrade((t) => ({ teams: t.teams.filter((x) => x !== id), moves: t.moves.filter((m) => m.to !== id && by.get(m.id)!.team !== id) }));
  const nextTo = (t: Trade, from: number) => t.teams[(t.teams.indexOf(from) + 1) % t.teams.length];
  const toggle = (id: number, replace: number | null) => setTrade((t) => {
    const from = by.get(id)!.team, has = t.moves.some((m) => m.id === id);
    if (replace !== null) { const old = t.moves.find((m) => m.id === replace); const rest = t.moves.filter((m) => m.id !== id); return { ...t, moves: rest.map((m) => (m.id === replace ? { id, to: old!.to } : m)) }; }
    return { ...t, moves: has ? t.moves.filter((m) => m.id !== id) : [...t.moves, { id, to: nextTo(t, from) }] };
  });
  const send = (id: number, to: number) => setTrade((t) => ({ ...t, moves: t.moves.map((m) => (m.id === id ? { id, to } : m)) }));
  const reset = () => { setTrade({ teams: [], moves: [] }); setWaiting([]); setNote(null); };

  const title = () => trade.teams.map((t) => `${team[t].abbr} send ${sends(t).map((m) => surname(by.get(m.id)!.name)).join(", ") || "nobody"}`).join("; ");
  const share = async () => {
    const url = `${location.origin}/trade?${key}`;
    try { if (navigator.share && matchMedia("(pointer: coarse)").matches) await navigator.share({ title: "Trade Lab", text: title(), url }); else { await navigator.clipboard.writeText(url); setNote("Link copied."); } } catch (e) { if ((e as Error).name !== "AbortError") setNote(`Copy this link: ${url}`); }
  };
  const open = (q: string) => { const p = new URLSearchParams(q), t = readTrade(p.get("t"), p.get("m")); if (t) { setTrade(clean(t, by)); scrollTo({ top: 0, behavior: "smooth" }); } };

  if (trade.teams.length < 2) return (
    <div className="space-y-10">
      <Start cards={cards} teams={teams} picked={trade.teams} team={team} onTeam={(id) => (trade.teams.includes(id) ? reset() : addTeam(id))} onPlayer={(id) => { const t = by.get(id)!.team; if (trade.teams.length === 1 && trade.teams[0] !== t) setTrade((o) => ({ teams: [...o.teams, t], moves: [...waiting.map((p) => ({ id: p, to: t })), { id, to: o.teams[0] }] })); else { addTeam(t); setWaiting((w) => [...new Set([...w, id])]); } }} waiting={waiting.map((id) => by.get(id)!)} />
      <SavedTrades saves={saves} open={open} />
    </div>);

  const cols = trade.teams.length === 3 ? "lg:grid-cols-3" : "lg:grid-cols-2";
  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-center gap-2">
        <button type="button" onClick={reset} className="rounded-full bg-raised px-5 py-2.5 font-bold hover:bg-line">Start over</button>
        {trade.teams.length < 4 && (me.pro
          ? <label className="relative rounded-full bg-raised px-5 py-2.5 font-bold hover:bg-line">Add a {trade.teams.length === 2 ? "third" : "fourth"} team <ProTag /><select aria-label="Add a team" value="" onChange={(e) => addTeam(Number(e.target.value))} className="absolute inset-0 h-full w-full cursor-pointer opacity-0"><option value="">Choose a team</option>{teams.filter((t) => !trade.teams.includes(t.id)).map((t) => <option key={t.id} value={t.id}>{t.fullName}</option>)}</select></label>
          : <a href="/pricing" className="rounded-full bg-raised px-5 py-2.5 font-bold hover:bg-line">Three and four teams <ProTag /></a>)}
        <span className="flex-1" />
        <button type="button" disabled={!trade.moves.length} onClick={async () => { if (await saves.save(title(), key)) setNote(saves.onDevice ? "Saved on this device." : "Saved to your account."); }} className="rounded-full bg-raised px-5 py-2.5 font-bold hover:bg-line disabled:opacity-50">Save</button>
        <button type="button" disabled={!trade.moves.length} onClick={share} className="rounded-full bg-raised px-5 py-2.5 font-bold hover:bg-line disabled:opacity-50">Share</button>
      </div>
      {(note || saves.error) && <p role="status" className={`rounded-xl bg-raised px-4 py-3 font-semibold break-words ${saves.error ? "text-warn" : ""}`}>{saves.error ?? note}</p>}

      <div className="relative">
        <div className={`grid gap-3 ${cols}`}>
          {trade.teams.map((id) => { const t = team[id], out = sends(id), inn = gets(id); return (
            <section key={id} aria-label={t.fullName} className="relative flex flex-col overflow-hidden rounded-3xl border border-white/12 p-4 sm:p-6" style={{ background: `linear-gradient(155deg, ${deepColor(t)} 5%, color-mix(in oklab, ${deepColor(t)} 35%, var(--color-panel)) 55%, var(--color-panel))` }}>
              <TeamLogo team={t} size={300} ghost className="absolute -top-14 -right-16 max-w-none opacity-[.16]" />
              <div className="relative flex items-center gap-4">
                <TeamLogo team={t} size={trade.teams.length === 2 ? 96 : 72} eager className="max-sm:!h-16 max-sm:!w-16" />
                <div className="min-w-0 flex-1">
                  <label className="relative block w-fit max-w-full"><span className="block truncate text-2xl font-extrabold [font-stretch:114%] sm:text-3xl">{t.name} <span aria-hidden className="text-lg text-white/70">▾</span></span>
                    <select aria-label={`Change ${t.name}`} value={id} onChange={(e) => swapTeam(id, Number(e.target.value))} className="absolute inset-0 h-full w-full cursor-pointer opacity-0">{teams.filter((x) => x.id === id || !trade.teams.includes(x.id)).map((x) => <option key={x.id} value={x.id}>{x.fullName}</option>)}</select></label>
                  <p className="num text-white/80">{t.record.w}-{t.record.l}{t.record.seed ? `, ${t.conference} No. ${t.record.seed}` : ""}</p>
                </div>
                {trade.teams.length > 2 && <button type="button" aria-label={`Take the ${t.name} out of the trade`} onClick={() => dropTeam(id)} className="grid h-10 w-10 place-items-center self-start rounded-full bg-night/50 hover:bg-night">✕</button>}
              </div>

              <div className="relative mt-5 flex items-baseline justify-between"><h2>Sends</h2><span className="num text-white/80">{sum(out.map((m) => by.get(m.id)!))}</span></div>
              <ul className="relative mt-2 space-y-2">
                {out.map((m) => { const p = by.get(m.id)!; return (
                  <li key={m.id} className="pop flex items-center gap-3 rounded-2xl bg-night/65 p-2.5 ring-1 ring-white/12">
                    <Jersey team={t} number={p.num} name={p.name} size={68} className="shrink-0 max-sm:h-14 max-sm:w-[3.200rem]" />
                    <div className="num min-w-0 flex-1"><p className="text-lg leading-tight font-extrabold">{p.name}</p><p className="text-[14px] text-white/80"><span className={p.pay === null && !p.twoWay ? "text-warn" : ""}>{payText(p)}</span>, {(POS[p.pos] ?? p.pos).toLowerCase()}{p.age && `, ${p.age}`}</p>
                      {trade.teams.length > 2 && <div className="mt-1.5 flex items-center gap-1.5" role="group" aria-label={`Where ${p.name} goes`}><span className="text-[14px] text-white/80">to</span>{trade.teams.filter((x) => x !== id).map((x) => <button key={x} type="button" aria-pressed={m.to === x} aria-label={team[x].name} onClick={() => send(m.id, x)} className={`rounded-full p-1 ${m.to === x ? "bg-white/90 ring-2 ring-white" : "bg-night/70 opacity-60 hover:opacity-100"}`}><TeamLogo team={team[x]} size={24} /></button>)}</div>}
                    </div>
                    <button type="button" aria-label={`Replace ${p.name}`} title="Replace" onClick={() => setPicker({ team: id, replace: m.id })} className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-white/10 hover:bg-white/25"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.400" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M4 8h14l-4-4M20 16H6l4 4" /></svg></button>
                    <button type="button" aria-label={`Remove ${p.name}`} onClick={() => toggle(m.id, null)} className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-white/10 hover:bg-white/25">✕</button>
                  </li>); })}
              </ul>
              <button type="button" onClick={() => setPicker({ team: id, replace: null })} className="relative mt-2 rounded-2xl border-2 border-dashed border-white/35 bg-night/30 py-4 text-lg font-extrabold hover:border-white hover:bg-night/60">{out.length ? "Add another player" : "Choose players"}</button>

              <div className="relative mt-auto pt-5"><div className="flex items-baseline justify-between"><h3 className="text-lg">Gets</h3><span className="num text-white/80">{sum(inn.map((m) => by.get(m.id)!))}</span></div>
                {inn.length ? <ul className="mt-2 flex flex-wrap gap-2">{inn.map((m) => { const p = by.get(m.id)!; return <li key={m.id} className="pop w-[4.600rem] text-center"><Jersey team={team[p.team]} number={p.num} name={p.name} size={60} className="mx-auto" /><p className="mt-0.5 truncate text-[13px] font-bold">{surname(p.name)}</p></li>; })}</ul> : <p className="mt-1 text-[15px] text-white/70">Nobody yet.</p>}</div>
            </section>); })}
        </div>
        {trade.teams.length === 2 && <span aria-hidden className="pointer-events-none absolute top-[4.300rem] left-1/2 hidden h-16 w-16 -translate-x-1/2 place-items-center rounded-full border-4 border-night lg:grid" style={{ background: `linear-gradient(100deg, ${teamColor(team[trade.teams[0]])}, ${teamColor(team[trade.teams[1]])})` }}><svg width="30" height="30" viewBox="0 0 24 24" fill="none" stroke="#050817" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"><path d="M4 8h15l-4-4M20 16H5l4 4" /></svg></span>}
      </div>

      <div aria-live="polite">
        {error ? <p className="rounded-2xl border border-line bg-panel p-5">{error}</p>
          : !ready ? <p className="rounded-2xl border border-line bg-panel p-5 text-lg text-soft">Each team has to send someone and get someone. The grades appear here as soon as they do.</p>
          : result ? <div className={busy || result.key !== key ? "opacity-50 transition-opacity" : ""}><Results key={result.key} data={result.data} cards={by} teams={team} rules={rules} season={season} check={check} /></div>
          : <div className="space-y-4" role="status" aria-label="Working out the trade"><div className="skeleton h-28 !rounded-3xl" /><div className="grid gap-4 lg:grid-cols-2"><div className="skeleton h-80 !rounded-3xl" /><div className="skeleton h-80 !rounded-3xl" /></div></div>}
      </div>
      <SavedTrades saves={saves} open={open} />
      {picker && <Picker team={team[picker.team]} roster={cards.filter((p) => p.team === picker.team && (picker.replace === null || !trade.moves.some((m) => m.id === p.id)))} chosen={new Set(trade.moves.map((m) => m.id))} replacing={picker.replace === null ? null : by.get(picker.replace)!} onPick={(id) => toggle(id, picker.replace)} onClose={() => setPicker(null)} />}
    </div>
  );
}

const sum = (ps: TradeCard[]) => { const known = ps.filter((p) => p.pay !== null), gap = ps.some((p) => p.pay === null && !p.twoWay); return ps.length ? `${money(known.reduce((s, p) => s + p.pay!, 0))}${gap ? " plus unknown" : ""}` : ""; };

function Start({ cards, teams, picked, team, onTeam, onPlayer, waiting }: { cards: TradeCard[]; teams: Team[]; picked: number[]; team: Record<number, Team>; onTeam: (id: number) => void; onPlayer: (id: number) => void; waiting: TradeCard[] }) {
  const [q, setQ] = useState("");
  const found = q.trim().length > 1 ? cards.filter((p) => plain(p.name).includes(plain(q.trim()))).sort((a, b) => (b.s?.mpg ?? 0) - (a.s?.mpg ?? 0)).slice(0, 6) : [];
  const first = picked[0] ? team[picked[0]] : null;
  return (
    <section className="rounded-3xl border border-line p-4 sm:p-8" style={{ background: first ? `linear-gradient(150deg, ${deepColor(first)}, var(--color-panel) 60%)` : "linear-gradient(150deg, #2b1d6b, var(--color-panel) 60%)" }}>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div><h2 className="!text-3xl">{first ? `Who do the ${first.name} call?` : "Pick two teams"}</h2><p className="mt-1 text-white/80">{waiting.length ? `Sending ${waiting.map((p) => p.name).join(", ")}. Now choose the other team.` : first ? "Choose the other side of the deal." : "Or start with a player you want to move."}</p></div>
        <div className="relative w-full sm:w-80"><input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search any player" aria-label="Search any player" className="w-full rounded-full border border-white/25 bg-night/70 px-5 py-3 text-[16px]" />
          {found.length > 0 && <ul className="absolute inset-x-0 top-full z-20 mt-2 overflow-hidden rounded-2xl border border-rule bg-raised">{found.map((p) => <li key={p.id}><button type="button" onClick={() => { onPlayer(p.id); setQ(""); }} className="flex w-full items-center gap-3 px-4 py-2.5 text-left hover:bg-line"><TeamLogo team={team[p.team]} size={28} /><span className="flex-1 font-bold">{p.name}</span><span className="num text-[14px] text-soft">{payText(p)}</span></button></li>)}</ul>}</div>
      </div>
      <div className="mt-6 grid grid-cols-5 gap-2 sm:grid-cols-6 sm:gap-3 lg:grid-cols-10">
        {[...teams].sort((a, b) => a.name.localeCompare(b.name)).map((t) => { const on = picked.includes(t.id); return (
          <button key={t.id} type="button" onClick={() => onTeam(t.id)} aria-pressed={on} className={`card flex flex-col items-center rounded-2xl border px-1 py-3 ${on ? "border-white" : "border-white/10"}`} style={{ ["--a" as string]: teamColor(t), ["--h" as string]: teamColor(t), background: `linear-gradient(170deg, ${deepColor(t)}, var(--color-night) 130%)` }}>
            <TeamLogo team={t} size={56} className="max-sm:!h-10 max-sm:!w-10" /><span className="mt-1.5 w-full truncate text-center text-[12px] font-bold sm:text-[14px]">{t.name}</span></button>); })}
      </div>
    </section>
  );
}

function SavedTrades({ saves, open }: { saves: ReturnType<typeof useSaves>; open: (q: string) => void }) {
  if (!saves.items?.length) return null;
  return (
    <Section title="Your saved trades" note={saves.onDevice ? "Kept on this device." : undefined}>
      <ul className="grid gap-3 sm:grid-cols-2">{saves.items.map((s) => <li key={s.id} className="flex items-center gap-2 rounded-2xl border border-line bg-panel p-2 pl-4"><button type="button" onClick={() => open(s.query)} className="min-w-0 flex-1 py-2 text-left hover:text-blue"><span className="block truncate font-bold">{s.title}</span><span className="text-[14px] text-dim">{day(s.at)}</span></button><button type="button" aria-label={`Delete ${s.title}`} onClick={() => void saves.remove(s.id)} className="grid h-11 w-11 shrink-0 place-items-center rounded-full hover:bg-raised">✕</button></li>)}</ul>
    </Section>
  );
}
