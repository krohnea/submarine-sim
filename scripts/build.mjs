/**
 * build.mjs — turns the source code into one web page you can open.
 *
 * Plain-language summary:
 *   Browsers can't run TypeScript directly, so esbuild translates it into
 *   plain JavaScript and joins all the files into one. This script then
 *   pastes that JavaScript (and, for the Standard font build, the font) into each page's layout and writes finished,
 *   self-contained pages:
 *     dist/submarine-sonar-missions-v<version>-offline-standard-font.html -
 *       the game (src/game/) with the IBM Plex Sans font built in, so it
 *       looks the same everywhere: the main version, for most players
 *     dist/submarine-sonar-missions-v<version>-offline-lite.html - the same
 *       game using the computer's own fonts: the smallest file, for the
 *       edge case of sharing the game as plain text and saving it as .html
 *     dist/debug.html  - the developer debug map (src/debug/), own fonts
 *     dist/audio-bench.html - the developer audio test bench (src/bench/),
 *       linked from the debug map, own fonts
 *     dist/index.html  - the website's front page (src/site/): version,
 *       Play button, and which game file to pick, with their sizes
 *   Each is one self-contained file that never connects to the internet,
 *   named with its version so it can be shared.
 *
 *   The game's Manual (Manual button, or H) is written in
 *   src/manual/manual.md. This script turns it into HTML with
 *   src/manual/markdown.ts and pastes it into the game at the MANUAL_TEXT
 *   marker, with a button per section at MANUAL_SECTIONS.
 *
 *   The front page's "Send feedback" button opens an anonymous Google Form.
 *   Its address is "feedbackFormUrl" in package.json; if it holds the text
 *   {version}, that is replaced with the game version, so a pre-filled form
 *   link fills in the version for the player. Only the front page gets this
 *   link: the game's briefings carry a plain-text reminder and no form or link.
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
import { manualToHtml } from "../src/manual/markdown.ts";

const pkg = JSON.parse(await readFile("package.json", "utf8"));
const VERSION = pkg.version;
const RELEASE_DATE = pkg.releaseDate;
const GAME_NAME = `submarine-sonar-missions-v${VERSION}`;

/**
 * The built-in font (Standard font build only): IBM Plex Sans, Latin letters, in
 * three weights, from the @fontsource/ibm-plex-sans package. Packed into the
 * page as data, so it never has to be downloaded. Characters outside the
 * Latin set (e.g. ⅓) fall back to the computer's own font.
 * Licence: SIL Open Font License 1.1, which allows bundling; its notice
 * goes into the page with the font.
 */
const FONT_DIR = "node_modules/@fontsource/ibm-plex-sans";
const LATIN_RANGE =
  "U+0000-00FF, U+0131, U+0152-0153, U+02BB-02BC, U+02C6, U+02DA, U+02DC, U+0304, U+0308, U+0329, U+2000-206F, U+20AC, U+2122, U+2191, U+2193, U+2212, U+2215, U+FEFF, U+FFFD";
async function builtInFont() {
  const faces = [];
  for (const weight of [400, 500, 600]) {
    const data = await readFile(`${FONT_DIR}/files/ibm-plex-sans-latin-${weight}-normal.woff2`);
    faces.push(
      `@font-face{font-family:"IBM Plex Sans";font-style:normal;font-weight:${weight};font-display:swap;` +
        `src:url(data:font/woff2;base64,${data.toString("base64")}) format("woff2");unicode-range:${LATIN_RANGE}}`,
    );
  }
  const licence = (await readFile(`${FONT_DIR}/LICENSE`, "utf8")).replaceAll("--", "- -");
  return `<!--\nIBM Plex Sans, built into this page.\n${licence}\n-->\n    <style>\n${faces.join("\n")}\n    </style>`;
}

/**
 * The builds. Both are fully offline: neither fetches anything from the
 * internet (no web fonts, no other connections).
 *   standard-font: IBM Plex Sans built in, so it looks the same
 *         everywhere. The main version: the Play now button opens it.
 *   lite: no built-in font; uses the computer's own fonts (Segoe UI on
 *         Windows/Edge, San Francisco on Apple, Roboto on Android). Smallest;
 *         for sharing the game as plain text. Its layout still matters.
 * A future online (multiplayer) build would get its own "-online" name.
 */
