/**
 * build.mjs — turns the source code into one web page you can open.
 *
 * Plain-language summary:
 *   Browsers can't run TypeScript directly, so it is translated into
 *   plain JavaScript and joined into one script. This script then pastes
 *   that JavaScript (and, for the Standard font build, the font) into each
 *   page's layout and writes finished, self-contained pages.
 *
 *   There are two ways of joining the code:
 *     - readable (the Standard font build): every note and every name is
 *       kept, with a "START HERE" guide at the top, so players can open
 *       their download and learn how the game works. See
 *       scripts/readable-script.mjs and scripts/start-here.txt.
 *     - compact (the Lite build, the Manual page and the proof suite):
 *       esbuild shortens the names and drops the notes, for a small file.
 *       Lite and the Manual page also lose the notes in their page layout,
 *       and have one line at the top saying where the documented version is.
 *   Standard and Lite play exactly the same game.
 *
 *   The pages:
 *     dist/submarine-sonar-missions-v<version>-offline-standard-font.html -
 *       the game (src/game/) with the IBM Plex Sans font built in, so it
 *       looks the same everywhere, and all the code's notes: the main
 *       version, for most players
 *     dist/submarine-sonar-missions-v<version>-offline-lite.html - the same
 *       game using the computer's own fonts: the smallest file, for the
 *       edge case of sharing the game as plain text and saving it as .html
 *     the same two games again as .txt files (same names, .txt ending):
 *       byte-for-byte the same text, offered on the front page for people
 *       who want to keep or send the game as plain text and rename it to
 *       .html later to play it
 *     dist/submarine-sonar-missions-v<version>-manual.html - the game's
 *       Manual on its own page, no game (front page, "Read the Manual"):
 *       the suite's Manual-tab page (src/manual-tab/) with the built-in
 *       font. The game keeps its own Manual.
 *     dist/submarine-sonar-missions-v<version>-manual.txt - the Manual's
 *       words as readable plain text, for any text editor (not a copy of
 *       the page above), written by src/manual/plain-text.ts.
 *     dist/proof-suite.html - the developer "Proofing and testing suite"
 *       (src/suite/), own fonts: one page with tabs. Each tool tab is a
 *       whole page built here and held inside the suite (World map =
 *       src/debug/, Audio bench = src/bench/), plus a Tests tab listing
 *       every automated test, read from tests/ by scripts/test-list.mjs.
 *       Also written as dist/proof-suite.txt (same text) for the front
 *       page's "Download as Text", like the game.
 *       The tool tabs are listed in SUITE_TOOLS below: adding a tool is
 *       one entry there.
 *     dist/index.html  - the website's front page (src/site/): version,
 *       Play button, which game file to pick, and the standalone Manual,
 *       with their sizes
 *   Each is one self-contained file that never connects to the internet,
 *   named with its version so it can be shared.
 *
 *   The game's Manual (Manual button, or the Esc menu) is written in
 *   src/manual/manual.md. This script turns it into HTML with
 *   src/manual/markdown.ts and pastes it into the game at the MANUAL_TEXT
 *   marker, with a button per section at MANUAL_SECTIONS. The suite's
 *   Manual tab and the standalone Manual page get the same text the same
 *   way, and the plain-text Manual is written from that same HTML, so they
 *   always match.
 *
 *   The front page's "Send Feedback" button opens an anonymous Google Form.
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
import { manualToPlainText } from "../src/manual/plain-text.ts";
import { expandSourceDetails } from "../src/manual/source-details.ts";
import { readableScript, safeInPage, startHereGuide, withoutLayoutNotes, withTopNote } from "./readable-script.mjs";
import { escapeHtml, listTests, testListHtml } from "./test-list.mjs";

const pkg = JSON.parse(await readFile("package.json", "utf8"));
const VERSION = pkg.version;
const RELEASE_DATE = pkg.releaseDate;
const GAME_NAME = `submarine-sonar-missions-v${VERSION}`;
/** The standalone Manual's file name (no ending), e.g. submarine-sonar-missions-v0.5.5-manual. */
const MANUAL_NAME = `${GAME_NAME}-manual`;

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
 *         everywhere. The main version: the Play Now button opens it. Its
 *         code is readable: all notes and names kept.
 *   lite: no built-in font; uses the computer's own fonts (Segoe UI on
 *         Windows/Edge, San Francisco on Apple, Roboto on Android). Smallest;
 *         for sharing the game as plain text. Its layout still matters.
 *         Its code is compact: no notes, short names.
 * A future online (multiplayer) build would get its own "-online" name.
 */
