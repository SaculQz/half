import { test } from "node:test";
import assert from "node:assert/strict";
import { AVATARS, BANNERS, clean, emailOk, inside, nameProblem, passwordProblem, similar, strength, SHOW, switches, withParam } from "./rules.ts";

test("usernames", () => {
  for (const n of ["ann", "Dunk_King", "a1234567890_1234"]) assert.equal(nameProblem(n), null, n);
  for (const n of ["ab", "a".repeat(17), "no space", "é_é", "<b>x</b>", "Halfcourt", "real_admin"]) assert.ok(nameProblem(n), n);
  for (const w of ["ann", "a".repeat(16), "!!", "名前", "x_", "admin"]) for (const s of similar(w, 12345)) assert.equal(nameProblem(s), null, `${w} -> ${s}`);
  assert.ok(similar("ann", 7).length >= 4);
});
test("typed names are tidied", () => {
  assert.equal(clean("  Ann \u202e\u0000 <b>B</b> ", 30), "Ann bB/b"); assert.equal(clean("x".repeat(50), 30).length, 30); assert.equal(clean(7, 5), ""); assert.equal(clean("José", 10), "José");
});
test("passwords", () => {
  assert.equal(strength("short").score, 0); assert.equal(strength("password2026!").score, 1); assert.equal(strength("aaaaaaaaaaaa").score, 1);
  assert.equal(strength("lucas-river-9", ["Lucas"]).score, 1); assert.equal(strength("River-Lamp-42-hoop").score, 4); assert.ok(strength("riverlamp").score < 3);
  assert.ok(passwordProblem("password1")); assert.ok(passwordProblem("a".repeat(73))); assert.equal(passwordProblem("River-Lamp-42"), null);
});
test("email addresses", () => { assert.ok(emailOk("a.b+c@example.co")); for (const e of ["a@b", "a b@c.com", "<a@b.com>", "@x.com", ""]) assert.ok(!emailOk(e), e); });
test("people are only ever sent back to a page on this site", () => {
  assert.equal(inside("/games/123?x=1"), "/games/123?x=1");
  for (const x of ["https://evil.example", "//evil.example", "/\\evil.example", "/api/auth", "javascript:alert(1)", "/a\nb", null]) assert.equal(inside(x), "/", String(x));
  assert.equal(withParam("/play?r=1", "auth", "done"), "/play?r=1&auth=done");
});
test("switches keep only known names with true or false", () => assert.deepEqual(switches({ stats: false, plan: true, team: "yes", constructor: true }, SHOW), { stats: false }));
test("every look has its own name", () => { for (const l of [AVATARS, BANNERS]) assert.equal(new Set(l.map((x) => x.key)).size, l.length); });
