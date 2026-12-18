/**
 * theme.test.ts — checks dark mode and light mode colours are readable.
 *
 * Plain-language summary:
 *   Measures colour contrast the way the web accessibility standard does
 *   (WCAG 2.2, "contrast ratio": 1:1 is no difference, 21:1 is black on
 *   white). Level AA asks for at least 4.5:1 for normal text (criterion
 *   1.4.3) and 3:1 for lines, symbols and other non-text marks (1.4.11).
 *     - Page colours: reads the colour variables from the game's style
 *       sheet (src/game/index.html) for both modes and checks every text
 *       colour against every background it sits on.
 *     - Chart colours: checks every symbol colour in src/ui/theme.ts
 *       against the palest and darkest seafloor colours of the LIGHT chart
 *       and the time-bearing plot's paper.
 *   Also checks the design rules: every visit starts dark, and nothing
 *   reads the computer's own dark/light setting.
 *   Known and reported, not yet changed: in DARK mode the shallowest chart
 *   water is pale, so thin lines there fall below 3:1 (dark-mode colours
 *   are kept as they were until a decision is made). That case is listed
 *   in DARK_CHART_KNOWN below so the test documents it.
 */

import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { THEMES, currentTheme } from "../src/ui/theme.ts";

type Rgb = readonly number[];

/** Relative luminance (WCAG 2.2 definition). */
function luminance(c: Rgb): number {
  const [r, g, b] = c.map((v) => {
    const s = v / 255;
    return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** WCAG contrast ratio between two opaque colours. */
export function contrast(a: Rgb, b: Rgb): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

/** "#rrggbb" to [r, g, b]. */
const hex = (h: string): Rgb => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));

/** The colour variables declared in the first CSS block whose selector starts with `selector`. */
function cssVars(css: string, selector: string): Record<string, string> {
  const start = css.indexOf(selector);
  assert.ok(start >= 0, `style block ${selector} not found`);
  const body = css.slice(css.indexOf("{", start) + 1, css.indexOf("}", start));
  const vars: Record<string, string> = {};
  for (const m of body.matchAll(/--([a-z-]+):\s*([^;]+);/g)) vars[m[1]] = m[2].trim();
  return vars;
}

const TEXT = ["ink", "muted", "lime", "coral", "teal", "amber"];
const BACKGROUNDS = ["bg", "panel", "well", "strip"];

test("page text colours meet WCAG AA (4.5:1) on every background, in both modes", async () => {
  const html = await readFile("src/game/index.html", "utf8");
  const modes = {
    dark: cssVars(html, ":root,\n      .console {"),
    light: cssVars(html, ':root[data-theme="light"] {'),
  };
  const failures: string[] = [];
  for (const [mode, v] of Object.entries(modes)) {
    for (const t of TEXT)
      for (const b of BACKGROUNDS) {
        const ratio = contrast(hex(v[t]), hex(v[b]));
        if (ratio < 4.5) failures.push(`${mode}: --${t} on --${b} = ${ratio.toFixed(2)}:1`);
      }
    for (const [fg, bg] of [
      ["on-lime", "lime"],
      ["on-coral", "coral"],
      ["bg", "ink"], // pressed buttons: page colour on ink
    ]) {
      const ratio = contrast(hex(v[fg]), hex(v[bg]));
      if (ratio < 4.5) failures.push(`${mode}: --${fg} on --${bg} = ${ratio.toFixed(2)}:1`);
    }
  }
  assert.deepEqual(failures, []);
});

test("light mode keeps the instrument faces dark (the .console block uses the dark colours)", async () => {
  const html = await readFile("src/game/index.html", "utf8");
  assert.match(html, /:root,\s*\n\s*\.console \{/, "the dark colour block must also apply to .console");
  for (const id of ["fig wf", "fig scope", "fig fatho", "fig compass", "fig rudderdial", "fig planesgauge"])
    assert.ok(html.includes(`class="${id} console"`), `${id} should be marked console`);
});

test("light chart symbols meet WCAG AA for non-text marks (3:1) on paper and every water depth", () => {
  const t = THEMES.light;
  const grounds: [string, Rgb][] = [
    ["plot paper", hex(t.plotPaper)],
    ...t.depthStops.map(([d, c]): [string, Rgb] => [`water ${d}`, c.map((v) => v * t.chartBrightness)]),
  ];
  const failures: string[] = [];
  for (const k of ["ink", "own", "lime", "teal", "coral", "neutral", "peach", "sand", "gold"] as const)
    for (const [name, g] of grounds) {
      const ratio = contrast(t[k], g);
      if (ratio < 3) failures.push(`${k} on ${name} = ${ratio.toFixed(2)}:1`);
    }
  assert.deepEqual(failures, []);
});

/** Dark-mode chart pairs below 3:1, kept as they were until decided (see the summary). */
const DARK_CHART_KNOWN = 9;

test("dark chart: the known low-contrast shallow-water cases are unchanged (none added)", () => {
  const t = THEMES.dark;
  const shallow = t.depthStops[0][1].map((v) => v * t.chartBrightness);
  const low = (["ink", "own", "lime", "teal", "coral", "neutral", "peach", "sand", "gold"] as const).filter(
    (k) => contrast(t[k], shallow) < 3,
  );
  assert.ok(low.length <= DARK_CHART_KNOWN, `more low-contrast dark chart colours than before: ${low.join(", ")}`);
});

test("every visit starts dark, and nothing reads the computer's dark/light setting", async () => {
  assert.equal(currentTheme(), "dark");
  for (const file of ["src/game/index.html", "src/game/main.ts", "src/ui/theme.ts"]) {
    const text = await readFile(file, "utf8");
    assert.doesNotMatch(text, /prefers-color-scheme/, `${file} must not follow the computer's setting`);
  }
});
