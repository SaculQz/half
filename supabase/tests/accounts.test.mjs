// Profiles, pictures, achievements, guest imports and limits, checked on the real migrations.
import { test, before } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";

const db = new PGlite();
const [ann, bob, cat] = ["a", "b", "c"].map((x) => `${x.repeat(8)}-0000-4000-8000-000000000000`);
const one = async (sql, args = []) => Object.values((await db.query(sql, args)).rows[0])[0];
const update = (u, x) => one("select profile_update($1,$2)", [u, JSON.stringify(x)]);
const get = (u) => one("select profile_get($1)", [u]);
const TABLES = ["profiles", "avatars", "achievements", "rate_limits", "plays", "friendships", "memberships", "favorites", "saves", "usage_days", "plan_limits", "billing_events", "daily_challenges"];

before(async () => {
  // Supabase gives these roles default access to every new object, so the migrations have to take it away.
  await db.exec("create role anon; create role authenticated; create role service_role bypassrls; grant usage on schema public to anon, authenticated, service_role; alter default privileges in schema public grant all on tables to anon, authenticated, service_role; alter default privileges in schema public grant execute on functions to anon, authenticated, service_role; create schema auth; create table auth.users (id uuid primary key); grant usage on schema auth to service_role;");
  for (const f of ["0001_init", "0002_play", "0003_members", "0004_accounts"]) await db.exec(readFileSync(new URL(`../migrations/${f}.sql`, import.meta.url), "utf8"));
  for (const [id, name] of [[ann, "Ann"], [bob, "Bob"], [cat, "Cat"]]) { await db.query("insert into auth.users values ($1)", [id]); await db.query("select profile_create($1,$2)", [id, name]); }
});

test("profiles start private, unfinished and free", async () => {
  const p = await get(ann);
  assert.equal(p.is_public, false); assert.equal(p.onboarded_at, null); assert.equal(p.pro_intro_at, null); assert.equal(p.plan, "free"); assert.equal(p.prefs.news, false);
  assert.equal(await one("select profile_public('ann')"), null);
});

test("usernames are unique whatever the capitals, at the table itself", async () => {
  assert.equal(await update(ann, { username: "BOB" }), "taken");
  await assert.rejects(db.query("update profiles set username = 'bOb' where id = $1", [ann]), /unique/);
  await assert.rejects(update(ann, { username: "no spaces" }), /check/);
  assert.deepEqual(await one("select names_free($1,$2)", [ann, '["bob","ann","dunk_king"]']), ["ann", "dunk_king"]);
  assert.deepEqual(await one("select names_free(null,$1)", ['["ann","dunk_king"]']), ["dunk_king"]);
});

test("nobody can give themselves Pro, or touch a field that is not theirs to change", async () => {
  for (const x of [{ plan: "pro" }, { id: bob }, { friend_code: "AAAA" }, { created_at: "2020-01-01" }, { display_name: "x", plan: "pro" }]) await assert.rejects(update(ann, x), /cannot be changed/);
  assert.equal((await get(ann)).plan, "free");
});

test("one person's change leaves everyone else alone", async () => {
  const b = await get(bob);
  assert.equal(await update(ann, { first_name: "Ann", display_name: "Ann B", favorite_team: 13, show: { stats: false }, prefs: { news: true } }), "ok");
  const a = await get(ann);
  assert.equal(a.favorite_team, 13); assert.equal(a.show.stats, false); assert.equal(a.show.team, true); assert.equal(a.prefs.news, true); assert.equal(a.prefs.streak, true);
  assert.deepEqual(await get(bob), b);
  assert.equal(await update(ann, { favorite_team: null }), "ok"); assert.equal((await get(ann)).favorite_team, null);
  await assert.rejects(update(ann, { favorite_team: 31 }), /check/);
});

test("onboarding and the Pro introduction are recorded once", async () => {
  await update(ann, { onboarded: true, intro: true });
  const a = await get(ann); assert.ok(a.onboarded_at && a.terms_at && a.pro_intro_at);
  await db.query("select pg_sleep(0.01)"); await update(ann, { onboarded: true, intro: true });
  const b = await get(ann); assert.equal(b.onboarded_at, a.onboarded_at); assert.equal(b.pro_intro_at, a.pro_intro_at);
});

