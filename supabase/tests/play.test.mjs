// Runs the real migrations in an in-process Postgres and tries to cheat.
import { test, before } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";

const db = new PGlite();
const [ann, bob, cat] = ["a", "b", "c"].map((x) => `${x.repeat(8)}-0000-4000-8000-000000000000`);
const one = async (sql, args = []) => Object.values((await db.query(sql, args)).rows[0])[0];
const save = (u, mode, round, daily, v, score, done) => one("select play_save($1,$2,$3,$4,$5,'{\"moves\":[1]}',$6,$7)", [u, mode, round, daily, v, score, done]);
let today;

before(async () => {
  await db.exec("create role anon; create role authenticated; create role service_role bypassrls; grant usage on schema public to anon, authenticated, service_role; create schema auth; create table auth.users (id uuid primary key); grant usage on schema auth to service_role;");
  for (const f of ["0001_init", "0002_play"]) await db.exec(readFileSync(new URL(`../migrations/${f}.sql`, import.meta.url), "utf8"));
  for (const [id, n] of [[ann, "Ann"], [bob, "Bob"], [cat, "Cat"]]) { await db.query("insert into auth.users values ($1)", [id]); await db.query("select profile_create($1,$2)", [id, n]); }
  today = await one("select et_today()::text");
});

test("names are unique whatever the capitals, and must be plain", async () => {
  assert.equal(await one("select name_taken('ANN')"), true);
  const id = "dddddddd-0000-4000-8000-000000000000";
  await db.query("insert into auth.users values ($1)", [id]);
  await assert.rejects(db.query("select profile_create($1,'ann')", [id]), /unique|duplicate/);
  await assert.rejects(db.query("select profile_create($1,'<b>x</b>')", [id]), /check/);
});

test("the first daily stored is the one everybody gets, and it is frozen", async () => {
  assert.deepEqual(await one("select daily_content($1,'trivia','{\"n\":1}')", [today]), { n: 1 });
  assert.deepEqual(await one("select daily_content($1,'trivia','{\"n\":2}')", [today]), { n: 1 });
  await assert.rejects(db.query("update daily_challenges set content = '{}'"), /cannot be changed/);
  await assert.rejects(db.query("delete from daily_challenges"), /cannot be changed/);
  await assert.rejects(db.query("select daily_content((et_today() + 1)::date,'trivia','{}')"), /not yet/);
});

test("a round can only be submitted once", async () => {
  assert.equal(await save(ann, "trivia", today, true, 0, 10, false), true);
  assert.equal(await save(ann, "trivia", today, true, 0, 100, true), false, "a second start is ignored");
  assert.equal(await save(ann, "trivia", today, true, 1, 70, true), true);
  assert.equal(await save(ann, "trivia", today, true, 1, 100, true), false, "a stale move is ignored");
  assert.equal(await save(ann, "trivia", today, true, 2, 100, true), false, "a finished round is closed");
  await assert.rejects(db.query("update plays set score = 100, version = version + 1 where user_id = $1", [ann]), /already finished/);
  await assert.rejects(db.query("insert into plays (user_id, mode, round, day, state, score, finished_at) values ($1,'trivia',$2::text,$2::text::date,'{}',100,now())", [ann, today]), /duplicate|unique/);
  assert.equal(await one("select score from plays where user_id = $1", [ann]), 70);
});

test("old, future and impossible results are refused", async () => {
  await assert.rejects(save(bob, "grid", "2026-01-01", true, 0, 100, true), /own day/);
  await assert.rejects(save(bob, "grid", "2099-01-01", true, 0, 100, true), /own day/);
  await assert.rejects(save(bob, "grid", today, true, 0, 101, true), /check/);
  assert.equal(await save(bob, "grid", "2026-01-01", false, 0, 100, true), true, "the archive can be played");
});

test("leaderboards rank dailies only, share ties and respect the friends filter", async () => {
  await save(bob, "trivia", today, true, 0, 70, true);
  await save(cat, "trivia", today, true, 0, 90, true);
  await save(cat, "grid", today, true, 0, 50, false);
  const all = await one("select leaderboard($1,$1,null,$2,false)", [today, ann]);
  assert.deepEqual(all.rows.map((r) => [r.rank, r.name, r.score]), [[1, "Cat", 90], [2, "Ann", 70], [2, "Bob", 70]], "the unfinished grid and the archive round do not count");
  assert.equal(all.me.rank, 2); assert.equal(all.players, 3);
  assert.equal((await one("select leaderboard($1,$1,'grid',$2,false)", [today, ann])).rows.length, 0);
  assert.equal((await one("select leaderboard($1,$1,null,null,false)", [today])).me, null);
  assert.deepEqual((await one("select leaderboard($1,$1,null,$2,true)", [today, ann])).rows.map((r) => r.name), ["Ann"]);
  const code = await one("select friend_code from profiles where id = $1", [cat]);
  assert.equal(await one("select friend_add($1,$2)", [ann, code.toLowerCase()]), "sent");
  assert.equal(await one("select friend_add($1,$2)", [ann, code]), "already");
  assert.equal(await one("select friend_add($1,$2)", [cat, code]), "self");
  assert.equal(await one("select friend_add($1,'NOPE')", [ann]), "unknown");
  assert.deepEqual((await one("select leaderboard($1,$1,null,$2,true)", [today, ann])).rows.map((r) => r.name), ["Ann"], "not until she accepts");
  await db.query("select friend_answer($1,'ann',true)", [cat]);
  assert.deepEqual((await one("select leaderboard($1,$1,null,$2,true)", [today, ann])).rows.map((r) => r.name), ["Cat", "Ann"]);
  assert.deepEqual(await one("select friends_list($1)", [ann]), [{ name: "Cat", state: "friend" }]);
  await db.query("select friend_answer($1,'Cat',false)", [ann]);
  assert.deepEqual(await one("select friends_list($1)", [cat]), []);
});

test("a friend round shows other scores only after you finish it", async () => {
  await save(ann, "trivia", "r-abcdef", false, 0, 80, true);
  assert.deepEqual(await one("select round_board($1,'trivia','r-abcdef')", [bob]), []);
  await save(bob, "trivia", "r-abcdef", false, 0, 60, true);
  assert.deepEqual((await one("select round_board($1,'trivia','r-abcdef')", [bob])).map((r) => [r.name, r.score, r.me]), [["Ann", 80, false], ["Bob", 60, true]]);
  assert.equal(await one("select practice_today($1)", [ann]), 1);
});

test("visitors and signed-in browsers cannot reach any of it directly", async () => {
  for (const role of ["anon", "authenticated"]) {
    await db.exec(`set role ${role}`);
    try {
      for (const t of ["profiles", "daily_challenges", "plays", "friendships"]) await assert.rejects(db.query(`select * from ${t}`), /permission denied/);
      await assert.rejects(save(ann, "duel", today, true, 0, 100, true), /permission denied/);
      await assert.rejects(db.query("select daily_content($1,'trivia','{}')", [today]), /permission denied/);
    } finally { await db.exec("reset role"); }
  }
});

test("the site's own key can do its job, and deleting an account removes everything", async () => {
  await db.exec("set role service_role");
  try { assert.equal(await save(bob, "duel", today, true, 0, 25, true), true); assert.equal((await one("select plays_list($1)", [bob])).length, 4); }
  finally { await db.exec("reset role"); }
  await db.query("delete from auth.users where id = $1", [bob]);
  assert.equal(await one("select count(*)::int from plays where user_id = $1", [bob]), 0);
});