const FONT_BUILDS = [
  { suffix: "offline-standard-font", font: builtInFont, readable: true },
  { suffix: "offline-lite", font: async () => "", readable: false },
];

/** The one line at the top of the Lite build, for anyone who opens it hoping to read the code. */
const LITE_NOTE =
  "<!-- This is the Lite version, squeezed small, so its code is hard to read. The Standard font version is the same " +
  "game with every part of the code explained: https://krohnea.github.io/submarine-sim/ -->";
/** The same kind of line for the Manual's own page. */
const MANUAL_NOTE =
  "<!-- The code of this page is squeezed small, so it is hard to read. The Standard font version of the game has " +
  "every part of the code explained: https://krohnea.github.io/submarine-sim/ -->";
/** Each page: its TypeScript entry point, its HTML layout, and the output files with their font. */
const PAGES = [
  ...FONT_BUILDS.map((b) => ({
    entry: "src/game/main.ts",
    template: "src/game/index.html",
    output: `dist/${GAME_NAME}-${b.suffix}.html`,
    // Also written as plain text (same contents) for the front page's "text only" download.
    textCopy: `dist/${GAME_NAME}-${b.suffix}.txt`,
    font: b.font,
    readable: b.readable,
    compactNote: b.readable ? undefined : LITE_NOTE,
  })),
  // The Manual on its own (front page, "Read the Manual"): the same Manual as
  // in the game, from the same manual.md, on a page with no game. It reuses
  // the suite's Manual-tab layout (src/manual-tab/), with the built-in font
  // like the main game file. Its .txt is NOT a copy of this page: it is the
  // Manual's words as readable plain text, written further down.
  {
    entry: "src/manual-tab/main.ts",
    template: "src/manual-tab/index.html",
    output: `dist/${MANUAL_NAME}.html`,
    font: builtInFont,
    compactNote: MANUAL_NOTE,
  },
];
/**
 * The tool tabs of the Proofing and testing suite (dist/proof-suite.html),
 * in tab order. Each is a whole page of its own (entry + layout), built like
 * the pages above and placed in the suite in its own frame, so the tools
 * never mix up each other's buttons or styles. The Tests tab is added after
 * these by the build. To add a proof tool: write its page in its own folder
 * under src/, then add one entry here (id = the tab's name in the web
 * address, e.g. proof-suite.html#world-map; label = the tab's text;
 * blurb = the tip shown when you hover over the tab). Also add a line for it
 * to the "See How It Works" list on the front page (src/site/index.html).
 */
const SUITE_TOOLS = [
  {
    id: "world-map",
    label: "World map",
    // Shown as the tab's hover tip.
    blurb: "The hidden truth from above and side-on, with true readouts and a simple helm. Spoiler for the missions.",
    entry: "src/debug/main.ts",
    template: "src/debug/index.html",
  },
  {
    id: "sound-paths",
    label: "Sound paths",
    blurb:
      "Side view of the bent sound paths and how loud a source is at every range and depth. Click to place a listener.",
    entry: "src/paths/main.ts",
    template: "src/paths/index.html",
  },
  {
    id: "vessels",
    label: "Vessels",
    blurb:
      "Every ship in a mission: the values it picked from its class ranges, its sound right now, and its quiet state.",
    entry: "src/vessels/main.ts",
    template: "src/vessels/index.html",
  },
  {
    id: "fathometer",
    label: "Fathometer",
    blurb:
      "The echo sounder's 30° beam over the true seafloor: what it reads beside the wreck, near a rock, on a slope.",
    entry: "src/sounder/main.ts",
    template: "src/sounder/index.html",
  },
  {
    id: "water-probes",
    label: "Water probes",
    blurb: "Launch the game's water probe anywhere: what it reports against the true water and the true layer depth.",
    entry: "src/probes/main.ts",
    template: "src/probes/index.html",
  },
  {
    id: "sea-life-weather",
    label: "Sea life and weather",
    blurb: "Whales, fish, shrimp, rain and currents: where they are, what they sound like and how loud, at any hour.",
    entry: "src/ocean/main.ts",
    template: "src/ocean/index.html",
  },
  {
    id: "towed-array",
    label: "Towed array",
    blurb:
      "The game's towed array from above: how a turn bends it, what it hears, and the mirror image that gives away which side is real.",
    entry: "src/array/main.ts",
    template: "src/array/index.html",
  },
  {
    id: "manual",
    label: "Manual",
    blurb: "The game's full Manual, the same as in the game: how to play, the real science, and its sources.",
    entry: "src/manual-tab/main.ts",
    template: "src/manual-tab/index.html",
  },
  {
    id: "audio-bench",
    label: "Audio bench",
    blurb: "Your sub and one contact in an empty ocean: listen, give orders, tune, and run the listening tests.",
    entry: "src/bench/main.ts",
    template: "src/bench/index.html",
  },
];

