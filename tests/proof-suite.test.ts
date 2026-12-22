/**
 * proof-suite.test.ts — checks the list of tests shown in the Proofing and testing suite.
 *
 * Plain-language summary:
 *   The suite's Tests tab is written by the build from the test files
 *   (scripts/test-list.mjs). These checks make sure that list is complete
 *   and honest: every test file is listed with its description, a test that
 *   runs once per seed is listed once per seed, and text from the files
 *   can't break the page. It also checks the suite's Manual tab is the
 *   game's own Manual (not a copy that could drift), and that the front
 *   page describes every suite tab and offers the suite as a download.
 */

import { test } from "node:test";
import assert from "node:assert/strict";
import { readdir, readFile } from "node:fs/promises";
// @ts-expect-error: plain JavaScript build helper, no type file
import { escapeHtml, fileSummary, listTests, testNames } from "../scripts/test-list.mjs";

test("the Tests tab lists every test file, each with a description and at least one test", async () => {
  const files: { file: string; summary: string; tests: string[] }[] = await listTests("tests");
  const onDisk = (await readdir("tests")).filter((f) => f.endsWith(".test.ts"));
  assert.deepEqual(files.map((f) => f.file).sort(), onDisk.sort());
  for (const f of files) {
    assert.ok(f.summary.length > 10, `${f.file} has no description after "—" in its top comment`);
    assert.ok(f.tests.length > 0, `${f.file} lists no tests`);
  }
});

test("a test run once per seed is listed once per seed (treasure hunt: seeds 1, 7, 42)", () => {
  const source = "for (const seed of [1, 7, 42]) {\n  test(`find the wreck (seed ${seed})`, () => {});\n}";
  assert.deepEqual(testNames(source), [
    "find the wreck (seed 1)",
    "find the wreck (seed 7)",
    "find the wreck (seed 42)",
  ]);
});

test("test names in single, double or back quotes are all found, and the description is joined into one line", () => {
  const source = [
    "/**",
    " * x.test.ts — checks the first thing and",
    " * the second thing.",
    " *",
    " * More text.",
    " */",
    "test('single', () => {});",
    'test(\n  "on its own line",\n  () => {},\n);',
    "test(`back quotes`, () => {});",
  ].join("\n");
  assert.deepEqual(testNames(source), ["single", "on its own line", "back quotes"]);
  assert.equal(fileSummary(source), "Checks the first thing and the second thing.");
});

test("text from the test files is made safe before it goes into the page", () => {
  assert.equal(escapeHtml('<b> & "x"'), "&lt;b&gt; &amp; &quot;x&quot;");
});

test("the suite's Manual tab is built from the game's own Manual text, style sheet and code", async () => {
  const page = await readFile("src/manual-tab/index.html", "utf8");
  for (const marker of ["<!-- MANUAL_SECTIONS -->", "<!-- MANUAL_TEXT -->", "<!-- GAME_STYLE", "<!-- APP_SCRIPT -->"])
    assert.ok(page.includes(marker), `Manual tab page is missing ${marker}`);
  const code = await readFile("src/manual-tab/main.ts", "utf8");
  assert.match(code, /from "\.\.\/game\/manual-view\.ts"/);
  const build = await readFile("scripts/build.mjs", "utf8");
  assert.match(build, /entry: "src\/manual-tab\/main\.ts"/);
});

test("the front page names every suite tab and offers the suite as .html and as text", async () => {
  const build = await readFile("scripts/build.mjs", "utf8");
  const tools = build.slice(
    build.indexOf("const SUITE_TOOLS"),
    build.indexOf("];", build.indexOf("const SUITE_TOOLS")),
  );
  const labels = [...tools.matchAll(/label: "([^"]+)"/g)].map((m) => m[1]);
  assert.ok(labels.length >= 6, "SUITE_TOOLS not found");
  const front = await readFile("src/site/index.html", "utf8");
  for (const label of [...labels, "Tests"])
    assert.ok(front.includes(`<b>${label}:</b>`), `front page doesn't describe "${label}"`);
  assert.ok(front.includes('href="proof-suite.html" download='), "no suite .html download");
  assert.ok(front.includes('href="proof-suite.txt" download='), "no suite text download");
});
