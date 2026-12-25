/**
 * planes-view.ts — the diving-plane angle indicator, shown beside the planes lever.
 *
 * Plain-language summary:
 *   Like the rudder angle indicator, but for the diving planes (the sub's
 *   "elevator"): a short vertical scale graduated every 5 degrees, rise at
 *   the top, dive at the bottom, level (0) in the middle.
 *     - The white pointer shows where the planes actually are right now.
 *     - The lime mark shows the angle that has been ordered: a solid dot when
 *       you order it with the lever, a hollow ring when the depth autopilot
 *       is ordering it.
 *   The planes are moved by hydraulic gear at a fixed rate (see hulls.ts), so
 *   after a new order the white pointer travels to the lime mark over a few
 *   seconds. This view only displays; the lever next to it gives the orders.
 */

import { FULL_PLANES_DEG } from "../world/index.ts";
import { trackCanvasSize, type SizedCanvas } from "../ui/canvas.ts";
import { con, rgba } from "../ui/theme.ts";
import type { Game } from "./game.ts";

/** Degrees between marks on the scale. */
const STEP_DEG = 5;
/** Space left above and below the scale, pixels, so the end labels fit. */
const END_MARGIN = 10;

/** The diving planes indicator: a scale, a lime mark for the ordered angle and a pointer for the actual one. */
export class PlanesView {
  /** The session it reads. Swapped when a new mission starts. */
  game: Game;
  /** The canvas it draws on, with its present size and drawing tools. */
  private readonly surface: SizedCanvas;

  /** Attach the indicator to its canvas, and redraw it whenever that changes size. */
  constructor(canvas: HTMLCanvasElement, game: Game) {
    this.game = game;
    this.surface = trackCanvasSize(canvas, () => this.draw());
  }

  /** Height on the canvas for a plane angle (negative = rise = higher up). */
  private yFor(planesDeg: number): number {
    const { height } = this.surface;
    const fraction = (planesDeg + FULL_PLANES_DEG) / (2 * FULL_PLANES_DEG);
    return END_MARGIN + fraction * (height - 2 * END_MARGIN);
  }

  /** Draw the scale, the ordered angle and the actual angle. Called every frame. */
  draw(): void {
    const { ctx, width, height } = this.surface;
    const own = this.game.own;
    ctx.clearRect(0, 0, width, height);
    const scaleX = 12;

    // Scale line and graduations, with numbers every 10 degrees.
    ctx.strokeStyle = rgba(con.ink, 0.3);
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(scaleX, this.yFor(-FULL_PLANES_DEG));
    ctx.lineTo(scaleX, this.yFor(FULL_PLANES_DEG));
    ctx.stroke();
    ctx.font = "10px 'IBM Plex Sans', system-ui, sans-serif";
    ctx.textAlign = "left";
    ctx.textBaseline = "middle";
    for (let d = -FULL_PLANES_DEG; d <= FULL_PLANES_DEG; d += STEP_DEG) {
      const major = d % 10 === 0;
      const y = this.yFor(d);
      ctx.strokeStyle = major ? rgba(con.ink, 0.7) : rgba(con.ink, 0.35);
      ctx.beginPath();
      ctx.moveTo(scaleX, y);
      ctx.lineTo(scaleX + (major ? 8 : 5), y);
      ctx.stroke();
      if (major) {
        ctx.fillStyle = rgba(con.muted);
        ctx.fillText(String(Math.abs(d)), scaleX + 11, y);
      }
    }

    // Ordered angle: solid lime dot when ordered by hand, hollow ring on autopilot.
    const manual = own.orders.planesDeg !== null;
    const oy = this.yFor(own.orderedPlanesDeg);
    ctx.strokeStyle = rgba(con.lime);
    ctx.fillStyle = rgba(con.lime);
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(scaleX, oy, 4.5, 0, Math.PI * 2);
    if (manual) ctx.fill();
    else ctx.stroke();

    // Actual angle: a white pointer touching the scale from the left.
    const ay = this.yFor(own.planesAngleDeg);
    ctx.fillStyle = rgba(con.player);
    ctx.beginPath();
    ctx.moveTo(scaleX - 2, ay);
    ctx.lineTo(scaleX - 11, ay - 5);
    ctx.lineTo(scaleX - 11, ay + 5);
    ctx.closePath();
    ctx.fill();

    ctx.lineWidth = 1;
    ctx.textBaseline = "alphabetic";
    ctx.textAlign = "start";
  }
}
