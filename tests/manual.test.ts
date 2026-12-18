/**
 * manual.test.ts — automatic checks for the in-game Manual's text.
 *
 * Plain-language summary:
 *   Checks that the Manual's text (src/manual/manual.md) turns into the
 *   Manual correctly: every "###" topic becomes a topic that opens and
 *   closes, the sections are all there in the right order (How to play,
 *   Running a sub and a mission, The real science, Sources), formatting
 *   works, and no link becomes clickable (the offline game must never
 *   connect to the internet, even when a player clicks something).
 *   Run with:  npm test
 */

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { blocksToHtml, inline, manualToHtml } from "../src/manual/markdown.ts";

const text = readFileSync("src/manual/manual.md", "utf8");

test("every ### heading in manual.md becomes one clickable topic", () => {
  const { html, topicCount } = manualToHtml(text);
  const headings = text.replace(/<!--[\s\S]*?-->/g, "").match(/^### /gm)!.length;
  // +1: the Sources section has no ### topics, so it folds up as one topic.
  assert.equal(topicCount, headings + 1);
  assert.equal(html.match(/<details class="m-topic"/g)!.length, topicCount);
});

test("the Manual's sections are How to play, Running a sub, The real science, then Sources", () => {
  const { sections } = manualToHtml(text);
  assert.deepEqual(
    sections.map((s) => s.title),
    ["A. How to play", "B. Running a sub and a mission", "C. The real science", "Sources"],
  );
});

test("links are shown as text with the address, never as clickable links", () => {
  assert.equal(inline("[NOAA](https://example.org/a)"), 'NOAA <span class="m-url">https://example.org/a</span>');
  const { html } = manualToHtml(text);
  assert.ok(!/<a\s/i.test(html), "no <a> elements");
  assert.ok(!/(href|src)=/i.test(html), "no href or src attributes");
});

test("bold, italic, code, lists and tables are converted", () => {
  assert.equal(inline("**Ping** *now* `P`"), "<b>Ping</b> <i>now</i> <code>P</code>");
  assert.equal(inline("a < b & c"), "a &lt; b &amp; c");
  assert.equal(inline("so you know _why_ it is"), "so you know <i>why</i> it is");
  assert.equal(inline("snake_case_name stays"), "snake_case_name stays");
  assert.equal(blocksToHtml(["- one", "- two"]), "<ul><li>one</li><li>two</li></ul>");
  assert.equal(blocksToHtml(["1. one", "2. two"]), "<ol><li>one</li><li>two</li></ol>");
  assert.equal(
    blocksToHtml(["| Key | Action |", "| --- | --- |", "| P | Ping |"]),
    "<table><thead><tr><th>Key</th><th>Action</th></tr></thead><tbody><tr><td>P</td><td>Ping</td></tr></tbody></table>",
  );
});

test("the comment at the top of manual.md is not shown to players", () => {
  const { html } = manualToHtml(text);
  assert.ok(!html.includes("Rules for this file"));
});
