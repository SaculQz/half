import assert from "node:assert/strict";
import { test } from "node:test";
import { headline, lead, missed, project } from "./projection.ts";

test("a projection names the right side and stays in whole points", () => {
  const p = project({ home: 2.7, within: 18 }); assert.equal(headline(p, "Thunder", "Pistons"), "Thunder by 3"); assert.equal(lead(p.low, "Thunder", "Pistons"), "Pistons by 15"); assert.equal(lead(p.high, "Thunder", "Pistons"), "Thunder by 21");
  assert.equal(headline(project({ home: -6.2, within: 18 }), "Thunder", "Pistons"), "Pistons by 6"); assert.equal(headline(project({ home: -0.3, within: 18 }), "Thunder", "Pistons"), "Dead even");
});
test("the miss is measured from what was shown", () => {
  assert.equal(missed({ home: 2.7, within: 18 }, 100, 97), "exactly right"); assert.equal(missed({ home: 2.7, within: 18 }, 97, 100), "6 points off"); assert.equal(missed({ home: 2.7, within: 18 }, 104, 100), "1 point off");
});
