/**
 * fathometer-view.ts — a small strip chart of the fathometer's soundings.
 *
 * Plain-language summary:
 *   Like the paper trace of a real echo sounder: time runs left to right
 *   (newest on the right) and the line shows the depth of the bottom below
 *   you. A rising line means the bottom is coming up to meet you. Your own
 *   keel depth is the dashed line, so the gap is the water under the keel.
 */

import { trackCanvasSize, type SizedCanvas } from "../ui/canvas.ts";
import { sonar, rgba } from "../ui/theme.ts";
import type { Game } from "./game.ts";

/** The little graph of water depth under the keel. */
export class FathometerView {
  /** The session it reads. Swapped when a new mission starts. */
  game: Game;
  /** The canvas it draws on, with its present size and drawing tools. */
  private readonly surface: SizedCanvas;

  /** Attach the graph to its canvas, and redraw it whenever that changes size. */
  constructor(canvas: HTMLCanvasElement, game: Game) {
    this.game = game;
    this.surface = trackCanvasSize(canvas, () => this.draw());
  }

  /**
   * Draw the graph: seafloor as a filled shape, your keel as a dashed line. The gap between them is your
   * clearance.
   */
  draw(): void {
    const { ctx, width, height } = this.surface;
    const history = this.game.fathometer.history;
    const keel = this.game.own.depth + this.game.own.performance.keelOffsetMetres;
    ctx.clearRect(0, 0, width, height);
    ctx.fillStyle = rgba(sonar.well);
    ctx.fillRect(0, 0, width, height);
    if (history.length < 2) {
      ctx.fillStyle = rgba(sonar.muted);
      ctx.font = "12px 'IBM Plex Sans', system-ui, sans-serif";
      ctx.fillText(this.game.fathometerOn ? "Sounding…" : "Fathometer off", 8, height / 2 + 4);
      return;
    }
    // The newest 150 soundings (5 minutes at one every 2 seconds).
    // The scale stretches to fit the seafloor and your keel, with 10 m to spare above and below.
    const recent = history.slice(-150);
    const depths = recent.map((s) => s.bottomDepthMetres);
    const top = Math.min(keel, ...depths) - 10;
    const bottom = Math.max(keel, ...depths) + 10;
    const y = (d: number) => ((d - top) / (bottom - top)) * (height - 4) + 2;
    const x = (i: number) => (i / 149) * width;
    // Seafloor profile, filled below.
    ctx.fillStyle = rgba(sonar.sand, 0.35);
    ctx.beginPath();
    ctx.moveTo(x(0), height);
    recent.forEach((s, i) => ctx.lineTo(x(i), y(s.bottomDepthMetres)));
    ctx.lineTo(x(recent.length - 1), height);
    ctx.closePath();
    ctx.fill();
    // Keel line.
    ctx.strokeStyle = rgba(sonar.player, 0.6);
    ctx.setLineDash([4, 4]);
    ctx.beginPath();
    ctx.moveTo(0, y(keel));
    ctx.lineTo(width, y(keel));
    ctx.stroke();
    ctx.setLineDash([]);
  }
}
