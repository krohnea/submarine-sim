/**
 * palettes.test.ts — checks every look (mode × palette) is readable, and that
 * the palettes do what they promise.
 *
 * Plain-language summary:
 *   A look is dark or light mode plus a palette: Standard, Grayscale, Cool
 *   Blue or High Contrast (src/ui/palettes.ts). For all 8 looks this checks:
 *     - page text contrast (WCAG 2.2): at least 4.5:1 (AA, criterion 1.4.3),
 *       and 7:1 (AAA, criterion 1.4.6) in High Contrast;
 *     - chart symbols on every water depth and on the plot paper: at least
 *       3:1 (AA for marks, 1.4.11) on light charts, 4.5:1 in High Contrast.
 *       Dark charts other than High Contrast have known weak spots on the
 *       palest shallow water; their number is pinned so none are added;
 *     - Grayscale has no colour, and keeps Standard's brightness exactly
 *       up to rounding (so every contrast number is within 1% of Standard's);
 *     - High Contrast keeps its four accent colours (orders, contacts,
 *       caution, danger) apart for colour-blind players, measured with the
 *       Machado, Oliveira & Fernandes (2009) simulation of protanopia,
 *       deuteranopia and tritanopia and the CIE 1976 colour difference (ΔE;
 *       about 2 is just noticeable, above 10 clearly different);
 *     - every sonar colour map gets steadily brighter from quiet to loud,
 *       so a louder sound never looks quieter;
 *     - Standard's page colours in palettes.ts match index.html's style
 *       sheet, and the sonar and instrument code draws only with palette
 *       colours (no fixed colours left that a palette would miss);
 *     - every visit starts dark, on Standard;
 *     - sonar display polarity (Settings): Dark Signals ("black hot") runs
 *       each palette's sonar maps backwards, so they get steadily DARKER
 *       from quiet to loud with the same range; the marks and scale numbers
 *       drawn on those light screens stay readable (text 4.5:1, 7:1 in High
 *       Contrast; marks 3:1, 4.5:1 in High Contrast); only the sonar screens
 *       change (instrument faces keep their colours); every visit starts on
 *       Bright Signals.
 */

import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { PALETTES, PALETTE_NAMES, contrast, darkSignalsConsole, hex, luminance, type Rgb } from "../src/ui/palettes.ts";
import { con, currentPaletteName, currentPolarity, currentTheme, setPolarity, sonar } from "../src/ui/theme.ts";

const MODES = ["dark", "light"] as const;
const TEXT = ["ink", "muted", "lime", "coral", "teal", "amber"];
const BACKGROUNDS = ["bg", "panel", "well", "strip"];
const MARKS = ["ink", "own", "lime", "teal", "coral", "neutral", "peach", "sand", "gold"] as const;

/** "#rrggbb" or "rgb(a)(r, g, b, …)" to [r, g, b]. */
function parse(colour: string): Rgb {
  if (colour.startsWith("#")) return hex(colour);
  const m = colour.match(/(\d+),\s*(\d+),\s*(\d+)/);
  assert.ok(m, `can't read colour ${colour}`);
  return [Number(m[1]), Number(m[2]), Number(m[3])];
}

test("page text meets AA 4.5:1 in every look, and AAA 7:1 in High Contrast", () => {
  const failures: string[] = [];
  for (const p of PALETTE_NAMES)
    for (const m of MODES) {
      const css = PALETTES[p][m].css;
      const need = p === "contrast" ? 7 : 4.5;
      const pairs: [string, string][] = [
        ...TEXT.flatMap((t) => BACKGROUNDS.map((b): [string, string] => [t, b])),
        ["on-lime", "lime"],
        ["on-coral", "coral"],
        ["bg", "ink"],
      ];
      for (const [fg, bg] of pairs) {
        const ratio = contrast(parse(css[fg]), parse(css[bg]));
        if (ratio < need) failures.push(`${p} ${m}: --${fg} on --${bg} = ${ratio.toFixed(2)}:1`);
      }
    }
  assert.deepEqual(failures, []);
});

/** Chart grounds: plot paper and every seafloor depth colour as drawn. */
function grounds(p: (typeof PALETTE_NAMES)[number], m: (typeof MODES)[number]): [string, Rgb][] {
  const c = PALETTES[p][m].chart;
  return [
    ["plot paper", parse(c.plotPaper)],
    ...c.depthStops.map(([d, rgb]): [string, Rgb] => [
      `water ${d}`,
      rgb.map((v) => v * c.chartBrightness) as unknown as Rgb,
    ]),
  ];
}

