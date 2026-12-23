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
import { SOURCES } from "../src/sources/sources.ts";

const text = readFileSync("src/manual/manual.md", "utf8");

test("every ### heading in manual.md becomes one clickable topic", () => {
  const { html, topicCount } = manualToHtml(text);
  const headings = text.replace(/<!--[\s\S]*?-->/g, "").match(/^### /gm)!.length;
  // Plus one topic per source (the Sources tab is built from
  // src/sources/sources.ts), plus "Not Sourced Yet" when any claim has a [?] mark.
  const notSourced = text.includes("[?]") ? 1 : 0;
  assert.equal(topicCount, headings + SOURCES.length + notSourced);
  assert.equal(html.match(/<details class="m-topic/g)!.length, topicCount);
});

test("the Manual's sections are How to play, Running a sub, The real science, then Sources", () => {
  const { sections } = manualToHtml(text);
  assert.deepEqual(
    sections.map((s) => s.title),
    ["How to Play", "Running a Sub and a Mission", "The Real Science", "Sources"],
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

test("a list indented under an item becomes a list inside that item", () => {
  assert.equal(
    blocksToHtml(["- one", "  - inner a", "  - inner b", "- two"]),
    "<ul><li>one<ul><li>inner a</li><li>inner b</li></ul></li><li>two</li></ul>",
  );
});

test("every topic starts with a one-line takeaway", () => {
  const body = text.replace(/<!--[\s\S]*?-->/g, "");
  for (const m of body.matchAll(/^### (.+)\n\n(.+)$/gm)) {
    assert.match(m[2], /^\*\*[^*]+\*\*$/, `topic "${m[1]}" has no takeaway line`);
  }
  assert.ok(manualToHtml(text).html.includes('class="m-takeaway"'));
});

test("a [[figure: id | caption]] line becomes an empty picture box with its caption", () => {
  const html = blocksToHtml(["[[figure: waterfall | A **passing** ship.]]"]);
  assert.equal(
    html,
    '<figure class="m-fig" data-fig="waterfall"><div class="m-fig-art"></div><figcaption>A <b>passing</b> ship.</figcaption></figure>',
  );
});

test("every picture the Manual asks for exists, and every picture is used", async () => {
  const { FIGURE_IDS } = await import("../src/game/manual-figures.ts");
  const used = [...text.matchAll(/^\[\[figure:\s*([a-z0-9-]+)\s*\|/gm)].map((m) => m[1]);
  for (const id of used) assert.ok(FIGURE_IDS.includes(id), `manual.md asks for unknown picture "${id}"`);
  for (const id of FIGURE_IDS) assert.ok(used.includes(id), `picture "${id}" is never used in manual.md`);
});

test("section and topic headings use Title Case, with no A/B/C letters", () => {
  const small = new Set([
    "a",
    "an",
    "the",
    "and",
    "but",
    "or",
    "nor",
    "for",
    "of",
    "in",
    "on",
    "at",
    "by",
    "to",
    "per",
    "with",
    "from",
    "into",
    "off",
    "up",
    "vs",
    "via",
    "as",
  ]);
  const headings = text.replace(/<!--[\s\S]*?-->/g, "").match(/^#{2,3} .+$/gm)!;
  for (const line of headings) {
    const title = line.replace(/^#+ /, "").replace(/\s*\(not in the game yet\)$/, "");
    assert.ok(!/^[A-D]\. /.test(title), `no section letter: ${line}`);
    title.split(" ").forEach((word, i, words) => {
      const first = i === 0 || words[i - 1].endsWith(":");
      const letters = word.replace(/[^A-Za-z]/g, "");
      if (!letters) return;
      if (!first && i < words.length - 1 && small.has(letters.toLowerCase())) {
        assert.equal(letters, letters.toLowerCase(), `"${word}" should be lower case in: ${line}`);
      } else {
        assert.ok(/^[A-Z]/.test(letters), `"${word}" should start with a capital in: ${line}`);
      }
    });
  }
});
