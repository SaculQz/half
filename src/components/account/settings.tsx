"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import { BANNERS, PREFS, SHOW, type Prefs, type Show } from "@/lib/account/rules";
import { Field, main, Password, PickAvatar, PickTeam, Problem, quiet, Spin, Username } from "../auth/fields";
import { useAuth } from "../auth/host";
import { bannerStyle, useTeams } from "../auth/look";
import { JoinCard } from "../auth/menu";
import { ProTag, useMe, type User } from "../me";
import { bringOver, call, guestThings } from "../play/store";
import { TeamLogo } from "../team-logo";
import { Section } from "../ui";

const KEPT = ["halfcourt-favorites-1", "halfcourt-saves-1", "halfcourt-play-1"], CALM = "halfcourt-calm-1";
const Card = ({ children, className = "" }: { children: ReactNode; className?: string }) => <div className={`rounded-3xl border border-line bg-panel p-4 sm:p-6 ${className}`}>{children}</div>;
export function Switch({ on, onChange, name, line, busy }: { on: boolean; onChange: (x: boolean) => void; name: string; line?: ReactNode; busy?: boolean }) {
  return (
    <div className="flex min-h-14 items-center justify-between gap-4 border-t border-line py-2.5 first:border-0"><div><p className="text-[17px] leading-tight font-bold">{name}</p>{line && <p className="mt-0.5 text-[15px] text-dim">{line}</p>}</div>
      <button type="button" role="switch" aria-checked={on} aria-label={name} disabled={busy} onClick={() => onChange(!on)} className={`relative h-8 w-14 shrink-0 rounded-full p-1 transition-colors after:absolute after:-inset-2 ${on ? "bg-blue" : "bg-line"}`}><span className={`block h-6 w-6 rounded-full bg-white transition-transform ${on ? "translate-x-6" : ""}`} /></button></div>
  );
}
/** Saves something and says how it went, next to where it was asked for. */
function useSaving() {
  const { refresh } = useMe(), [busy, setBusy] = useState(false), [msg, setMsg] = useState<[boolean, string] | null>(null);
  const run = async (work: () => Promise<unknown>, done = "Saved.") => { setBusy(true); setMsg(null); try { await work(); await refresh(); setMsg([true, done]); return true; } catch (e) { setMsg([false, (e as Error).message]); return false; } finally { setBusy(false); } };
  return { busy, run, setMsg, said: msg && (msg[0] ? <p role="status" className="font-semibold text-good">{msg[1]}</p> : <Problem>{msg[1]}</Problem>) };
}
const put = (x: object) => call("/api/profile", x);

