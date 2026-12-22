// Runs the real migration in an in-process Postgres and tries to break the rules.
import { test, before } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";

const db = new PGlite();
const zero = "0".repeat(64);
const row = (id, prev, hash, tip = "now() + interval '3 hours'", at = "now()") =>
  `(${id}, ${tip}, 1, 2, 0.6, 'v', ${at}, 'x', '${prev}', '${hash}')`;
const insert = (...rows) =>
  db.query(`insert into predictions (game_id, tip, home, away, home_prob, model_version, created_at, inputs_hash, prev_hash, hash) values ${rows.join(",")}`);

before(async () => {
  await db.exec("create role anon; create role authenticated; create role service_role bypassrls; grant usage on schema public to anon, authenticated, service_role;");
  await db.exec(readFileSync(new URL("../migrations/0001_init.sql", import.meta.url), "utf8"));
});

test("a batch of chained pre-game predictions is accepted", async () => {
  await insert(row(1, zero, "a"), row(2, "a", "b"), row(1, "b", "c"));
  const { rows } = await db.query("select hash from official_predictions where game_id = 1");
  assert.equal(rows[0].hash, "c");
});
test("a game that has started is rejected", () =>
  assert.rejects(insert(row(3, "c", "d", "now() - interval '1 minute'", "now() - interval '2 minutes'")), /already started/));
test("a backdated row is rejected", () =>
  assert.rejects(insert(row(3, "c", "d", "now() + interval '1 hour'", "now() - interval '1 day'")), /current time/));
test("a broken chain is rejected", () => assert.rejects(insert(row(3, "zzz", "d")), /prev_hash/));
test("rows cannot be updated, deleted or truncated", async () => {
  await assert.rejects(db.query("update predictions set home_prob = 0.9"), /append-only/);
  await assert.rejects(db.query("delete from predictions"), /append-only/);
  await assert.rejects(db.query("truncate predictions"), /append-only/);
});
test("visitors can read but not write", async () => {
  await db.exec("set role anon");
  try {
    assert.equal((await db.query("select count(*)::int n from predictions")).rows[0].n, 3);
    await assert.rejects(insert(row(4, "c", "e")), /permission denied/);
    await assert.rejects(db.query("insert into documents (key, payload) values ('x', '{}')"), /permission denied/);
  } finally { await db.exec("reset role"); }
});
test("the pipeline role can publish and append", async () => {
  await db.exec("set role service_role");
  try {
    await db.query("insert into documents (key, payload) values ('meta', '{}') on conflict (key) do update set payload = excluded.payload");
    await db.query("insert into documents (key, payload) values ('meta', '{\"a\":1}') on conflict (key) do update set payload = excluded.payload");
    await insert(row(5, "c", "f"));
  } finally { await db.exec("reset role"); }
});