test("chart symbols: 3:1 on every light chart, 4.5:1 on both High Contrast charts", () => {
  const failures: string[] = [];
  for (const p of PALETTE_NAMES)
    for (const m of MODES) {
      if (m === "dark" && p !== "contrast") continue;
      const need = p === "contrast" ? 4.5 : 3;
      const c = PALETTES[p][m].chart;
      for (const k of MARKS)
        for (const [name, g] of grounds(p, m)) {
          const ratio = contrast(c[k], g);
          if (ratio < need) failures.push(`${p} ${m}: ${k} on ${name} = ${ratio.toFixed(2)}:1`);
        }
    }
  assert.deepEqual(failures, []);
});

/**
 * Dark charts (except High Contrast): symbol/ground pairs below 3:1, mostly
 * on the palest shallow water. Known and left as they are until decided.
 */
const DARK_KNOWN_WEAK = { standard: 14, grayscale: 14, cool: 6 } as const;

test("dark charts: the known weak spots on pale shallow water are not getting worse", () => {
  for (const p of ["standard", "grayscale", "cool"] as const) {
    const c = PALETTES[p].dark.chart;
    let weak = 0;
    for (const k of MARKS) for (const [, g] of grounds(p, "dark")) if (contrast(c[k], g) < 3) weak++;
    assert.ok(weak <= DARK_KNOWN_WEAK[p], `${p} dark chart: ${weak} pairs below 3:1 (known ${DARK_KNOWN_WEAK[p]})`);
  }
});

test("Grayscale: no colour anywhere, and the same brightness as Standard", () => {
  const isGrey = (c: Rgb) => c[0] === c[1] && c[1] === c[2];
  for (const m of MODES) {
    const g = PALETTES.grayscale[m];
    const s = PALETTES.standard[m];
    for (const [k, v] of Object.entries(g.css)) {
      assert.ok(isGrey(parse(v)), `grayscale ${m} --${k} = ${v} is not grey`);
      // Same brightness up to rounding to whole grey levels: contrast with anything changes by under 1%.
      const ratio = (luminance(parse(v)) + 0.05) / (luminance(parse(s.css[k])) + 0.05);
      assert.ok(
        Math.abs(ratio - 1) < 0.01,
        `grayscale ${m} --${k} brightness differs from Standard (${ratio.toFixed(4)})`,
      );
    }
    for (const k of MARKS) assert.ok(isGrey(g.chart[k]), `grayscale ${m} chart ${k} is not grey`);
    for (const [, c] of g.chart.depthStops) assert.ok(isGrey(c), `grayscale ${m} water is not grey`);
  }
  const con = PALETTES.grayscale.console;
  for (const t of [0, 0.25, 0.5, 0.75, 1])
    for (const map of [con.waterfall, con.scope, con.narrowband, con.field]) assert.ok(isGrey(map(t)));
});

// ---- colour-blindness simulation (Machado, Oliveira & Fernandes 2009, severity 1.0) ----

const MACHADO = {
  protanopia: [
    [0.152286, 1.052583, -0.204868],
    [0.114503, 0.786281, 0.099216],
    [-0.003882, -0.048116, 1.051998],
  ],
  deuteranopia: [
    [0.367322, 0.860646, -0.227968],
    [0.280085, 0.672501, 0.047413],
    [-0.01182, 0.04294, 0.968881],
  ],
  tritanopia: [
    [1.255528, -0.076749, -0.178779],
    [-0.078411, 0.930809, 0.147602],
    [0.004733, 0.691367, 0.3039],
  ],
};
const toLinear = (v: number) => {
  const s = v / 255;
  return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
};
const toSrgb = (v: number) => {
  const x = Math.min(1, Math.max(0, v));
  return 255 * (x <= 0.0031308 ? 12.92 * x : 1.055 * x ** (1 / 2.4) - 0.055);
};
function simulate(c: Rgb, kind: keyof typeof MACHADO | "normal"): number[] {
  if (kind === "normal") return [...c];
  const l = c.map(toLinear);
  return MACHADO[kind].map((row) => toSrgb(row[0] * l[0] + row[1] * l[1] + row[2] * l[2]));
}
/** CIE 1976 L*a*b* (D65 white). */
function lab(c: number[]): number[] {
  const [r, g, b] = c.map(toLinear);
  const f = (t: number) => (t > 216 / 24389 ? Math.cbrt(t) : ((24389 / 27) * t) / 116 + 16 / 116);
  const x = f((0.4124 * r + 0.3576 * g + 0.1805 * b) / 0.95047);
  const y = f(0.2126 * r + 0.7152 * g + 0.0722 * b);
  const z = f((0.0193 * r + 0.1192 * g + 0.9505 * b) / 1.08883);
  return [116 * y - 16, 500 * (x - y), 200 * (y - z)];
}
const deltaE = (a: number[], b: number[]) => {
  const p = lab(a);
  const q = lab(b);
  return Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]);
};

