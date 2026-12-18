/**
 * no-personal-names.test.ts — checks that no personal name slips into the published files.
 *
 * Plain-language summary:
 *   The repository is public, so code, comments, docs and tests must never
 *   carry a real person's name (design rule: credit decisions as "design
 *   rule" or "decided", never to a person). This test reads every text file
 *   in src/, tests/, docs/, scripts/ and the README, and fails if one
 *   contains a name on the list below. The list is stored encoded (base64)
 *   so this file does not itself contain the names it looks for.
 */

import { test } from "node:test";
import assert from "node:assert/strict";
import { readdir, readFile } from "node:fs/promises";
import { join } from "node:path";

/** Names that must not appear, base64-encoded. Add more the same way. */
const ENCODED_NAMES = ["QXVzdGlu"];

/** Every text file under a folder, with its path. */
async function textFilesUnder(folder: string): Promise<string[]> {
  const out: string[] = [];
  for (const entry of await readdir(folder, { withFileTypes: true })) {
    const path = join(folder, entry.name);
    if (entry.isDirectory()) out.push(...(await textFilesUnder(path)));
    else if (/\.(ts|html|mjs|js|md|css|json)$/.test(entry.name)) out.push(path);
  }
  return out;
}

test("no personal name appears in src, tests, docs, scripts or the README", async () => {
  const names = ENCODED_NAMES.map((n) => Buffer.from(n, "base64").toString("utf8"));
  const files = [
    ...(await textFilesUnder("src")),
    ...(await textFilesUnder("tests")),
    ...(await textFilesUnder("docs")),
    ...(await textFilesUnder("scripts")),
    "README.md",
  ];
  const hits: string[] = [];
  for (const file of files) {
    const text = await readFile(file, "utf8");
    text.split("\n").forEach((line, i) => {
      for (const name of names) {
        if (new RegExp(`\\b${name}\\b`, "i").test(line)) hits.push(`${file}:${i + 1}`);
      }
    });
  }
  assert.deepEqual(hits, [], `personal name found in: ${hits.join(", ")}`);
});
