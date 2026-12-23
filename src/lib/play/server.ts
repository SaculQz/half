import "server-only";
import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { cookies, headers } from "next/headers";
import { clean } from "../account/rules";
import type { Prefs, Show } from "../account/rules";
import { DEFAULTS, type Limit, type Limits, type Prices } from "../plans";
import { build, PlayError, start, step, view } from "./engine";
import { addDays, etDay, FIRST_DAY, isCustom, parseRound, type Round } from "./rounds";
import { progress, type Result } from "./progress";
import { MODES, type Action, type Bank, type Content, type Mode, type State, type View } from "./types";

// ---------------------------------------------------------------- settings

export const accountsOn = () => Boolean(process.env.SUPABASE_URL && process.env.SUPABASE_PUBLISHABLE_KEY && process.env.SUPABASE_SECRET_KEY);
/** Until there is a way to pay, everything in Pro is open. Set PRO_OPEN=false to enforce the split. */
export const proOpen = () => process.env.PRO_OPEN !== "false";

export class HttpError extends Error { constructor(public status: number, message: string) { super(message); } }
export async function handle(f: () => Promise<unknown>): Promise<Response> {
  try { const r = await f(); return r instanceof Response ? r : Response.json(r, { headers: { "Cache-Control": "no-store" } }); }
  catch (e) {
    if (e instanceof HttpError) return Response.json({ error: e.message }, { status: e.status });
    if (e instanceof PlayError) return Response.json({ error: e.message }, { status: 400 });
    console.error(e);
    return Response.json({ error: "Something went wrong on our side. Try again in a moment." }, { status: 500 });
  }
}
/** Only this site's own pages may change anything. */
export async function body<T>(req: Request): Promise<T> {
  const origin = req.headers.get("origin");
  if (origin && new URL(origin).host !== (req.headers.get("x-forwarded-host") ?? req.headers.get("host"))) throw new HttpError(403, "Requests from other sites are not accepted.");
  if (!req.headers.get("content-type")?.includes("application/json")) throw new HttpError(415, "Send JSON.");
  const text = await req.text();
  if (text.length > 20_000) throw new HttpError(413, "That request is too large.");
  try { return JSON.parse(text) as T; } catch { throw new HttpError(400, "That request could not be read."); }
}

// ---------------------------------------------------------------- database

const url = (p: string) => new URL(p, process.env.SUPABASE_URL);
export async function rpc<T>(fn: string, args: Record<string, unknown>): Promise<T> {
  const key = process.env.SUPABASE_SECRET_KEY!;
  const r = await fetch(url(`/rest/v1/rpc/${fn}`), { method: "POST", cache: "no-store", signal: AbortSignal.timeout(10_000), body: JSON.stringify(args),
    headers: { apikey: key, "Content-Type": "application/json", ...(key.startsWith("sb_") ? {} : { Authorization: `Bearer ${key}` }) } });
  const t = await r.text();
  if (!r.ok) throw Object.assign(new Error(`${fn}: ${r.status} ${t.slice(0, 300)}`), { detail: t });
  return (t ? JSON.parse(t) : null) as T;
}

// ---------------------------------------------------------------- sessions (Supabase Auth, tokens in httpOnly cookies)

interface Tokens { access_token: string; refresh_token: string; expires_in: number }
export interface Membership { status: "active" | "past_due" | "canceled" | "expired"; period: "month" | "year"; provider: "test" | "stripe"; until: string; ends: boolean; since: string }
export interface Profile { id: string; username: string; plan: "free" | "pro"; friend_code: string; created_at: string; first_name: string | null; display_name: string | null; favorite_team: number | null; avatar: string; avatar_id: string | null; banner: string;
  is_public: boolean; on_boards: boolean; show: Show; prefs: Prefs; onboarded_at: string | null; pro_intro_at: string | null; asks: number; limits?: Partial<Limits>; membership?: Membership | null }
