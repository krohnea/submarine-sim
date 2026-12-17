/**
 * writes-nothing.test.ts — checks that no page writes anything to the player's computer by itself.
 *
 * Plain-language summary:
 *   Standing rule: the game and the developer tools never store anything on
 *   the player's computer on their own (no browser storage, no cookies).
 *   The only way anything is saved is a download the player clicks. This
 *   test reads every source file in src/ and fails if one uses the
 *   browser's storage (localStorage, sessionStorage, IndexedDB) or cookies.
 */

import { test } from "node:test";
import assert from "node:assert/strict";
import { readdir, readFile } from "node:fs/promises";
import { join } from "node:path";

/** Every file under a folder, with its path. */
async function filesUnder(folder: string): Promise<string[]> {
  const out: string[] = [];
  for (const entry of await readdir(folder, { withFileTypes: true })) {
    const path = join(folder, entry.name);
    if (entry.isDirectory()) out.push(...(await filesUnder(path)));
    else if (/\.(ts|html|mjs|js)$/.test(entry.name)) out.push(path);
  }
  return out;
}

test("no page stores anything on the player's computer by itself (no browser storage or cookies)", async () => {
  const banned = /\b(localStorage|sessionStorage|indexedDB|document\.cookie)\b/;
  const offenders: string[] = [];
  for (const file of await filesUnder("src")) {
    const lines = (await readFile(file, "utf8")).split("\n");
    lines.forEach((line, i) => {
      if (banned.test(line)) offenders.push(`${file}:${i + 1}: ${line.trim()}`);
    });
  }
  assert.deepEqual(offenders, [], "Use an explicit, player-clicked download instead:\n" + offenders.join("\n"));
});