/** Smallest colour difference between any two of the four accent colours, as seen with `kind`. */
function worstSeparation(
  p: (typeof PALETTE_NAMES)[number],
  m: (typeof MODES)[number],
  kind: Parameters<typeof simulate>[1],
) {
  const css = PALETTES[p][m].css;
  const accents = ["lime", "teal", "amber", "coral"].map((k) => simulate(parse(css[k]), kind));
  let worst = Infinity;
  for (let i = 0; i < 4; i++) for (let j = i + 1; j < 4; j++) worst = Math.min(worst, deltaE(accents[i], accents[j]));
  return worst;
}

test("High Contrast keeps its accent colours apart for colour-blind players", () => {
  // Measured when the palette was designed (ΔE): dark 31+ for red-green types, 10 for tritanopia;
  // light 10+ for every type. Standard, for comparison: dark 8, light 4 (red-green).
  for (const kind of ["protanopia", "deuteranopia"] as const) {
    assert.ok(worstSeparation("contrast", "dark", kind) >= 30, `dark, ${kind}`);
    assert.ok(worstSeparation("contrast", "light", kind) >= 9.5, `light, ${kind}`);
    assert.ok(worstSeparation("contrast", "dark", kind) > worstSeparation("standard", "dark", kind));
    assert.ok(worstSeparation("contrast", "light", kind) > worstSeparation("standard", "light", kind));
  }
  assert.ok(worstSeparation("contrast", "dark", "tritanopia") >= 9.5, "dark, tritanopia");
  assert.ok(worstSeparation("contrast", "light", "tritanopia") >= 8.5, "light, tritanopia");
});

test("every sonar colour map gets steadily brighter from quiet to loud", () => {
  for (const p of PALETTE_NAMES) {
    const con = PALETTES[p].console;
    for (const [name, map] of Object.entries({
      waterfall: con.waterfall,
      scope: con.scope,
      narrowband: con.narrowband,
      field: con.field,
    })) {
      let last = -1;
      for (let i = 0; i <= 50; i++) {
        const l = luminance(map(i / 50));
        assert.ok(l >= last - 1e-9, `${p} ${name} map gets darker near ${i / 50}`);
        last = l;
      }
      // Loudest against quietest: plenty of range to show faint and strong sounds.
      assert.ok(contrast(map(1), map(0)) >= 10, `${p} ${name} map range`);
    }
  }
});

test("Standard's page colours in palettes.ts match index.html's style sheet", async () => {
  const html = await readFile("src/game/index.html", "utf8");
  const block = (selector: string) => {
    const start = html.indexOf(selector);
    assert.ok(start >= 0, `${selector} not found`);
    const body = html.slice(html.indexOf("{", start) + 1, html.indexOf("}", start));
    return Object.fromEntries([...body.matchAll(/--([a-z-]+):\s*([^;]+);/g)].map((m) => [m[1], m[2].trim()]));
  };
  assert.deepEqual(block(":root,\n      .console {"), { ...PALETTES.standard.dark.css });
  assert.deepEqual(block(':root[data-theme="light"] {'), { ...PALETTES.standard.light.css });
});

