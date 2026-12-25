/**
 * theme.ts — switches the game's look: dark or light mode, and a palette.
 *
 * Plain-language summary:
 *   A look is a MODE plus a PALETTE (the palettes and their colours are in
 *   palettes.ts). DARK mode (the default, and how every visit starts) is
 *   the control room at night. LIGHT turns the page, the panels, the charts
 *   and the time-bearing plot light, like a navigator's paper chart on a lit
 *   plotting table. The palette (Standard, Grayscale, Cool Blue, High
 *   Contrast) changes the colours of everything, sonar screens included.
 *   Every visit starts dark, on Standard.
 *
 *   The sonar screens (waterfall, active scope, narrowband, fathometer) and
 *   the instrument faces (compass, rudder dial, planes indicator, strip
 *   mini-dials) stay dark in BOTH modes, as real consoles and instrument
 *   faces do: faint echoes and thin needles are easiest to see on a dark
 *   face. They draw with `con` (below), the palette's console colours.
 *
 *   How a switch reaches the screen:
 *     - CSS colours: data-theme and data-palette are set on <html>. Standard
 *       uses the style sheet's own colour blocks (index.html, ":root" and
 *       ":root[data-theme='light']"); other palettes add a small style
 *       element built here (never downloaded, never stored).
 *     - Canvas colours: drawing code reads `ui` (charts) and `con` (sonar
 *       screens, instruments) each time it draws, so a switch takes effect
 *       on the next frame. Views that keep a drawn picture (charts, the
 *       waterfall and narrowband history, the Manual's pictures) redraw it
 *       through onThemeChange().
 *
 *   Sonar display polarity (Settings): BRIGHT SIGNALS ("white hot", the
 *   default) draws loud sound bright on a dark screen; DARK SIGNALS ("black
 *   hot") draws it dark on a light screen, as real sonar software can. It
 *   changes only the sonar screens (waterfall, scope, LOFAR, DEMON,
 *   fathometer, and the Manual's pictures of them), which draw with `sonar`
 *   (below); instrument faces keep `con` and stay dark. With Dark Signals
 *   the sonar screens are light: the one exception to the dark-console rule
 *   above, and only because the player chose it.
 *
 *   Nothing is remembered between visits: the game never reads or writes
 *   browser storage, and it does not look at the computer's own dark/light
 *   setting (design rule). The choice lasts until the tab is closed.
 *
 *   Contrast (WCAG 2.2): page text meets AA 4.5:1 in every look, and AAA
 *   7:1 in High Contrast; chart symbols meet 3:1 on light charts and 4.5:1
 *   in High Contrast. tests/theme.test.ts and tests/palettes.test.ts measure
 *   them. (Known: on the palest shallow water of the dark Standard,
 *   Grayscale and Cool Blue charts, some symbols fall below 3:1; left as is
 *   for now, see those tests.)
 *
 *   Colour blindness: in Standard some pairs look alike to people with
 *   red-green colour blindness (lime vs coral, sand vs coral), and Grayscale
 *   has no colour at all. So nothing on the charts is told apart by colour
 *   alone (WCAG 1.4.1): bearing lines are lines with a dot, the report pin
 *   is a ringed cross, plot marks each have their own shape, contacts are
 *   labelled S-1, S-2..., and vessels on the true map carry name labels.
 *   Keep it that way when adding symbols. High Contrast is the palette
 *   chosen to keep colours apart for colour-blind players (palettes.ts).
 */

import {
  darkSignalsConsole,
  PALETTES,
  type ConsoleColors,
  type ModeName,
  type PaletteName,
  type Polarity,
  type Rgb,
  type UiColors,
} from "./palettes.ts";

export type { ConsoleColors, PaletteName, Polarity, Rgb, UiColors };
/** Dark or light: the same thing as a palette's mode. */
export type ThemeName = ModeName;

/** The Standard palette's chart colours in each mode. */
export const THEMES: Record<ThemeName, UiColors> = {
  dark: PALETTES.standard.dark.chart,
  light: PALETTES.standard.light.chart,
};

