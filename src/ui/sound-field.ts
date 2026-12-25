/**
 * sound-field.ts — draws a side view of how loud one sound source is at
 * every range and depth, with the bent sound paths on top.
 *
 * Plain-language summary:
 *   Shared by two places, so they always look the same:
 *     - the "Sound paths" tool of the Proofing and testing suite
 *       (src/paths/main.ts), where developers explore the hidden ocean
 *     - the in-game Manual's pictures of the layer, shadow zones and
 *       convergence zones (src/game/manual-figures.ts)
 *   The numbers come from the game's own sound tracer (src/world/rays.ts
 *   and propagation.ts); this file only paints them:
 *     - the colour map is transmission loss: bright = little lost (loud),
 *       dark = a lot lost (quiet)
 *     - thin white lines are the flatter bent sound paths
 *     - the seafloor is coloured by material (mud, sand, rock)
 *     - the dashed lime line is the sonic layer depth (top of the "layer")
 *     - labelled dots mark the source and any listeners; labels are light
 *       text on a dark plate so they read on every palette
 */

import type { EnergyGrid, SliceEnvironment } from "../world/index.ts";
import type { SizedCanvas } from "./canvas.ts";
import { con, rgba } from "./theme.ts";

/** Seafloor colours by material id (mud, sand, rock), matching the suite's legend. */
export const MATERIAL_COLORS = ["#6b5a3c", "#c9a85c", "#8a8f96"];

/** The loudness colour ramp: index 0 = loud (bright), 1 = quiet (dark). */
const RAMP: [number, number, number][] = [
  [255, 244, 170],
  [250, 176, 72],
  [214, 92, 88],
  [120, 60, 130],
  [40, 52, 120],
  [10, 22, 40],
];

/** Colour for a position along the ramp (0 = loud, 1 = quiet). */
export function rampColor(t: number): [number, number, number] {
  const x = Math.min(1, Math.max(0, t)) * (RAMP.length - 1);
  const i = Math.min(RAMP.length - 2, Math.floor(x));
  const f = x - i;
  return [0, 1, 2].map((k) => RAMP[i][k] + (RAMP[i + 1][k] - RAMP[i][k]) * f) as [number, number, number];
}

/** A labelled dot on the picture. */
export interface FieldMark {
  range: number;
  depth: number;
  /** Dot colour; left out, it is the palette's coral, so it follows the look picked. */
  color?: string;
  /** Text beside the dot ("" for none). */
  label: string;
}

/** Everything needed to paint one sound-field picture. */
export interface SoundFieldPicture {
  env: SliceEnvironment;
  /** Horizontal length (m) and depth (m) shown. */
  length: number;
  maxDepth: number;
  grid: EnergyGrid;
  /** The traced paths as (range, depth) points; may be empty. */
  paths: { r: number; z: number }[][];
  fan: { maxAngleDeg: number };
  /** Sonic layer depth along the slice: [range, depth] pairs (empty for none). */
  layer: [number, number][];
  /** Transmission loss (dB) shown brightest and darkest. */
  lossRange: [number, number];
  marks: FieldMark[];
}