function Profile({ u }: { u: User }) {
  const { me } = useMe(), a = useSaving(), t = useSaving(), b = useSaving(), [first, setFirst] = useState(u.first ?? ""), [shown, setShown] = useState(u.shown), [name, setName] = useState(u.name), [ok, setOk] = useState(true), [pick, setPick] = useState(false), teams = useTeams(), mine = teams?.find((x) => x.id === u.team);
  return (
    <Section id="profile" title="Edit profile" action={<Link href="/profile" className="link font-semibold">See my profile</Link>}><div className="grid items-start gap-4 lg:grid-cols-2">
      <Card><h3 className="mb-4 text-lg font-bold">Picture</h3><PickAvatar onError={(e) => a.setMsg(e ? [false, e] : null)} />
        <h3 className="mt-7 mb-3 text-lg font-bold">Banner</h3><div role="group" aria-label="Banner" className="grid grid-cols-3 gap-2.5 sm:grid-cols-4">{BANNERS.map((x) => { const shut = x.pro && !me.games; return <button key={x.key} type="button" aria-pressed={u.banner === x.key} disabled={shut || b.busy} onClick={() => void b.run(() => put({ banner: x.key }))} className="text-left"><span className={`block h-14 overflow-hidden rounded-2xl ${u.banner === x.key ? "ring-3 ring-white" : "ring-1 ring-line"} ${shut ? "opacity-40" : ""}`} style={{ background: bannerStyle(x.key, mine) }} /><span className="mt-1.5 block text-[13px] leading-tight font-semibold">{x.name} {x.pro && <ProTag />}</span></button>; })}</div><div className="mt-3">{b.said}</div></Card>
      <Card><form className="space-y-4" onSubmit={(e) => { e.preventDefault(); void a.run(() => put({ display: shown, first, ...(name !== u.name && { username: name }) })); }}>
        <Field label="Display name" value={shown} maxLength={30} required onChange={(e) => setShown(e.target.value)} autoComplete="nickname" /><Username value={name} onChange={setName} onOk={setOk} own={u.name} /><Field label="First name" hint="Only you see this." value={first} maxLength={40} required onChange={(e) => setFirst(e.target.value)} autoComplete="given-name" />
        <button disabled={a.busy || !ok || (shown === u.shown && name === u.name && first === (u.first ?? ""))} className={main}>{a.busy && <Spin />}Save</button>{a.said}</form></Card>
      <Card className="lg:col-span-2"><div className="flex flex-wrap items-center justify-between gap-3"><div className="flex items-center gap-3">{mine && <TeamLogo team={mine} size={44} />}<div><h3 className="text-lg font-bold">Favorite team</h3><p className="text-soft">{mine?.fullName ?? (u.team ? "" : "None picked")}</p></div></div><button type="button" aria-expanded={pick} onClick={() => setPick(!pick)} className={quiet}>{pick ? "Done" : u.team ? "Change" : "Pick a team"}</button></div>{pick && <div className="mt-5"><PickTeam teams={teams} value={u.team} onPick={(team) => void t.run(() => put({ team }))} /></div>}<div className="mt-3">{t.said}</div></Card>
    </div></Section>
  );
}
function Privacy({ u }: { u: User }) {
  const s = useSaving(), show = (k: keyof Show) => (v: boolean) => void s.run(() => put({ show: { [k]: v } }));
  return (
    <Section id="privacy" title="Privacy"><Card>
      <Switch name="Public profile" line={u.open ? <>Anyone can open <Link href={`/u/${u.name}`} className="link">/u/{u.name}</Link></> : "Off. Only you can see your profile."} on={u.open} busy={s.busy} onChange={(open) => void s.run(() => put({ open }))} />
      {u.open && <div className="mb-3 rounded-2xl bg-night/60 px-4 py-1"><p className="pt-3 pb-1 text-[15px] text-soft">Your name, username, picture and plan always show. Choose the rest:</p>{(Object.keys(SHOW) as (keyof Show)[]).map((k) => <Switch key={k} name={SHOW[k]} on={u.show[k]} busy={s.busy} onChange={show(k)} />)}</div>}
      <Switch name="Show me on leaderboards" line="Your username and daily scores, for everyone to see." on={u.boards} busy={s.busy} onChange={(boards) => void s.run(() => put({ boards }))} />{s.said}</Card></Section>
  );
}
const LINE: Record<keyof Prefs, string> = { streak: "A note on the Games page when your streak is about to end.", badges: "A note when a finished game earns you a badge.", friends: "A red dot on your picture when someone asks to be friends.", news: "Off unless you turn it on. Nothing has been sent so far." };
function Notify({ u }: { u: User }) {
  const s = useSaving(), row = (k: keyof Prefs) => <Switch key={k} name={PREFS[k]} line={LINE[k]} on={u.prefs[k]} busy={s.busy} onChange={(v) => void s.run(() => put({ prefs: { [k]: v } }))} />;
  return <Section id="notifications" title="Notifications and email" note="Notifications appear on the site itself. Emails about your account, like password resets, are always sent."><Card>{(["streak", "badges", "friends", "news"] as const).map(row)}{s.said}</Card></Section>;
}
/** Google and Apple members have no password to type, so they prove who they are by signing in there again. */
function Again({ u }: { u: User }) {
  const { me } = useMe(), p = me.google ? "google" : me.apple ? "apple" : null;
  // eslint-disable-next-line @next/next/no-html-link-for-pages -- this leaves the site
  return u.password ? null : <p className="text-[15px] text-soft">First {p ? <a href={`/api/auth/with/${p}?again=1&next=/account/settings`} className="link font-bold">sign in with {p === "google" ? "Google" : "Apple"} again</a> : "sign in again"}, then carry on here within ten minutes.</p>;
}
function Security({ u }: { u: User }) {
  const { refresh } = useMe(), { ask, toast } = useAuth(), router = useRouter(), e = useSaving(), p = useSaving(), o = useSaving(), d = useSaving(), [email, setEmail] = useState(""), [now, setNow] = useState({ e: "", p: "", d: "" }), [pw, setPw] = useState({ a: "", b: "" }), [sure, setSure] = useState(false), [typed, setTyped] = useState("");
  return (
    <Section id="security" title="Sign-in and security"><div className="grid items-start gap-4 lg:grid-cols-2">
      <Card><h3 className="text-lg font-bold">Email address</h3><p className="mt-1 mb-4 break-all text-soft">{u.email}{u.pending && <span className="block text-warn">Waiting for you to confirm {u.pending}</span>}</p>
        <form className="space-y-4" onSubmit={(x) => { x.preventDefault(); void e.run(() => call("/api/auth", { action: "email", email, current: now.e }), "Check your email. Open the link sent to the new address, and the one sent to your current address if you get it.").then((ok) => { if (ok) { setEmail(""); setNow({ ...now, e: "" }); } }); }}><Field label="New email address" type="email" autoComplete="email" required value={email} onChange={(x) => setEmail(x.target.value)} />{u.password && <Password label="Current password" autoComplete="current-password" required value={now.e} onChange={(x) => setNow({ ...now, e: x.target.value })} />}<Again u={u} /><button disabled={e.busy || !email} className={main}>{e.busy && <Spin />}Change email</button>{e.said}</form></Card>
      <Card><h3 className="mb-4 text-lg font-bold">{u.password ? "Password" : "Add a password"}</h3>
        <form className="space-y-4" onSubmit={(x) => { x.preventDefault(); if (pw.a !== pw.b) { p.setMsg([false, "The two passwords are different."]); return; } void p.run(() => call("/api/auth", { action: "password", password: pw.a, current: now.p }), "Password saved. Your other devices have been signed out.").then((ok) => { if (ok) { setPw({ a: "", b: "" }); setNow({ ...now, p: "" }); } }); }}><input type="email" autoComplete="username" value={u.email} readOnly hidden />{u.password && <Password label="Current password" autoComplete="current-password" required value={now.p} onChange={(x) => setNow({ ...now, p: x.target.value })} />}<Password label="New password" autoComplete="new-password" meter required value={pw.a} onChange={(x) => setPw({ ...pw, a: x.target.value })} /><Password label="Confirm new password" autoComplete="new-password" required value={pw.b} onChange={(x) => setPw({ ...pw, b: x.target.value })} /><Again u={u} />
          <div className="flex flex-wrap items-center gap-x-5 gap-y-2"><button disabled={p.busy || !pw.a} className={main}>{p.busy && <Spin />}Save password</button>{u.password && <button type="button" className="link min-h-11 font-semibold" onClick={() => ask("reset")}>Forgot it?</button>}</div>{p.said}</form></Card>
      <Card><h3 className="text-lg font-bold">Sign out</h3><p className="mt-1 mb-4 text-soft">Used a shared computer or lost a phone? Sign out everywhere at once.</p><div className="flex flex-wrap gap-3"><button type="button" disabled={o.busy} onClick={() => void o.run(() => call("/api/auth", { action: "signout" })).then((ok) => ok && toast("You are signed out."))} className={quiet}>Sign out</button><button type="button" disabled={o.busy} onClick={() => void o.run(() => call("/api/auth", { action: "signout", all: true })).then((ok) => ok && toast("You are signed out on every device."))} className={quiet}>Sign out of all devices</button></div><div className="mt-3">{o.said}</div></Card>
      <Card className={sure ? "!border-bad/70" : ""}><h3 className="text-lg font-bold">Delete account</h3><p className="mt-1 mb-4 text-soft">Removes your profile, picture, scores, badges, favorites and saved items for good. It cannot be undone.</p>
        {!sure ? <button type="button" onClick={() => setSure(true)} className="min-h-12 rounded-full px-6 font-bold text-bad ring-1 ring-bad/60 hover:bg-loss/20">Delete my account</button>
          : <form className="space-y-4" onSubmit={async (x) => { x.preventDefault(); d.setMsg(null); if (await d.run(() => call("/api/auth", { action: "delete", confirm: typed, current: now.d }))) { toast("Your account is deleted."); await refresh(); router.push("/"); } }}><Field label={`Type ${u.name} to confirm`} autoComplete="off" autoCapitalize="none" spellCheck={false} required value={typed} onChange={(x) => setTyped(x.target.value)} />{u.password && <Password label="Current password" autoComplete="current-password" required value={now.d} onChange={(x) => setNow({ ...now, d: x.target.value })} />}<Again u={u} />{d.said}<div className="flex flex-wrap gap-3"><button disabled={d.busy || typed.toLowerCase() !== u.name.toLowerCase()} className="inline-flex min-h-12 items-center gap-2.5 rounded-full bg-loss px-6 font-extrabold disabled:opacity-50">{d.busy && <Spin />}Delete for good</button><button type="button" onClick={() => { setSure(false); setTyped(""); d.setMsg(null); }} className={quiet}>Keep my account</button></div></form>}</Card>
    </div></Section>
  );
}
/** Works with or without an account. */
function Device() {
  const { me } = useMe(), m = useSaving(), [calm, setCalm] = useState(false), [sure, setSure] = useState(false), [msg, setMsg] = useState<string | null>(null), [guest, setGuest] = useState(false);
  useEffect(() => { try { setCalm(localStorage.getItem(CALM) === "1"); } catch { /* storage is blocked, so the default stands */ } setGuest(guestThings().any); }, []);
  const flip = (on: boolean) => { setCalm(on); document.documentElement.classList.toggle("calm", on); try { if (on) localStorage.setItem(CALM, "1"); else localStorage.removeItem(CALM); } catch { setMsg("This browser is not letting the site save anything, so this lasts until you leave."); } };
  const clear = () => { try { KEPT.forEach((k) => localStorage.removeItem(k)); location.reload(); } catch { setMsg("This browser is not letting the site change what it saved."); } };
  return (
    <Section title="This device"><Card>
      <Switch name="Reduce motion" line="Turns off fades, confetti and moving bars." on={calm} onChange={flip} />
      {me.user && guest && <div className="flex flex-wrap items-center justify-between gap-4 border-t border-line py-4"><div className="max-w-lg"><p className="text-[17px] font-bold">Played here as a guest</p><p className="text-[15px] text-dim">Move those games, favorites and saved items into your account. They count for your streak and badges, not for leaderboards.</p></div><button type="button" disabled={m.busy} onClick={() => void m.run(async () => { await bringOver(); setGuest(false); }, "Moved into your account.")} className={quiet}>Move them</button></div>}{m.said}
      <div className="flex flex-wrap items-center justify-between gap-4 border-t border-line pt-4"><div className="max-w-lg"><p className="text-[17px] font-bold">Clear saved data</p><p className="text-[15px] text-dim">{sure ? "This removes the favorites, saved trades, comparisons and game results kept on this device. It cannot be undone." : "Favorites, saved items and game results kept on this device."}{me.user && " Your account is not affected."}</p></div>
        {sure ? <span className="flex gap-2"><button type="button" onClick={clear} className="min-h-12 rounded-full bg-loss px-5 font-bold">Clear it all</button><button type="button" onClick={() => setSure(false)} className={quiet}>Keep it</button></span> : <button type="button" onClick={() => setSure(true)} className={quiet}>Clear</button>}</div>
    </Card>{msg && <p role="status" className="mt-3 text-warn">{msg}</p>}</Section>
  );
}
export function Settings() {
  const { me, ready } = useMe(), { finish } = useAuth(), u = me.user;
  useEffect(() => { if (u && location.hash) document.getElementById(location.hash.slice(1))?.scrollIntoView(); }, [Boolean(u)]); // eslint-disable-line react-hooks/exhaustive-deps -- once, when the sections appear
  if (!ready) return <div className="skeleton h-64 !rounded-3xl" role="status" aria-label="Loading" />;
  return (
    <div className="space-y-12">{!u && <JoinCard title="Your account settings">Sign in to change your name, picture, privacy and password.</JoinCard>}
      {u && !u.done && <Card className="flex flex-wrap items-center justify-between gap-4 !border-blue"><p className="text-lg font-bold">Your profile is not finished yet.</p><button type="button" onClick={finish} className={main}>Finish it</button></Card>}
      {u && <><Profile key={u.name + u.shown} u={u} /><Privacy u={u} /><Notify u={u} />
        <Section id="membership" title="Membership"><Card className="flex flex-wrap items-center justify-between gap-4"><p className="text-lg font-bold">{u.plan === "pro" ? <>Pro <ProTag /></> : "Free"}{me.proOpen && u.plan !== "pro" && <span className="block text-[15px] font-normal text-soft">Pro is not on sale yet. Its Matchups and Gems tools are open to you for now.</span>}</p><Link href="/account/membership" className={quiet}>Manage membership</Link></Card></Section>
        <Security u={u} /></>}
      <Device /></div>
  );
}