const FONT_BUILDS = [
  { suffix: "offline-standard-font", font: builtInFont },
  { suffix: "offline-lite", font: async () => "" },
];

/** Each page: its TypeScript entry point, its HTML layout, and the output files with their font. */
const PAGES = [
  ...FONT_BUILDS.map((b) => ({
    entry: "src/game/main.ts",
    template: "src/game/index.html",
    output: `dist/${GAME_NAME}-${b.suffix}.html`,
    font: b.font,
  })),
  {
    entry: "src/debug/main.ts",
    template: "src/debug/index.html",
    output: "dist/debug.html",
    font: FONT_BUILDS[1].font,
  },
  {
    entry: "src/bench/main.ts",
    template: "src/bench/index.html",
    output: "dist/audio-bench.html",
    font: FONT_BUILDS[1].font,
  },
];
/** Put the version, release date and file names in wherever their markers appear. */
const stamp = (text) =>
  text
    .replaceAll("__GAME_VERSION__", VERSION)
    .replaceAll("__GAME_RELEASE_DATE__", RELEASE_DATE)
    .replaceAll("__GAME_LITE_FILE__", `${GAME_NAME}-offline-lite.html`)
    .replaceAll("__GAME_STANDARD_FILE__", `${GAME_NAME}-offline-standard-font.html`);

/** The Manual, turned into HTML once and pasted into every game page. */
const manual = manualToHtml(await readFile("src/manual/manual.md", "utf8"));
const manualSections = manual.sections
  .map((s) => `<button type="button" data-manual-section="${s.id}">${s.title}</button>`)
  .join("");
console.log(`Manual: ${manual.sections.length} sections, ${manual.topicCount} topics`);

await mkdir("dist", { recursive: true });
for (const pageSpec of PAGES) {
  const result = await build({
    entryPoints: [pageSpec.entry],
    bundle: true,
    format: "iife",
    target: "es2020",
    // Minified for the smallest file; the readable source is in the repository.
    minify: true,
    write: false,
  });
  const script = stamp(result.outputFiles[0].text).replaceAll("</script", "<\\/script");
  const template = stamp(await readFile(pageSpec.template, "utf8"));
  if (!template.includes("<!-- APP_SCRIPT -->"))
    throw new Error(`${pageSpec.template} is missing the APP_SCRIPT marker`);
  const fontFace = await pageSpec.font();
  if (!template.includes("<!-- FONT_FACE")) throw new Error(`${pageSpec.template} is missing the FONT_FACE marker`);
  // Use functions so "$" characters in the code are not treated specially.
  const page = template
    .replace(/<!-- FONT_FACE[^>]*-->/, () => fontFace)
    .replace("<!-- MANUAL_SECTIONS -->", () => manualSections)
    .replace("<!-- MANUAL_TEXT -->", () => manual.html)
    .replace("<!-- APP_SCRIPT -->", () => `<script>\n${script}</script>`);
  await writeFile(pageSpec.output, page);
  console.log(`Built ${pageSpec.output} (${(page.length / 1024).toFixed(0)} KB)`);
}

// The website's front page: version, Play button, and the two game files
// with their measured sizes. Plain HTML, no code of its own.
const kb = async (file) => ((await readFile(file)).length / 1024).toFixed(0);
// The feedback form link: {version} becomes the game version, and "&" is
// written as "&amp;" because it goes inside an HTML attribute.
const feedbackUrl = String(pkg.feedbackFormUrl ?? "")
  .replaceAll("{version}", encodeURIComponent(VERSION))
  .replaceAll("&", "&amp;")
  .replaceAll('"', "&quot;");
if (!feedbackUrl.startsWith("https://")) throw new Error('package.json "feedbackFormUrl" must be an https:// link');
const frontPage = stamp(await readFile("src/site/index.html", "utf8"))
  .replaceAll("__FEEDBACK_FORM_URL__", feedbackUrl)
  .replaceAll("__GAME_LITE_KB__", await kb(`dist/${GAME_NAME}-offline-lite.html`))
  .replaceAll("__GAME_STANDARD_KB__", await kb(`dist/${GAME_NAME}-offline-standard-font.html`));
await writeFile("dist/index.html", frontPage);
console.log(`Built dist/index.html (front page, ${(frontPage.length / 1024).toFixed(0)} KB)`);