/** Paint the picture onto a sized canvas. */
export function drawSoundField(surface: SizedCanvas, s: SoundFieldPicture, options: { showRays: boolean }): void {
  const { ctx, width: W, height: H } = surface;
  const sx = (r: number) => (r / s.length) * W;
  const sy = (z: number) => (z / s.maxDepth) * H;

  // Loudness map, drawn at grid size and stretched smoothly.
  const g = s.grid;
  const img = new ImageData(g.rangeCells, g.depthCells);
  const [lo, hi] = s.lossRange;
  for (let col = 0; col < g.rangeCells; col++) {
    for (let row = 0; row < g.depthCells; row++) {
      // Turn the share of energy that got here into a loss in dB, then into a colour.
      const e = g.energy[col * g.depthCells + row];
      const loss = e > 0 ? -10 * Math.log10(e) : 999;
      const [r, gg, b] = con.field(1 - (loss - lo) / (hi - lo));
      const i = (row * g.rangeCells + col) * 4;
      img.data[i] = r;
      img.data[i + 1] = gg;
      img.data[i + 2] = b;
      img.data[i + 3] = 255;
    }
  }
  const off = document.createElement("canvas");
  off.width = g.rangeCells;
  off.height = g.depthCells;
  off.getContext("2d")!.putImageData(img, 0, 0);
  ctx.clearRect(0, 0, W, H);
  ctx.imageSmoothingEnabled = true;
  ctx.drawImage(off, 0, 0, W, sy(g.depthCells * g.depthStep));

  // Bent paths.
  if (options.showRays && s.paths.length) {
    ctx.strokeStyle = "rgba(255,255,255,0.22)";
    ctx.lineWidth = 0.7;
    // Only the flatter paths (within 15 degrees of level), about 25 of them:
    // steeper ones bounce up and down so often they would hide the picture.
    const n = s.paths.length;
    const every = Math.max(1, Math.round(n / 120));
    s.paths.forEach((p, i) => {
      const launchDeg = -s.fan.maxAngleDeg + (2 * s.fan.maxAngleDeg * i) / Math.max(1, n - 1);
      if (i % every || Math.abs(launchDeg) > 15) return;
      ctx.beginPath();
      p.forEach((pt, k) => (k ? ctx.lineTo(sx(pt.r), sy(pt.z)) : ctx.moveTo(sx(pt.r), sy(pt.z))));
      ctx.stroke();
    });
  }

  // Seafloor, coloured by material.
  const step = s.env.bottomStep;
  for (let i = 0; i < s.env.bottomDepths.length - 1 && i * step <= s.length; i++) {
    ctx.fillStyle = MATERIAL_COLORS[s.env.bottomTypes[i]] ?? "#555";
    ctx.beginPath();
    ctx.moveTo(sx(i * step), sy(s.env.bottomDepths[i]));
    ctx.lineTo(sx((i + 1) * step) + 0.5, sy(s.env.bottomDepths[i + 1]));
    ctx.lineTo(sx((i + 1) * step) + 0.5, H);
    ctx.lineTo(sx(i * step), H);
    ctx.fill();
  }

  // Sonic layer depth.
  if (s.layer.length) {
    ctx.strokeStyle = rgba(con.lime);
    ctx.setLineDash([6, 4]);
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    s.layer.forEach(([r, z], k) => (k ? ctx.lineTo(sx(r), sy(z)) : ctx.moveTo(sx(r), sy(z))));
    ctx.stroke();
    ctx.setLineDash([]);
  }

  // Source and listener dots. A dark ring keeps each dot visible on the
  // bright, loud colours near the source.
  for (const m of s.marks) {
    ctx.fillStyle = m.color ?? rgba(con.coral);
    ctx.strokeStyle = rgba(con.bg);
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(sx(m.range), sy(m.depth), 5, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    if (!m.label) continue;
    // The label is light text on a dark backing plate: the loud area around a
    // source is the brightest part of every palette's colour map, so coloured
    // text there could not be read (measured near 2:1 before; WCAG 2.2 asks
    // 4.5:1 for text, 1.4.3).
    ctx.font = "12px system-ui, sans-serif";
    const x = Math.min(W - 90, sx(m.range) + 8);
    const y = Math.max(12, sy(m.depth) - 8);
    ctx.fillStyle = rgba(con.bg, 0.85);
    ctx.fillRect(x - 3, y - 11, ctx.measureText(m.label).width + 6, 15);
    ctx.fillStyle = rgba(con.ink);
    ctx.fillText(m.label, x, y);
  }

  // Axes: range ticks along the top, depth ticks down the side.
  // A dark halo keeps the labels readable over the bright, loud parts.
  ctx.shadowColor = "rgba(0, 0, 0, 0.9)";
  ctx.shadowBlur = 3;
  ctx.fillStyle = rgba(con.ink, 0.9);
  ctx.font = "11px system-ui, sans-serif";
  // The smallest round step that keeps labels at least 50 px apart (phones too).
  const kmStep = [1, 2, 5, 10, 20, 50].find((k) => (k * 1000 * W) / s.length >= 50) ?? 100;
  for (let km = kmStep; km * 1000 < s.length; km += kmStep) ctx.fillText(`${km} km`, sx(km * 1000) - 12, 12);
  const zStep = s.maxDepth > 2_000 ? 1_000 : s.maxDepth > 500 ? 100 : 50;
  for (let z = zStep; z < s.maxDepth; z += zStep) ctx.fillText(`${z} m`, 4, sy(z) + 4);
  ctx.shadowBlur = 0;
  ctx.shadowColor = "transparent";
}
