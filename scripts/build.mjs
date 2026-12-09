/**
 * build.mjs — turns the source code into one web page you can open.
 *
 * Plain-language summary:
 *   Browsers can't run TypeScript directly, so esbuild translates it into
 *   plain JavaScript and joins all the files into one. This script then
 *   pastes that JavaScript into the page layout (src/debug/index.html) and
 *   writes the finished, self-contained page to dist/index.html.
 *
 *   Run it with:  npm run build
 */

import { build } from "esbuild";
import { mkdir, readFile, writeFile } from "node:fs/promises";

const result = await build({
  entryPoints: ["src/debug/main.ts"],
  bundle: true,
  format: "iife",
  target: "es2020",
  // Left readable (not minified) so anyone can inspect the published page.
  minify: false,
  write: false,
});

const script = result.outputFiles[0].text.replaceAll("</script", "<\\/script");
const template = await readFile("src/debug/index.html", "utf8");
if (!template.includes("<!-- APP_SCRIPT -->")) throw new Error("index.html is missing the APP_SCRIPT marker");
// Use a function so "$" characters in the code are not treated specially.
const page = template.replace("<!-- APP_SCRIPT -->", () => `<script>\n${script}</script>`);

await mkdir("dist", { recursive: true });
await writeFile("dist/index.html", page);
console.log(`Built dist/index.html (${(page.length / 1024).toFixed(0)} KB)`);
