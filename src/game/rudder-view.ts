/**
 * rudder-view.ts — the rudder angle indicator, which is also the rudder control.
 *
 * Plain-language summary:
 *   Like the rudder angle indicator on a real helm: a half-dial graduated
 *   every 5 degrees, left on the left and right on the right, with 0
 *   (amidships) at the top.
 *     - The white needle shows where the rudder actually is right now.
 *     - The lime mark on the rim shows the angle that has been ordered: a
 *       solid dot when you order it by hand, a hollow ring when the course
 *       autopilot is ordering it.
 *   The steering gear swings the rudder at a fixed rate (see hulls.ts), so
 *   after a new order the needle travels to the lime mark over a few seconds,
 *   like the "ordered" and "actual" pointers on a real ship's rudder angle
 *   indicator. Click or drag anywhere on the dial to order that rudder
 *   angle, in 5-degree steps. Left and right look and behave exactly alike.
 */

import { FULL_RUDDER_DEG, clamp, degToRad } from "../world/index.ts";
import { trackCanvasSize, type SizedCanvas } from "../ui/canvas.ts";
import { con, rgba } from "../ui/theme.ts";
import type { Game } from "./game.ts";

/** The dial is drawn a bit past full rudder so the 30° marks aren't on the edge. */
const DIAL_LIMIT_DEG = 35;
/** On screen, each degree of rudder swings the needle this many degrees. */
const SWING_PER_DEG = 2;
/** Degrees between marks on the dial. Clicks are rounded to the same step. */
const STEP_DEG = 5;

/** The rudder dial. It shows the ordered and actual rudder, and a click or drag on it orders a new angle. */
export class RudderView {
  /** The session it reads. Swapped when a new mission starts. */
  game: Game;
  /** Called with the rudder angle the user picked on the dial. */
  onOrder: (rudderDeg: number) => void = () => {};
  /** The canvas it draws on, with its present size and drawing tools. */
  private readonly surface: SizedCanvas;

  /** Attach the dial to its canvas and listen for the mouse or finger on it. */
  constructor(canvas: HTMLCanvasElement, game: Game) {
    this.game = game;
    this.surface = trackCanvasSize(canvas, () => this.draw());
    let dragging = false;
    const pick = (e: PointerEvent) => this.onOrder(this.angleAt(e.offsetX, e.offsetY));
    canvas.addEventListener("pointerdown", (e) => {
      dragging = true;
      // Keep following this finger or mouse even if it slides off the dial.
      canvas.setPointerCapture(e.pointerId);
      pick(e);
    });
    canvas.addEventListener("pointermove", (e) => {
      if (dragging) pick(e);
    });
    canvas.addEventListener("pointerup", () => (dragging = false));
    canvas.addEventListener("pointercancel", () => (dragging = false));
  }

  /** A click at a point on the dial (canvas pixels) orders that rudder angle. Used by the keyboard pointer. */
  pressAt(x: number, y: number): void {
    this.onOrder(this.angleAt(x, y));
  }

  /** Pivot point and radius of the dial for the current canvas size. */
  private geometry() {
    const { width, height } = this.surface;
    const radius = Math.max(10, Math.min(width / 2 - 30, height - 30));
    return { cx: width / 2, cy: height - 8, radius };
  }

  /** Rudder angle (rounded to 5°) for a point on the canvas. */
  private angleAt(x: number, y: number): number {
    const { cx, cy } = this.geometry();
    // The angle of the click away from straight up, found from its distance across and up from the pivot.
    const screenDeg = (Math.atan2(x - cx, cy - y) * 180) / Math.PI;
    const rudder = Math.round(screenDeg / SWING_PER_DEG / STEP_DEG) * STEP_DEG;
    return clamp(rudder, -FULL_RUDDER_DEG, FULL_RUDDER_DEG);
  }

  /** Point at `fraction` of the radius along the line for a rudder angle. */
  private point(rudderDeg: number, fraction: number): [number, number] {
    const { cx, cy, radius } = this.geometry();
    const a = degToRad(rudderDeg * SWING_PER_DEG);
    return [cx + Math.sin(a) * radius * fraction, cy - Math.cos(a) * radius * fraction];
  }

  /** Draw the dial, the ordered mark and the needle. Called every frame. */
  draw(): void {
    const { ctx, width, height } = this.surface;
    const { cx, cy, radius } = this.geometry();
    const own = this.game.own;
    ctx.clearRect(0, 0, width, height);

    // Arc and graduations.
    ctx.strokeStyle = rgba(con.ink, 0.3);
    ctx.lineWidth = 1;
    ctx.beginPath();
    const span = degToRad(DIAL_LIMIT_DEG * SWING_PER_DEG);
    ctx.arc(cx, cy, radius, -Math.PI / 2 - span, -Math.PI / 2 + span);
    ctx.stroke();
    ctx.font = "11px 'IBM Plex Sans', system-ui, sans-serif";
    ctx.textAlign = "center";
    for (let d = -DIAL_LIMIT_DEG; d <= DIAL_LIMIT_DEG; d += STEP_DEG) {
      const major = d % 10 === 0;
      const full = Math.abs(d) === FULL_RUDDER_DEG;
      ctx.strokeStyle = full ? rgba(con.ink) : major ? rgba(con.ink, 0.7) : rgba(con.ink, 0.35);
      ctx.lineWidth = full ? 2 : 1;
      const [x0, y0] = this.point(d, 1);
      const [x1, y1] = this.point(d, major ? 0.85 : 0.91);
      ctx.beginPath();
      ctx.moveTo(x0, y0);
      ctx.lineTo(x1, y1);
      ctx.stroke();
      if (major && Math.abs(d) <= FULL_RUDDER_DEG) {
        const [lx, ly] = this.point(d, 1.13);
        ctx.fillStyle = rgba(con.muted);
        ctx.fillText(d === 0 ? "0" : String(Math.abs(d)), lx, ly + 4);
      }
    }
    ctx.fillStyle = rgba(con.muted);
    ctx.font = "600 12px 'IBM Plex Sans', system-ui, sans-serif";
    const [lx] = this.point(-DIAL_LIMIT_DEG, 1);
    const [rx] = this.point(DIAL_LIMIT_DEG, 1);
    ctx.fillText("LEFT", lx + 6, cy - 2);
    ctx.fillText("RIGHT", rx - 6, cy - 2);

    // Ordered angle: a lime mark on the rim. Solid dot = ordered by hand,
    // hollow ring = ordered by the course autopilot.
    const [ox, oy] = this.point(own.orderedRudderDeg, 1);
    ctx.fillStyle = rgba(con.lime);
    ctx.strokeStyle = rgba(con.lime);
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(ox, oy, 5, 0, Math.PI * 2);
    if (own.orders.rudderDeg !== null) ctx.fill();
    else ctx.stroke();

    // Needle: where the rudder actually is.
    const [nx, ny] = this.point(own.rudderAngleDeg, 0.92);
    ctx.strokeStyle = rgba(con.player);
    ctx.lineWidth = 3;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(nx, ny);
    ctx.stroke();
    ctx.lineCap = "butt";
    ctx.lineWidth = 1;
    ctx.fillStyle = rgba(con.player);
    ctx.beginPath();
    ctx.arc(cx, cy, 5, 0, Math.PI * 2);
    ctx.fill();
    ctx.textAlign = "start";
  }
}
