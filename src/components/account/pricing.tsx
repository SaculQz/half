"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Fragment, useState } from "react";
import { compare, dollars, saving, type Cell } from "@/lib/plans";
import { useAuth } from "../auth/host";
import { ProTag, useMe } from "../me";
import { Crown } from "../play/lock";
import { call } from "../play/store";
import { Section, Segmented } from "../ui";

const PRO: [string, string[]][] = [["Games", ["Unlimited practice rounds", "Every past daily challenge", "Survival mode", "Quizzes by difficulty, category or team", "NBA history collections", "Advanced stats, full history and achievement tracker", "Exclusive badges, avatars and banners"]], ["Matchups and Gems", ["Live Game Tracker and advanced matchup analysis", "Full player percentiles, reports and three-way comparisons"]]];
const FREE = ["Six daily games, once a day each", "Community leaderboards and streaks", "Basic game stats and achievements", "Three practice rounds a day", "Every matchup, win chance and live score", "Standings, teams and the Hidden Gems list"];
const cell = (x: Cell) => (x === true ? <span className="text-xl font-extrabold text-good" role="img" aria-label="Included">✓</span> : x === false ? <span className="text-dim" role="img" aria-label="Not included">–</span> : x);

export function Pricing() {
  const { me, ready } = useMe(), router = useRouter(), { ask } = useAuth(), [by, setBy] = useState<"year" | "month">("year"), [msg, setMsg] = useState<string | null>(null), [busy, setBusy] = useState(false);
  const p = me.prices, s = saving(p), mine = me.user?.plan === "pro", sale = me.billingTest;
  const buy = async () => {
    if (!me.user) { ask("signup", "Your membership belongs to an account, so make one first."); return; }
    setBusy(true); setMsg(null);
    try { router.push((await call<{ url: string }>("/api/billing", { action: "checkout", period: by })).url); } catch (e) { setMsg((e as Error).message); setBusy(false); }
  };
  const faq: [string, string][] = [
    ["Can I buy Pro today?", me.proOpen ? "Not yet. The prices here are the plan, and may change before launch. The extra games are locked until then. The Live Game Tracker, matchup analysis and Gems tools are open to everyone for now." : sale ? "This is a test copy of the site. Checkout works, but no card is asked for and nothing is charged." : "Not yet. The prices here are the plan, and may change before launch."],
    ["Do Pro members get extra tries on the leaderboard?", "No. Everyone gets one official try at each daily. Extra rounds are for practice and never count toward the leaderboards."],
    ["What happens to my things if I go back to Free?", "Your saved comparisons, trades, favorites and scores all stay. You just cannot add more than the Free plan allows until you have room."],
    ["How does canceling work?", "One button on your membership page. You keep Pro until the end of the time you paid for, and nothing renews after that."],
    ["Does Pro make the predictions better?", "No. Win chances and the record of past picks are the same for everyone. Pro adds depth and tools, not a better forecast."],
    ["Are live scores faster with Pro?", "No. Scores and clocks update at the same speed for everyone. The Live Game Tracker adds the numbers behind the score."],
    ["Is this betting advice?", "No. Everything here is an estimate made for fun and curiosity, and it is wrong a lot, as the pick history shows."],
  ];
  return (
    <div className="space-y-12">
      <div className="text-center"><h1 className="!text-4xl sm:!text-6xl">See more of the game</h1><p className="mx-auto mt-3 max-w-xl text-lg text-soft">A new set of daily games every day, free. Pro lets you keep playing.</p>
        <div className="mt-6 flex flex-wrap items-center justify-center gap-3"><Segmented label="Pay" value={by} onChange={setBy} options={[{ value: "year", label: "Yearly" }, { value: "month", label: "Monthly" }]} />{s.cents > 0 && <span className="num font-bold text-good">Yearly saves {dollars(s.cents)}, or {s.percent}%</span>}</div></div>
      {ready && me.proOpen && <p className="mx-auto max-w-3xl rounded-2xl border border-violet/60 bg-[linear-gradient(120deg,#2a1c66,#11142c_70%)] px-5 py-4 text-center"><b>Pro is not on sale yet.</b> The Matchups, Gems and Trade Lab extras are open to everyone for now. The extra games are for Pro members.{!me.accounts && " Leaderboards and syncing arrive with accounts, which are not open yet."}</p>}
      <div className="mx-auto grid max-w-4xl gap-5 md:grid-cols-[4fr_5fr] md:items-center">
        <section aria-label="Free" className="max-md:order-2 rounded-3xl border border-line bg-panel p-6 sm:p-8"><h2>Free</h2><p className="score mt-3 text-5xl">$0</p><p className="mt-2 text-soft">For as long as you like</p><ul className="mt-6 space-y-3">{FREE.map((x) => <li key={x} className="flex gap-3"><span aria-hidden className="font-extrabold text-good">✓</span>{x}</li>)}</ul></section>
        <section aria-label="Pro" className="relative overflow-hidden rounded-3xl border border-white/25 p-6 shadow-[0_30px_80px_-30px_#9a6bff] sm:p-9" style={{ background: "linear-gradient(145deg,#1c49b8,#5a2fb8 48%,#a3246f)" }}>
          <svg viewBox="0 0 200 200" className="absolute -top-16 -right-16 w-64 opacity-20" aria-hidden><g fill="none" stroke="#fff" strokeWidth="3"><circle cx="100" cy="100" r="90" /><path d="M10 100h180M100 10v180M36 36c36 36 36 92 0 128M164 36c-36 36-36 92 0 128" /></g></svg>
          <div className="relative"><h2 className="flex items-center gap-3 !text-3xl"><Crown size={34} />Pro</h2>
            <p className="num mt-3 flex items-end gap-2"><span className="score text-6xl">{by === "year" ? dollars(p.year / 12) : dollars(p.month)}</span><span className="pb-1 text-white/85">a month</span></p>
            <p className="num mt-2 text-white/90">{by === "year" ? `${dollars(p.year)} billed once a year, instead of ${dollars(12 * p.month)}` : "Billed every month"}</p>
            <div className="mt-6 space-y-5 text-white">{PRO.map(([g, xs]) => <div key={g}><h3 className="font-extrabold">{g}</h3><ul className="mt-2 space-y-2.5">{xs.map((x) => <li key={x} className="flex gap-3"><span aria-hidden className="font-extrabold text-[#ffd45c]">✓</span>{x}</li>)}</ul></div>)}</div>
            <div className="mt-7">{mine ? <Link href="/account/membership" className="block rounded-full bg-white px-7 py-3.5 text-center text-lg font-extrabold text-[#1a1040]">You have Pro. Manage it</Link> : sale ? <button type="button" disabled={busy} onClick={() => void buy()} className="block w-full rounded-full bg-white px-7 py-3.5 text-lg font-extrabold text-[#1a1040] hover:bg-white/90 disabled:opacity-60">{me.user ? "Get Pro (test, no charge)" : "Make an account first"}</button> : <span className="block rounded-full bg-black/30 px-7 py-3.5 text-center text-lg font-extrabold">Not on sale yet</span>}{msg && <p role="alert" className="mt-3 text-center font-semibold">{msg}</p>}</div></div>
        </section>
      </div>
      <Section title="Everything, side by side"><div className="overflow-x-auto rounded-3xl border border-line bg-panel"><table className="num"><thead><tr><th className="px-4 py-4 text-left sm:px-6">What you get</th><th className="w-[24%] px-2 text-center !text-lg !text-ink">Free</th><th className="w-[27%] bg-violet/15 px-2 text-center !text-lg !text-ink">Pro</th></tr></thead><tbody>{compare(undefined, undefined, me.accounts).map((g) => <Fragment key={g.group}><tr className="border-t border-line bg-night/40"><th colSpan={3} className="px-4 py-2.5 text-left !text-[16px] !font-extrabold !text-ink sm:px-6">{g.group}</th></tr>{g.rows.map(([k, a, b]) => <tr key={k} className="border-t border-line"><td className="px-4 py-3 sm:px-6">{k}</td><td className="px-2 text-center">{cell(a)}</td><td className="bg-violet/15 px-2 text-center font-semibold">{cell(b)}</td></tr>)}</Fragment>)}</tbody></table></div></Section>
      <Section title="Questions"><div className="grid gap-3 lg:grid-cols-2 lg:items-start">{faq.map(([q, a]) => <details key={q} className="rounded-2xl border border-line bg-panel p-5"><summary className="text-lg font-bold">{q}</summary><p className="mt-2 text-soft">{a}</p></details>)}</div></Section>
      <p className="text-center text-soft"><Link href="/account/membership" className="link">Manage your membership</Link> <ProTag /></p>
    </div>
  );
}
