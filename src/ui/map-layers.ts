/**
 * map-layers.ts — drawing pieces shared by the "true map" views.
 *
 * Plain-language summary:
 *   Two screens show the hidden truth of a mission: the World map tab in the
 *   proofing suite (for developers) and the Debrief after a mission (for the
 *   player). Both draw the same things the same way, so those drawings live
 *   here once:
 *     - rocks that are missing from the player's chart (dashed ring + label)
 *     - sunken ships, drawn to scale but enlarged so they can be seen
 *     - a vessel: an arrow pointing along its heading, with a name label
 *     - sea life that makes sound: a ring around a school or bed, a dot for a whale
 *     - rain showers, as a ring where the rain has dropped to a third
 *     - a 2 km scale bar and a north arrow
 *   Each function is given the canvas, the world, and a `toScreen` function
 *   that turns map metres into canvas pixels, so it works at any size.
 *   Colours come from theme.ts, so the Debrief follows dark/light mode (the
 *   proofing suite never switches, so it always draws in the dark colours).
 */

import { showerCentre, type World } from "../world/index.ts";
import { rgba, ui } from "./theme.ts";

/** Turns map metres (x east, y north) into canvas pixels. */
export type ToScreen = (p: { x: number; y: number }) => [number, number];

/**
 * Rocky outcrops that are missing from the player's chart (Mission 1's
 * decoy rocks): a dashed ring around each, labelled "uncharted rock".
 */
export function drawUnchartedRocks(
  ctx: CanvasRenderingContext2D,
  world: World,
  toScreen: ToScreen,
  pixelsPerMetre: number,
): void {
  ctx.save();
  ctx.setLineDash([2, 3]);
  ctx.strokeStyle = rgba(ui.gold, 0.8);
  ctx.fillStyle = rgba(ui.gold, 0.8);
  ctx.font = "11px system-ui, sans-serif";
  ctx.lineWidth = 1;
  for (const rock of world.scenario.outcrops ?? []) {
    if (rock.charted) continue;
    const [x, y] = toScreen(rock);
    ctx.beginPath();
    // True to scale, but never so small that it can't be seen.
    ctx.arc(x, y, Math.max(rock.radius * pixelsPerMetre, 5), 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillText("uncharted rock", x + 8, y - 6);
  }
  ctx.restore();
}

/** Sunken ships, drawn to scale (enlarged 3× so a 110 m hull shows on a 24 km map) with a label. */
export function drawWrecks(ctx: CanvasRenderingContext2D, world: World, toScreen: ToScreen): void {
  ctx.save();
  for (const wreck of world.wrecks) {
    const [cx, cy] = toScreen(wreck);
    const corners = wreck.corners().map((c) => toScreen(c));
    ctx.fillStyle = rgba(ui.gold);
    ctx.strokeStyle = rgba(ui.halo, 0.9);
    ctx.beginPath();
    // Push each corner three times further from the middle.
    corners.forEach(([x, y], i) => {
      const ex = cx + (x - cx) * 3;
      const ey = cy + (y - cy) * 3;
      if (i === 0) ctx.moveTo(ex, ey);
      else ctx.lineTo(ex, ey);
    });
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.font = "600 12px system-ui, sans-serif";
    ctx.fillStyle = rgba(ui.gold);
    ctx.fillText(`${wreck.spec.name} · ${wreck.bottomDepth.toFixed(0)} m`, cx + 10, cy + 16);
  }
  ctx.restore();
}

/**
 * A vessel: an arrow along its heading at (x, y) pixels, and a label on a
 * backing (dark or light, to match the mode). The label moves to the left if it would run off the canvas.
 */
export function drawVesselMarker(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  headingDeg: number,
  color: string,
  label: string,
  canvasWidth: number,
): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate((headingDeg * Math.PI) / 180);
  ctx.fillStyle = color;
  ctx.strokeStyle = rgba(ui.halo, 0.9);
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  // An arrowhead with a notch at the back, pointing up. The turn above points it along the heading.
  ctx.moveTo(0, -11);
  ctx.lineTo(6, 7);
  ctx.lineTo(0, 3);
  ctx.lineTo(-6, 7);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.restore();

  if (!label) return;
  ctx.save();
  ctx.font = "600 12px system-ui, sans-serif";
  // Put the label on the right, or on the left if it wouldn't fit.
  const w = ctx.measureText(label).width;
  const lx = x + 12 + w > canvasWidth ? x - 12 - w : x + 12;
  ctx.fillStyle = ui.labelBacking;
  ctx.fillRect(lx - 4, y - 21, w + 8, 18);
  ctx.fillStyle = color;
  ctx.fillText(label, lx, y - 8);
  ctx.restore();
}

