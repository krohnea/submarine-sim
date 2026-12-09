/**
 * build.mjs — turns the source code into one web page you can open.
 *
 * Plain-language summary:
 *   Browsers can't run TypeScript directly, so esbuild translates it into
 *   plain JavaScript and joins all the files into one. This script then
 *   pastes that JavaScript into each page's layout and writes finished,
 *   self-contained pages:
 *     dist/index.html  - the playable prototype (src/game/)
 *     dist/debug.html  - the developer debug map (src/debug/)
 *
 *   Run it with:  npm run build
 */

import { build } from "esbuild";
import { mkdir, readFile, writeFile } from "node:fs/promises";

/** Each page: its TypeScript entry point, its HTML layout, and the output file. */
const PAGES = [
  { entry: "src/game/main.ts", template: "src/game/index.html", output: "dist/index.html" },
  { entry: "src/debug/main.ts", template: "src/debug/index.html", output: "dist/debug.html" },
];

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
  const script = result.outputFiles[0].text.replaceAll("</script", "<\\/script");
  const template = await readFile(pageSpec.template, "utf8");
  if (!template.includes("<!-- APP_SCRIPT -->"))
    throw new Error(`${pageSpec.template} is missing the APP_SCRIPT marker`);
  // Use a function so "$" characters in the code are not treated specially.
  const page = template.replace("<!-- APP_SCRIPT -->", () => `<script>\n${script}</script>`);
  await writeFile(pageSpec.output, page);
  console.log(`Built ${pageSpec.output} (${(page.length / 1024).toFixed(0)} KB)`);
}
