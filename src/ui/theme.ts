/**
 * theme.ts — dark mode and light mode for the panels and charts.
 *
 * Plain-language summary:
 *   The game has two looks. DARK (the default, and how every visit starts)
 *   is the control room at night. LIGHT turns the page, the panels, the
 *   charts and the time-bearing plot light, like a navigator's paper chart
 *   on a lit plotting table.
 *
 *   The sonar screens (waterfall, active scope, narrowband, fathometer) and
 *   the instrument faces (compass, rudder dial, planes indicator, strip
 *   mini-dials) stay dark in BOTH modes, as real consoles and instrument
 *   faces do: faint echoes and thin needles are easiest to see on a dark
 *   face. Those keep using COLORS from palette.ts, which never changes.
 *
 *   Everything that DOES change is listed here once, so the two modes can't
 *   drift apart:
 *     - CSS colours: the page sets data-theme="light" on <html>, and the
 *       game's style sheet swaps its colour variables (index.html, ":root"
 *       and ":root[data-theme='light']").
 *     - Canvas colours: drawing code reads `ui` (below) each time it draws,
 *       so a switch takes effect on the next frame. Charts that keep a
 *       pre-drawn seafloor picture redraw it through onThemeChange().
 *
 *   Nothing is remembered between visits: the game never reads or writes
 *   browser storage, and it does not look at the computer's own dark/light
 *   setting (design rule). The choice lasts until the tab is closed.
 *
 *   Colour choices were checked against WCAG 2.2 level AA contrast
 *   (text 4.5:1, lines and symbols 3:1). tests/theme.test.ts measures the
 *   page's text colours in both modes, and the light chart's symbols on
 *   every water depth. (Dark-mode chart colours are unchanged from before;
 *   on the palest shallow water they fall below 3:1, see that test.)
 *
 *   Colour blindness: some pairs here look alike to people with red-green
 *   colour blindness (lime vs coral, sand vs coral). So nothing on the
 *   charts is told apart by colour alone (WCAG 1.4.1): bearing lines are
 *   lines with a dot, the report pin is a ringed cross, plot marks each
 *   have their own shape, contacts are labelled S-1, S-2..., and vessels on
 *   the true map carry name labels. Keep it that way when adding symbols.
 */

import { DEPTH_STOPS } from "./palette.ts";

export type ThemeName = "dark" | "light";

/** An [r, g, b] colour, 0-255 each, so callers can add their own transparency. */
export type Rgb = readonly [number, number, number];

/** Every canvas colour that differs between the two modes. */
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
  /** How bright the player's chart picture is drawn (lower = overlays stand out more). */
  chartBrightness: number;
}

/** DARK: the colours the game has always used. */
const DARK: UiColors = {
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
  chartBrightness: 0.78,
};

/**
 * LIGHT: a paper chart. Printed nautical charts tint shallow water blue and
 * leave deep water white (NOAA, "U.S. Chart No. 1", section on depth
 * shading), so the depth colours run the other way from the dark chart.
 * The accent colours keep their hue (lime is still lime-green, coral still
 * coral) but are much darker, so they read on white.
 */
const LIGHT: UiColors = {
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
  chartBrightness: 1,
};

export const THEMES: Record<ThemeName, UiColors> = { dark: DARK, light: LIGHT };

let current: ThemeName = "dark";
const listeners: (() => void)[] = [];

/**
 * The canvas colours for the current mode. This object is updated in place
 * when the mode changes, so code can keep a reference and read it at draw time.
 */
export const ui: UiColors = { ...DARK };

/** A vessel's colour on the Debrief's true map, by whose it is. */
export function sideRgb(side: "player" | "enemy" | "neutral"): Rgb {
  return side === "enemy" ? ui.coral : side === "neutral" ? ui.neutral : ui.own;
}

/** Which mode is showing now. */
export function currentTheme(): ThemeName {
  return current;
}

/** `rgb` with transparency `alpha` (0-1), as a canvas colour string. */
export function rgba(rgb: Rgb, alpha = 1): string {
  return alpha >= 1 ? `rgb(${rgb[0]}, ${rgb[1]}, ${rgb[2]})` : `rgba(${rgb[0]}, ${rgb[1]}, ${rgb[2]}, ${alpha})`;
}

/**
 * Switch mode: updates `ui`, tells the page's style sheet (data-theme on
 * <html>), and asks views with pre-drawn pictures to redraw them.
 */
export function setTheme(name: ThemeName): void {
  if (name === current) return;
  current = name;
  Object.assign(ui, THEMES[name]);
  if (typeof document !== "undefined") document.documentElement.dataset.theme = name;
  for (const fn of listeners) fn();
}

/** Run `fn` after every mode switch (for views that cache a drawn picture). */
export function onThemeChange(fn: () => void): void {
  listeners.push(fn);
}
