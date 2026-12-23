"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { createContext, useCallback, useContext, useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { emailOk, passwordProblem, shownProblem } from "@/lib/account/rules";
import { teamColor } from "@/lib/color";
import type { Team } from "@/lib/types";
import { useMe } from "../me";
import { Confetti } from "../play/art";
import { bringOver, call } from "../play/store";
import { TeamLogo } from "../team-logo";
import { Check, Field, main, Password, PickAvatar, PickTeam, Problem, quiet, Spin, Username } from "./fields";
import { ProIntro } from "./intro";
import { Avatar, useTeams } from "./look";

type View = "signin" | "signup" | "sent" | "reset" | "resetsent" | "newpassword" | "profile" | "team" | "welcome" | "intro" | "off";
type Said = "done" | "newpassword" | "again" | "email" | "halfway" | "confirmed" | "badlink" | "stopped" | "other" | "off";
interface Auth { /** Opens the sign-in window. `why` is one line about what an account adds here. */ ask: (view?: "signin" | "signup" | "reset", why?: string) => void; /** Carries on after a link or code was accepted. */ land: (said: Said) => Promise<void>; /** Carries on with setting up the profile. */ finish: () => void; toast: (s: string) => void }
const Ctx = createContext<Auth>({ ask: () => {}, land: async () => {}, finish: () => {}, toast: () => {} });
export const useAuth = () => useContext(Ctx);
const TITLE: Record<View, string> = { signin: "Sign in", signup: "Create your account", sent: "Check your email", reset: "Forgot your password?", resetsent: "Check your email", newpassword: "Set a new password", profile: "Create your profile", team: "Pick your team", welcome: "Welcome", intro: "Halfcourt Pro", off: "Accounts are not open yet" };
const STEP: Partial<Record<View, number>> = { signup: 1, sent: 1, profile: 2, team: 3, welcome: 4 };

const G = <svg width="20" height="20" viewBox="0 0 48 48" aria-hidden><path fill="#4285f4" d="M45 24.500c0-1.600-.1-2.700-.4-3.900H24v7.100h12c-.2 1.800-1.500 4.600-4.400 6.400l6.700 5.200C42.300 35.600 45 30.600 45 24.500z" /><path fill="#34a853" d="M24 46c5.800 0 10.700-1.900 14.300-5.200l-6.700-5.200c-1.900 1.300-4.300 2.100-7.600 2.100-5.700 0-10.500-3.800-12.200-9l-7 5.400C8.300 41.100 15.600 46 24 46z" /><path fill="#fbbc05" d="M11.800 28.700c-.5-1.400-.7-2.800-.7-4.300s.3-3 .7-4.300l-7-5.400C3.300 17.500 2.500 20.700 2.500 24.400s.9 6.700 2.300 9.700z" /><path fill="#ea4335" d="M24 10.700c4 0 6.800 1.700 8.300 3.200l6-5.900C34.700 4.600 29.800 2.800 24 2.800 15.600 2.800 8.300 7.700 4.800 14.700l7 5.400c1.700-5.200 6.500-9.400 12.200-9.400z" /></svg>;
const A = <svg width="19" height="22" viewBox="0 0 19 22" aria-hidden fill="currentColor"><path d="M15.700 11.600c0-2.600 2.100-3.800 2.200-3.900-1.200-1.800-3.100-2-3.700-2-1.600-.2-3.100.9-3.900.9s-2-.9-3.300-.9C5.200 5.700 3.600 6.700 2.700 8.200c-1.900 3.300-.5 8.100 1.300 10.700.9 1.300 2 2.700 3.400 2.700 1.300-.1 1.900-.9 3.500-.9s2.100.9 3.500.8c1.500 0 2.400-1.300 3.300-2.600 1-1.500 1.500-3 1.500-3-.1-.1-3.500-1.400-3.500-4.300zM13.100 3.900C13.800 3 14.300 1.800 14.200.6c-1 0-2.300.7-3 1.600-.7.800-1.300 2-1.100 3.200 1.100.1 2.300-.6 3-1.500z" /></svg>;
function Social({ stay }: { stay: boolean }) {
  const { me } = useMe(), here = typeof location === "undefined" ? "/" : location.pathname + location.search, to = (p: string) => `/api/auth/with/${p}?next=${encodeURIComponent(here)}&stay=${stay ? 1 : 0}`;
  if (!me.google && !me.apple) return null;
  const c = "flex min-h-12 items-center justify-center gap-3 rounded-full bg-white px-6 text-[17px] font-bold text-[#1f1f1f] hover:bg-[#e8eaf2]";
  // Plain links on purpose: these leave the site.
  /* eslint-disable @next/next/no-html-link-for-pages */
  return <div><div className="space-y-2.5">{me.google && <a href={to("google")} className={c}>{G}Continue with Google</a>}{me.apple && <a href={to("apple")} className={c}>{A}Continue with Apple</a>}</div><p className="mt-3 text-center text-[13px] text-dim">By continuing you agree to the <Link href="/terms" className="link">Terms</Link> and <Link href="/privacy" className="link">Privacy Policy</Link>.</p><div className="mt-4 flex items-center gap-3 text-[14px] text-dim"><span className="h-px flex-1 bg-line" />or use your email<span className="h-px flex-1 bg-line" /></div></div>;
}