/** Put the version, release date and file names in wherever their markers appear. */
const stamp = (text) =>
  text
    .replaceAll("__GAME_VERSION__", VERSION)
    .replaceAll("__GAME_RELEASE_DATE__", RELEASE_DATE)
    .replaceAll("__GAME_LITE_FILE__", `${GAME_NAME}-offline-lite.html`)
    .replaceAll("__GAME_STANDARD_FILE__", `${GAME_NAME}-offline-standard-font.html`)
    .replaceAll("__GAME_LITE_TEXT__", `${GAME_NAME}-offline-lite.txt`)
    .replaceAll("__GAME_STANDARD_TEXT__", `${GAME_NAME}-offline-standard-font.txt`)
    .replaceAll("__MANUAL_FILE__", `${MANUAL_NAME}.html`)
    .replaceAll("__MANUAL_TEXT_FILE__", `${MANUAL_NAME}.txt`);

/** The Manual, turned into HTML once and pasted into every game page. */
const manual = manualToHtml(await readFile("src/manual/manual.md", "utf8"));
const manualSections = manual.sections
  .map((s) => `<button type="button" data-manual-section="${s.id}">${s.title}</button>`)
  .join("");
console.log(`Manual: ${manual.sections.length} sections, ${manual.topicCount} topics`);

/**
 * The game's whole style sheet (the one <style> block of src/game/index.html),
 * pasted into the suite's Manual tab at GAME_STYLE so the Manual there looks
 * exactly like the game's, with no hand-made copy to keep in step.
 */
const gameStyle = (await readFile("src/game/index.html", "utf8")).match(/<style>[\s\S]*?<\/style>/)?.[0];
if (!gameStyle) throw new Error("src/game/index.html has no <style> block for the suite's Manual tab");

/** The compact way of joining the code: esbuild shortens names and drops notes. */
async function compactScript(entry) {
  const result = await build({
    entryPoints: [entry],
    bundle: true,
    format: "iife",
    target: "es2020",
    minify: true,
    write: false,
  });
  return result.outputFiles[0].text;
}

/**
 * Build one page (entry + layout + font) into finished, self-contained HTML
 * text. pageSpec.readable keeps all notes and adds the START HERE guide;
 * pageSpec.compactNote (Lite and the Manual page) takes the notes out of the
 * layout too and puts that one line at the top instead; with neither (the
 * proof suite) the code is compact and the layout keeps its notes.
 */
async function buildPage(pageSpec) {
  let code;
  let template = await readFile(pageSpec.template, "utf8");
  if (pageSpec.readable) {
    const { script: readable, files } = await readableScript(pageSpec.entry);
    code = readable;
    template = withTopNote(template, await startHereGuide(files));
  } else {
    code = await compactScript(pageSpec.entry);
    if (pageSpec.compactNote) template = withTopNote(withoutLayoutNotes(template), pageSpec.compactNote);
  }
  const script = safeInPage(stamp(code));
  template = stamp(template);
  if (!template.includes("<!-- APP_SCRIPT -->"))
    throw new Error(`${pageSpec.template} is missing the APP_SCRIPT marker`);
  const fontFace = await pageSpec.font();
  if (!template.includes("<!-- FONT_FACE")) throw new Error(`${pageSpec.template} is missing the FONT_FACE marker`);
  // Use functions so "$" characters in the code are not treated specially.
  return template
    .replace(/<!-- FONT_FACE[^>]*-->/, () => fontFace)
    .replace("<!-- MANUAL_SECTIONS -->", () => manualSections)
    .replace("<!-- MANUAL_TEXT -->", () => manual.html)
    .replace(/<!-- GAME_STYLE[^>]*-->/, () => gameStyle)
    .replace("<!-- SUITE_TABS -->", () => pageSpec.suiteTabs ?? "")
    .replace("<!-- SUITE_PANELS -->", () => pageSpec.suitePanels ?? "")
    .replace("<!-- APP_SCRIPT -->", () => `<script>\n${script}</script>`);
}