const AT = "hc_at", RT = "hc_rt", STAY = "hc_stay";
/** The visitor's address. Vercel sets these headers itself, so a visitor cannot choose them there. */
export async function address() { const h = await headers(); return (h.get("x-real-ip") ?? h.get("x-forwarded-for")?.split(",")[0] ?? "").trim() || "unknown"; }
/** `visitor` passes the visitor's address on, so Supabase's own limits count people and not this server. That needs the new kind of secret key. */
export async function auth(p: string, init: { method?: string; token?: string; json?: unknown; admin?: boolean; visitor?: string } = {}) {
  const forward = init.visitor && init.visitor !== "unknown" && process.env.SUPABASE_SECRET_KEY!.startsWith("sb_");
  const key = init.admin || forward ? process.env.SUPABASE_SECRET_KEY! : process.env.SUPABASE_PUBLISHABLE_KEY!;
  const bearer = init.token ?? (key.startsWith("sb_") ? null : key);
  const r = await fetch(url(`/auth/v1/${p}`), { method: init.method ?? "GET", cache: "no-store", signal: AbortSignal.timeout(10_000), headers: { apikey: key, "Content-Type": "application/json", ...(bearer && { Authorization: `Bearer ${bearer}` }), ...(forward && { "Sb-Forwarded-For": init.visitor! }) }, body: init.json ? JSON.stringify(init.json) : undefined });
  const t = await r.text();
  let d: any = null;
  try { d = t ? JSON.parse(t) : null; } catch { /* not JSON: treated as an outage below */ }
  return { ok: r.ok, status: r.status, data: d };
}
export const cookie = { httpOnly: true, sameSite: "lax" as const, secure: process.env.NODE_ENV === "production" && process.env.COOKIE_INSECURE !== "true", path: "/" };
/** Whether to outlast this browser window. Set before a sign-in that finishes later, by email or with Google. */
export async function stayFor(stay: boolean) { (await cookies()).set(STAY, stay ? "1" : "0", { ...cookie, maxAge: 60 * 60 * 24 * 60 }); }
export async function keep(t: Tokens) {
  const jar = await cookies(), stay = jar.get(STAY)?.value !== "0", life = (n: number) => (stay ? { ...cookie, maxAge: n } : cookie);
  jar.set(AT, t.access_token, life(Math.max(60, t.expires_in - 30)));
  jar.set(RT, t.refresh_token, life(60 * 60 * 24 * 60));
}
export async function forget() { const jar = await cookies(); for (const c of [AT, RT, STAY, "hc_proof"]) jar.delete(c); }
export async function token(): Promise<string | null> {
  if (!accountsOn()) return null;
  const jar = await cookies(), at = jar.get(AT)?.value, rt = jar.get(RT)?.value;
  if (at) return at;
  if (!rt) return null;
  const r = await auth("token?grant_type=refresh_token", { method: "POST", json: { refresh_token: rt } });
  if (r.ok) { await keep(r.data); return r.data.access_token; }
  if (r.status < 500 && r.status !== 429) await forget();
  return null;
}
export interface Session { profile: Profile; email: string; pending: string | null; providers: string[] }
/** Who is signed in, checked with the auth server every time. The email never goes into the profile table. */
export async function session(): Promise<Session | null> {
  let t = await token();
  if (!t) return null;
  let r = await auth("user", { token: t });
  if (r.status === 401 || r.status === 403) {             // the short pass ran out early, or the session was ended elsewhere
    (await cookies()).delete(AT); t = await token();
    if (t) r = await auth("user", { token: t });
  }
  if (!r.ok) { if (r.status < 500 && r.status !== 429) await forget(); return null; }
  const u = r.data, m = u.user_metadata ?? {};
  let p = await rpc<Profile | null>("profile_get", { p_user: u.id });
  if (!p) {
    await rpc("profile_create", { p_user: u.id, p_name: `fan_${u.id.replace(/-/g, "").slice(0, 8)}` });
    const first = clean(m.first_name ?? m.given_name ?? (typeof (m.full_name ?? m.name) === "string" ? (m.full_name ?? m.name).split(" ")[0] : ""), 40);
    if (first) await rpc("profile_update", { p_user: u.id, p_changes: { first_name: first } });
    p = (await rpc<Profile>("profile_get", { p_user: u.id }));
  }
  return { profile: p!, email: u.email ?? "", pending: u.new_email || null, providers: Array.isArray(u.app_metadata?.providers) ? u.app_metadata.providers : [] };
}
export const currentUser = async (): Promise<Profile | null> => (await session())?.profile ?? null;
export async function mustSession() { return (await session()) ?? (() => { throw new HttpError(401, "Sign in first."); })(); }
/** Counts an attempt and refuses once there are too many. Only a hash of the name or address is stored. */
export async function limit(what: string, who: string, max: number, seconds: number, say = "Too many tries. Wait a few minutes and try again.") {
  const key = `${what}:${createHash("sha256").update(`${salt()}|${who}`).digest("hex").slice(0, 40)}`;
  if (!(await rpc<boolean>("rate_take", { p_key: key, p_max: max, p_seconds: seconds }))) throw new HttpError(429, say);
}
export async function mustUser() { return (await currentUser()) ?? (() => { throw new HttpError(401, "Sign in first."); })(); }
export const isPro = (p: Profile | null) => proOpen() || p?.plan === "pro";
/** Extra games are for people whose own account has Pro, even while the rest of Pro is open to everyone. */
export const gamesPro = (p: Profile | null) => p?.plan === "pro";
/** How much of something this person may use. Null is no limit, 0 is not included. Always worked out here, from the database. */
export const limitsFor = (p: Profile | null): Limits => ({ ...DEFAULTS[isPro(p) ? "pro" : "free"], ...(p && p.plan === (isPro(p) ? "pro" : "free") ? p.limits : null), practice: gamesPro(p) ? null : (p?.plan === "free" ? p.limits?.practice : undefined) ?? DEFAULTS.free.practice });
export const limitFor = (p: Profile | null, k: Limit) => limitsFor(p)[k];

