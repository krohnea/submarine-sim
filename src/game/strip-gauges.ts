/**
 * strip-gauges.ts — the small pictures in the ship's-condition strip.
 *
 * Plain-language summary:
 *   Each number in the strip across the top gets a tiny picture, so you can
 *   read the ship's state at a glance without reading digits:
 *     - Heading: a small compass dial (white needle = where the bow points,
 *       lime tick = the course ordered).
 *     - Rudder: a bar from the centre, left or right (white = actual angle,
 *       lime tick = angle ordered).
 *     - Speed: a bar from stop to flank (white = actual, lime tick = ordered).
 *     - Planes: a short upright bar from level, up = rise, down = dive.
 *     - Depth box: a bar for the whole water column, surface (left) to the
 *       seafloor the fathometer measures (right). White = your depth (hull
 *       centre); the coloured part at the right end = water under the keel,
 *       teal, then amber, then coral as it gets shallow; the small dark gap
 *       between is the lower half of your hull. Empty while the fathometer
 *       is off, because then the seafloor depth isn't known.
 *     - Own noise: a bar from quiet to loud, teal, then amber, then coral.
 *   The bars are plain page elements (styled in index.html, class "mini");
 *   only the compass dial is drawn on a canvas.
 */

import { normalizeHeading } from "../world/index.ts";
import { con, rgba } from "../ui/theme.ts";

/** Under-keel depths (m) where the bar turns amber and then coral. */
export const UNDER_KEEL_CAUTION_M = 50;
/** Below this the bar turns coral. */
export const UNDER_KEEL_DANGER_M = 20;
/**
 * The bars and the mini-dial are instrument faces: they keep a dark face in
 * light mode too (class "console" in index.html, and the palette's console
 * colours `con` on the canvas), like real gauges.
 *
 * Own-noise scale ends (dB re 1 µPa at 1 m, broadband) and colour change
 * points, fitted to our sub (vessel.ts): about 100 dB stopped, 107 at 4 kn,
 * 122 at 8 kn, 131 at 12 kn deep, 151-167 when cavitating. If the noise
 * model changes, change these and the gradient stops in index.html (.mini.scale).
 */
export const NOISE_SCALE = { quietDb: 95, loudDb: 170, cautionDb: 115, dangerDb: 135 };

/** Hold a value between 0 and 1. */
const clamp01 = (v: number) => Math.min(1, Math.max(0, v));
/** A fraction as a page width, such as "42.0%". */
const percent = (fraction: number) => `${(clamp01(fraction) * 100).toFixed(1)}%`;

/** A horizontal bar filled from the left: `fraction` 0-1, optional ordered tick at `order` 0-1. */
export function setBar(bar: HTMLElement, fraction: number, order: number | null = null, colour?: string): void {
  const fill = bar.querySelector<HTMLElement>(".fill")!;
  fill.style.left = "0";
  fill.style.width = percent(fraction);
  if (colour) fill.style.background = colour;
  setTick(bar, order);
}

/**
 * A bar filled from its centre: `value` from -1 (fully left, or up) to +1
 * (fully right, or down). Works for both the wide (rudder) and the upright
 * (planes) bar: an upright bar has the class "upright".
 */
export function setCentredBar(bar: HTMLElement, value: number, order: number | null = null): void {
  const fill = bar.querySelector<HTMLElement>(".fill")!;
  const v = Math.max(-1, Math.min(1, value));
  const start = percent(0.5 + Math.min(0, v) / 2);
  const size = percent(Math.abs(v) / 2);
  if (bar.classList.contains("upright")) {
    fill.style.top = start;
    fill.style.height = size;
  } else {
    fill.style.left = start;
    fill.style.width = size;
  }
  setTick(bar, order === null ? null : 0.5 + Math.max(-1, Math.min(1, order)) / 2);
}

/** Put the ordered-value tick at a place along a bar, or hide it. */
function setTick(bar: HTMLElement, at: number | null): void {
  const tick = bar.querySelector<HTMLElement>(".order");
  if (!tick) return;
  tick.hidden = at === null;
  if (at === null) return;
  if (bar.classList.contains("upright")) tick.style.top = percent(at);
  else tick.style.left = percent(at);
}

/**
 * The Depth box's water-column bar (see the summary at the top). `underKeel`
 * is null while the fathometer is off: the bar is then left empty.
 */
export function setWaterColumnBar(
  bar: HTMLElement,
  hullDepth: number,
  keelDepth: number,
  underKeel: number | null,
): void {
  const fill = bar.querySelector<HTMLElement>(".fill")!;
  const water = bar.querySelector<HTMLElement>(".underkeel-fill")!;
  if (underKeel === null) {
    fill.style.width = "0";
    water.style.width = "0";
    return;
  }
  // The whole bar stands for the water from the surface to the seafloor.
  const bottom = Math.max(1, keelDepth + underKeel);
  fill.style.left = "0";
  fill.style.width = percent(hullDepth / bottom);
  water.style.width = percent(underKeel / bottom);
  water.style.background = underKeelColour(underKeel);
}

/** Colour for the under-keel bar. */
export const underKeelColour = (metres: number) =>
  metres < UNDER_KEEL_DANGER_M ? "var(--coral)" : metres < UNDER_KEEL_CAUTION_M ? "var(--amber)" : "var(--teal)";

/** Colour for the own-noise bar. */
export const noiseColour = (db: number) =>
  db >= NOISE_SCALE.dangerDb ? "var(--coral)" : db >= NOISE_SCALE.cautionDb ? "var(--amber)" : "var(--teal)";
/** How full the own-noise bar is (0-1). */
export const noiseFraction = (db: number) => (db - NOISE_SCALE.quietDb) / (NOISE_SCALE.loudDb - NOISE_SCALE.quietDb);

/** Draw the small compass dial: heading needle (white) and ordered course tick (lime, or none). */
export function drawMiniCompass(canvas: HTMLCanvasElement, headingDeg: number, orderedDeg: number | null): void {
  const size = canvas.clientWidth || 34;
  const ratio = window.devicePixelRatio || 1;
  if (canvas.width !== Math.round(size * ratio)) {
    canvas.width = Math.round(size * ratio);
    canvas.height = Math.round(size * ratio);
  }
  const ctx = canvas.getContext("2d")!;
  ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
  ctx.clearRect(0, 0, size, size);
  const c = size / 2;
  const r = c - 2;
  ctx.strokeStyle = rgba(con.ink, 0.35);
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.arc(c, c, r, 0, Math.PI * 2);
  ctx.stroke();
  // North mark at the top of the dial.
  ctx.fillStyle = rgba(con.muted);
  ctx.fillRect(c - 0.75, 1, 1.5, 4);
  const at = (deg: number, radius: number) => {
    const a = ((normalizeHeading(deg) - 90) * Math.PI) / 180;
    return [c + Math.cos(a) * radius, c + Math.sin(a) * radius] as const;
  };
  // The ordered course is a short tick on the rim.
  if (orderedDeg !== null) {
    const [x1, y1] = at(orderedDeg, r - 5);
    const [x2, y2] = at(orderedDeg, r + 1);
    ctx.strokeStyle = rgba(con.lime);
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.stroke();
  }
  // The needle runs from the middle to the present heading.
  const [hx, hy] = at(headingDeg, r - 3);
  ctx.strokeStyle = rgba(con.player);
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(c, c);
  ctx.lineTo(hx, hy);
  ctx.stroke();
}