test("sonar screens and instruments draw only with palette colours", async () => {
  const files = [
    "waterfall-view",
    "scope-view",
    "narrowband-view",
    "fathometer-view",
    "compass-view",
    "rudder-view",
    "planes-view",
    "strip-gauges",
    "manual-figures",
  ].map((f) => `src/game/${f}.ts`);
  for (const file of files) {
    const code = await readFile(file, "utf8");
    assert.doesNotMatch(code, /["'`]#[0-9a-fA-F]{3,6}["'`]|["'`]rgba?\(\s*\d/, `${file} has a fixed colour`);
    assert.doesNotMatch(code, /\bCOLORS\./, `${file} uses the fixed COLORS list`);
  }
});

test("every visit starts dark, on the Standard palette", () => {
  assert.equal(currentTheme(), "dark");
  assert.equal(currentPaletteName(), "standard");
});

// ---- Sonar display polarity -----------------------------------------------------------

test("Dark Signals runs each sonar map backwards: steadily darker from quiet to loud, same range", () => {
  for (const p of PALETTE_NAMES) {
    const bright = PALETTES[p].console;
    const dark = darkSignalsConsole(PALETTES[p]);
    for (const name of ["waterfall", "scope", "narrowband"] as const) {
      let last = Infinity;
      for (let i = 0; i <= 50; i++) {
        const t = i / 50;
        assert.deepEqual(dark[name](t), bright[name](1 - t), `${p} ${name} is not the bright map reversed`);
        const l = luminance(dark[name](t));
        assert.ok(l <= last + 1e-9, `${p} ${name} gets lighter near ${t}`);
        last = l;
      }
      assert.ok(contrast(dark[name](0), dark[name](1)) >= 10, `${p} ${name} range`);
    }
    // The sound-path pictures are maps of path loss, not sonar screens: unchanged.
    assert.equal(dark.field, bright.field);
  }
});

test("marks and numbers on Dark Signals sonar screens are readable", () => {
  for (const p of PALETTE_NAMES) {
    const s = darkSignalsConsole(PALETTES[p]);
    const hc = p === "contrast";
    // Every light background a mark can sit on: the faces, the scale strips, and silence on each map.
    const backs: Rgb[] = [s.face, s.bg, s.well, s.surround!, s.waterfall(0), s.scope(0), s.narrowband(0)];
    const worst = (c: Rgb) => Math.min(...backs.map((b) => contrast(c, b)));
    for (const k of ["ink", "muted"] as const) {
      assert.ok(worst(s[k]) >= (hc ? 7 : 4.5), `${p} ${k} text ${worst(s[k]).toFixed(2)}`);
    }
    for (const k of ["player", "lime", "teal", "coral", "amber", "sand", "neutral"] as const) {
      assert.ok(worst(s[k]) >= (hc ? 4.5 : 3), `${p} ${k} mark ${worst(s[k]).toFixed(2)}`);
    }
  }
});

test("polarity changes only the sonar screens, and every visit starts on Bright Signals", async () => {
  assert.equal(currentPolarity(), "bright");
  assert.deepEqual(sonar.waterfall(0.3), con.waterfall(0.3));
  const instrumentInk = con.ink;
  setPolarity("dark");
  assert.deepEqual(sonar.waterfall(0.3), con.waterfall(0.7));
  assert.deepEqual(con.ink, instrumentInk);
  assert.ok(sonar.surround, "Dark Signals gives the scope's bearing numbers a light backing");
  setPolarity("bright");
  assert.deepEqual(sonar.face, con.face);
  assert.equal(sonar.surround, undefined);
  // Sonar screens draw with `sonar`, instrument faces with `con`.
  for (const f of ["waterfall-view", "scope-view", "narrowband-view", "fathometer-view"]) {
    const code = await readFile(`src/game/${f}.ts`, "utf8");
    assert.doesNotMatch(code, /\bcon\./, `${f} should draw with sonar colours`);
  }
  for (const f of ["compass-view", "rudder-view", "planes-view", "strip-gauges"]) {
    const code = await readFile(`src/game/${f}.ts`, "utf8");
    assert.doesNotMatch(code, /\bsonar\./, `${f} is an instrument, not a sonar screen`);
  }
});

test("Settings opens from the top bar, the Esc menu and the Briefing, and holds the keyboard switches", async () => {
  const html = await readFile("src/game/index.html", "utf8");
  for (const id of [
    "settings",
    "settings-button",
    "gm-settings",
    "briefing-settings",
    "set-shortcuts",
    "set-repeats",
  ]) {
    assert.match(html, new RegExp(`id="${id}"`), `${id} missing`);
  }
  // The keyboard switches moved out of the Esc menu (one place for each switch).
  assert.doesNotMatch(html, /id="gm-shortcuts"|id="gm-repeats"/);
  for (const value of ["bright", "dark"]) assert.match(html, new RegExp(`data-set-polarity="${value}"`));
});
