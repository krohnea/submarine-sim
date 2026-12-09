/**
 * compass-view.ts — the heading dial.
 *
 * Plain-language summary:
 *   A ship's compass: the card shows your heading at the top (the lubber
 *   line). A small lime marker shows the ordered course when the autopilot
 *   is steering, and an arc under the card shows how hard the rudder is over.
 */

import { FULL_RUDDER_DEG, degToRad, headingDifference } from "../world/index.ts";
import { trackCanvasSize, type SizedCanvas } from "../ui/canvas.ts";
import { COLORS } from "../ui/palette.ts";
import type { Game } from "./game.ts";

export class CompassView {
  game: Game;
  private readonly surface: SizedCanvas;

  constructor(canvas: HTMLCanvasElement, game: Game) {
    this.game = game;
    this.surface = trackCanvasSize(canvas, () => this.draw());
  }

  draw(): void {
    const { ctx, width, height } = this.surface;
    const own = this.game.own;
    const cx = width / 2;
    const cy = height / 2 + 4;
    const r = Math.min(width, height) / 2 - 12;
    ctx.clearRect(0, 0, width, height);

    // Card rotates so the current heading is at the top.
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(-degToRad(own.headingDeg));
    ctx.strokeStyle = "rgba(230, 238, 240, 0.5)";
    ctx.fillStyle = COLORS.ink;
    ctx.font = "600 11px 'IBM Plex Sans', system-ui, sans-serif";
    ctx.textAlign = "center";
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
      ctx.fillStyle = COLORS.layerLine;
      ctx.fillRect(-4, -r - 6, 8, 6);
    }
    ctx.restore();

    // Lubber line at the top.
    ctx.fillStyle = COLORS.player;
    ctx.beginPath();
    ctx.moveTo(cx, cy - r + 1);
    ctx.lineTo(cx - 6, cy - r - 9);
    ctx.lineTo(cx + 6, cy - r - 9);
    ctx.closePath();
    ctx.fill();

    // Rudder arc at the bottom.
    const rudder =
      own.orders.rudderDeg ??
      Math.max(-FULL_RUDDER_DEG, Math.min(FULL_RUDDER_DEG, headingDifference(own.headingDeg, own.orders.headingDeg)));
    const sweep = (rudder / FULL_RUDDER_DEG) * 0.6;
    // Same colour both ways: left and right rudder are equals.
    ctx.strokeStyle = COLORS.layerLine;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(cx, cy, r * 0.55, Math.PI / 2, Math.PI / 2 - sweep, sweep > 0);
    ctx.stroke();
    ctx.lineWidth = 1;

    // Digital heading in the middle.
    ctx.fillStyle = COLORS.ink;
    ctx.font = "500 22px 'IBM Plex Sans', system-ui, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText(`${String(Math.round(own.headingDeg) % 360).padStart(3, "0")}°`, cx, cy + 8);
    ctx.textAlign = "start";
  }
}
