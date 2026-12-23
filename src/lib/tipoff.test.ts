import { test } from "node:test";
import assert from "node:assert/strict";
import { tipoff, undecided } from "./tipoff.ts";
const G = "2026-12-24T00:30:00Z", D = "2026-12-23";                       // 7:30 PM Eastern on December 23
test("one tip-off, read in each visitor's own zone", () => {
  for (const [zone, time, name, day] of [["America/New_York", "7:30 PM", "EST", null], ["America/Chicago", "6:30 PM", "CST", null], ["America/Denver", "5:30 PM", "MST", null], ["America/Phoenix", "5:30 PM", "MST", null], ["America/Los_Angeles", "4:30 PM", "PST", null], ["Pacific/Honolulu", "2:30 PM", "HST", null], ["Europe/London", "12:30 AM", "GMT", "Thu, Dec 24"], ["Asia/Kolkata", "6:00 AM", "GMT+5:30", "Thu, Dec 24"], ["Asia/Tokyo", "9:30 AM", "GMT+9", "Thu, Dec 24"]] as const)
    assert.deepEqual(tipoff(G, zone, D), { time, zone: name, day }, zone);
});
test("daylight saving is followed in both places", () => {
  assert.equal(tipoff("2027-04-10T23:30:00Z", "America/Chicago").time, "6:30 PM"); assert.equal(tipoff("2027-04-10T23:30:00Z", "America/Chicago").zone, "CDT");
  assert.equal(tipoff("2027-03-20T00:00:00Z", "America/New_York").time, "8:00 PM"); assert.equal(tipoff("2027-03-20T00:00:00Z", "Europe/London").time, "12:00 AM", "Britain changes two weeks later");
  assert.equal(tipoff("2027-04-10T23:30:00Z", "America/Phoenix").time, "4:30 PM", "Arizona does not change");
});
test("before the zone is known, Eastern, and it says so", () => assert.deepEqual(tipoff(G, undefined, D), { time: "7:30 PM", zone: "ET", day: null }));
test("an undecided time is never shown as a real one", () => { assert.ok(undecided("2027-01-15T05:00:00Z")); assert.equal(tipoff("2027-01-15T05:00:00Z", "America/Chicago").time, null); assert.equal(tipoff("nonsense".replace("nonsense", "2027-04-15T04:00:00Z")).time, null); });
