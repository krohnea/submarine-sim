/**
 * water-view.ts — three small charts of the water column: temperature,
 * salinity and speed of sound, all against depth.
 *
 * Plain-language summary:
 *   Oceanographers draw water properties with depth going DOWN the page, like
 *   a real dive. The three charts share one depth scale so you can read
 *   across: where temperature drops sharply (the thermocline), sound slows
 *   down. The top of the sound-speed curve is the "sonic layer depth". Both
 *   subs are marked at their depths so you can see which side of the layer
 *   each one is on.
 */

import type { World } from "../world/index.ts";
import { trackCanvasSize, type SizedCanvas } from "../ui/canvas.ts";
import { sideColor } from "../ui/palette.ts";
import { con, rgba } from "../ui/theme.ts";

/** One of the three charts: its name, its unit, how to look a value up by depth, and its line colour. */
interface Series {
  title: string;
  unit: string;
  value: (depth: number) => number;
  color: string;
}

/** Empty space round the charts for the labels, in pixels. */
const MARGIN = { left: 44, right: 10, top: 30, bottom: 22 };

/** The three charts of the water, side by side. */
export class WaterView {
  /** The world being shown. main.ts swaps in a fresh one on restart. */
  world: World;
  /** The canvas it draws on, with its present size and drawing tools. */
  private readonly surface: SizedCanvas;
  /** The three charts, left to right. */
  private readonly series: Series[];

  /** Set up the three charts and connect them to the canvas. */
  constructor(canvas: HTMLCanvasElement, world: World) {
    this.world = world;
    this.series = [
      { title: "Temperature", unit: "°C", value: (d) => this.world.water.temperatureAt(d), color: rgba(con.peach) },
      { title: "Salinity", unit: "ppt", value: (d) => this.world.water.salinityAt(d), color: rgba(con.lime) },
      { title: "Sound speed", unit: "m/s", value: (d) => this.world.water.soundSpeedAt(d), color: rgba(con.teal) },
    ];
    this.surface = trackCanvasSize(canvas, () => this.draw());
  }

  /** Redraw all three. */
  draw(): void {
    const { ctx, width, height } = this.surface;
    ctx.clearRect(0, 0, width, height);
    const maxDepth = 600;
    const plotH = height - MARGIN.top - MARGIN.bottom;
    // Turns a depth into pixels down the page.
    const sy = (d: number) => MARGIN.top + (d / maxDepth) * plotH;
    const gap = 14;
    const panelW = (width - MARGIN.left - MARGIN.right - gap * (this.series.length - 1)) / this.series.length;

    // Shared depth scale and the sonic layer line across all three panels.
    ctx.font = "11px system-ui, sans-serif";
    ctx.fillStyle = rgba(con.muted);
    for (let d = 0; d <= maxDepth; d += 100) ctx.fillText(`${d} m`, 2, sy(d) + 4);

    this.series.forEach((s, index) => {
      const x0 = MARGIN.left + index * (panelW + gap);
      // Find the smallest and largest value, so the curve fills its panel. Then leave 8% of space at each side.
      let min = Infinity;
      let max = -Infinity;
      for (let d = 0; d <= maxDepth; d += 2) {
        const v = s.value(d);
        min = Math.min(min, v);
        max = Math.max(max, v);
      }
      const span = max - min || 1;
      min -= span * 0.08;
      max += span * 0.08;
      const sx = (v: number) => x0 + ((v - min) / (max - min)) * panelW;

      ctx.fillStyle = rgba(con.ink, 0.04);
      ctx.fillRect(x0, MARGIN.top, panelW, plotH);
      ctx.strokeStyle = rgba(con.ink, 0.1);
      for (let d = 100; d < maxDepth; d += 100) {
        ctx.beginPath();
        ctx.moveTo(x0, sy(d));
        ctx.lineTo(x0 + panelW, sy(d));
        ctx.stroke();
      }

      ctx.strokeStyle = rgba(con.lime);
      ctx.setLineDash([4, 4]);
      ctx.beginPath();
      ctx.moveTo(x0, sy(this.world.water.sonicLayerDepth));
      ctx.lineTo(x0 + panelW, sy(this.world.water.sonicLayerDepth));
      ctx.stroke();
      ctx.setLineDash([]);

      ctx.strokeStyle = s.color;
      ctx.lineWidth = 2;
      ctx.beginPath();
      for (let d = 0; d <= maxDepth; d += 2) {
        const x = sx(s.value(d));
        if (d === 0) ctx.moveTo(x, sy(d));
        else ctx.lineTo(x, sy(d));
      }
      ctx.stroke();
      ctx.lineWidth = 1;

      // A dot on the curve at each vessel's depth.
      for (const vessel of this.world.vessels) {
        if (vessel.depth > maxDepth) continue;
        ctx.fillStyle = sideColor(vessel.side);
        ctx.beginPath();
        ctx.arc(sx(s.value(vessel.depth)), sy(vessel.depth), 4, 0, Math.PI * 2);
        ctx.fill();
      }

      ctx.fillStyle = rgba(con.ink);
      ctx.font = "600 12px system-ui, sans-serif";
      ctx.fillText(s.title, x0, 13);
      ctx.fillStyle = rgba(con.muted);
      ctx.font = "11px system-ui, sans-serif";
      ctx.fillText(s.unit, x0, 26);
      const lo = (min + span * 0.08).toFixed(s.unit === "m/s" ? 0 : 1);
      const hi = (max - span * 0.08).toFixed(s.unit === "m/s" ? 0 : 1);
      ctx.fillText(lo, x0, height - 6);
      ctx.fillText(hi, x0 + panelW - ctx.measureText(hi).width, height - 6);
    });
  }
}
