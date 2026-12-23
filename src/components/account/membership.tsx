"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { dollars } from "@/lib/plans";
import { ProTag, useMe } from "../me";
import { call } from "../play/store";
import { Section } from "../ui";
import { main as mainButton } from "../auth/fields";
import { JoinCard } from "../auth/menu";

const EVENTS = [["started", "Payment succeeds"], ["renewed", "Renews"], ["payment_failed", "Payment fails"], ["ended", "Ends now"]] as const;
export function MembershipPage() {
  const { me, ready, refresh } = useMe(), [busy, setBusy] = useState(false), [msg, setMsg] = useState<string | null>(null);
  if (!ready) return <div className="skeleton h-64 !rounded-3xl" role="status" aria-label="Loading" />;
  const m = me.user?.membership ?? null, live = me.user?.plan === "pro", price = m && dollars(m.period === "year" ? me.prices.year : me.prices.month);
  const act = async (body: object, done?: string) => { setBusy(true); setMsg(null); try { await call("/api/billing", body); await refresh(); setMsg(done ?? null); } catch (e) { setMsg((e as Error).message); } finally { setBusy(false); } };
  const when = m && new Intl.DateTimeFormat("en-US", { month: "long", day: "numeric", year: "numeric" }).format(new Date(m.until));
  return (
    <div className="space-y-10">
      <section className="rounded-3xl border border-white/12 p-6 sm:p-8" style={{ background: live || me.proOpen ? "linear-gradient(120deg,#17337f,#43258f 60%,#7d1a66)" : "linear-gradient(120deg,#171b3d,#11142c)" }}>
        <p className="text-white/85">Your plan</p><h2 className="mt-1 !text-4xl">{live ? "Pro" : me.proOpen ? "Pro, open to everyone" : "Free"}</h2>
        <p className="num mt-3 max-w-2xl text-lg text-white/90">{me.proOpen && !live ? "Every Pro feature is unlocked while the site is being built. There is nothing to buy and nothing to cancel."
          : !live ? (m?.status === "expired" ? `Your membership ended on ${when}. Your saved items are still here.` : "You have everything in the Free plan.")
          : !m ? "Pro was added to your account by hand. It does not renew or cost anything."
          : m.status === "past_due" ? `Your last payment did not go through. Pro stays on for three days after ${when} while it is tried again.`
          : m.ends ? `Canceled. You keep Pro until ${when}, and will not be charged again.`
          : `${price} a ${m.period}. Renews on ${when}.`}</p>
        <div className="mt-5 flex flex-wrap gap-3">
          {live && m && !m.ends && m.status !== "past_due" && <button type="button" disabled={busy} onClick={() => void act({ action: "cancel" })} className="rounded-full bg-white/15 px-6 py-3 font-bold hover:bg-white/25">Cancel membership</button>}
          {live && m?.ends && <button type="button" disabled={busy} onClick={() => void act({ action: "resume" })} className="rounded-full bg-white px-6 py-3 font-extrabold text-[#050817]">Keep Pro</button>}
          {!live && !me.proOpen && <Link href="/pricing" className={mainButton}>See Pro</Link>}
          <Link href="/pricing" className="rounded-full bg-white/15 px-6 py-3 font-bold hover:bg-white/25">Compare Free and Pro</Link></div>
        {msg && <p role="status" className="mt-4 font-semibold">{msg}</p>}
      </section>
      <JoinCard title="Sign in to see your membership">Your plan belongs to your account.</JoinCard>
      {me.billingTest && me.user && <Section title="Developer: test payments" note="Shown only on test copies of the site. No card, no money. Each button sends the same signed message a payment company would."><div className="flex flex-wrap gap-2">{EVENTS.map(([k, l]) => <button key={k} type="button" disabled={busy} onClick={() => void act({ action: "simulate", kind: k, period: m?.period ?? "month" }, `Sent: ${l.toLowerCase()}.`)} className="rounded-full bg-raised px-5 py-2.5 font-bold hover:bg-line">{l}</button>)}</div></Section>}
    </div>
  );
}

export function TestCheckout() {
  const { me, ready, refresh } = useMe(), router = useRouter(), [period, setPeriod] = useState<"month" | "year">("month"), [busy, setBusy] = useState(false), [msg, setMsg] = useState<string | null>(null);
  useEffect(() => { if (new URLSearchParams(location.search).get("period") === "year") setPeriod("year"); }, []);
  if (!ready) return <div className="skeleton h-64 !rounded-3xl" />;
  if (!me.billingTest) return <p className="rounded-2xl border border-line bg-panel p-5 text-lg">Pro is not on sale yet. <Link href="/pricing" className="link">See what it includes</Link></p>;
  return (
    <div className="max-w-lg rounded-3xl border-2 border-dashed border-warn p-6"><p className="font-extrabold text-warn">Test checkout. No card is asked for and nothing is charged.</p>
      <p className="mt-4 text-2xl font-extrabold">Halfcourt Pro <ProTag /></p><p className="num mt-1 text-lg text-soft">{dollars(period === "year" ? me.prices.year : me.prices.month)} a {period}</p>
      <div className="mt-5 flex flex-wrap gap-3"><button type="button" disabled={busy} className={mainButton} onClick={async () => { setBusy(true); try { await call("/api/billing", { action: "simulate", kind: "started", period }); await refresh(); router.push("/account/membership"); } catch (e) { setMsg((e as Error).message); setBusy(false); } }}>Pretend to pay</button><Link href="/pricing" className="rounded-full bg-raised px-6 py-3 font-bold">Go back</Link></div>{msg && <p role="alert" className="mt-3 text-bad">{msg}</p>}</div>
  );
}
