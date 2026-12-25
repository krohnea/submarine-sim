/**
 * keymap.test.ts — checks the keyboard controls (src/game/keymap.ts) keep their accessibility rules.
 *
 * Plain-language summary:
 *   The game promises (Manual, Design doc) that every action can be done
 *   with the left hand, with the right hand, or from the number pad alone;
 *   that no key does two things; that no key the browser or assistive
 *   tools need is taken; and that no action needs two keys at once. These
 *   tests read the one list of keys and fail if any promise is broken, and
 *   check that the Manual's Keyboard table still matches the list, and that
 *   an open window keeps the keys away from the game behind it.
 */

import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import {
  KEY_ACTIONS,
  RESERVED_CODES,
  SET_EXCEPTIONS,
  actionForCode,
  allKeys,
  keyName,
  keysText,
  withKeys,
} from "../src/game/keymap.ts";

/** Physical keys on each half of a keyboard (the split runs down T/Y, G/H, B/N). */
const LEFT_HALF = new Set(
  ["Q", "W", "E", "R", "T", "A", "S", "D", "F", "G", "Z", "X", "C", "V", "B"].map((k) => `Key${k}`),
);
const RIGHT_HALF = new Set([
  ...["Y", "U", "I", "O", "P", "H", "J", "K", "L", "N", "M"].map((k) => `Key${k}`),
  "Comma",
  "Period",
  "Slash",
  "Semicolon",
]);

test("every action has a key in the left-hand, right-hand and number-pad sets (or a stated reason)", () => {
  for (const a of KEY_ACTIONS) {
    if (SET_EXCEPTIONS[a.id]) continue;
    assert.ok(a.left.length > 0, `${a.label}: no left-hand key`);
    assert.ok(a.right.length > 0, `${a.label}: no right-hand key`);
    assert.ok(a.pad.length > 0, `${a.label}: no number-pad key`);
  }
});

test("only the stated rudder keys are missing from the number pad", () => {
  const missing = KEY_ACTIONS.filter((a) => a.pad.length === 0 && !a.id.startsWith("tab")).map((a) => a.id);
  assert.deepEqual(missing.sort(), ["rudderLeft", "rudderRight"]);
});

test("left-hand keys sit on the left half, right-hand keys on the right half, number-pad keys on the pad", () => {
  for (const a of KEY_ACTIONS) {
    for (const code of a.left) assert.ok(LEFT_HALF.has(code), `${a.label}: ${code} is not on the left half`);
    for (const code of a.right) assert.ok(RIGHT_HALF.has(code), `${a.label}: ${code} is not on the right half`);
    for (const code of a.pad) assert.ok(code.startsWith("Numpad"), `${a.label}: ${code} is not on the number pad`);
  }
});

test("no key does two things", () => {
  const seen = new Map<string, string>();
  for (const a of KEY_ACTIONS) {
    for (const code of allKeys(a)) {
      assert.ok(!seen.has(code), `${code} is used by both "${seen.get(code)}" and "${a.label}"`);
      seen.set(code, a.label);
      assert.equal(actionForCode(code), a.id);
    }
  }
});

test("no key the browser or assistive tools need is taken (Tab, Enter, modifiers, F keys, Num Lock)", () => {
  for (const a of KEY_ACTIONS) {
    for (const code of allKeys(a)) assert.ok(!RESERVED_CODES.includes(code), `${a.label} takes reserved key ${code}`);
  }
  assert.equal(actionForCode("Tab"), null);
  assert.equal(actionForCode("F5"), null);
});

test("every action is one single key (no chords): each key is one physical key code", () => {
  for (const a of KEY_ACTIONS) {
    for (const code of allKeys(a)) assert.match(code, /^[A-Za-z0-9]+$/, `${a.label}: "${code}" is not a single key`);
  }
});

test("every key has a readable name for players", () => {
  for (const a of KEY_ACTIONS) {
    for (const code of allKeys(a)) {
      const name = keyName(code);
      assert.ok(name.length > 0 && name.length <= 10, `${code} has no short name (${name})`);
      assert.ok(!/^(Key|Digit|Numpad)/.test(name), `${code} shown as raw code "${name}"`);
    }
  }
  assert.equal(keysText("ping"), "G, ;, Num 5");
  assert.equal(keysText("speedUp"), "W, I, Num 8, ↑");
});

test("hover text adds the keys once, even if applied twice", () => {
  const once = withKeys("Send one ping.", ["ping"]);
  assert.equal(once, "Send one ping. (keys: G, ;, Num 5)");
  assert.equal(withKeys(once, ["ping"]), once);
  assert.equal(
    withKeys("", ["courseLeft", "courseRight"]),
    "(keys: Course 5° Left: A, J, Num 4, ←; Course 5° Right: D, L, Num 6, →)",
  );
});

test("the Manual's Keyboard table lists every action and every left- and right-hand key", async () => {
  const manual = await readFile("src/manual/manual.md", "utf8");
  const start = manual.indexOf("### Keyboard");
  const end = manual.indexOf("\n### ", start + 5);
  const table = manual.slice(start, end);
  const rows = table.split("\n").filter((l) => l.startsWith("|"));
  for (const a of KEY_ACTIONS) {
    if (a.id.startsWith("tab")) continue; // one row: "Display Tabs 1 to 8"
    const name = a.label
      .replace(/\s*\(.*\)/, "")
      .split(" ")
      .slice(0, 2)
      .join(" ")
      .replace(/ (Up|Down|Left|Right)$/, "");
    const row = rows.find((r) => r.includes(name.split(" ")[0]) && r.includes(name.split(" ")[1] ?? ""));
    assert.ok(row, `Manual Keyboard table has no row for ${a.label}`);
    for (const code of [...a.left, ...a.right]) {
      const cells = row!.split("|").map((c) => c.trim());
      assert.ok(
        cells.some((c) => c === keyName(code) || c.split(" / ").includes(keyName(code))),
        `Manual row for ${a.label} is missing key ${keyName(code)}`,
      );
    }
  }
  assert.ok(table.includes("1 to 8"), "Manual should list the number keys 1 to 8 for the tabs");
});

test("an open window takes the keys: every full-screen window is on the keyboard's list", async () => {
  // A window left off the list lets keys reach the paused mission behind it, as the Random Map screen once did.
  const page = await readFile("src/game/index.html", "utf8");
  const code = await readFile("src/game/main.ts", "utf8");
  const windows = [...page.matchAll(/<div class="overlay" id="([\w-]+)"/g)].map((m) => m[1]);
  assert.ok(windows.length >= 5, "found the windows in the page");
  const listed = code.match(/const OVERLAYS = \[([^\]]*)\]/)![1];
  const keyboard = code.match(/openDialog: \(\) => \{([\s\S]*?)\n  \},/)![1];
  assert.match(keyboard, /of OVERLAYS\)/, "the keyboard reads the shared list");
  for (const id of windows) {
    const known =
      listed.includes(`"${id}"`) ||
      keyboard.includes(`"${id}"`) ||
      (id === "game-menu" && keyboard.includes("gameMenu"));
    assert.ok(known, `the keyboard doesn't know about the "${id}" window`);
  }
});
