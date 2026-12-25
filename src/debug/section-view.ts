/**
 * section-view.ts — a side-on slice through the ocean between the two subs.
 *
 * Plain-language summary:
 *   Imagine cutting the sea open along the straight line from your sub to the
 *   enemy and looking at the cut from the side. This view shows:
 *     - the surface at the top, the seafloor along the bottom (coloured by
 *       material: rock, sand or mud)
 *     - the water shaded by temperature (warm near the top, cold below)
 *     - the sonic layer depth and the bottom of the thermocline as lines
 *     - both subs at their true depths, and the straight sound line between
 *       them, which turns coral and dashed if the seafloor is in the way
 *   Depth is stretched compared with distance (a few hundred metres deep
 *   versus many kilometres long), as on every real ocean cross-section.
 */

import { BOTTOM_TYPES, type World } from "../world/index.ts";
import { trackCanvasSize, type SizedCanvas } from "../ui/canvas.ts";
import { BOTTOM_COLORS, COLORS, sideColor, temperatureColor } from "../ui/palette.ts";

/** Empty space round the drawing for the labels, in pixels. */
const MARGIN = { left: 44, right: 12, top: 14, bottom: 24 };

/** The slice through the sea between your sub and the enemy. */
export class SectionView {
  /** The world being shown. main.ts swaps in a fresh one on restart. */
  world: World;
  /** The canvas it draws on, with its present size and drawing tools. */
  private readonly surface: SizedCanvas;

  /** Connect it to its canvas. It redraws itself whenever the canvas changes size. */
  constructor(canvas: HTMLCanvasElement, world: World) {
    this.world = world;
    this.surface = trackCanvasSize(canvas, () => this.draw());
  }

