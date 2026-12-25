/**
 * palettes.ts — the colour palettes the player can choose, in dark and light mode.
 *
 * Plain-language summary:
 *   A "look" is a MODE (dark or light) plus a PALETTE:
 *     - Standard: the game's own colours (sea-green, teal, lime, coral).
 *     - Grayscale: Standard with the colour taken out. Every colour is
 *       replaced by the grey of exactly the same brightness, so every
 *       contrast number stays what Standard measured. A matter of taste.
 *     - Cool Blue: navy and ice-blue panels and screens. A matter of taste;
 *       it makes no claim about real control-room lighting.
 *     - High Contrast: black and white with colours chosen to stay apart
 *       for colour-blind players. Text aims for WCAG 2.2 level AAA (7:1,
 *       criterion 1.4.6). Accent hues come from Okabe & Ito's colour-blind-
 *       safe set (2008), lightened or darkened only as far as needed to
 *       reach 7:1. Sonar screens use the cividis colour map (Nuñez,
 *       Anderton & Renslow 2018), which was designed to look nearly the
 *       same to people with and without red-green colour blindness.
 *
 *   Each look has three colour sets:
 *     - css: the page's colour variables (panels, buttons, text);
 *     - chart: canvas colours for the chart, plot and Debrief (`UiColors`);
 *     - console: canvas colours for the sonar screens and instrument faces.
 *       Consoles stay dark in BOTH modes (see theme.ts), so a palette has
 *       one console set, used by its dark and light looks alike.
 *
 *   theme.ts switches between looks. Nothing here is stored anywhere.
 *
 *   Standard's css values are also written in index.html's style sheet
 *   (so the page looks right before any code runs). They are copied here so
 *   Grayscale can be worked out from them; tests/palettes.test.ts fails if
 *   the two copies ever differ.
 */

import { DEPTH_STOPS } from "./palette.ts";

/** An [r, g, b] colour, 0-255 each. */
export type Rgb = readonly [number, number, number];

/** Dark or light page. */
export type ModeName = "dark" | "light";
/** The palettes on offer. */
export type PaletteName = "standard" | "grayscale" | "cool" | "contrast";

/** Every canvas colour on the chart, plot and Debrief that differs between looks. */
export interface UiColors {
  /** Main text and strong lines on charts. */
  ink: Rgb;
  /** Faint grid lines on charts and plots. */
  gridLine: string;
  /** Labels on chart and plot grids (km numbers, times, bearings). */
  gridLabel: string;
  /** Your own ship (estimated position, track) on charts. */
  own: Rgb;
  /** Word for the own-ship colour, used in the Debrief's explanation. */
  ownName: string;
  /** Thin outline drawn around symbols so they stand out from the chart. */
  halo: Rgb;
  /** Backing behind vessel name labels on the true map. */
  labelBacking: string;
  /** Bearing lines, orders and fixes (the game's "lime"). */
  lime: Rgb;
  /** Contacts from the contact log (the game's "teal"). */
  teal: Rgb;
  /** The enemy and the report pin (the game's "coral"). */
  coral: Rgb;
  /** Civilian ships on the true map. */
  neutral: Rgb;
  /** The mission's search area and failed reports. */
  peach: Rgb;
  /** Hand-plotted search areas and suspected-object marks. */
  sand: Rgb;
  /** Wrecks and uncharted rocks on the true map. */
  gold: Rgb;
  /** Word for the wreck colour, used in the Debrief's explanation. */
  goldName: string;
  /** A plot mark being moved. */
  moving: Rgb;
  /** Background of the time-bearing plot. */
  plotPaper: string;
  /** Seafloor depth colours, shallow (0) to deepest (1). */
  depthStops: readonly (readonly [number, Rgb])[];
  /** Land on the charts, and the line drawn along the coast. */
  land: Rgb;
  coast: Rgb;
  /** How bright the player's chart picture is drawn (lower = overlays stand out more). */
  chartBrightness: number;
}