/**
 * Sea life that makes sound: a dashed ring over a school or bed, or a dot for
 * a whale, with its name. `at` gives where each one was (null = don't draw it).
 */
export function drawSeaLife(
  ctx: CanvasRenderingContext2D,
  world: World,
  toScreen: ToScreen,
  pixelsPerMetre: number,
  at: (id: string) => { x: number; y: number } | null,
  labelOf: (id: string, name: string) => string,
): void {
  const size = world.terrain.sizeMetres;
  ctx.save();
  ctx.strokeStyle = rgba(ui.lime, 0.9);
  ctx.font = "600 12px system-ui, sans-serif";
  ctx.lineWidth = 1.5;
  for (const animal of world.seaLife) {
    const p = at(animal.id);
    if (!p) continue;
    // One outside the area is pinned to its edge, with how far away it is.
    const inside = { x: Math.min(size, Math.max(0, p.x)), y: Math.min(size, Math.max(0, p.y)) };
    const awayKm = Math.hypot(p.x - inside.x, p.y - inside.y) / 1000;
    const [x, y] = toScreen(inside);
    ctx.beginPath();
    ctx.setLineDash(animal.radiusMetres > 0 ? [5, 4] : []);
    ctx.arc(x, y, Math.max(5, animal.radiusMetres * pixelsPerMetre), 0, Math.PI * 2);
    ctx.stroke();
    const label = labelOf(animal.id, animal.name) + (awayKm > 0 ? ` · ${awayKm.toFixed(1)} km off the map` : "");
    // Keep the name inside the picture.
    const w = ctx.measureText(label).width;
    const lx = Math.max(4, Math.min(size * pixelsPerMetre - w - 6, x - w / 2));
    const ly = Math.min(size * pixelsPerMetre - 8, Math.max(18, y + 22));
    ctx.fillStyle = ui.labelBacking;
    ctx.fillRect(lx - 4, ly - 13, w + 8, 18);
    ctx.fillStyle = rgba(ui.lime);
    ctx.fillText(label, lx, ly);
  }
  ctx.restore();
}

/** Rain showers at a mission time: a dotted ring where the rain has dropped to a third of its heaviest. */
export function drawRain(
  ctx: CanvasRenderingContext2D,
  world: World,
  toScreen: ToScreen,
  pixelsPerMetre: number,
  timeSeconds: number,
): void {
  ctx.save();
  ctx.strokeStyle = rgba(ui.teal, 0.9);
  ctx.fillStyle = rgba(ui.teal, 0.12);
  ctx.setLineDash([1, 5]);
  ctx.lineCap = "round";
  ctx.lineWidth = 2;
  ctx.font = "11px system-ui, sans-serif";
  for (const s of world.scenario.rain ?? []) {
    // Showers drift, so ask where this one is now.
    const [x, y] = toScreen(showerCentre(s, timeSeconds));
    ctx.beginPath();
    ctx.arc(x, y, s.radiusMetres * pixelsPerMetre, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.save();
    ctx.fillStyle = rgba(ui.teal);
    ctx.fillText("rain", x - 10, y + 4);
    ctx.restore();
  }
  ctx.restore();
}

/** A 2 km scale bar (top right) and a north arrow (top left). */
export function drawScaleAndNorth(ctx: CanvasRenderingContext2D, width: number, mapSizeMetres: number): void {
  const pxPerKm = (1000 / mapSizeMetres) * width;
  const x = width - 18 - pxPerKm * 2;
  const y = 22;
  ctx.save();
  ctx.strokeStyle = rgba(ui.ink);
  ctx.fillStyle = rgba(ui.ink);
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.lineTo(x + pxPerKm * 2, y);
  ctx.stroke();
  ctx.font = "11px system-ui, sans-serif";
  ctx.fillText("2 km", x, y + 14);
  ctx.beginPath();
  // The north arrow.
  ctx.moveTo(18, 14);
  ctx.lineTo(24, 30);
  ctx.lineTo(18, 26);
  ctx.lineTo(12, 30);
  ctx.closePath();
  ctx.fill();
  ctx.fillText("N", 14, 44);
  ctx.restore();
}
