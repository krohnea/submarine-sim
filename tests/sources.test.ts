/**
 * sources.test.ts — checks the shared source list (src/sources/sources.ts):
 * every entry is well formed, so the Manual's footnotes can cite sources by
 * id safely.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { SOURCES, sourceById } from "../src/sources/sources.ts";

const VERDICTS = new Set(["verified", "weak", "fix", "not-opened"]);

test("source ids are unique, lowercase with hyphens, and sorted", () => {
  const ids = SOURCES.map((s) => s.id);
  assert.equal(new Set(ids).size, ids.length, "duplicate id");
  for (const id of ids) assert.match(id, /^[a-z0-9]+(-[a-z0-9]+)*$/, id);
  assert.deepEqual([...ids].sort(), ids, "not sorted by id");
});

test("every source has the required fields in the agreed form", () => {
  for (const s of SOURCES) {
    assert.ok(s.title.trim(), `${s.id}: title`);
    assert.ok(s.howGameUses.trim(), `${s.id}: howGameUses`);
    assert.ok(VERDICTS.has(s.verdict), `${s.id}: verdict ${s.verdict}`);
    if (s.year !== undefined) assert.ok(Number.isInteger(s.year) && s.year > 1800 && s.year < 2100, `${s.id}: year`);
    if (s.link !== undefined) assert.match(s.link, /^https:\/\//, `${s.id}: link`);
    for (const a of s.authors) assert.ok(a.trim(), `${s.id}: empty author`);
  }
});

test("sourceById finds a source and returns undefined for an unknown id", () => {
  assert.equal(sourceById("hildebrand-2021")?.year, 2021);
  assert.equal(sourceById("no-such-source"), undefined);
});

test("no source is another game", () => {
  // Standing rule: the game is built on real-world sources only.
  for (const s of SOURCES) assert.doesNotMatch(`${s.title} ${s.publishedIn ?? ""}`, /video game|dangerous waters|vtol vr/i, s.id);
});