test("a picture is seen by its owner, and by others only when the profile is public", async () => {
  const img = Buffer.alloc(300, 7).toString("base64");
  assert.equal(await update(ann, { avatar: "photo" }), "no picture");
  const id = await one("select avatar_set($1,$2)", [ann, img]), see = (v) => one("select avatar_get($1,$2)", [id, v]);
  assert.equal((await get(ann)).avatar, "photo");
  assert.ok(await see(ann)); assert.equal(await see(bob), null); assert.equal(await see(null), null);
  await update(ann, { is_public: true }); assert.ok(await see(null));
  assert.notEqual(await one("select avatar_set($1,$2)", [ann, img]), id, "a new picture gets a new address"); assert.equal(await see(ann), null);
  await db.query("select avatar_remove($1)", [ann]); assert.equal((await get(ann)).avatar, "ball");
  await assert.rejects(db.query("select avatar_set($1,$2)", [ann, Buffer.alloc(200_001).toString("base64")]), /check/);
});

test("achievements are added once and cannot be taken away", async () => {
  assert.deepEqual((await one("select achievements_add($1,$2)", [ann, '["tipoff","nerd"]'])).sort(), ["nerd", "tipoff"]);
  assert.deepEqual(await one("select achievements_add($1,$2)", [ann, '["tipoff","perfect"]']), ["perfect"]);
  assert.deepEqual(Object.keys(await one("select achievements_list($1)", [ann])).sort(), ["nerd", "perfect", "tipoff"]);
  assert.deepEqual(await one("select achievements_list($1)", [bob]), {});
  await db.exec("set role service_role");
  await assert.rejects(db.query("delete from achievements"), /permission denied/); await assert.rejects(db.query("update achievements set key = 'x'"), /permission denied/);
  await db.exec("reset role");
});

const today = () => one("select et_today()::text");
const guest = (u, day, mode = "trivia", score = 100) => one("select play_import($1,$2,$3,$4,'{\"moves\":[]}',$5,true,10,10,now())", [u, mode, day, day, score]);
test("guest rounds count for history but never for a leaderboard, and only once", async () => {
  const d = await today();
  assert.equal(await guest(bob, d), true); assert.equal(await guest(bob, d), false);
  const list = await one("select plays_list($1)", [bob]); assert.equal(list[0].day, d); assert.equal(list[0].hits, 10);
  assert.equal((await one("select leaderboard($1,$1,null,$2,false)", [d, bob])).players, 0);
  await assert.rejects(guest(bob, "2030-01-01"), /not the day/);
  // Having played it as a guest, it cannot be played again for the leaderboard.
  assert.equal(await one("select play_save($1,'trivia',$2,true,0,'{}',100,true,10,10)", [bob, d]), false);
});

test("leaderboards leave out people who opted out, and rankings match them", async () => {
  const d = await today(), play = (u, s) => one("select play_save($1,'duel',$2,true,0,'{}',$3,true,1,1)", [u, d, s]);
  await play(ann, 50); await play(cat, 80);
  const b = await one("select leaderboard($1,$1,null,$2,false)", [d, ann]);
  assert.deepEqual(b.rows.map((r) => [r.name, r.rank, r.open]), [["Cat", 1, false], ["Ann", 2, true]]);
  assert.equal((await one("select ranks_of($1)", [ann])).day.rank, 2);
  await update(cat, { on_boards: false });
  assert.equal((await one("select ranks_of($1)", [ann])).day.rank, 1); assert.equal((await one("select ranks_of($1)", [cat])).all.rank, null);
});

test("attempts run out, and the window reopens", async () => {
  const take = () => one("select rate_take('signin:abcdef',2,60)");
  assert.deepEqual([await take(), await take(), await take()], [true, true, false]);
  await db.query("update rate_limits set since = now() - interval '61 seconds'"); assert.equal(await take(), true);
});

test("visitors and signed-in browsers can reach no table and no function", async () => {
  const fns = (await db.query("select oid::regprocedure::text as f from pg_proc where pronamespace = 'public'::regnamespace")).rows.map((r) => r.f);
  for (const role of ["anon", "authenticated"]) {
    for (const t of TABLES) for (const p of ["select", "insert", "update", "delete"]) assert.equal(await one("select has_table_privilege($1,$2,$3)", [role, t, p]), false, `${role} ${p} ${t}`);
    for (const f of fns) if (!/^(guard_|reject_|touch)/.test(f)) assert.equal(await one("select has_function_privilege($1,$2,'execute')", [role, f]), false, `${role} ${f}`);
  }
  for (const t of TABLES) assert.equal(await one("select relrowsecurity from pg_class where oid = $1::regclass", [t]), true, `${t} has row level security`);
});

test("deleting the account removes everything", async () => {
  await db.query("select avatar_set($1,$2)", [ann, Buffer.alloc(300).toString("base64")]);
  await db.query("delete from auth.users where id = $1", [ann]);
  for (const t of ["avatars", "achievements", "plays"]) assert.equal(await one(`select count(*)::int from ${t} where user_id = $1`, [ann]), 0, t);
  assert.equal(await get(ann), undefined ?? null);
});
