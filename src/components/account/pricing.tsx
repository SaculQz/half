"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Fragment, useState } from "react";
import { compare, dollars, saving, type Cell } from "@/lib/plans";
import { ProTag, useMe } from "../me";
import { call } from "../play/store";
import { Section, Segmented } from "../ui";

const PRO = ["Trades between three and four teams, with the full report", "Playoff odds and projected minutes after any trade", "Every percentile, three-player comparisons and PDF scouting reports", "10,000-season simulations, what-ifs and teams back to 1996–97", "Unlimited practice, past dailies, Survival mode and custom quizzes", "A dashboard for your teams and players"];
const FREE = ["Every matchup, win chance and stat page", "Two-team trades with grades and cap checks", "The full Hidden Gems list and written reports", "All six daily games, leaderboards and friends", "Every simulator, with 1,000 seasons at a time"];
const cell = (x: Cell) => (x === true ? <span className="text-xl font-extrabold text-good" role="img" aria-label="Included">✓</span> : x === false ? <span className="text-dim" role="img" aria-label="Not included">–</span> : x);

export function Pricing() {
  const { me, ready } = useMe(), router = useRouter(), [by, setBy] = useState<"year" | "month">("year"), [msg, setMsg] = useState<string | null>(null), [busy, setBusy] = useState(false);
  const p = me.prices, s = saving(p), mine = me.user?.plan === "pro", sale = me.billingTest;
  const buy = async () => {
    if (!me.user) { router.push("/account"); return; }
    setBusy(true); setMsg(null);
    try { router.push((await call<{ url: string }>("/api/billing", { action: "checkout", period: by })).url); } catch (e) { setMsg((e as Error).message); setBusy(false); }
  };
  const faq: [string, string][] = [
    ["Can I buy Pro today?", me.proOpen ? "No. Pro is not on sale yet, and while the site is being built everything in it is open to everyone for free. The prices here are the plan, and may change before launch." : sale ? "This is a test copy of the site. Checkout works, but no card is asked for and nothing is charged." : "Not yet. The prices here are the plan, and may change before launch."],
    ["What happens to my things if I go back to Free?", "Your saved trades, comparisons, favorites and scores all stay. You just cannot add more than the Free plan allows until you have room."],
    ["How does canceling work?", "One button on your membership page. You keep Pro until the end of the time you paid for, and nothing renews after that."],
    ["Does Pro make the predictions better?", "No. Win chances and the record of past picks are the same for everyone. Pro adds depth and tools, not a better forecast."],
    ["Are the trade write-ups made by AI?", "They are written by fixed rules from the numbers on the page, not by a language model. The same trade always gets the same words, and every sentence can be traced to a figure."],
    ["Is this betting advice?", "No. Everything here is an estimate made for fun and curiosity, and it is wrong a lot, as the pick history shows."],
  ];
  return (
    <div className="space-y-14">
      <div className="text-center"><h1 className="!text-4xl sm:!text-6xl">See more of the game</h1><p className="mx-auto mt-3 max-w-xl text-lg text-soft">The forecasts, the daily games and the Trade Lab are free. Pro goes deeper.</p>
        <div className="mt-6 flex flex-wrap items-center justify-center gap-3"><Segmented label="Pay" value={by} onChange={setBy} options={[{ value: "year", label: "Yearly" }, { value: "month", label: "Monthly" }]} />{s.cents > 0 && <span className="num font-bold text-good">Yearly saves {dollars(s.cents)}, or {s.percent}%</span>}</div></div>
      {ready && me.proOpen && <p className="mx-auto max-w-3xl rounded-2xl border border-violet/60 bg-[linear-gradient(120deg,#2a1c66,#11142c_70%)] p-5 text-center text-lg"><b>Pro is open to everyone for now.</b> It is not on sale yet, so there is nothing to pay.{!me.accounts && " Accounts are not open yet either, so leaderboards, friends and syncing between devices will come when they are."}</p>}
      <div className="mx-auto grid max-w-4xl gap-5 md:grid-cols-[4fr_5fr] md:items-center">
        <section aria-label="Free" className="rounded-3xl border border-line bg-panel p-6 sm:p-8"><h2>Free</h2><p className="score mt-3 text-5xl">$0</p><p className="mt-2 text-soft">For as long as you like</p><ul className="mt-6 space-y-3">{FREE.map((x) => <li key={x} className="flex gap-3"><span aria-hidden className="font-extrabold text-good">✓</span>{x}</li>)}</ul></section>
        <section aria-label="Pro" className="relative overflow-hidden rounded-3xl border border-white/25 p-6 shadow-[0_30px_80px_-30px_#9a6bff] sm:p-9" style={{ background: "linear-gradient(145deg,#1c49b8,#5a2fb8 48%,#a3246f)" }}>
          <svg viewBox="0 0 200 200" className="absolute -top-16 -right-16 w-64 opacity-20" aria-hidden><g fill="none" stroke="#fff" strokeWidth="3"><circle cx="100" cy="100" r="90" /><path d="M10 100h180M100 10v180M36 36c36 36 36 92 0 128M164 36c-36 36-36 92 0 128" /></g></svg>
          <div className="relative"><h2 className="!text-3xl">Pro</h2>
            <p className="num mt-3 flex items-end gap-2"><span className="score text-6xl">{by === "year" ? dollars(p.year / 12) : dollars(p.month)}</span><span className="pb-1 text-white/85">a month</span></p>
            <p className="num mt-2 text-white/90">{by === "year" ? `${dollars(p.year)} billed once a year, instead of ${dollars(12 * p.month)}` : "Billed every month"}</p>
            <ul className="mt-6 space-y-3 text-white">{PRO.map((x) => <li key={x} className="flex gap-3"><span aria-hidden className="font-extrabold">✓</span>{x}</li>)}</ul>
            <div className="mt-7">{mine ? <Link href="/account/membership" className="block rounded-full bg-white px-7 py-3.5 text-center text-lg font-extrabold text-[#1a1040]">You have Pro. Manage it</Link> : sale ? <button type="button" disabled={busy} onClick={() => void buy()} className="block w-full rounded-full bg-white px-7 py-3.5 text-lg font-extrabold text-[#1a1040] hover:bg-white/90 disabled:opacity-60">{me.user ? "Get Pro (test, no charge)" : "Make an account first"}</button> : <span className="block rounded-full bg-black/30 px-7 py-3.5 text-center text-lg font-extrabold">Not on sale yet</span>}{msg && <p role="alert" className="mt-3 text-center font-semibold">{msg}</p>}</div></div>
        </section>
      </div>
      <Section title="Everything, side by side"><div className="overflow-x-auto rounded-3xl border border-line bg-panel"><table className="num"><thead><tr><th className="px-4 py-4 text-left sm:px-6">What you get</th><th className="w-[24%] px-2 text-center !text-lg !text-ink">Free</th><th className="w-[27%] bg-violet/15 px-2 text-center !text-lg !text-ink">Pro</th></tr></thead><tbody>{compare().map((g) => <Fragment key={g.group}><tr className="border-t border-line bg-night/40"><th colSpan={3} className="px-4 py-2.5 text-left !text-[16px] !font-extrabold !text-ink sm:px-6">{g.group}</th></tr>{g.rows.map(([k, a, b]) => <tr key={k} className="border-t border-line"><td className="px-4 py-3 sm:px-6">{k}</td><td className="px-2 text-center">{cell(a)}</td><td className="bg-violet/15 px-2 text-center font-semibold">{cell(b)}</td></tr>)}</Fragment>)}</tbody></table></div></Section>
      <Section title="Questions"><div className="grid gap-3 lg:grid-cols-2 lg:items-start">{faq.map(([q, a]) => <details key={q} className="rounded-2xl border border-line bg-panel p-5"><summary className="text-lg font-bold">{q}</summary><p className="mt-2 text-soft">{a}</p></details>)}</div></Section>
      <p className="text-center text-soft"><Link href="/account/membership" className="link">Manage your membership</Link> <ProTag /></p>
    </div>
  );
}