  /** Redraw the slice, from the back (water) to the front (subs and labels). */
  draw(): void {
    const { ctx, width, height } = this.surface;
    const world = this.world;
    const player = world.vessels.find((v) => v.side === "player");
    const enemy = world.vessels.find((v) => v.side === "enemy");
    ctx.clearRect(0, 0, width, height);
    if (!player || !enemy) {
      ctx.fillStyle = "rgba(230, 238, 240, 0.55)";
      ctx.font = "13px system-ui, sans-serif";
      ctx.fillText("No enemy sub on this map, so there is no slice to show.", 12, 24);
      return;
    }

    // Extend the slice a little past each sub so they aren't on the edges.
    const dx = enemy.x - player.x;
    const dy = enemy.y - player.y;
    const pad = 0.08;
    const start = { x: player.x - dx * pad, y: player.y - dy * pad };
    const end = { x: enemy.x + dx * pad, y: enemy.y + dy * pad };
    const lengthM = Math.hypot(end.x - start.x, end.y - start.y);

    // Look up the seafloor once for each pixel across.
    const samples = Math.max(2, Math.floor(width - MARGIN.left - MARGIN.right));
    const floor: number[] = [];
    const bottom: number[] = [];
    for (let i = 0; i <= samples; i++) {
      const t = i / samples;
      const x = start.x + (end.x - start.x) * t;
      const y = start.y + (end.y - start.y) * t;
      floor.push(world.terrain.depthAt(x, y));
      bottom.push(world.terrain.bottomTypeAt(x, y));
    }
    const maxDepth = Math.ceil((Math.max(...floor, enemy.depth, player.depth) + 40) / 100) * 100;

    // sx and sy turn "how far along the slice" and "how deep" into pixels.
    const plotW = width - MARGIN.left - MARGIN.right;
    const plotH = height - MARGIN.top - MARGIN.bottom;
    const sx = (t: number) => MARGIN.left + t * plotW;
    const sy = (depth: number) => MARGIN.top + (depth / maxDepth) * plotH;

    // Water, banded by temperature.
    for (let d = 0; d < maxDepth; d += 5) {
      ctx.fillStyle = temperatureColor(world.water.temperatureAt(d + 2.5));
      ctx.fillRect(MARGIN.left, sy(d), plotW, sy(d + 5) - sy(d) + 1);
    }

    // Layer lines.
    const layerLines: [number, string][] = [
      [world.water.sonicLayerDepth, `sonic layer ${world.water.sonicLayerDepth.toFixed(0)} m`],
      [
        world.scenario.water.thermoclineBottomDepth,
        `thermocline bottom ${world.scenario.water.thermoclineBottomDepth} m`,
      ],
    ];
    ctx.font = "11px system-ui, sans-serif";
    for (const [depth, label] of layerLines) {
      ctx.strokeStyle = COLORS.layerLine;
      ctx.setLineDash([5, 5]);
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(MARGIN.left, sy(depth));
      ctx.lineTo(MARGIN.left + plotW, sy(depth));
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = COLORS.layerLine;
      ctx.fillText(label, MARGIN.left + plotW - ctx.measureText(label).width - 4, sy(depth) - 4);
    }

    // Seafloor, coloured by material.
    for (let i = 0; i < samples; i++) {
      const [r, g, b] = BOTTOM_COLORS[bottom[i]];
      ctx.fillStyle = `rgb(${r}, ${g}, ${b})`;
      ctx.beginPath();
      ctx.moveTo(sx(i / samples), sy(floor[i]));
      ctx.lineTo(sx((i + 1) / samples), sy(floor[i + 1]));
      ctx.lineTo(sx((i + 1) / samples), sy(maxDepth));
      ctx.lineTo(sx(i / samples), sy(maxDepth));
      ctx.closePath();
      ctx.fill();
    }

    // Surface.
    ctx.strokeStyle = COLORS.surface;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(MARGIN.left, sy(0));
    ctx.lineTo(MARGIN.left + plotW, sy(0));
    ctx.stroke();

    // Sound line and subs.
    const tPlayer = pad / (1 + 2 * pad);
    const tEnemy = (1 + pad) / (1 + 2 * pad);
    const path = world.soundPath(player, enemy);
    ctx.strokeStyle = path.terrain.blocked ? COLORS.soundBlocked : COLORS.soundClear;
    ctx.setLineDash(path.terrain.blocked ? [6, 5] : []);
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(sx(tPlayer), sy(player.depth));
    ctx.lineTo(sx(tEnemy), sy(enemy.depth));
    ctx.stroke();
    ctx.setLineDash([]);
    for (const [vessel, t] of [
      [player, tPlayer],
      [enemy, tEnemy],
    ] as const) {
      ctx.fillStyle = sideColor(vessel.side);
      ctx.beginPath();
      ctx.ellipse(sx(t), sy(vessel.depth), 9, 4, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    // Axes: depth labels on the left, distance along the bottom.
    ctx.fillStyle = COLORS.inkMuted;
    ctx.font = "11px system-ui, sans-serif";
    const depthStep = maxDepth > 600 ? 200 : 100;
    for (let d = 0; d <= maxDepth; d += depthStep) ctx.fillText(`${d} m`, 2, sy(d) + 4);
    const km = lengthM / 1000;
    ctx.fillText(`← your sub`, MARGIN.left, height - 6);
    const right = `enemy →   slice ${km.toFixed(1)} km long`;
    ctx.fillText(right, width - MARGIN.right - ctx.measureText(right).width, height - 6);

    // Material key.
    let kx = MARGIN.left + 90;
    if (width > 520) {
      for (const type of BOTTOM_TYPES) {
        const [r, g, b] = BOTTOM_COLORS[type.id];
        ctx.fillStyle = `rgb(${r}, ${g}, ${b})`;
        ctx.fillRect(kx, height - 15, 10, 10);
        ctx.fillStyle = COLORS.inkMuted;
        ctx.fillText(type.name, kx + 14, height - 6);
        kx += 60;
      }
    }
  }
}
