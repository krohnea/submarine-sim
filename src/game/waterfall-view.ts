/**
 * waterfall-view.ts — the passive sonar "waterfall" display.
 *
 * Plain-language summary:
 *   Across: compass bearing, 000° to 359° (true, like the chart).
 *   Down:   time. The newest line appears at the top and older lines slide down.
 *   Brightness: how loud that direction was compared with background noise.
 *
 *   How to read it:
 *     - random speckle everywhere is sea noise
 *     - a steady bright streak is a sound source; where it sits across the
 *       display is its bearing
 *     - a streak that slants means the bearing is changing: the source (or
 *       you) is moving across
 *     - the shaded band marks the baffles behind you, where the sonar is deaf
 *
 *   Clicking (or tapping) puts the bearing cursor on a spot, for marking.
 */

import { BEARING_BINS, type SonarSweep } from "../sensors/passive-sonar.ts";
import { ACOUSTICS } from "../sensors/acoustics.ts";
import { headingDifference, normalizeHeading } from "../world/index.ts";
import { trackCanvasSize, type SizedCanvas } from "../ui/canvas.ts";
import { SWEEP_HISTORY, type Game } from "./game.ts";

const AXIS_HEIGHT = 22;
const BAFFLE_STRIP = 8;

/** Maps loudness above noise (dB) to a display colour: dark → teal → white. */
function shade(levelDb: number): [number, number, number] {
  // 0 dB (plain background) is near black; about +8 dB is full white.
  const t = Math.min(1, Math.max(0, (levelDb - 0.5) / 8));
  const c = t ** 1.2;
  return [8 + 200 * c ** 1.6, 22 + 230 * c, 26 + 215 * c ** 1.2];
}

export class WaterfallView {
  game: Game;
  /** Bearing under the cursor, or null before the first click. */
  cursorBearing: number | null = null;
  onCursor: (bearing: number) => void = () => {};
  private readonly surface: SizedCanvas;
  /** Off-screen image: one pixel per degree across, one row per sweep. */
  private readonly history = document.createElement("canvas");
  private readonly historyCtx: CanvasRenderingContext2D;
  private readonly row: ImageData;

  constructor(canvas: HTMLCanvasElement, game: Game) {
    this.game = game;
    this.history.width = BEARING_BINS;
    this.history.height = SWEEP_HISTORY;
    this.historyCtx = this.history.getContext("2d")!;
    this.row = this.historyCtx.createImageData(BEARING_BINS, 1);
    this.clear();
    this.surface = trackCanvasSize(canvas, () => this.draw());
    canvas.addEventListener("pointerdown", (e) => {
      this.cursorBearing = normalizeHeading(Math.floor((e.offsetX / this.surface.width) * 360));
      this.onCursor(this.cursorBearing);
      this.draw();
    });
  }

  /** Wipe the display (used when a new game starts). */
  clear(): void {
    this.historyCtx.fillStyle = "rgb(8, 22, 26)";
    this.historyCtx.fillRect(0, 0, BEARING_BINS, SWEEP_HISTORY);
  }

  /** Add the newest sweep at the top, sliding older ones down one row. */
  addSweep(sweep: SonarSweep): void {
    const ctx = this.historyCtx;
    ctx.drawImage(this.history, 0, 0, BEARING_BINS, SWEEP_HISTORY - 1, 0, 1, BEARING_BINS, SWEEP_HISTORY - 1);
    for (let i = 0; i < BEARING_BINS; i++) {
      const [r, g, b] = shade(sweep.levels[i]);
      this.row.data[i * 4] = r;
      this.row.data[i * 4 + 1] = g;
      this.row.data[i * 4 + 2] = b;
      this.row.data[i * 4 + 3] = 255;
    }
    ctx.putImageData(this.row, 0, 0);
  }

  draw(): void {
    const { ctx, width, height } = this.surface;
    const top = AXIS_HEIGHT + BAFFLE_STRIP;
    const plotH = height - top;
    ctx.clearRect(0, 0, width, height);
    ctx.imageSmoothingEnabled = false;
    // Show as many rows as fit at 2 screen pixels per row, newest at the top.
    const rows = Math.min(SWEEP_HISTORY, Math.max(1, Math.floor(plotH / 2)));
    ctx.drawImage(this.history, 0, 0, BEARING_BINS, rows, 0, top, width, plotH);

    const x = (bearing: number) => (bearing / 360) * width;

    // Baffles strip: where you are deaf right now (behind you).
    const heading = this.game.own.headingDeg;
    ctx.fillStyle = "#0f2228";
    ctx.fillRect(0, AXIS_HEIGHT, width, BAFFLE_STRIP);
    ctx.fillStyle = "rgba(255, 122, 89, 0.55)";
    for (let b = 0; b < 360; b++) {
      if (Math.abs(headingDifference(heading, b + 0.5)) > 180 - ACOUSTICS.baffleHalfWidthDeg) {
        ctx.fillRect(x(b), AXIS_HEIGHT, x(b + 1) - x(b) + 0.5, BAFFLE_STRIP);
      }
    }

    // Bearing scale.
    ctx.fillStyle = "#0b1a1e";
    ctx.fillRect(0, 0, width, AXIS_HEIGHT);
    ctx.font = "11px 'IBM Plex Sans', system-ui, sans-serif";
    ctx.textAlign = "center";
    const step = width < 480 ? 60 : 30;
    for (let b = 0; b < 360; b += step) {
      ctx.fillStyle = "#8fa6ad";
      ctx.fillText(String(b).padStart(3, "0"), Math.max(12, x(b)), 14);
      ctx.fillStyle = "rgba(230, 238, 240, 0.25)";
      ctx.fillRect(x(b), AXIS_HEIGHT - 4, 1, 4);
    }
    // Own heading marker.
    ctx.fillStyle = "#f4f7f2";
    const hx = x(heading);
    ctx.beginPath();
    ctx.moveTo(hx, AXIS_HEIGHT);
    ctx.lineTo(hx - 5, AXIS_HEIGHT - 7);
    ctx.lineTo(hx + 5, AXIS_HEIGHT - 7);
    ctx.closePath();
    ctx.fill();
    ctx.textAlign = "start";

    // Bearing cursor.
    if (this.cursorBearing !== null) {
      const cx = x(this.cursorBearing + 0.5);
      ctx.strokeStyle = "rgba(200, 230, 111, 0.85)";
      ctx.setLineDash([4, 4]);
      ctx.beginPath();
      ctx.moveTo(cx, top);
      ctx.lineTo(cx, height);
      ctx.stroke();
      ctx.setLineDash([]);
    }
  }
}
