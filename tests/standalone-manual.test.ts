/**
 * standalone-manual.test.ts — checks the Manual offered on its own on the front page.
 *
 * Plain-language summary:
 *   Besides the Manual inside the game, the front page offers the same Manual
 *   on its own page ("Read the Manual"), to open, download as .html, or
 *   download as text. These checks make sure that page is built from the
 *   same Manual page as the suite's Manual tab (so it can't drift from the
 *   game's) with the built-in font, that its text download is the Manual's
 *   own words as readable plain text (every topic, footnote, picture
 *   caption and source, and no leftover page code), that both are linked
 *   from the front page and published by the website, and that the game
 *   still keeps its own Manual.
 */

import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { manualToHtml } from "../src/manual/markdown.ts";
import { expandSourceDetails } from "../src/manual/source-details.ts";
import { manualToPlainText } from "../src/manual/plain-text.ts";

/** The text of the build's page list (const PAGES = [ ... ];). */
async function pageList(): Promise<string> {
  const build = await readFile("scripts/build.mjs", "utf8");
  const start = build.indexOf("const PAGES = [");
  assert.ok(start >= 0, "PAGES not found in scripts/build.mjs");
  return build.slice(start, build.indexOf("\n];", start));
}

test("the standalone Manual is built from the suite's Manual page, with the built-in font, and its text from the same Manual", async () => {
  const pages = await pageList();
  const entry = pages.slice(pages.indexOf('entry: "src/manual-tab/main.ts"'));
  assert.ok(entry.length < pages.length, "no Manual page in the build's page list");
  assert.match(entry, /template: "src\/manual-tab\/index\.html"/);
  assert.match(entry, /output: `dist\/\$\{MANUAL_NAME\}\.html`/);
  assert.match(entry, /font: builtInFont/);
  const build = await readFile("scripts/build.mjs", "utf8");
  assert.match(build, /const MANUAL_NAME = `\$\{GAME_NAME\}-manual`;/);
  assert.match(build, /manualToPlainText\(expandSourceDetails\(manual\.html\)/);
  assert.match(build, /writeFile\(`dist\/\$\{MANUAL_NAME\}\.txt`, manualText\)/);
});

test("the front page offers the Manual on its own: Open, Download .html, Download as Text, and its size", async () => {
  const front = await readFile("src/site/index.html", "utf8");
  assert.ok(front.includes("Read the Manual"), "no Read the Manual box");
  assert.ok(
    front.includes('<a class="button" href="__MANUAL_FILE__">Open the Manual</a>'),
    "no Open the Manual button",
  );
  assert.ok(front.includes('<a href="__MANUAL_FILE__" download>Download .html</a>'), "no Manual .html download");
  assert.ok(front.includes('<a href="__MANUAL_TEXT_FILE__" download>Download as Text</a>'), "no Manual text download");
  assert.ok(front.includes("__MANUAL_KB__ KB"), "no Manual size");
  assert.ok(front.includes("__MANUAL_TEXT_KB__ KB"), "no size for the Manual's text");
  const build = await readFile("scripts/build.mjs", "utf8");
  for (const marker of ["__MANUAL_FILE__", "__MANUAL_TEXT_FILE__", "__MANUAL_KB__", "__MANUAL_TEXT_KB__"])
    assert.ok(build.includes(`"${marker}"`), `the build never fills in ${marker}`);
});

test("the website publishes the standalone Manual and its text copy", async () => {
  const deploy = await readFile(".github/workflows/deploy-pages.yml", "utf8");
  assert.ok(deploy.includes("dist/submarine-sonar-missions-v*-manual.html"), "Manual .html not published");
  assert.ok(deploy.includes("dist/submarine-sonar-missions-v*-manual.txt"), "Manual .txt not published");
});

test("the game keeps its own Manual (the standalone page is an extra copy)", async () => {
  const game = await readFile("src/game/index.html", "utf8");
  for (const marker of ['id="manual"', 'id="manual-close"', "<!-- MANUAL_SECTIONS -->", "<!-- MANUAL_TEXT -->"])
    assert.ok(game.includes(marker), `the game page is missing ${marker}`);
});

test("the Manual's text download is its words as readable plain text: every topic, footnote, picture and source", async () => {
  const built = manualToHtml(await readFile("src/manual/manual.md", "utf8"));
  const html = expandSourceDetails(built.html);
  const text = manualToPlainText(html, "9.9.9", "2099-01-01");
  assert.ok(text.startsWith("SUBMARINE SONAR MISSIONS: MANUAL\nVersion 9.9.9, released 2099-01-01\n"));
  // No page code left: no tags, no character codes.
  assert.doesNotMatch(text, /<\/?[a-z][^>]*>/i, "an HTML tag was left in the text");
  assert.doesNotMatch(text, /&(#\d+|#x[0-9a-f]+|[a-z]+);/i, "an HTML character code was left in the text");
  // Every section (in capitals) and every topic title, each on its own line.
  const lines = new Set(text.split("\n"));
  for (const s of built.sections) assert.ok(lines.has(s.title.toUpperCase()), `section "${s.title}" missing`);
  const titles = [...html.matchAll(/<summary>(.*?)<\/summary>/g)].map((m) => m[1].replace(/<[^>]+>/g, ""));
  assert.equal(titles.length, built.topicCount);
  for (const t of titles) {
    const plain = t.replaceAll("&amp;", "&").replaceAll("&quot;", '"');
    assert.ok(lines.has(plain), `topic "${plain}" missing`);
  }
  // Every footnote and ? mark, as [N] and [?].
  const notes = [...html.matchAll(/<button class="m-fn[^"]*"[^>]*>([^<]+)<\/button>/g)].length;
  // (The opening note explains them with one example of each, so leave it out.)
  const body = text.slice(text.indexOf("(listed under Not Sourced Yet)."));
  assert.equal([...body.matchAll(/\[(\d+|\?)\]/g)].length, notes);
  // Every picture, as its caption.
  assert.equal([...text.matchAll(/^\[Picture: /gm)].length, (html.match(/<figure/g) ?? []).length);
  // Every source with its labelled rows and its citation.
  assert.equal((text.match(/^Status: /gm) ?? []).length, (html.match(/class="m-src-details"/g) ?? []).length);
  assert.equal((text.match(/^Cite as: /gm) ?? []).length, (html.match(/class="m-cite"/g) ?? []).length);
});

test("plain text: lists, numbered steps, tables, science links and character codes come out readable", () => {
  const html =
    '<section class="m-section"><h3>Tips &amp; Tricks</h3>' +
    '<details class="m-topic"><summary>A &quot;Topic&quot;</summary><div class="m-body">' +
    '<ul><li>One<sup><button class="m-fn" data-goto="x">3</button></sup><ul><li>Inner</li></ul></li></ul>' +
    "<ol><li>First</li><li>Second</li></ol>" +
    "<table><thead><tr><th>A</th><th>B</th></tr></thead><tbody><tr><td>1</td><td>2</td></tr></tbody></table>" +
    '<p>Why it works: <button class="m-sci" data-goto="y">Science: Sound</button> ' +
    '<button class="m-sci" data-goto="z">Science: Layers</button></p>' +
    '<figure class="m-fig"><div class="m-fig-art"></div><figcaption>A wave.</figcaption></figure>' +
    "</div></details></section>";
  const text = manualToPlainText(html, "1", "d");
  for (const line of [
    "TIPS & TRICKS",
    'A "Topic"',
    "- One[3]",
    "  - Inner",
    "1. First",
    "2. Second",
    "A | B",
    "1 | 2",
    'Why it works: "Sound" (The Real Science); "Layers" (The Real Science)',
    "[Picture: A wave.]",
  ])
    assert.ok(text.split("\n").includes(line), `missing line: ${line}`);
});