// ---------------------------------------------------------------- membership settings

const cents = (x: string | undefined, d: number) => { const v = Number(x); return x && Number.isInteger(v) && v >= 0 && v < 100_000 ? v : d; };
export const prices = (): Prices => ({ month: cents(process.env.PRICE_MONTHLY, 999), year: cents(process.env.PRICE_YEARLY, 7999) });
/** Pretend payments, for trying the membership system. Never on the public site, whatever the setting says. */
export const billingTest = () => process.env.BILLING_TEST === "true" && process.env.VERCEL_ENV !== "production";
export interface Social { google: boolean; apple: boolean }
let social: { at: number; on: Social } | null = null;
/** Which other sign-ins are switched on in the Supabase project. Asked at most every ten minutes. */
export async function socialOn(): Promise<Social> {
  if (!accountsOn()) return { google: false, apple: false };
  if (!social || Date.now() - social.at > 600_000) {
    const old = social?.on ?? { google: false, apple: false };
    try { const r = await auth("settings"); social = r.ok ? { at: Date.now(), on: { google: r.data?.external?.google === true, apple: r.data?.external?.apple === true } } : { at: Date.now() - 540_000, on: old }; } catch { social = { at: Date.now() - 540_000, on: old }; }
  }
  return social.on;
}

// ---------------------------------------------------------------- rounds

let loaded: Promise<Bank> | null = null;
export const bank = () => (loaded ??= readFile(path.join(process.cwd(), "data", "bank.json"), "utf8").then((t) => JSON.parse(t) as Bank).catch((e) => { loaded = null; throw e; }));
const salt = () => createHash("sha256").update(process.env.DAILY_SECRET ?? process.env.SUPABASE_SECRET_KEY ?? "halfcourt").digest("hex");

const memo = new Map<string, Content>();
async function content(b: Bank, mode: Mode, r: Round): Promise<Content> {
  const k = `${mode}|${r.id}`;
  if (memo.has(k)) return memo.get(k)!;
  let c = build(b, mode, r.day ? salt() : r.seed, r.day, r.options);
  if (r.day && accountsOn()) c = await rpc<Content>("daily_content", { p_day: r.day, p_mode: mode, p_content: c });
  if (memo.size > 400) memo.clear();
  memo.set(k, c);
  return c;
}

interface Row { state: State; version: number; day: string | null; finished_at: string | null }
export interface Played { view: View; state: State; saved: boolean; daily: boolean; /** Badges earned with this move. */ earned?: string[] }

const marks = (v: View) => ({ p_hits: v.marks.filter((m) => m === "hit").length, p_asked: v.marks.length });
/** Works out someone's badges from what they have played, and keeps any new ones for good. */
export async function award(user: string): Promise<string[]> {
  const [list, saved] = await Promise.all([rpc<Result[]>("plays_list", { p_user: user }), rpc<Record<string, string>>("achievements_list", { p_user: user })]);
  const due = progress(list, etDay()).badges.filter((b) => b.earned && !saved[b.key]).map((b) => b.key);
  return due.length ? rpc<string[]>("achievements_add", { p_user: user, p_keys: due }) : [];
}

/**
 * Brings the rounds somebody played as a guest into their account. Every move is replayed here, so a made-up score is
 * refused. They count for streaks, badges and history, and never for a leaderboard, because a guest can start over.
 */
