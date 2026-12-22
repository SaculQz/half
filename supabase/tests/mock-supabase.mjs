// A stand-in for Supabase on localhost: the real migrations in an in-process Postgres, plus the few auth calls the site
// makes. For trying accounts and leaderboards without a Supabase project:  node supabase/tests/mock-supabase.mjs
// then start the site with SUPABASE_URL=http://localhost:54321 SUPABASE_PUBLISHABLE_KEY=sb_pub SUPABASE_SECRET_KEY=sb_secret COOKIE_INSECURE=true
import { createServer } from "node:http";
import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";

const db = new PGlite();
await db.exec("create role anon; create role authenticated; create role service_role bypassrls; grant usage on schema public to anon, authenticated, service_role; create schema auth; create table auth.users (id uuid primary key); grant usage on schema auth to service_role;");
for (const f of ["0001_init", "0002_play"]) await db.exec(readFileSync(new URL(`../migrations/${f}.sql`, import.meta.url), "utf8"));
const users = new Map(), tokens = new Map(), refresh = new Map();
const session = (u) => { const a = randomUUID(), r = randomUUID(); tokens.set(a, u); refresh.set(r, u); return { access_token: a, refresh_token: r, expires_in: 3600, user: { id: u.id, user_metadata: u.meta } }; };

createServer(async (req, res) => {
  const u = new URL(req.url, "http://x"), send = (s, d) => { res.writeHead(s, { "Content-Type": "application/json" }); res.end(d === undefined ? "" : JSON.stringify(d)); };
  let raw = ""; for await (const c of req) raw += c;
  const body = raw ? JSON.parse(raw) : {}, me = tokens.get((req.headers.authorization ?? "").replace("Bearer ", "")), secret = req.headers.apikey === "sb_secret";
  try {
    if (u.pathname.startsWith("/rest/v1/rpc/")) {
      const fn = u.pathname.split("/").pop(), keys = Object.keys(body);
      if (!/^[a-z_]+$/.test(fn) || keys.some((k) => !/^p_[a-z]+$/.test(k))) return send(400, {});
      const args = keys.map((k) => (body[k] !== null && typeof body[k] === "object" ? JSON.stringify(body[k]) : body[k]));
      const out = await db.transaction(async (t) => { await t.exec(`set local role ${secret ? "service_role" : "anon"}`); return t.query(`select ${fn}(${keys.map((k, i) => `${k} => $${i + 1}`)}) as x`, args); });
      return send(200, out.rows[0].x === "" ? null : out.rows[0].x);
    }
    if (u.pathname === "/auth/v1/signup") {
      if (users.has(body.email)) return send(422, { error_code: "user_already_exists" });
      const x = { id: randomUUID(), email: body.email, password: body.password, meta: body.data }; users.set(body.email, x);
      await db.query("insert into auth.users values ($1)", [x.id]); return send(200, session(x));
    }
    if (u.pathname === "/auth/v1/token") {
      const x = u.searchParams.get("grant_type") === "password" ? users.get(body.email) : refresh.get(body.refresh_token);
      return x && (body.refresh_token || x.password === body.password) ? send(200, session(x)) : send(400, { error_code: "invalid_credentials" });
    }
    if (u.pathname === "/auth/v1/user") return me ? send(200, { id: me.id, user_metadata: me.meta }) : send(401, {});
    if (u.pathname === "/auth/v1/logout") { tokens.delete((req.headers.authorization ?? "").replace("Bearer ", "")); return send(204); }
    if (u.pathname.startsWith("/auth/v1/admin/users/") && secret) { const id = u.pathname.split("/").pop(); await db.query("delete from auth.users where id = $1", [id]); for (const [k, x] of users) if (x.id === id) users.delete(k); return send(200, {}); }
    if (u.pathname === "/sql" && process.env.MOCK_SQL) return send(200, (await db.query(body.q)).rows);
    send(404, {});
  } catch (e) { send(400, { message: String(e.message) }); }
}).listen(Number(process.env.PORT ?? 54321), () => console.log("mock Supabase ready"));
