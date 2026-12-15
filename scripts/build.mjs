/**
 * build.mjs — turns the source code into one web page you can open.
 *
 * Plain-language summary:
 *   Browsers can't run TypeScript directly, so esbuild translates it into
 *   plain JavaScript and joins all the files into one. This script then
 *   pastes that JavaScript into each page's layout and writes finished,
 *   self-contained pages:
 *     dist/submarine-sonar-missions-v<version>.html - the playable game
 *       (src/game/), named with its version so the one file can be shared
 *     dist/debug.html  - the developer debug map (src/debug/)
 *
 *   The version and release date come from package.json ("version" and
 *   "releaseDate"): change them there for each release. They are pasted
 *   into the pages wherever __GAME_VERSION__ / __GAME_RELEASE_DATE__ appear
 *   (HTML and TypeScript alike).
 *
 *   Run it with:  npm run build
 */

import { build } from "esbuild";
import { mkdir, readFile, writeFile } from "node:fs/promises";

const pkg = JSON.parse(await readFile("package.json", "utf8"));
const VERSION = pkg.version;
const RELEASE_DATE = pkg.releaseDate;
/** The shareable copy's file name, e.g. submarine-sonar-missions-v0.3.0.html. */
const SHARE_FILE = `submarine-sonar-missions-v${VERSION}.html`;

/** Each page: its TypeScript entry point, its HTML layout, and the output file(s). */
const PAGES = [
  { entry: "src/game/main.ts", template: "src/game/index.html", outputs: [`dist/${SHARE_FILE}`] },
  { entry: "src/debug/main.ts", template: "src/debug/index.html", outputs: ["dist/debug.html"] },
];
/** Put the version, release date and share-file name in wherever their markers appear. */
const stamp = (text) =>
  text
    .replaceAll("__GAME_VERSION__", VERSION)
    .replaceAll("__GAME_RELEASE_DATE__", RELEASE_DATE)
    .replaceAll("__GAME_SHARE_FILE__", SHARE_FILE);

await mkdir("dist", { recursive: true });
for (const pageSpec of PAGES) {
  const result = await build({
    entryPoints: [pageSpec.entry],
    bundle: true,
    format: "iife",
    target: "es2020",
    // Left readable (not minified) so anyone can inspect the published page.
    minify: false,
    write: false,
  });
  const script = stamp(result.outputFiles[0].text).replaceAll("</script", "<\\/script");
  const template = stamp(await readFile(pageSpec.template, "utf8"));
  if (!template.includes("<!-- APP_SCRIPT -->"))
    throw new Error(`${pageSpec.template} is missing the APP_SCRIPT marker`);
  // Use a function so "$" characters in the code are not treated specially.
  const page = template.replace("<!-- APP_SCRIPT -->", () => `<script>\n${script}</script>`);
  for (const output of pageSpec.outputs) {
    await writeFile(output, page);
    console.log(`Built ${output} (${(page.length / 1024).toFixed(0)} KB)`);
  }
}
