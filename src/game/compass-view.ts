/**
 * compass-view.ts — the heading dial.
 *
 * Plain-language summary:
 *   A ship's compass: the card shows your heading at the top (the lubber
 *   line). A small lime marker shows the ordered course when the autopilot
 *   is steering. The rudder has its own dial (rudder-view.ts).
 */

import { degToRad } from "../world/index.ts";
import { trackCanvasSize, type SizedCanvas } from "../ui/canvas.ts";
import { con, rgba } from "../ui/theme.ts";
import type { Game } from "./game.ts";

/** The compass on the console. The card turns; the mark at the top stays still. */
export class CompassView {
  /** The session it reads. Swapped when a new mission starts. */
  game: Game;
  /** The canvas it draws on, with its present size and drawing tools. */
  private readonly surface: SizedCanvas;

  /** Attach the compass to its canvas, and redraw it whenever that changes size. */
  constructor(canvas: HTMLCanvasElement, game: Game) {
    this.game = game;
    this.surface = trackCanvasSize(canvas, () => this.draw());
  }

  /** Draw the compass for this moment. Called every frame. */
  draw(): void {
    const { ctx, width, height } = this.surface;
    const own = this.game.own;
    const cx = width / 2;
    const cy = height / 2 + 4;
    const r = Math.min(width, height) / 2 - 12;
    ctx.clearRect(0, 0, width, height);

    // Card rotates so the current heading is at the top.
    // (Turning the drawing by minus the heading is what puts the heading at the top.)
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(-degToRad(own.headingDeg));
    ctx.strokeStyle = rgba(con.ink, 0.5);
    ctx.fillStyle = rgba(con.ink);
    ctx.font = "600 11px 'IBM Plex Sans', system-ui, sans-serif";
    ctx.textAlign = "center";
    // A mark every 10 degrees round the card; every third one is longer and has a letter or number.
    for (let d = 0; d < 360; d += 10) {
      const major = d % 30 === 0;
      ctx.save();
      ctx.rotate(degToRad(d));
      ctx.beginPath();
      ctx.moveTo(0, -r);
      ctx.lineTo(0, -r + (major ? 9 : 5));
      ctx.stroke();
      if (major) {
        const label = { 0: "N", 90: "E", 180: "S", 270: "W" }[d] ?? String(d / 10);
        ctx.fillText(label, 0, -r + 21);
      }
      ctx.restore();
    }
    // Ordered course bug (autopilot only).
    if (own.orders.rudderDeg === null) {
      ctx.rotate(degToRad(own.orders.headingDeg));
      ctx.fillStyle = rgba(con.lime);
      ctx.fillRect(-4, -r - 6, 8, 6);
    }
    ctx.restore();

    // Lubber line at the top.
    ctx.fillStyle = rgba(con.player);
    ctx.beginPath();
    ctx.moveTo(cx, cy - r + 1);
    ctx.lineTo(cx - 6, cy - r - 9);
    ctx.lineTo(cx + 6, cy - r - 9);
    ctx.closePath();
    ctx.fill();

    // Digital heading in the middle.
    ctx.fillStyle = rgba(con.ink);
    ctx.font = "500 22px 'IBM Plex Sans', system-ui, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText(`${String(Math.round(own.headingDeg) % 360).padStart(3, "0")}°`, cx, cy + 8);
    ctx.textAlign = "start";
  }
}
