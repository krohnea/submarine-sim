/**
 * test-list.mjs — reads the automated tests in tests/ and lists them in plain language.
 *
 * Plain-language summary:
 *   The build (scripts/build.mjs) uses this to write the Tests tab of the
 *   Proofing and testing suite (dist/proof-suite.html). Because the list is
 *   read from the test files every time the game is built, it can never
 *   fall out of date: add a test and it shows up in the suite by itself.
 *
 *   For each file tests/<name>.test.ts it takes:
 *     - what the file checks: the sentence after "—" in the file's top comment,
 *     - every test's name: the text inside test("..."), for each test( that
 *       starts a line.
 *   A test whose name holds ${something} and sits inside
 *   `for (const something of [a, b, c])` runs once per value, so it is
 *   listed once per value with the value filled in (for example the
 *   treasure hunt's seeds 1, 7 and 42). That keeps the count equal to the
 *   number the test runner (npm test) reports.
 *
 *   It only reads text; it never runs the tests. The website publishes only
 *   after every test passes (see .github/workflows/deploy-pages.yml), so a
 *   published suite lists tests that all passed for that version.
 */

import { readdir, readFile } from "node:fs/promises";

/** Make text safe to put inside HTML (also inside a quoted attribute). */
export function escapeHtml(text) {
  return String(text)
    .replaceAll("&", "&amp;")
    .replaceAll('"', "&quot;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;");
}

/**
 * What a test file says it checks: the words after "—" on the first line of
 * its top comment, up to the first blank comment line, joined into one line.
 */
export function fileSummary(source) {
  const lines = source.split("\n");
  const start = lines.findIndex((l) => l.includes("—"));
  if (start < 0) return "";
  const words = [lines[start].slice(lines[start].indexOf("—") + 1)];
  for (let i = start + 1; i < lines.length; i++) {
    const text = lines[i].replace(/^\s*\*\/?/, "").trim();
    if (!text || lines[i].includes("*/")) break;
    words.push(text);
  }
  const summary = words.join(" ").replace(/\s+/g, " ").trim();
  return summary.charAt(0).toUpperCase() + summary.slice(1);
}

/** Every test name in one test file, with repeated (looped) tests listed once per run. */
export function testNames(source) {
  const names = [];
  // Only test( at the start of a line, so examples of test code written
  // inside strings (as in tests/proof-suite.test.ts) aren't counted.
  const testCall = /^[ \t]*test\(\s*(["'`])((?:\\.|(?!\1)[\s\S])*)\1/gm;
  for (const match of source.matchAll(testCall)) {
    const name = match[2].replace(/\\(.)/g, "$1");
    const placeholder = name.match(/\$\{(\w+)\}/);
    if (match[1] !== "`" || !placeholder) {
      names.push(name);
      continue;
    }
    // Find the nearest `for (const <name> of [ ... ])` before this test.
    const before = source.slice(0, match.index);
    const loops = [...before.matchAll(new RegExp(`for \\(const ${placeholder[1]} of \\[([^\\]]*)\\]`, "g"))];
    const values = loops.length
      ? loops[loops.length - 1][1].split(",").map((v) => v.trim().replace(/^["'`]|["'`]$/g, ""))
      : ["…"];
    for (const value of values) names.push(name.replaceAll(placeholder[0], value));
  }
  return names;
}

/** All test files in a folder, sorted by name: [{ file, summary, tests: [names] }]. */
export async function listTests(folder) {
  const files = (await readdir(folder)).filter((f) => f.endsWith(".test.ts")).sort();
  const result = [];
  for (const file of files) {
    const source = await readFile(`${folder}/${file}`, "utf8");
    result.push({ file, summary: fileSummary(source), tests: testNames(source) });
  }
  return result;
}

/** The Tests tab's HTML: a short explanation, then each file with its numbered tests. */
export function testListHtml(files) {
  const total = files.reduce((n, f) => n + f.tests.length, 0);
  let number = 0;
  const groups = files.map((f) => {
    const items = f.tests.map((t) => `<li value="${++number}">${escapeHtml(t)}</li>`).join("");
    return (
      `<section class="test-file"><h2>${escapeHtml(f.file.replace(/\.test\.ts$/, ""))}` +
      ` <span class="count">${f.tests.length}</span></h2>` +
      `<p>${escapeHtml(f.summary)}</p><ol>${items}</ol></section>`
    );
  });
  return (
    `<div class="tests-intro"><h2>Automated tests: ${total} in ${files.length} files</h2>` +
    `<p>These run on a computer, without a screen, every time the code changes (<code>npm test</code>). ` +
    `Each one sets up a situation in the hidden world and checks the answer against a published value ` +
    `or a rule the physics must obey. The website only updates when every one passes, so this version ` +
    `passed all ${total}. This list is read from the test files (folder <code>tests/</code>) each time ` +
    `the game is built, so it is always complete.</p>` +
    `<p>Each test is explained in plain language at the bottom of the Sources and Proofs document ` +
    `(<code>docs/sources-and-proofs.md</code> in the repository).</p></div>` +
    groups.join("")
  );
}
