import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { CATEGORIES, filterGems, type GemFilter, type GemsDoc } from "./gems.ts";

const file = new URL("../../data/snapshot/gems.json", import.meta.url);
const all: GemFilter = { category: "all", team: 0, pos: "", age: "", minutes: "", sort: "score" };

test("published gems obey their own rules", { skip: !existsSync(file) }, () => {
  const doc: GemsDoc = JSON.parse(readFileSync(file, "utf8"));
  assert.ok(Math.abs(Object.values(doc.weights).reduce((a, b) => a + b) - 1) < 1e-9);
  for (const p of doc.players) {
    assert.ok(p.gp >= doc.rules.games && p.min >= doc.rules.minutes, p.name);
    assert.ok(p.score >= 0 && p.score <= 100);
    const raw = Object.entries(doc.weights).reduce((s, [k, w]) => s + w * (p.parts[k as keyof typeof p.parts] ?? 50), 0);
    assert.ok(Math.abs(50 + ((raw - 50) * p.min) / (p.min + 250) - p.score) <= 1.1, `${p.name}: the shown parts must add up to the shown score`);
    for (const t of p.tags) assert.ok(p.lines[t], `${p.name} has no line for ${t}`);
    if (p.star) assert.equal(p.tags.length, 0);
  }
  for (const c of CATEGORIES) for (const p of filterGems(doc.players, { ...all, category: c.key })) assert.ok(p.tags.includes(c.key) && !p.star);
  assert.ok(filterGems(doc.players, { ...all, age: "22", pos: "G" }).every((p) => p.age! <= 22 && p.pos.includes("G")));
});