/** Canvas colours on the sonar screens and instrument faces (always a dark face). */
export interface ConsoleColors {
  /** Scale strips above the sonar pictures (bearing and frequency numbers). */
  bg: Rgb;
  /** Sunken face of the fathometer and the Manual's diagrams. */
  well: Rgb;
  /** Background of the active sonar scope. */
  face: Rgb;
  /**
   * Fill behind the scope's bearing numbers, outside its round face. Left
   * out on dark screens (the page shows through); set with Dark Signals so
   * the dark numbers sit on a light background.
   */
  surround?: Rgb;
  /** The waterfall's baffles strip (where you can't hear). */
  strip: Rgb;
  ink: Rgb;
  muted: Rgb;
  /** Own ship marks and needles. */
  player: Rgb;
  lime: Rgb;
  teal: Rgb;
  coral: Rgb;
  amber: Rgb;
  /** Seafloor fill on the fathometer. */
  sand: Rgb;
  neutral: Rgb;
  /** Temperature line on the Manual's water-layer chart. */
  peach: Rgb;
  /** Colour maps: brightness 0 (background) to 1 (strongest sound). */
  waterfall: (t: number) => Rgb;
  scope: (t: number) => Rgb;
  narrowband: (t: number) => Rgb;
  /** The Manual's sound-path pictures: 0 = quiet to 1 = loud. */
  field: (t: number) => Rgb;
}

/** One palette in one mode: colours for the page and for the chart. */
export interface Look {
  css: Readonly<Record<string, string>>;
  chart: UiColors;
}

/** One palette: its name, its dark and light looks, and its sonar screen colours. */
export interface Palette {
  /** Name shown to the player. */
  label: string;
  dark: Look;
  light: Look;
  console: ConsoleColors;
}

// ---- colour helpers ------------------------------------------------------------------

/**
 * A colour value (0-255) to the amount of light it really makes (0-1). Screens don't brighten evenly, so this
 * step is needed before comparing brightness.
 */
const lin = (v: number) => {
  const s = v / 255;
  return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
};
/** The reverse: an amount of light back to a colour value. */
const enc = (v: number) => 255 * (v <= 0.0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - 0.055);

/** Relative luminance (WCAG 2.2 definition), 0 = black, 1 = white. */
export function luminance(c: readonly number[]): number {
  return 0.2126 * lin(c[0]) + 0.7152 * lin(c[1]) + 0.0722 * lin(c[2]);
}

/** WCAG 2.2 contrast ratio between two opaque colours (1 to 21). */
export function contrast(a: readonly number[], b: readonly number[]): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

/** The grey with exactly the same luminance as `c` (so contrast is unchanged). */
export function grey(c: Rgb): Rgb {
  const g = Math.round(enc(luminance(c)));
  return [g, g, g];
}

/** "#rrggbb" to [r, g, b]. */
export const hex = (h: string): Rgb => [
  parseInt(h.slice(1, 3), 16),
  parseInt(h.slice(3, 5), 16),
  parseInt(h.slice(5, 7), 16),
];
/** [r, g, b] to "#rrggbb". */
const toHex = (c: Rgb) => "#" + c.map((v) => Math.round(v).toString(16).padStart(2, "0")).join("");

