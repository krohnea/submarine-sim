/**
 * standalone-manual.test.ts — checks the Manual offered on its own on the front page.
 *
 * Plain-language summary:
 *   Besides the Manual inside the game, the front page offers the same Manual
 *   on its own page ("Read the Manual"), to open, download as .html, or
 *   download as text, like the game. These checks make sure that page is
 *   built from the same Manual page as the suite's Manual tab (so it can't
 *   drift from the game's), gets the built-in font and a .txt copy, is
 *   linked from the front page, is published by the website, and that the
 *   game still keeps its own Manual.
 */

import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

/** The text of the build's page list (const PAGES = [ ... ];). */
async function pageList(): Promise<string> {
  const build = await readFile("scripts/build.mjs", "utf8");
  const start = build.indexOf("const PAGES = [");
  assert.ok(start >= 0, "PAGES not found in scripts/build.mjs");
  return build.slice(start, build.indexOf("\n];", start));
}

test("the standalone Manual is built from the suite's Manual page, with the built-in font and a .txt copy", async () => {
  const pages = await pageList();
  const entry = pages.slice(pages.indexOf('entry: "src/manual-tab/main.ts"'));
  assert.ok(entry.length < pages.length, "no Manual page in the build's page list");
  assert.match(entry, /template: "src\/manual-tab\/index\.html"/);
  assert.match(entry, /output: `dist\/\$\{MANUAL_NAME\}\.html`/);
  assert.match(entry, /textCopy: `dist\/\$\{MANUAL_NAME\}\.txt`/);
  assert.match(entry, /font: builtInFont/);
  const build = await readFile("scripts/build.mjs", "utf8");
  assert.match(build, /const MANUAL_NAME = `\$\{GAME_NAME\}-manual`;/);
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
  const build = await readFile("scripts/build.mjs", "utf8");
  for (const marker of ["__MANUAL_FILE__", "__MANUAL_TEXT_FILE__", "__MANUAL_KB__"])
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