/** The mode showing now. */
let current: ThemeName = "dark";
/** The palette showing now. */
let currentPalette: PaletteName = "standard";
/** Which way round the sonar screens are shaded now. */
let currentPolarityValue: Polarity = "bright";
/** Everything that must redraw when the look changes. */
const listeners: (() => void)[] = [];

/**
 * The canvas colours for the current mode. This object is updated in place
 * when the mode changes, so code can keep a reference and read it at draw time.
 */
export const ui: UiColors = { ...PALETTES.standard.dark.chart };

/**
 * The sonar screens' and instrument faces' canvas colours for the current
 * palette (the same in dark and light mode). Updated in place, like `ui`.
 */
export const con: ConsoleColors = { ...PALETTES.standard.console };

/**
 * The sonar screens' canvas colours (waterfall, scope, LOFAR, DEMON,
 * fathometer): the palette's console colours with Bright Signals, or their
 * light, reversed version with Dark Signals. Updated in place, like `ui`.
 */
export const sonar: ConsoleColors = { ...PALETTES.standard.console };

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
  setLook(name, currentPalette);
}

/** Which palette is showing now. */
export function currentPaletteName(): PaletteName {
  return currentPalette;
}

/**
 * Switch mode and palette together. Standard uses the style sheet's own
 * colour blocks; any other palette adds a small style element (built here,
 * never downloaded or stored) whose colours replace them.
 */
export function setLook(mode: ThemeName, palette: PaletteName): void {
  if (mode === current && palette === currentPalette) return;
  current = mode;
  currentPalette = palette;
  apply();
}

/** Which sonar display polarity is showing now. */
export function currentPolarity(): Polarity {
  return currentPolarityValue;
}

/**
 * Switch sonar display polarity: "bright" (Bright Signals, white hot) or
 * "dark" (Dark Signals, black hot). Only the sonar screens change.
 */
export function setPolarity(polarity: Polarity): void {
  if (polarity === currentPolarityValue) return;
  currentPolarityValue = polarity;
  apply();
}

/** Put the current mode, palette and polarity into effect, and tell the views. */
function apply(): void {
  const mode = current;
  const palette = currentPalette;
  // Copy the new colours into the objects the drawing code already holds, so nothing has to be handed out
  // again.
  Object.assign(ui, PALETTES[palette][mode].chart);
  Object.assign(con, PALETTES[palette].console);
  const sonarColours = currentPolarityValue === "dark" ? darkSignalsConsole(PALETTES[palette]) : con;
  for (const key of Object.keys(sonar)) delete (sonar as Partial<ConsoleColors>)[key as keyof ConsoleColors];
  Object.assign(sonar, sonarColours);
  if (typeof document !== "undefined") {
    document.documentElement.dataset.theme = mode;
    document.documentElement.dataset.palette = palette;
    document.documentElement.dataset.polarity = currentPolarityValue;
    // The page's own colours. Standard needs nothing extra; the others put theirs in a small style block.
    let style = document.getElementById("palette-colours");
    if (palette === "standard") style?.remove();
    else {
      if (!style) {
        style = document.createElement("style");
        style.id = "palette-colours";
        document.head.append(style);
      }
      const block = (vars: Readonly<Record<string, string>>) =>
        Object.entries(vars)
          .map(([k, v]) => `--${k}: ${v};`)
          .join(" ");
      // Same specificity as the style sheet's blocks, but later, so these win.
      style.textContent =
        `:root[data-theme] { ${block(PALETTES[palette][mode].css)} }\n` +
        `.console { color-scheme: dark; ${block(PALETTES[palette].dark.css)} }`;
    }
  }
  // Last, ask every view that keeps a drawn picture to draw it again.
  for (const fn of listeners) fn();
}

/** Run `fn` after every switch of mode, palette or polarity (for views that cache a drawn picture). */
export function onThemeChange(fn: () => void): void {
  listeners.push(fn);
}