/** Turn every "#rrggbb" or "rgb(a)(...)" colour inside a CSS or canvas string grey. */
function greyString(s: string): string {
  return s
    .replace(/#[0-9a-fA-F]{6}\b/g, (h) => toHex(grey(hex(h))))
    .replace(/rgba?\((\d+),\s*(\d+),\s*(\d+)/g, (_m, r, g, b) => {
      const [v] = grey([+r, +g, +b]);
      return `rgba(${v}, ${v}, ${v}`;
    })
    .replace(/rgba\((\d+), (\d+), (\d+)\)/g, "rgb($1, $2, $3)");
}

/** Colour map from a few stops, linear between them (t clipped to 0-1). */
function stopsMap(stops: readonly (readonly [number, Rgb])[]): (t: number) => Rgb {
  return (t) => {
    const x = Math.min(1, Math.max(0, t));
    for (let i = 1; i < stops.length; i++) {
      const [t1, c1] = stops[i];
      const [t0, c0] = stops[i - 1];
      if (x <= t1) {
        const f = (x - t0) / (t1 - t0);
        return [c0[0] + (c1[0] - c0[0]) * f, c0[1] + (c1[1] - c0[1]) * f, c0[2] + (c1[2] - c0[2]) * f];
      }
    }
    return stops[stops.length - 1][1];
  };
}

/**
 * The cividis colour map (Nuñez, Anderton & Renslow 2018, PLoS ONE 13(7):
 * e0199239), dark blue through grey to yellow. This is the polynomial fit
 * published in d3-scale-chromatic (Copyright 2010-2026 Mike Bostock, ISC
 * licence: permission to use, copy, modify and distribute with this notice).
 */
export function cividis(t: number): Rgb {
  const x = Math.max(0, Math.min(1, t));
  const clip = (v: number) => Math.max(0, Math.min(255, Math.round(v)));
  return [
    clip(-4.54 - x * (35.34 - x * (2381.73 - x * (6402.7 - x * (7024.72 - x * 2710.57))))),
    clip(32.49 + x * (170.73 + x * (52.82 - x * (131.46 - x * (176.58 - x * 67.37))))),
    clip(81.24 + x * (442.36 - x * (2482.43 - x * (6167.24 - x * (6614.94 - x * 2475.67))))),
  ];
}

// ---- Standard ------------------------------------------------------------------------

/** Copy of the dark colour variables in index.html (":root, .console"). */
const STANDARD_DARK_CSS = {
  bg: "#0b1a1e",
  panel: "#10252b",
  line: "rgba(230, 238, 240, 0.12)",
  "line-strong": "rgba(230, 238, 240, 0.35)",
  ink: "#e6eef0",
  muted: "#8fa6ad",
  lime: "#c8e66f",
  coral: "#ff7a59",
  teal: "#6fd3c1",
  amber: "#ffc457",
  "on-lime": "#0b1a1e",
  "on-coral": "#1b0d08",
  well: "#0c1d22",
  strip: "#0e2127",
  "bar-track": "#0a171b",
  "lamp-off": "#33464b",
  slider: "#2a3e44",
  scrim: "rgba(5, 12, 14, 0.82)",
  "teal-tint": "rgba(111, 211, 193, 0.08)",
  "scale-quiet": "rgba(111, 211, 193, 0.18)",
  "scale-caution": "rgba(255, 196, 87, 0.2)",
  "scale-danger": "rgba(255, 122, 89, 0.22)",
};

/** Copy of the light colour variables in index.html (':root[data-theme="light"]'). */
const STANDARD_LIGHT_CSS = {
  bg: "#e8eeec",
  panel: "#f8faf9",
  line: "rgba(16, 34, 40, 0.18)",
  "line-strong": "rgba(16, 34, 40, 0.5)",
  ink: "#102228",
  muted: "#475c62",
  lime: "#4a6100",
  coral: "#b3330e",
  teal: "#006a5e",
  amber: "#7f5000",
  "on-lime": "#ffffff",
  "on-coral": "#ffffff",
  well: "#ffffff",
  strip: "#f1f5f4",
  "bar-track": "#0a171b",
  "lamp-off": "#b6c3c6",
  slider: "#c3cfd2",
  scrim: "rgba(16, 34, 40, 0.5)",
  "teal-tint": "rgba(0, 106, 94, 0.08)",
  "scale-quiet": "rgba(0, 106, 94, 0.18)",
  "scale-caution": "rgba(127, 80, 0, 0.2)",
  "scale-danger": "rgba(179, 51, 14, 0.22)",
};

/** DARK chart: the colours the game has always used. */
const STANDARD_DARK_CHART: UiColors = {
  ink: [230, 238, 240],
  gridLine: "rgba(230, 238, 240, 0.10)",
  gridLabel: "rgba(230, 238, 240, 0.55)",
  own: [244, 247, 242],
  ownName: "white",
  halo: [4, 14, 20],
  labelBacking: "rgba(4, 14, 20, 0.72)",
  lime: [200, 230, 111],
  teal: [111, 211, 193],
  coral: [255, 122, 89],
  neutral: [158, 203, 255],
  peach: [255, 179, 138],
  sand: [255, 214, 140],
  gold: [255, 209, 102],
  goldName: "yellow",
  moving: [255, 255, 255],
  plotPaper: "#06161b",
  // Shallow = pale teal, deep = dark blue (the same colours as the developer map).
  depthStops: DEPTH_STOPS,
  // A dim brown, darker than printed charts, so the white and coloured marks still stand out over it.
  land: [66, 56, 38],
  coast: [230, 214, 170],
  chartBrightness: 0.78,
};

/**
 * LIGHT chart: a paper chart. Printed nautical charts tint shallow water
 * blue and leave deep water white (NOAA, "U.S. Chart No. 1", section on
 * depth shading), so the depth colours run the other way from the dark
 * chart. The accent colours keep their hue but are much darker, so they
 * read on white.
 */
const STANDARD_LIGHT_CHART: UiColors = {
  ink: [16, 34, 40],
  gridLine: "rgba(16, 34, 40, 0.16)",
  gridLabel: "rgba(16, 34, 40, 0.8)",
  own: [12, 18, 22],
  ownName: "black",
  halo: [255, 255, 255],
  labelBacking: "rgba(255, 255, 255, 0.85)",
  lime: [76, 100, 0],
  teal: [0, 102, 92],
  coral: [178, 44, 10],
  neutral: [22, 86, 166],
  peach: [150, 62, 14],
  sand: [128, 82, 0],
  gold: [128, 88, 0],
  goldName: "ochre",
  moving: [0, 0, 0],
  plotPaper: "#fbfaf4",
  depthStops: [
    [0, [140, 192, 226]],
    [0.15, [176, 214, 238]],
    [0.4, [210, 232, 245]],
    [0.7, [236, 245, 250]],
    [1, [251, 252, 250]],
  ],
  // Printed charts colour land buff (NOAA, "U.S. Chart No. 1").
  land: [244, 232, 196],
  coast: [40, 34, 20],
  chartBrightness: 1,
};

/** The sonar screens' and instrument faces' colours as they have always been. */
const STANDARD_CONSOLE: ConsoleColors = {
  bg: [11, 26, 30],
  well: [12, 29, 34],
  face: [6, 20, 24],
  strip: [15, 34, 40],
  ink: [230, 238, 240],
  muted: [143, 166, 173],
  player: [244, 247, 242],
  lime: [200, 230, 111],
  teal: [111, 211, 193],
  coral: [255, 122, 89],
  amber: [255, 196, 87],
  sand: [196, 176, 128],
  neutral: [158, 203, 255],
  peach: [255, 179, 138],
  // Waterfall: dark → teal → white.
  waterfall: (c) => [8 + 200 * c ** 1.6, 22 + 230 * c, 26 + 215 * c ** 1.2],
  // Active scope: dark → teal → white.
  scope: (t) => [6 + 225 * t ** 1.5, 20 + 235 * t, 24 + 220 * t ** 1.2],
  // LOFAR / DEMON: dark, then amber, then white.
  narrowband: (c) => [8 + 240 * c, 22 + 200 * c ** 1.3, 26 + 200 * c ** 2.2],
  // Sound-path pictures: dark blue → purple → orange → pale yellow (the testing suite's ramp).
  field: stopsMap([
    [0, [10, 22, 40]],
    [0.2, [40, 52, 120]],
    [0.4, [120, 60, 130]],
    [0.6, [214, 92, 88]],
    [0.8, [250, 176, 72]],
    [1, [255, 244, 170]],
  ]),
};

/** The palette every visit starts with. */
const STANDARD: Palette = {
  label: "Standard",
  dark: { css: STANDARD_DARK_CSS, chart: STANDARD_DARK_CHART },
  light: { css: STANDARD_LIGHT_CSS, chart: STANDARD_LIGHT_CHART },
  console: STANDARD_CONSOLE,
};

// ---- Grayscale (worked out from Standard) --------------------------------------------

/** A set of page colours turned grey. */
const greyCss = (css: Record<string, string>) =>
  Object.fromEntries(Object.entries(css).map(([k, v]) => [k, greyString(v)]));

/** The chart colours turned grey, with new words for the two colours the Debrief names. */
function greyChart(c: UiColors, ownName: string, goldName: string): UiColors {
  return {
    // Everything not listed below (such as brightness) stays as it was.
    ...c,
    ink: grey(c.ink),
    gridLine: greyString(c.gridLine),
    gridLabel: greyString(c.gridLabel),
    own: grey(c.own),
    ownName,
    halo: grey(c.halo),
    labelBacking: greyString(c.labelBacking),
    lime: grey(c.lime),
    teal: grey(c.teal),
    coral: grey(c.coral),
    neutral: grey(c.neutral),
    peach: grey(c.peach),
    sand: grey(c.sand),
    gold: grey(c.gold),
    goldName,
    moving: grey(c.moving),
    plotPaper: greyString(c.plotPaper),
    depthStops: c.depthStops.map(([d, rgb]) => [d, grey(rgb)] as const),
    land: grey(c.land),
    coast: grey(c.coast),
  };
}

/** The sonar screen colours turned grey, colour maps included. */
const greyConsole = (c: ConsoleColors): ConsoleColors => ({
  bg: grey(c.bg),
  well: grey(c.well),
  face: grey(c.face),
  strip: grey(c.strip),
  ink: grey(c.ink),
  muted: grey(c.muted),
  player: grey(c.player),
  lime: grey(c.lime),
  teal: grey(c.teal),
  coral: grey(c.coral),
  amber: grey(c.amber),
  sand: grey(c.sand),
  neutral: grey(c.neutral),
  peach: grey(c.peach),
  waterfall: (t) => grey(c.waterfall(t)),
  scope: (t) => grey(c.scope(t)),
  narrowband: (t) => grey(c.narrowband(t)),
  field: (t) => grey(c.field(t)),
});

/** Standard without its colour. */
const GRAYSCALE: Palette = {
  label: "Grayscale",
  dark: { css: greyCss(STANDARD_DARK_CSS), chart: greyChart(STANDARD_DARK_CHART, "white", "light grey") },
  light: { css: greyCss(STANDARD_LIGHT_CSS), chart: greyChart(STANDARD_LIGHT_CHART, "black", "dark grey") },
  console: greyConsole(STANDARD_CONSOLE),
};

// ---- Cool Blue (a matter of taste) ---------------------------------------------------

/** Navy and ice blue. */
const COOL: Palette = {
  label: "Cool Blue",
  dark: {
    css: {
      bg: "#0a1626",
      panel: "#0f1f35",
      line: "rgba(226, 236, 250, 0.12)",
      "line-strong": "rgba(226, 236, 250, 0.35)",
      ink: "#e2ecfa",
      muted: "#8da2bf",
      lime: "#a8d4ff",
      coral: "#ff8b7b",
      teal: "#6fe0d6",
      amber: "#ffd480",
      "on-lime": "#0a1626",
      "on-coral": "#1b0d08",
      well: "#0b1829",
      strip: "#0d1c30",
      "bar-track": "#081221",
      "lamp-off": "#334259",
      slider: "#2a3a52",
      scrim: "rgba(4, 9, 18, 0.82)",
      "teal-tint": "rgba(111, 224, 214, 0.08)",
      "scale-quiet": "rgba(111, 224, 214, 0.18)",
      "scale-caution": "rgba(255, 212, 128, 0.2)",
      "scale-danger": "rgba(255, 139, 123, 0.22)",
    },
    chart: {
      ...STANDARD_DARK_CHART,
      ink: [226, 236, 250],
      gridLine: "rgba(226, 236, 250, 0.10)",
      gridLabel: "rgba(226, 236, 250, 0.6)",
      own: [244, 248, 255],
      halo: [4, 10, 22],
      labelBacking: "rgba(4, 10, 22, 0.72)",
      lime: [168, 212, 255],
      teal: [111, 224, 214],
      coral: [255, 139, 123],
      neutral: [200, 180, 255],
      peach: [255, 190, 150],
      sand: [255, 220, 150],
      gold: [255, 214, 110],
      plotPaper: "#060f1d",
      depthStops: [
        [0, [120, 165, 215]],
        [0.15, [64, 112, 180]],
        [0.4, [30, 66, 130]],
        [0.7, [16, 38, 84]],
        [1, [6, 16, 40]],
      ],
    },
  },
  light: {
    css: {
      bg: "#e6edf7",
      panel: "#f7f9fd",
      line: "rgba(14, 29, 51, 0.18)",
      "line-strong": "rgba(14, 29, 51, 0.5)",
      ink: "#0e1d33",
      muted: "#44566f",
      lime: "#0b4f94",
      coral: "#b2301c",
      teal: "#00676e",
      amber: "#7a5000",
      "on-lime": "#ffffff",
      "on-coral": "#ffffff",
      well: "#ffffff",
      strip: "#eff3fa",
      "bar-track": "#081221",
      "lamp-off": "#b5c1d3",
      slider: "#c2cde0",
      scrim: "rgba(14, 29, 51, 0.5)",
      "teal-tint": "rgba(0, 103, 110, 0.08)",
      "scale-quiet": "rgba(0, 103, 110, 0.18)",
      "scale-caution": "rgba(122, 80, 0, 0.2)",
      "scale-danger": "rgba(178, 48, 28, 0.22)",
    },
    chart: {
      ...STANDARD_LIGHT_CHART,
      ink: [14, 29, 51],
      gridLine: "rgba(14, 29, 51, 0.16)",
      gridLabel: "rgba(14, 29, 51, 0.8)",
      own: [8, 14, 28],
      lime: [11, 79, 148],
      teal: [0, 103, 110],
      coral: [178, 48, 28],
      neutral: [90, 50, 160],
      plotPaper: "#f9fbfe",
    },
  },
  console: {
    bg: [10, 22, 38],
    well: [11, 24, 41],
    face: [5, 12, 26],
    strip: [14, 30, 52],
    ink: [226, 236, 250],
    muted: [141, 162, 191],
    player: [244, 248, 255],
    lime: [168, 212, 255],
    teal: [111, 224, 214],
    coral: [255, 139, 123],
    amber: [255, 212, 128],
    sand: [150, 170, 200],
    neutral: [200, 180, 255],
    peach: [255, 190, 150],
    // Navy → blue → ice white.
    waterfall: stopsMap([
      [0, [6, 14, 30]],
      [0.35, [24, 74, 146]],
      [0.7, [112, 172, 236]],
      [1, [236, 245, 255]],
    ]),
    scope: stopsMap([
      [0, [5, 12, 26]],
      [0.35, [24, 74, 146]],
      [0.7, [112, 172, 236]],
      [1, [236, 245, 255]],
    ]),
    // Narrowband: navy → violet → lavender white, so LOFAR/DEMON still look different from the waterfall.
    narrowband: stopsMap([
      [0, [6, 14, 30]],
      [0.4, [72, 62, 152]],
      [0.75, [162, 152, 236]],
      [1, [246, 242, 255]],
    ]),
    field: stopsMap([
      [0, [6, 14, 30]],
      [0.35, [24, 74, 146]],
      [0.7, [112, 172, 236]],
      [1, [236, 245, 255]],
    ]),
  },
};

// ---- High Contrast (colour-blind adaptation) -----------------------------------------
//
// Okabe & Ito (2008) hues, each moved toward white (dark mode) or black
// (light mode) just far enough to reach 7:1 on every page background.
// Roles: orders/buttons = blue, contacts/OK = bluish green, caution =
// yellow, danger = vermillion (dark) / reddish purple (light). In light
// mode a darkened vermillion turns brown and sits too close to the
// darkened yellow for people with protanopia, so danger uses the reddish
// purple there (measured with the Machado, Oliveira & Fernandes 2009
// colour-blindness simulation).

/** Black and white with hues that stay apart for colour-blind players. */
const CONTRAST: Palette = {
  label: "High Contrast",
  dark: {
    css: {
      bg: "#000000",
      panel: "#0d0d0d",
      line: "rgba(255, 255, 255, 0.3)",
      "line-strong": "rgba(255, 255, 255, 0.75)",
      ink: "#ffffff",
      muted: "#d0d0d0",
      lime: "#56b4e9", // Okabe-Ito sky blue (already 7:1)
      coral: "#e18b47", // Okabe-Ito vermillion, lightened
      teal: "#38b392", // Okabe-Ito bluish green, lightened
      amber: "#f0e442", // Okabe-Ito yellow
      "on-lime": "#000000",
      "on-coral": "#000000",
      well: "#000000",
      strip: "#141414",
      "bar-track": "#000000",
      "lamp-off": "#4a4a4a",
      slider: "#5c5c5c",
      scrim: "rgba(0, 0, 0, 0.88)",
      "teal-tint": "rgba(56, 179, 146, 0.16)",
      "scale-quiet": "rgba(56, 179, 146, 0.3)",
      "scale-caution": "rgba(240, 228, 66, 0.3)",
      "scale-danger": "rgba(225, 139, 71, 0.35)",
    },
    chart: {
      ink: [255, 255, 255],
      gridLine: "rgba(255, 255, 255, 0.22)",
      gridLabel: "rgba(255, 255, 255, 0.85)",
      own: [255, 255, 255],
      ownName: "white",
      halo: [0, 0, 0],
      labelBacking: "rgba(0, 0, 0, 0.85)",
      lime: [86, 180, 233],
      teal: [77, 187, 157],
      coral: [228, 150, 89],
      neutral: [230, 159, 0],
      peach: [215, 149, 185],
      sand: [240, 228, 66],
      gold: [240, 228, 66],
      goldName: "yellow",
      moving: [255, 255, 255],
      plotPaper: "#000000",
      // Dim grey-blue water, so every mark stays at least 4.5:1 over it.
      depthStops: [
        [0, [54, 62, 78]],
        [0.15, [38, 44, 58]],
        [0.4, [24, 28, 40]],
        [0.7, [12, 14, 22]],
        [1, [0, 0, 0]],
      ],
      land: [46, 42, 34],
      coast: [240, 236, 222],
      chartBrightness: 1,
    },
  },
  light: {
    css: {
      bg: "#ffffff",
      panel: "#ffffff",
      line: "rgba(0, 0, 0, 0.35)",
      "line-strong": "rgba(0, 0, 0, 0.8)",
      ink: "#000000",
      muted: "#3a3a3a",
      lime: "#005484", // Okabe-Ito blue, darkened
      coral: "#6e415a", // Okabe-Ito reddish purple, darkened
      teal: "#005c43", // Okabe-Ito bluish green, darkened
      amber: "#565218", // Okabe-Ito yellow, darkened (olive)
      "on-lime": "#ffffff",
      "on-coral": "#ffffff",
      well: "#ffffff",
      strip: "#f0f0f0",
      "bar-track": "#000000",
      "lamp-off": "#a0a0a0",
      slider: "#b0b0b0",
      scrim: "rgba(0, 0, 0, 0.6)",
      "teal-tint": "rgba(0, 92, 67, 0.1)",
      "scale-quiet": "rgba(0, 92, 67, 0.22)",
      "scale-caution": "rgba(86, 82, 24, 0.22)",
      "scale-danger": "rgba(110, 65, 90, 0.25)",
    },
    chart: {
      ink: [0, 0, 0],
      gridLine: "rgba(0, 0, 0, 0.25)",
      gridLabel: "rgba(0, 0, 0, 0.85)",
      own: [0, 0, 0],
      ownName: "black",
      halo: [255, 255, 255],
      labelBacking: "rgba(255, 255, 255, 0.9)",
      lime: [0, 93, 146],
      teal: [0, 101, 74],
      coral: [124, 74, 102],
      neutral: [120, 83, 0],
      peach: [147, 65, 0],
      sand: [96, 91, 26],
      gold: [96, 91, 26],
      goldName: "olive",
      moving: [0, 0, 0],
      plotPaper: "#ffffff",
      depthStops: [
        [0, [196, 210, 228]],
        [0.15, [214, 224, 238]],
        [0.4, [232, 238, 246]],
        [0.7, [244, 247, 250]],
        [1, [255, 255, 255]],
      ],
      land: [240, 232, 208],
      coast: [0, 0, 0],
      chartBrightness: 1,
    },
  },
  console: {
    bg: [0, 0, 0],
    well: [0, 0, 0],
    face: [0, 0, 0],
    strip: [20, 20, 20],
    ink: [255, 255, 255],
    muted: [208, 208, 208],
    player: [255, 255, 255],
    lime: [86, 180, 233],
    teal: [56, 179, 146],
    coral: [225, 139, 71],
    amber: [240, 228, 66],
    sand: [150, 150, 150],
    neutral: [230, 159, 0],
    peach: [230, 159, 0],
    waterfall: cividis,
    scope: cividis,
    narrowband: cividis,
    field: cividis,
  },
};

/** Every palette, by name. */
export const PALETTES: Record<PaletteName, Palette> = {
  standard: STANDARD,
  grayscale: GRAYSCALE,
  cool: COOL,
  contrast: CONTRAST,
};

/** The palette names, in the order Settings lists them. */
export const PALETTE_NAMES = Object.keys(PALETTES) as PaletteName[];

// ---- Sonar display polarity ------------------------------------------------------------

/**
 * Sonar display polarity: which way round the sonar screens shade sound.
 *   - "bright": BRIGHT SIGNALS (positive polarity, "white hot"): loud sound
 *     is drawn bright on a dark screen. How every visit starts.
 *   - "dark": DARK SIGNALS (negative polarity, "black hot"): loud sound is
 *     drawn dark on a light screen.
 * Real sonar software offers this switch (SonarWiz "Display Polarity:
 * Positive/Negative", Triton Isis "Reverse Palette", Raymarine "Invert
 * colors"). Neither way round is "the real one"; it is the operator's choice.
 */
export type Polarity = "bright" | "dark";

/** Blend two colours: f = 0 gives `a`, f = 1 gives `b`. */
export function mix(a: Rgb, b: Rgb, f: number): Rgb {
  return [
    Math.round(a[0] + (b[0] - a[0]) * f),
    Math.round(a[1] + (b[1] - a[1]) * f),
    Math.round(a[2] + (b[2] - a[2]) * f),
  ];
}

/**
 * A palette's sonar-screen colours for DARK SIGNALS ("black hot").
 *
 * The colour maps are the palette's own maps run backwards, so silence
 * takes the map's light end and the loudest sound its dark end; nothing
 * about how loud a sound is changes, only which way round it is shaded.
 * The screen faces take the light ends of those maps. The marks drawn on
 * top (cursor, own ship, listening sector, scale numbers) take the
 * palette's LIGHT-mode chart colours, which are made to read on a light
 * background (tests/palettes.test.ts measures them on these faces).
 * The Manual's sound-path pictures (`field`) are maps of path loss, not
 * sonar screens, so they keep their colours.
 */
export function darkSignalsConsole(p: Palette): ConsoleColors {
  const c = p.console;
  const chart = p.light.chart;
  const reverse = (map: (t: number) => Rgb) => (t: number) => map(1 - t);
  return {
    // Scale strips: a neutral light grey, so they sit well over both the waterfall's and the narrowband's map.
    bg: mix(grey(c.waterfall(1)), chart.ink, 0.08),
    well: mix(c.waterfall(1), chart.ink, 0.04),
    face: c.scope(1),
    surround: mix(grey(c.waterfall(1)), chart.ink, 0.08),
    strip: mix(c.waterfall(1), chart.ink, 0.18),
    ink: chart.ink,
    muted: mix(chart.ink, c.waterfall(1), 0.2),
    player: chart.ink,
    lime: chart.lime,
    teal: chart.teal,
    coral: chart.coral,
    amber: chart.gold,
    sand: chart.sand,
    neutral: chart.neutral,
    peach: chart.peach,
    waterfall: reverse(c.waterfall),
    scope: reverse(c.scope),
    narrowband: reverse(c.narrowband),
    field: c.field,
  };
}
