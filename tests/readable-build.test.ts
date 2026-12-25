/**
 * readable-build.test.ts — checks that the Standard font download explains itself and the Lite one stays small.
 *
 * Plain-language summary:
 *   Players can open the Standard font download in a text editor and read
 *   how the whole game works (scripts/readable-script.mjs). These checks
 *   join the code the same way the build does and make sure that every note
 *   in the source files reaches the download word for word, that names are
 *   not shortened, that every file has its banner and a line in the START
 *   HERE guide, and that the finished script is valid. For the Lite build
 *   they check that the notes come out of the page layout, that nothing else
 *   does, and that the build's own markers are left alone.
 */

import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { Script } from "node:vm";
import {
  notesIn,
  readableScript,
  safeInPage,
  startHereGuide,
  typesToNotes,
  withoutLayoutNotes,
  withTopNote,
  // @ts-expect-error: plain JavaScript build helper, no type file
} from "../scripts/readable-script.mjs";

/** The game's joined code, made once and shared by the checks below. */
const joined: { script: string; files: string[] } = await readableScript("src/game/main.ts");

/** Only the words of a note: spacing, slashes and stars can change when a note is moved or re-indented. */
const words = (text: string) => text.replace(/[\s/*]+/g, "");

test("every note in the game's source files reaches the Standard font download, word for word", async () => {
  const inDownload = words(joined.script);
  const missing: string[] = [];
  let checked = 0;
  for (const file of joined.files) {
    for (const note of notesIn(await readFile(file, "utf8")) as string[]) {
      checked++;
      if (!inDownload.includes(words(note))) missing.push(`${file}: ${note.slice(0, 100)}`);
    }
  }
  assert.ok(checked > 1500, `only ${checked} notes were found in the source files`);
  assert.deepEqual(missing, [], "Notes missing from the download:\n" + missing.join("\n"));
});

test("the download keeps real names, has a banner for every file, and is valid code", () => {
  for (const name of ["addDecibels", "thorpAbsorptionDbPerKm", "frequencyKhz"])
    assert.ok(joined.script.includes(name), `${name} was renamed or lost`);
  assert.ok(joined.files.length > 70);
  for (const file of joined.files)
    assert.equal(joined.script.split(`// FILE: ${file}\n`).length, 2, `${file} needs exactly one banner`);
  // Reads the script the way a browser would, without running it; a mistake would throw.
  new Script(safeInPage(joined.script));
});

test("the START HERE guide lists every file and points only to files that exist", async () => {
  const guide: string = await startHereGuide(joined.files);
  for (const file of joined.files) assert.ok(guide.includes(`\n  ${file}\n      `), `${file} is not in the guide`);
  for (const [, file] of guide.matchAll(/FILE: (src\/\S+)/g))
    assert.ok(joined.files.includes(file), `the guide points to ${file}, which is not in the game`);
  assert.equal(guide.indexOf("--", 4), guide.length - 3, "two dashes inside the guide would end it early");
});

test("type descriptions and fields without a value become notes, with their own notes kept", () => {
  const out: string = typesToNotes(
    "/** A place. */\nexport interface Place {\n  /** Metres east. */\n  x: number;\n}\nclass A {\n  /** Its name. */\n  name: string;\n  size = 1;\n}\n",
  );
  assert.match(out, /\/\/ \/\*\* A place\. \*\/\n\/\/ export interface Place \{\n\/\/ {3}\/\*\* Metres east\. \*\//);
  assert.match(out, /\/\/ \/\*\* Its name\. \*\/\n\/\/ {3}name: string;/);
  assert.match(out, /\n {2}size = 1;/);
});

test("the Lite layout loses its notes and nothing else", () => {
  const page =
    "<!doctype html>\n<!--\n  intro\n-->\n<style>\n  /* why */\n  a { b: c; } /* and */\n</style>\n<!-- FONT_FACE: here -->\n<p>x <!-- y --> z</p>\n<!-- APP_SCRIPT -->\n";
  assert.equal(
    withoutLayoutNotes(page),
    "<!doctype html>\n<style>\n  a { b: c; } \n</style>\n<!-- FONT_FACE: here -->\n<p>x  z</p>\n<!-- APP_SCRIPT -->\n",
  );
});

test("the browser finds the page's letter setting (charset) before any long note", async () => {
  const page: string = withTopNote(await readFile("src/game/index.html", "utf8"), "<!-- TOP -->");
  assert.ok(page.indexOf('<meta charset="utf-8" />') < 200);
  assert.ok(page.indexOf("<!-- TOP -->") < page.indexOf("Plain-language summary:"));
});