export async function importRounds(user: Profile, open: unknown, at: unknown): Promise<number> {
  if (typeof open !== "object" || !open) return 0;
  const b = await bank(), today = etDay(), when = (typeof at === "object" && at ? at : {}) as Record<string, unknown>;
  let n = 0;
  for (const [k, state] of Object.entries(open as Record<string, State>).slice(0, 80)) {
    const [mode, id] = k.split("|") as [Mode, string], r = parseRound(id ?? "");
    if (!r || !([...MODES, "survival"] as string[]).includes(mode) || (r.day && (mode === "survival" || r.day > today || r.day < FIRST_DAY))) continue;
    if (!r.day && !gamesPro(user) && (mode === "survival" || isCustom(r.options))) continue;
    if (!Array.isArray(state?.moves) || !state.moves.length || state.moves.length > 80) continue;
    try {
      const c = await content(b, mode, r);
      let s = start();
      for (const m of state.moves) s = step(b, c, s, m);
      const v = view(b, c, s), t = typeof when[k] === "string" ? Date.parse(when[k] as string) : NaN;
      if (await rpc<boolean>("play_import", { p_user: user.id, p_mode: mode, p_round: r.id, p_day: r.day, p_state: s, p_score: Math.min(100, v.score), p_done: v.done, ...marks(v), p_at: new Date(t > Date.parse("2026-12-01") && t < Date.now() ? t : Date.now()).toISOString() })) n++;
    } catch (e) { if (!(e instanceof PlayError)) throw e; }                 // a round that cannot be replayed is left behind
  }
  if (n) await award(user.id);
  return n;
}

/**
 * Opens a round, or makes one move in it. For members the state lives in the database and whatever the browser
 * sends is ignored. Guests carry their own state; it is replayed and checked here but never reaches a leaderboard.
 */
export async function playRound(input: { mode?: unknown; round?: unknown; action?: Action; state?: State }): Promise<Played> {
  const mode = input.mode as Mode, r = typeof input.round === "string" ? parseRound(input.round) : null;
  if (!r || !([...MODES, "survival"] as string[]).includes(mode)) throw new HttpError(404, "There is no such round.");
  const today = etDay(), user = await currentUser(), pro = gamesPro(user);
  if (r.day) {
    if (mode === "survival") throw new HttpError(404, "There is no such round.");
    if (r.day > today) throw new HttpError(404, "That challenge is not out yet.");
    if (r.day < FIRST_DAY) throw new HttpError(404, "The archive does not go back that far.");
  }
  const b = await bank();
  const row = user ? await rpc<Row | null>("play_get", { p_user: user.id, p_mode: mode, p_round: r.id }) : null;
  if (!row && !pro) {
    // A daily left open at midnight can still be finished by a guest the next day.
    if (r.day && r.day < today && !(r.day === addDays(today, -1) && input.state?.moves?.length)) throw new HttpError(402, "Past challenges are part of Pro.");
    if (mode === "survival" || isCustom(r.options)) throw new HttpError(402, mode === "survival" ? "Survival is part of Pro." : "Quizzes you set up are part of Pro.");
    if (!r.day && !user) throw new HttpError(401, "Sign in to play practice and friend rounds.");
    const allowed = limitFor(user, "practice");
    if (!r.day && user && allowed !== null && (await rpc<number>("practice_today", { p_user: user.id })) >= allowed) throw new HttpError(402, `That was your last practice round for today. Free accounts get ${allowed} a day, and Pro has no limit.`);
  }
  const c = await content(b, mode, r);
  let s: State = start();
  if (user) s = row?.state ?? s;
  else if (input.state) {
    if (!Array.isArray(input.state.moves) || input.state.moves.length > 80) throw new HttpError(400, "That saved round could not be read.");
    for (const m of input.state.moves) s = step(b, c, s, m);          // replay every move, so a made-up state is refused
  }
  if (input.action === undefined) return { view: view(b, c, s), state: s, saved: Boolean(user), daily: r.day === today };
  s = step(b, c, s, input.action);
  const v = view(b, c, s);
  if (user) {
    const ok = await rpc<boolean>("play_save", { p_user: user.id, p_mode: mode, p_round: r.id, p_daily: row ? row.day !== null : r.day === today, p_version: row?.version ?? 0, p_state: s, p_score: Math.min(100, v.score), p_done: v.done, ...marks(v) });
    if (!ok) throw new HttpError(409, "This round moved on in another tab. Reload to catch up.");
  }
  return { view: v, state: s, saved: Boolean(user), daily: r.day === today, ...(user && v.done && { earned: await award(user.id).catch((e) => { console.error(e); return []; }) }) };
}