export function AuthHost({ children }: { children: ReactNode }) {
  const { me, ready, refresh } = useMe(), path = usePathname(), box = useRef<HTMLDialogElement>(null), [view, setView] = useState<View | null>(null), [why, setWhy] = useState<string | null>(null), [note, setNote] = useState<string | null>(null), [error, setError] = useState<string | null>(null), [busy, setBusy] = useState(false);
  const [f, setF] = useState({ first: "", email: "", password: "", again: "", terms: false, stay: true, code: "", shown: "", name: "", team: null as number | null });
  const [nameOk, setNameOk] = useState(false), [wait, setWait] = useState(0), [brought, setBrought] = useState<string | null>(null), [pop, setPop] = useState<string | null>(null);
  const teams = useTeams(view === "team" || view === "welcome"), mine = teams?.find((t) => t.id === f.team);
  const go = useCallback((v: View | null) => { setError(null); setView(v); }, []);
  const close = useCallback(() => { go(null); setNote(null); setWhy(null); setF((x) => ({ ...x, password: "", again: "", code: "" })); }, [go]);
  const toast = useCallback((s: string) => setPop(s), []);
  useEffect(() => { if (pop) { const t = setTimeout(() => setPop(null), 5000); return () => clearTimeout(t); } }, [pop]);
  useEffect(() => { if (wait > 0) { const t = setTimeout(() => setWait(wait - 1), 1000); return () => clearTimeout(t); } }, [wait]);
  useEffect(() => { const d = box.current; if (!d) return; if (view && !d.open) d.showModal(); if (!view && d.open) d.close(); d.scrollTo?.(0, 0); d.querySelector("[data-body]")?.scrollTo(0, 0); }, [view]);
  useEffect(() => { if (path === "/terms" || path === "/privacy") close(); }, [path, close]);

  /** After any successful sign-in: finish the profile if it is new, otherwise get out of the way. */
  const arrive = useCallback(async () => {
    const m = await refresh(), u = m?.user;
    if (!u) { setNote("You are signed in, but the page could not catch up. Reload it."); return; }
    if (!u.done) { setF((x) => ({ ...x, password: "", again: "", code: "", shown: u.shown === u.name ? u.first ?? "" : u.shown, name: u.name.startsWith("fan_") ? "" : u.name, team: u.team })); setNote(null); setWhy(null); go("profile"); }
    else { close(); toast(`Welcome back, ${u.first ?? u.shown}.`); }
  }, [refresh, go, close, toast]);
  const land = useCallback(async (said: Said) => {
    if (said === "done") return arrive();
    if (said === "newpassword") { await refresh(); return go("newpassword"); }
    if (said === "again" || said === "email") { await refresh(); return toast(said === "again" ? "Thanks, that is you. Carry on within ten minutes." : "Your new email address is confirmed."); }
    if (said === "halfway") return toast("Confirmed. Now open the link we sent to your other address.");
    if (said === "other") return toast("That was a different account, so nothing was changed.");
    if (said === "stopped") return toast("Sign-in was canceled.");
    if (said === "off") return toast("That way of signing in is not available. Use your email instead.");
    if (said === "confirmed") { setNote("Your email is confirmed. This is a different browser from the one you started in, so sign in here to carry on, or go back to the other one. Setting a new password? Ask for the link again from this browser."); return go("signin"); }
    setNote("That link has expired or was already used. If you were confirming your email, sign in below: it may already be done."); go("signin");
  }, [arrive, refresh, go, toast]);
  const landed = useRef(false);
  useEffect(() => { // back from an email link, Google or Apple
    if (landed.current) return; landed.current = true;
    const u = new URL(location.href), said = u.searchParams.get("auth");
    if (!said) return;
    u.searchParams.delete("auth"); history.replaceState(history.state, "", u.pathname + u.search + u.hash);
    if (["done", "newpassword", "again", "email", "halfway", "confirmed", "badlink", "stopped", "other", "off"].includes(said)) void land(said as Said);
  }, [land]);

  const ask = useCallback<Auth["ask"]>((v = "signin", w) => { setWhy(w ?? null); setNote(null); go(ready && !me.accounts ? "off" : v); }, [go, ready, me.accounts]);
  const finish = useCallback(() => { void arrive(); }, [arrive]);
  const run = (work: () => Promise<void>) => async (e?: FormEvent) => { e?.preventDefault(); if (busy) return; setBusy(true); setError(null); try { await work(); } catch (x) { setError((x as Error).message); } finally { setBusy(false); } };
  const here = () => location.pathname + location.search;
  const post = <T,>(b: object) => call<T>("/api/auth", { next: here(), ...b });

  const signin = run(async () => { const r = await post<{ confirm?: boolean }>({ action: "signin", email: f.email, password: f.password, stay: f.stay }); if (r.confirm) { setNote("This email address still has to be confirmed."); go("sent"); } else await arrive(); });
  const signup = run(async () => {
    if (!f.first.trim()) throw new Error("Enter your first name.");
    if (!emailOk(f.email.trim())) throw new Error("Enter a valid email address.");
    const p = passwordProblem(f.password); if (p) throw new Error(p);
    if (f.password !== f.again) throw new Error("The two passwords are different.");
    if (!f.terms) throw new Error("Agree to the Terms and Privacy Policy to go on.");
    const r = await post<{ confirm?: boolean }>({ action: "signup", first: f.first, email: f.email, password: f.password, terms: true });
    if (r.confirm) { setWait(60); go("sent"); } else await arrive();
  });
  const code = run(async () => { const r = await post<{ said: Said }>({ action: "confirm", type: view === "resetsent" ? "recovery" : "signup", email: f.email, code: f.code }); await land(r.said); });
  const opened = run(async () => { if (!f.password) return go("signin"); const r = await post<{ confirm?: boolean }>({ action: "signin", email: f.email, password: f.password, stay: f.stay }); if (r.confirm) throw new Error("Not confirmed yet. Open the link in the email, or ask for a new one."); await arrive(); });
  // Coming back to this page after opening the link elsewhere carries on by itself. A few tries only, and quietly.
  const tries = useRef(0), late = useRef<() => void>(() => {});
  late.current = () => { if (view !== "sent" || !f.password || busy || tries.current >= 5) return; tries.current++; void post<{ confirm?: boolean }>({ action: "signin", email: f.email, password: f.password, stay: f.stay }).then((r) => (r.confirm ? undefined : arrive())).catch(() => {}); };
  useEffect(() => {
    if (view !== "sent") return;
    tries.current = 0;
    const back = () => { if (document.visibilityState === "visible") late.current(); };
    document.addEventListener("visibilitychange", back);
    return () => document.removeEventListener("visibilitychange", back);
  }, [view]);
  const again = run(async () => { await post({ action: view === "resetsent" ? "reset" : "resend", email: f.email }); setWait(60); });
  const reset = run(async () => { await post({ action: "reset", email: f.email }); setWait(60); go("resetsent"); });
  const change = run(async () => { if (f.password !== f.again) throw new Error("The two passwords are different."); await post({ action: "password", password: f.password }); toast("Your new password is saved. Other devices have been signed out."); const m = await refresh(); if (m?.user && !m.user.done) await arrive(); else close(); });
  const profile = run(async () => { const p = shownProblem(f.shown.trim()); if (p) throw new Error(p); if (!nameOk) throw new Error("Pick a username that is available."); await call("/api/profile", { display: f.shown, username: f.name, ...(!me.user?.first && { first: f.shown }) }); await refresh(); go("team"); });
  const team = (id: number | null) => run(async () => {
    await call("/api/profile", { ...(id && { team: id }), done: true });
    setF((x) => ({ ...x, team: id }));
    try { const b = await bringOver(); setBrought(b && (b.rounds || b.kept) ? [b.rounds && `${b.rounds} game${b.rounds === 1 ? "" : "s"}`, b.kept && `${b.kept} saved item${b.kept === 1 ? "" : "s"}`].filter(Boolean).join(" and ") : null); } catch { setBrought(null); }
    await refresh(); go("welcome");
  });
  const onward = run(async () => { if (me.user && !me.user.intro) { await call("/api/profile", { intro: true }); void refresh(); go("intro"); } else close(); });      // noted before it shows, so it can only ever show once

  const step = view ? STEP[view] : undefined, set = (k: "first" | "email" | "password" | "again" | "shown") => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value });
  const swap = (v: View, text: string) => <button type="button" className="link tap font-bold" onClick={() => { setNote(null); go(v); }}>{text}</button>;
  const emailField = <Field label="Email" type="email" inputMode="email" autoComplete="email" autoCapitalize="none" spellCheck={false} required value={f.email} onChange={set("email")} placeholder="you@example.com" />;
  const submit = (text: string, doing: string) => <button disabled={busy} className={`${main} w-full`}>{busy && <Spin />}{busy ? doing : text}</button>;
  return (
    <Ctx.Provider value={{ ask, land, finish, toast }}>{children}
      <dialog ref={box} aria-label={view ? TITLE[view] : "Account"} onCancel={(e) => { e.preventDefault(); close(); }} onClick={(e) => { if (e.target === e.currentTarget && (view === "signin" || view === "off")) close(); }} className="sheet">
        {view && <div className="relative flex max-h-[inherit] flex-col">
          <button type="button" aria-label="Close" onClick={close} className="absolute top-3 right-3 z-10 grid h-11 w-11 place-items-center rounded-full bg-night/70 text-xl font-bold hover:bg-night">✕</button>
          {view === "intro" ? <div data-body className="overflow-y-auto"><ProIntro onClose={close} /></div> : <>
          <header className="border-b border-line/70 px-5 pt-5 pr-16 pb-3 sm:px-7 sm:pt-7">{step && <div className="mb-4"><p className="num text-[14px] font-semibold text-soft">Step {step} of 4</p><div role="progressbar" aria-valuemin={1} aria-valuemax={4} aria-valuenow={step} aria-label="Account setup" className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-line"><div className="grow h-full rounded-full bg-gradient-to-r from-blue to-violet" style={{ width: `${step * 25}%` }} /></div></div>}
            <h2 className="!text-[1.750rem]">{view === "welcome" ? `Welcome, ${me.user?.first ?? me.user?.shown ?? "there"}` : TITLE[view]}</h2></header>
          <div data-body key={view} className="slide-in overflow-y-auto overscroll-contain px-5 pt-4 pb-[calc(1.500rem+env(safe-area-inset-bottom))] sm:px-7">
            {why && (view === "signin" || view === "signup") && <p className="mb-4 text-soft">{why}</p>}
            {note && <p role="status" className="mb-4 rounded-2xl border border-warn/50 bg-warn/10 px-4 py-3 text-[15px]">{note}</p>}
            {view === "off" && <div><p className="text-soft">You can use everything without one for now. Your favorites, saved items, streak and game results are kept on this device, and can move into an account once accounts open.</p><button type="button" onClick={close} className={`${main} mt-6 w-full`}>Keep browsing</button></div>}
            {view === "signin" && <form onSubmit={signin} className="space-y-4"><Social stay={f.stay} />{emailField}<Password value={f.password} onChange={set("password")} autoComplete="current-password" required />
              <div className="flex flex-wrap items-center justify-between gap-x-4"><Check checked={f.stay} onChange={(stay) => setF({ ...f, stay })}>Stay signed in</Check>{swap("reset", "Forgot password?")}</div>
              <Problem>{error}</Problem>{submit("Sign in", "Signing in…")}<p className="text-center text-soft">New here? {swap("signup", "Create an account")}</p></form>}
            {view === "signup" && <form onSubmit={signup} noValidate className="space-y-4"><Social stay /><Field label="First name" autoComplete="given-name" maxLength={40} required value={f.first} onChange={set("first")} />{emailField}
              <Password value={f.password} onChange={set("password")} autoComplete="new-password" meter own={[f.first, f.email.split("@")[0]]} required hint={f.password ? undefined : "8 characters or more"} />
              <Password label="Confirm password" value={f.again} onChange={set("again")} autoComplete="new-password" required problem={f.again && f.again.length >= f.password.length && f.again !== f.password ? "The two passwords are different." : null} />
              <Check checked={f.terms} onChange={(terms) => setF({ ...f, terms })}>I am 13 or older and agree to the <Link href="/terms" target="_blank" className="link">Terms of Service</Link> and <Link href="/privacy" target="_blank" className="link">Privacy Policy</Link></Check>
              <Problem>{error}</Problem>{submit("Create account", "Creating your account…")}<p className="text-center text-soft">Already have an account? {swap("signin", "Sign in")}</p></form>}
            {(view === "sent" || view === "resetsent") && <div className="space-y-5"><p className="text-soft">{view === "sent" ? <>We sent a message to <b className="break-all text-ink">{f.email}</b>. {me.codes ? "Type the code from it here, or open the link." : "Tap the link in it, then come back to this page and it will carry on."}</> : <>If <b className="break-all text-ink">{f.email}</b> has an account, a link to set a new password is on its way.</>} It can take a minute, and may land in spam.</p>
              {me.codes && <form onSubmit={code} className="space-y-3"><Field label="Code from the email" inputMode="numeric" autoComplete="one-time-code" maxLength={10} value={f.code} onChange={(e) => setF({ ...f, code: e.target.value.replace(/\D/g, "") })} placeholder="123456" /><button disabled={busy || f.code.length < 6} className={`${main} w-full`}>{busy && <Spin />}Confirm code</button></form>}
              <Problem>{error}</Problem>
              <div className="flex flex-wrap gap-2.5">{view === "sent" && <button type="button" disabled={busy} onClick={() => void opened()} className={me.codes ? quiet : main}>{busy && <Spin />}I tapped the link</button>}<button type="button" disabled={busy || wait > 0} onClick={() => void again()} className={`${quiet} num disabled:opacity-60`}>{wait > 0 ? `Send again in ${wait}s` : "Send it again"}</button></div>
              <p className="text-soft">{view === "sent" ? <>Wrong address? {swap("signup", "Change it")}. Already have an account? {swap("signin", "Sign in")}</> : <>Remembered it? {swap("signin", "Sign in")}</>}</p></div>}
            {view === "reset" && <form onSubmit={reset} className="space-y-4"><p className="text-soft">Enter your email and we will send a link to set a new one.</p>{emailField}<Problem>{error}</Problem>{submit("Send the link", "Sending…")}<p className="text-center">{swap("signin", "Back to sign in")}</p></form>}
            {view === "newpassword" && <form onSubmit={change} className="space-y-4"><input type="email" autoComplete="username" value={me.user?.email ?? ""} readOnly hidden /><Password label="New password" value={f.password} onChange={set("password")} autoComplete="new-password" meter required /><Password label="Confirm new password" value={f.again} onChange={set("again")} autoComplete="new-password" required problem={f.again && f.again.length >= f.password.length && f.again !== f.password ? "The two passwords are different." : null} /><Problem>{error}</Problem>{submit("Save password", "Saving…")}</form>}
            {view === "profile" && <form onSubmit={profile} className="space-y-5"><PickAvatar onError={setError} /><p className="!mt-2 text-[14px] text-dim">A picture is optional. You can change it any time.</p>
              <Field label="Display name" maxLength={30} required value={f.shown} onChange={set("shown")} autoComplete="nickname" /><Username value={f.name} onChange={(name) => setF((x) => ({ ...x, name }))} onOk={setNameOk} own={me.user?.name} />
              <p className="text-[14px] text-dim">Your username shows on game leaderboards, which you can leave in Settings. Your profile stays private until you open it.</p><Problem>{error}</Problem>{submit("Continue", "Saving…")}</form>}
            {view === "team" && <div><p className="mb-4 text-soft">It colors your profile and brings that team&rsquo;s games, quizzes and history to you.</p><PickTeam teams={teams} value={f.team} onPick={(t) => setF({ ...f, team: t })} />
              <div className="sticky -bottom-6 -mx-5 mt-4 space-y-3 bg-gradient-to-t from-panel via-panel to-transparent px-5 pt-6 pb-2 sm:-mx-7 sm:px-7"><Problem>{error}</Problem><div className="flex gap-3"><button type="button" disabled={busy || !f.team} onClick={() => void team(f.team)()} className={`${main} flex-1`}>{busy && <Spin />}{mine ? `Go with the ${mine.name}` : "Pick a team"}</button><button type="button" disabled={busy} onClick={() => void team(null)()} className={quiet}>Skip</button></div></div></div>}
            {view === "welcome" && me.user && <div className="text-center"><Confetti />
              <div className="relative mx-auto mt-4 grid h-44 w-44 place-items-center"><svg viewBox="0 0 176 176" className="absolute inset-0" aria-hidden><circle cx="88" cy="88" r="82" fill="none" stroke="var(--color-line)" strokeWidth="6" /><circle cx="88" cy="88" r="82" fill="none" stroke={mine ? teamColor(mine as Team) : "#4b8bff"} strokeWidth="6" strokeLinecap="round" strokeDasharray="516" className="draw-ring" transform="rotate(-90 88 88)" /></svg><Avatar avatar={me.user.avatar} photo={me.user.photo} size={148} className="pop" />{mine && <span className="pop absolute -right-1 bottom-0 grid h-16 w-16 place-items-center rounded-full bg-night ring-4 ring-panel [animation-delay:350ms]"><TeamLogo team={mine} size={46} eager /></span>}</div>
              <p className="mt-5 text-2xl font-extrabold">{me.user.shown}</p><p className="text-soft">@{me.user.name}{mine && `, ${mine.fullName} fan`}</p>
              {brought && <p className="mx-auto mt-4 w-fit rounded-2xl bg-night/70 px-4 py-2.5 text-[15px]">We brought over {brought} from this device.</p>}
              <button type="button" disabled={busy} onClick={() => void onward()} className={`${main} mt-6 w-full`}>Continue</button></div>}
          </div></>}
        </div>}
      </dialog>
      {pop && <p role="status" className="pop fixed inset-x-4 bottom-[calc(var(--dock)+.75rem)] z-50 mx-auto w-fit max-w-md rounded-2xl bg-white px-5 py-3 text-center font-bold text-[#0a0d20] shadow-2xl">{pop}</p>}
    </Ctx.Provider>
  );
}