await mkdir("dist", { recursive: true });
for (const pageSpec of PAGES) {
  const page = await buildPage(pageSpec);
  await writeFile(pageSpec.output, page);
  console.log(`Built ${pageSpec.output} (${(page.length / 1024).toFixed(0)} KB)`);
  if (pageSpec.textCopy) {
    await writeFile(pageSpec.textCopy, page);
    console.log(`Built ${pageSpec.textCopy} (same page as plain text)`);
  }
}

// The Manual as readable plain text (front page, "Read the Manual" >
// "Download as Text"), written from the same HTML as the game's Manual, with
// the source tables filled in, by src/manual/plain-text.ts.
const manualText = manualToPlainText(expandSourceDetails(manual.html), VERSION, RELEASE_DATE);
await writeFile(`dist/${MANUAL_NAME}.txt`, manualText);
console.log(`Built dist/${MANUAL_NAME}.txt (the Manual as readable plain text, ${(manualText.length / 1024).toFixed(0)} KB)`);

// The Proofing and testing suite. Each tool page goes into the suite inside a
// frame's srcdoc (a page held in the suite file itself, so it still needs no
// internet and no other files). Frames start empty (data-srcdoc) and are
// filled the first time their tab is opened (src/suite/main.ts), so only
// tools you open run. Only "&" and '"' need escaping inside a quoted attribute.
const attr = (text) => text.replaceAll("&", "&amp;").replaceAll('"', "&quot;");
const testFiles = await listTests("tests");
const testCount = testFiles.reduce((n, f) => n + f.tests.length, 0);
const testsTab = {
  id: "tests",
  label: `Tests (${testCount})`,
  blurb: "Every automated test, what it checks, grouped by file.",
};
const suiteTabs = [...SUITE_TOOLS, testsTab]
  .map(
    (t) =>
      `<button type="button" role="tab" id="tab-${t.id}" aria-controls="panel-${t.id}" data-tab="${t.id}" title="${escapeHtml(t.blurb)}">${escapeHtml(t.label)}</button>`,
  )
  .join("\n");
const suitePanels = [];
for (const tool of SUITE_TOOLS) {
  const page = await buildPage({ ...tool, font: FONT_BUILDS[1].font });
  suitePanels.push(
    `<section class="tool" role="tabpanel" id="panel-${tool.id}" aria-labelledby="tab-${tool.id}" hidden>` +
      `<iframe title="${attr(tool.label)}" data-srcdoc="${attr(page)}"></iframe></section>`,
  );
  console.log(`  suite tab "${tool.label}": ${(page.length / 1024).toFixed(0)} KB`);
}
suitePanels.push(
  `<section class="tests" role="tabpanel" id="panel-tests" aria-labelledby="tab-tests" hidden>${testListHtml(testFiles)}</section>`,
);
const suite = await buildPage({
  entry: "src/suite/main.ts",
  template: "src/suite/index.html",
  font: FONT_BUILDS[1].font,
  suiteTabs,
  suitePanels: suitePanels.join("\n"),
});
await writeFile("dist/proof-suite.html", suite);
console.log(`Built dist/proof-suite.html (${(suite.length / 1024).toFixed(0)} KB, ${testCount} tests listed)`);
// Also as plain text (same contents), for the front page's "Download as Text", like the game.
await writeFile("dist/proof-suite.txt", suite);
console.log("Built dist/proof-suite.txt (same suite as plain text)");

// The website's front page: version, Play button, and the two game files
// (each as a playable .html and as a plain .txt copy) with their measured sizes, and the
// suite's size for its download links. Plain HTML, no code of its own.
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
  .replaceAll("__GAME_STANDARD_KB__", await kb(`dist/${GAME_NAME}-offline-standard-font.html`))
  .replaceAll("__MANUAL_KB__", await kb(`dist/${MANUAL_NAME}.html`))
  .replaceAll("__MANUAL_TEXT_KB__", await kb(`dist/${MANUAL_NAME}.txt`))
  .replaceAll("__SUITE_KB__", await kb("dist/proof-suite.html"));
await writeFile("dist/index.html", frontPage);
console.log(`Built dist/index.html (front page, ${(frontPage.length / 1024).toFixed(0)} KB)`);
