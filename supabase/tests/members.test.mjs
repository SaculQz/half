// Membership rules, checked on the real migrations.
import { test, before } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";

const db = new PGlite();
const [ann, bob] = ["a", "b"].map((x) => `${x.repeat(8)}-0000-4000-8000-000000000000`);
const one = async (sql, args = []) => Object.values((await db.query(sql, args)).rows[0])[0];
const plan = (u) => one("select plan_of($1)", [u]);
let n = 0;
const event = (u, kind, { at = `now() + interval '${++n} seconds'`, until = "now() + interval '30 days'", id = `evt_${++n}` } = {}) => one(`select billing_apply($1,$2,$3,true,${at},'month',${until},'sub_${u.slice(0, 1)}')`, [id, u, kind]);

before(async () => {
  await db.exec("create role anon; create role authenticated; create role service_role bypassrls; grant usage on schema public to anon, authenticated, service_role; create schema auth; create table auth.users (id uuid primary key); grant usage on schema auth to service_role;");
  for (const f of ["0001_init", "0002_play", "0003_members"]) await db.exec(readFileSync(new URL(`../migrations/${f}.sql`, import.meta.url), "utf8"));
  for (const [id, name] of [[ann, "Ann"], [bob, "Bob"]]) { await db.query("insert into auth.users values ($1)", [id]); await db.query("select profile_create($1,$2)", [id, name]); }
});

test("a membership opens Pro, a cancellation keeps it until the period ends", async () => {
  assert.equal(await plan(ann), "free");
  assert.equal(await event(ann, "cancel_scheduled"), "no membership");
  assert.equal(await event(ann, "started"), "ok");
  assert.equal(await plan(ann), "pro"); assert.equal(await plan(bob), "free");
  assert.equal((await one("select profile_get($1)", [ann])).limits.practice, null);
  await event(ann, "cancel_scheduled");
  assert.equal(await plan(ann), "pro");
  await db.query("update memberships set current_until = now() - interval '1 minute' where user_id = $1", [ann]);
  assert.equal(await plan(ann), "free");
});

test("repeats and late messages change nothing", async () => {
  assert.equal(await event(ann, "renewed", { id: "evt_same" }), "ok");
  assert.equal(await event(ann, "ended", { id: "evt_same" }), "repeat");
  assert.equal(await event(ann, "ended", { at: "now() - interval '1 day'" }), "late");
  assert.equal(await plan(ann), "pro");
  await assert.rejects(event(ann, "free_forever"), /unknown event/);
});

test("a failed payment has three days of grace, and an ended membership has none", async () => {
  await event(ann, "payment_failed");
  await db.query("update memberships set current_until = now() - interval '2 days' where user_id = $1", [ann]);
  assert.equal(await plan(ann), "pro");
  await db.query("update memberships set current_until = now() - interval '4 days' where user_id = $1", [ann]);
  assert.equal(await plan(ann), "free");
  await event(ann, "started"); assert.equal(await plan(ann), "pro");
  await event(ann, "ended"); assert.equal(await plan(ann), "free");
});

test("saved items stop at the plan's limit, and the limit can be changed in the table", async () => {
  const save = (u, i) => one("select save_add($1,'comparison','x',$2)", [u, `c=${i}`]);
  for (const i of [1, 2, 3]) assert.equal(await save(bob, i), true);
  assert.equal(await save(bob, 4), false);
  assert.equal(await save(bob, 2), true, "saving the same thing again is fine");
  await db.query("update plan_limits set quota = 4 where plan = 'free' and feature = 'saved_comparison'");
  assert.equal(await save(bob, 4), true); assert.equal(await save(bob, 5), false);
  const id = (await one("select saves_list($1)", [bob]))[0].id;
  await db.query("select save_remove($1,$2)", [ann, id]);
  assert.equal((await one("select saves_list($1)", [bob])).length, 4, "nobody can delete someone else's");
  await db.query("select save_remove($1,$2)", [bob, id]);
  assert.equal((await one("select saves_list($1)", [bob])).length, 3);
});

test("daily allowances run out", async () => {
  assert.equal(await one("select use_quota($1,'reports')", [bob]), false);
  await db.query("update plan_limits set quota = 2 where plan = 'free' and feature = 'reports'");
  assert.deepEqual([await one("select use_quota($1,'reports')", [bob]), await one("select use_quota($1,'reports')", [bob]), await one("select use_quota($1,'reports')", [bob])], [true, true, false]);
  assert.equal(await one("select use_quota($1,'made_up')", [bob]), false);
});

test("favorites, renaming, and account deletion", async () => {
  await db.query("select favorite_set($1,'team',9,true)", [ann]); await db.query("select favorite_set($1,'player',201939,true)", [ann]);
  assert.deepEqual(await one("select favorites_list($1)", [ann]), { teams: [9], players: [201939] });
  assert.equal(await one("select profile_rename($1,'bob')", [ann]), false);
  assert.equal(await one("select profile_rename($1,'Annie')", [ann]), true);
  await db.query("delete from auth.users where id = $1", [ann]);
  assert.equal(await one("select count(*)::int from favorites"), 0); assert.equal(await one("select count(*)::int from memberships"), 0);
});

test("visitors and signed-in browsers can reach none of it", async () => {
  for (const role of ["anon", "authenticated"]) {
    for (const q of ["select * from memberships", "update plan_limits set quota = null", "insert into saves (user_id, kind, title, query) values (gen_random_uuid(), 'trade', 'x', 'y')", "select plan_of(gen_random_uuid())", "select billing_apply('evt_x', gen_random_uuid(), 'started', false, now(), 'year', now(), 'x')", "update profiles set plan = 'pro'"]) {
      await db.exec(`set role ${role}`);
      await assert.rejects(db.query(q), /permission denied/, `${role}: ${q}`);
      await db.exec("reset role");
    }
  }
});
