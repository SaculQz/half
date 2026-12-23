// A stand-in for Supabase on localhost: the real migrations in an in-process Postgres, plus the auth calls the site makes,
// written to behave like github.com/supabase/auth (December 2026). For trying accounts without a Supabase project:
//   node supabase/tests/mock-supabase.mjs
// then start the site with SUPABASE_URL=http://localhost:54321 SUPABASE_PUBLISHABLE_KEY=sb_pub SUPABASE_SECRET_KEY=sb_secret COOKIE_INSECURE=true
// Nothing is emailed. Read the messages at http://localhost:54321/mail
import { createServer } from "node:http";
import { createHash, randomInt, randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";

const db = new PGlite();
await db.exec("create role anon; create role authenticated; create role service_role bypassrls; grant usage on schema public to anon, authenticated, service_role; create schema auth; create table auth.users (id uuid primary key); grant usage on schema auth to service_role;");
for (const f of ["0001_init", "0002_play", "0003_members", "0004_accounts"]) await db.exec(readFileSync(new URL(`../migrations/${f}.sql`, import.meta.url), "utf8"));
const SITE = process.env.MOCK_SITE ?? "http://localhost:3000", AUTO = process.env.MOCK_AUTOCONFIRM === "1";
const users = new Map(), sessions = new Map(), access = new Map(), refresh = new Map(), flows = new Map(), links = new Map(), mail = [];
const sha = (s) => createHash("sha256").update(s).digest("hex"), hash = (p) => sha(`salt|${p}`);          // like the real thing, no plain passwords
const now = () => Date.now(), byId = (id) => [...users.values()].find((x) => x.id === id);
const view = (u) => ({ id: u.id, email: u.email, new_email: u.newEmail, email_confirmed_at: u.confirmed ? "2026-01-01T00:00:00Z" : null, user_metadata: u.meta, app_metadata: { provider: u.providers[0], providers: u.providers } });
const session = (u, sid = randomUUID()) => { sessions.set(sid, u.id); const a = `${randomUUID()}.jwt`, r = randomUUID(); access.set(a, { sid, exp: now() + 3600e3 }); refresh.set(r, sid); return { access_token: a, refresh_token: r, expires_in: 3600, token_type: "bearer", user: view(u) }; };
const add = async (email, x) => { const u = { id: randomUUID(), email, meta: {}, providers: [], confirmed: false, ...x }; users.set(email, u); await db.query("insert into auth.users values ($1)", [u.id]); return u; };
/** One message with a code, a link for the site's own template, and the stock link that goes through this server. */
const send = (u, type, to, redirect, challenge) => {
  for (const [k, l] of links) if (l.user === u.id && l.type === type && l.to === to) links.delete(k);
  const code = String(randomInt(1e6)).padStart(6, "0"), th = (challenge ? "pkce_" : "") + sha(to + code).slice(0, 56);
  if (challenge) flows.set(`${u.id}|${type}`, { challenge, at: now() });
  links.set(th, { user: u.id, type, to, code, at: now() });
  mail.push({ to, type, code, confirm: `${SITE}/confirm?token_hash=${th}&type=${type}`, stock: `http://localhost:${process.env.PORT ?? 54321}/auth/v1/verify?token=${th}&type=${type}&redirect_to=${encodeURIComponent(redirect ?? SITE)}` });
};
/** Uses up a link or code. Returns the user, null when a second address still has to confirm, or undefined when it is no good. */
const use = (th, l) => {
  const u = l && byId(l.user); links.delete(th);
  if (!u || now() - l.at > 3600e3) return undefined;
  if (l.type === "email_change") { u.accepted = (u.accepted ?? 0) + 1; if (u.accepted < 2) return null; users.delete(u.email); u.email = u.newEmail; u.newEmail = undefined; u.accepted = 0; users.set(u.email, u); }
  u.confirmed = true;
  return u;
};

createServer(async (req, res) => {
  const u = new URL(req.url, "http://x"), say = (s, d) => { res.writeHead(s, { "Content-Type": "application/json" }); res.end(d === undefined ? "" : JSON.stringify(d)); }, go = (to) => { res.writeHead(303, { Location: to }); res.end(); };
  let raw = ""; for await (const c of req) raw += c;
  const body = raw ? JSON.parse(raw) : {}, bearer = (req.headers.authorization ?? "").replace("Bearer ", ""), pass = access.get(bearer), me = pass && pass.exp > now() && sessions.has(pass.sid) ? byId(sessions.get(pass.sid)) : null;
  const key = req.headers.apikey, secret = key === "sb_secret", p = u.pathname.replace("/auth/v1/", ""), back = u.searchParams.get("redirect_to"), bad = (s, error_code) => say(s, { code: s, error_code, msg: error_code });
  try {
    if (u.pathname === "/mail") return say(200, mail);
    if (u.pathname === "/sql" && process.env.MOCK_SQL) return say(200, (await db.query(body.q)).rows);
    if (u.pathname === "/expire" && process.env.MOCK_SQL) { for (const a of access.values()) a.exp = 0; return say(200, {}); }          // as if an hour had passed
    if (p === "verify" && req.method === "GET") {                       // the stock link: marks the address as confirmed, then hands over a code
      const th = u.searchParams.get("token"), l = links.get(th), x = l && l.type === u.searchParams.get("type") ? use(th, l) : undefined;
      if (x === undefined) return go(`${back}?error=access_denied&error_code=otp_expired&error_description=Email+link+is+invalid+or+has+expired`);
      if (x === null) return go(`${back}?message=Confirmation+link+accepted.+Please+proceed+to+confirm+link+sent+to+the+other+email`);
      const f = flows.get(`${x.id}|${l.type}`), code = randomUUID(); flows.set(code, { ...f, user: x.id });
      return go(`${back}?code=${code}`);
    }
    if (p === "authorize") {                                            // pretends Google or Apple said yes
      const who = u.searchParams.get("provider"), email = `${who}@example.com`, x = users.get(email) ?? await add(email, { meta: { full_name: "Gia Lopez" }, providers: [who], confirmed: true });
      const code = randomUUID(); flows.set(code, { user: x.id, challenge: u.searchParams.get("code_challenge"), at: now() });
      return go(`${back}?code=${code}`);
    }
    if (!secret && key !== "sb_pub") return say(401, { message: "No API key found in request" });
    if (u.pathname.startsWith("/rest/v1/rpc/")) {
      const fn = p.split("/").pop(), keys = Object.keys(body);
      if (!/^[a-z_]+$/.test(fn) || keys.some((k) => !/^p_[a-z]+$/.test(k))) return say(400, {});
      const args = keys.map((k) => (body[k] !== null && typeof body[k] === "object" ? JSON.stringify(body[k]) : body[k]));
      const out = await db.transaction(async (t) => { await t.exec(`set local role ${secret ? "service_role" : "anon"}`); return t.query(`select ${fn}(${keys.map((k, i) => `${k} => $${i + 1}`)}) as x`, args); });
      return say(200, out.rows[0].x === "" ? null : out.rows[0].x);
    }
    if (p === "settings") return say(200, { external: { google: process.env.MOCK_SOCIAL === "1", apple: process.env.MOCK_SOCIAL === "1", email: true }, mailer_autoconfirm: AUTO });
    if (p === "signup") {
      const have = users.get(body.email);
      if (have?.confirmed) return AUTO ? bad(422, "user_already_exists") : say(200, { ...view({ ...have, id: randomUUID(), providers: [] }), identities: [] });      // says nothing about the address being known
      const x = have ?? await add(body.email, { meta: body.data, providers: ["email"] }); x.pw = hash(body.password); x.meta = body.data;
      if (AUTO) { x.confirmed = true; return say(200, session(x)); }
      send(x, "signup", x.email, back, body.code_challenge); return say(200, view(x));
    }
    if (p === "resend") { const x = users.get(body.email); if (x && !x.confirmed) send(x, "signup", x.email, back, body.code_challenge); return say(200, {}); }
    if (p === "recover") { const x = users.get(body.email); if (x) send(x, "recovery", x.email, back, body.code_challenge); return say(200, {}); }
    if (p === "verify") {
      const th = body.token_hash ?? [...links].find(([, l]) => l.to === body.email && l.code === body.token)?.[0], l = links.get(th), type = body.type === "email" ? "signup" : body.type;
      const x = l && l.type === type ? use(th, l) : undefined;
      return x === undefined ? bad(403, "otp_expired") : x === null ? say(200, { msg: "Confirmation link accepted. Please proceed to confirm link sent to the other email", code: "200" }) : say(200, session(x));
    }
    if (p === "token") {
      const g = u.searchParams.get("grant_type");
      if (g === "pkce") {
        const f = flows.get(body.auth_code); flows.delete(body.auth_code);
        if (!f || !byId(f.user)) return bad(404, "flow_state_not_found");
        if (now() - f.at > 300e3) return bad(403, "flow_state_expired");                 // five minutes, counted from the request and not from the click
        return createHash("sha256").update(body.code_verifier).digest("base64url") === f.challenge ? say(200, session(byId(f.user))) : bad(400, "bad_code_verifier");
      }
      if (g === "refresh_token") { const sid = refresh.get(body.refresh_token); refresh.delete(body.refresh_token); return sessions.has(sid) ? say(200, session(byId(sessions.get(sid)), sid)) : bad(400, "refresh_token_not_found"); }
      const x = users.get(body.email);
      if (!x?.pw || x.pw !== hash(body.password)) return bad(400, "invalid_credentials");
      return x.confirmed ? say(200, session(x)) : bad(400, "email_not_confirmed");
    }
    if (p === "user") {
      if (!me) return bad(403, pass ? "session_not_found" : "bad_jwt");
      if (req.method === "GET") return say(200, view(me));
      if (body.password) { if (me.pw === hash(body.password)) return bad(422, "same_password"); me.pw = hash(body.password); if (!me.providers.includes("email")) me.providers.push("email"); }
      if (body.email && body.email !== me.email) { if (users.has(body.email)) return bad(422, "email_exists"); me.newEmail = body.email; me.accepted = 0; send(me, "email_change", me.email, back, body.code_challenge); send(me, "email_change", body.email, back, body.code_challenge); }
      return say(200, view(me));
    }
    if (p === "logout") {
      if (!me) return bad(403, "session_not_found");
      const scope = u.searchParams.get("scope") ?? "global";
      for (const [sid, id] of sessions) if (id === me.id && (scope === "global" || (scope === "local") === (sid === pass.sid))) sessions.delete(sid);
      return say(204);
    }
    if (p.startsWith("admin/users/") && secret) { const id = p.split("/").pop(), x = byId(id); if (!x) return bad(404, "user_not_found"); await db.query("delete from auth.users where id = $1", [id]); users.delete(x.email); for (const [s, i] of sessions) if (i === id) sessions.delete(s); return say(200, {}); }
    say(404, {});
  } catch (e) { say(400, { message: String(e.message) }); }
}).listen(Number(process.env.PORT ?? 54321), () => console.log("mock Supabase ready"));
