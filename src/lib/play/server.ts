import "server-only";
import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { cookies } from "next/headers";
import { DEFAULTS, type Limit, type Limits, type Prices } from "../plans";
import { build, PlayError, start, step, view } from "./engine";
import { addDays, etDay, FIRST_DAY, isCustom, parseRound, type Round } from "./rounds";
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
export interface Profile { id: string; username: string; plan: "free" | "pro"; friend_code: string; created_at: string; limits?: Partial<Limits>; membership?: Membership | null }
const AT = "hc_at", RT = "hc_rt";
export async function auth(p: string, init: { method?: string; token?: string; json?: unknown; admin?: boolean } = {}) {
  const key = init.admin ? process.env.SUPABASE_SECRET_KEY! : process.env.SUPABASE_PUBLISHABLE_KEY!;
  const bearer = init.token ?? (key.startsWith("sb_") ? null : key);
  const r = await fetch(url(`/auth/v1/${p}`), { method: init.method ?? "GET", cache: "no-store", signal: AbortSignal.timeout(10_000), headers: { apikey: key, "Content-Type": "application/json", ...(bearer && { Authorization: `Bearer ${bearer}` }) }, body: init.json ? JSON.stringify(init.json) : undefined });
  const t = await r.text();
  let d: any = null;
  try { d = t ? JSON.parse(t) : null; } catch { /* not JSON: treated as an outage below */ }
  return { ok: r.ok, status: r.status, data: d };
}
export async function keep(t: Tokens) {
  const jar = await cookies(), o = { httpOnly: true, sameSite: "lax" as const, secure: process.env.NODE_ENV === "production" && process.env.COOKIE_INSECURE !== "true", path: "/" };
  jar.set(AT, t.access_token, { ...o, maxAge: Math.max(60, t.expires_in - 30) });
  jar.set(RT, t.refresh_token, { ...o, maxAge: 60 * 60 * 24 * 60 });
}
export async function forget() { const jar = await cookies(); jar.delete(AT); jar.delete(RT); }
export async function token(): Promise<string | null> {
  if (!accountsOn()) return null;
  const jar = await cookies(), at = jar.get(AT)?.value, rt = jar.get(RT)?.value;
  if (at) return at;
  if (!rt) return null;
  const r = await auth("token?grant_type=refresh_token", { method: "POST", json: { refresh_token: rt } });
  if (r.ok) { await keep(r.data); return r.data.access_token; }
  if (r.status < 500) await forget();
  return null;
}
/** The signed-in player, checked with the auth server every time. */
export async function currentUser(): Promise<Profile | null> {
  const t = await token();
  if (!t) return null;
  const r = await auth("user", { token: t });
  if (!r.ok) { if (r.status < 500) await forget(); return null; }
  const p = await rpc<Profile | null>("profile_get", { p_user: r.data.id });
  return p ?? rpc<Profile>("profile_create", { p_user: r.data.id, p_name: safeName(r.data.user_metadata?.username, r.data.id) });
}
const safeName = (n: unknown, id: string) => (typeof n === "string" && /^[A-Za-z0-9_]{3,16}$/.test(n) ? n : `fan_${id.replace(/-/g, "").slice(0, 8)}`);
export async function mustUser() { return (await currentUser()) ?? (() => { throw new HttpError(401, "Sign in first."); })(); }
export const isPro = (p: Profile | null) => proOpen() || p?.plan === "pro";
/** How much of something this person may use. Null is no limit, 0 is not included. Always worked out here, from the database. */
export const limitsFor = (p: Profile | null): Limits => ({ ...DEFAULTS[isPro(p) ? "pro" : "free"], ...(p && p.plan === (isPro(p) ? "pro" : "free") ? p.limits : null) });
export const limitFor = (p: Profile | null, k: Limit) => limitsFor(p)[k];

// ---------------------------------------------------------------- membership settings

const cents = (x: string | undefined, d: number) => { const v = Number(x); return x && Number.isInteger(v) && v >= 0 && v < 100_000 ? v : d; };
export const prices = (): Prices => ({ month: cents(process.env.PRICE_MONTHLY, 999), year: cents(process.env.PRICE_YEARLY, 7999) });
/** Pretend payments, for trying the membership system. Never on the public site, whatever the setting says. */
export const billingTest = () => process.env.BILLING_TEST === "true" && process.env.VERCEL_ENV !== "production";
let google: { at: number; on: boolean } | null = null;
/** Is Google sign-in switched on in the Supabase project? Asked at most every ten minutes. */
export async function googleOn(): Promise<boolean> {
  if (!accountsOn()) return false;
  if (!google || Date.now() - google.at > 600_000) {
    try { const r = await auth("settings"); google = { at: Date.now(), on: r.ok && r.data?.external?.google === true }; } catch { google = { at: Date.now() - 540_000, on: false }; }
  }
  return google.on;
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
export interface Played { view: View; state: State; saved: boolean; daily: boolean }

/**
 * Opens a round, or makes one move in it. For members the state lives in the database and whatever the browser
 * sends is ignored. Guests carry their own state; it is replayed and checked here but never reaches a leaderboard.
 */
export async function playRound(input: { mode?: unknown; round?: unknown; action?: Action; state?: State }): Promise<Played> {
  const mode = input.mode as Mode, r = typeof input.round === "string" ? parseRound(input.round) : null;
  if (!r || !([...MODES, "survival"] as string[]).includes(mode)) throw new HttpError(404, "There is no such round.");
  const today = etDay(), user = await currentUser(), pro = isPro(user);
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
    if (mode === "survival" || isCustom(r.options)) throw new HttpError(402, "This is part of Pro.");
    if (!r.day && !user) throw new HttpError(401, "Sign in to play practice and friend rounds.");
    const allowed = limitFor(user, "practice");
    if (!r.day && user && allowed !== null && (await rpc<number>("practice_today", { p_user: user.id })) >= allowed) throw new HttpError(402, `Free accounts get ${allowed} practice rounds a day. Pro has no limit.`);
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
    const ok = await rpc<boolean>("play_save", { p_user: user.id, p_mode: mode, p_round: r.id, p_daily: row ? row.day !== null : r.day === today, p_version: row?.version ?? 0, p_state: s, p_score: Math.min(100, v.score), p_done: v.done });
    if (!ok) throw new HttpError(409, "This round moved on in another tab. Reload to catch up.");
  }
  return { view: v, state: s, saved: Boolean(user), daily: r.day === today };
}
