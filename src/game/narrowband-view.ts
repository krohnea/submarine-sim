/**
 * narrowband-view.ts — the narrowband displays: LOFAR (machinery hums) and
 * DEMON (propeller beat). One class draws either; main.ts makes one of each.
 *
 * Plain-language summary:
 *   Across: pitch (or, for DEMON, how many times a second the hiss pulses),
 *           from 0 at the left to the top of the range at the right, in hertz.
 *   Down:   time. The newest line is at the top and older lines slide down,
 *           like the waterfall.
 *   Brightness: how strong that pitch is above the background.
 *
 *   How to read it:
 *     - a thin, steady vertical line is a hum (LOFAR) or a propeller beat
 *       (DEMON). Its position across is its pitch: read it with the cursor.
 *     - a line that drifts sideways is changing pitch: Doppler as a contact
 *       closes (pitch up) or opens (pitch down), or a propeller speeding up
 *       or slowing down.
 *     - on DEMON, divide the blade-rate line (strongest) by the shaft-rate
 *       line (weaker, further left) to count the propeller's blades.
 *
 *   The displays only show anything once the sonar is trained on a bearing
 *   (click the passive waterfall); they start afresh when the bearing changes.
 *   Clicking puts a cursor on a pitch and reads out its frequency.
 */

import type { NarrowbandLine } from "../sensors/narrowband.ts";
import { trackCanvasSize, type SizedCanvas } from "../ui/canvas.ts";
import { NARROWBAND_HISTORY, type Game } from "./game.ts";

const AXIS_HEIGHT = 20;

/** Loudness above background (dB) to colour: dark, then amber, then white. */
function shade(levelDb: number): [number, number, number] {
  const t = Math.min(1, Math.max(0, (levelDb - 1) / 12));
  const c = t ** 1.1;
  return [8 + 240 * c, 22 + 200 * c ** 1.3, 26 + 200 * c ** 2.2];
}

export interface NarrowbandViewOptions {
  /** Which part of each line to draw. */
  kind: "lofar" | "demon";
  /** Hertz per bin and number of bins (from the sensor). */
  binHz: number;
  bins: number;
  /** Spacing of the labelled ticks on the frequency scale, hertz. */
  tickHz: number;
}

export class NarrowbandView {
  game: Game;
  /** Frequency under the cursor, hertz, or null before the first click. */
  cursorHz: number | null = null;
  onCursor: (hz: number) => void = () => {};
  private readonly options: NarrowbandViewOptions;
  private readonly surface: SizedCanvas;
  /** Off-screen image: one pixel per bin across, one row per line. */
  private readonly history = document.createElement("canvas");
  private readonly historyCtx: CanvasRenderingContext2D;
  private readonly row: ImageData;

  constructor(canvas: HTMLCanvasElement, game: Game, options: NarrowbandViewOptions) {
    this.game = game;
    this.options = options;
    this.history.width = options.bins;
    this.history.height = NARROWBAND_HISTORY;
    this.historyCtx = this.history.getContext("2d")!;
    this.row = this.historyCtx.createImageData(options.bins, 1);
    this.clear();
    this.surface = trackCanvasSize(canvas, () => this.draw());
    canvas.addEventListener("pointerdown", (e) => this.pressAt(e.offsetX));
  }

  /** A click at a point across the display (canvas pixels) puts the frequency cursor there. Mouse and keyboard pointer both use it. */
  pressAt(x: number): void {
    const maxHz = this.options.bins * this.options.binHz;
    this.cursorHz = Math.max(0, Math.min(maxHz, (x / this.surface.width) * maxHz));
    this.onCursor(this.cursorHz);
    this.draw();
  }

  /** Wipe the display (new game, or a new trained bearing). */
  clear(): void {
    this.historyCtx.fillStyle = "rgb(8, 22, 26)";
    this.historyCtx.fillRect(0, 0, this.options.bins, NARROWBAND_HISTORY);
  }

  /** Add the newest line at the top, sliding older ones down one row. */
  addLine(line: NarrowbandLine): void {
    const { bins } = this.options;
    const ctx = this.historyCtx;
    ctx.drawImage(this.history, 0, 0, bins, NARROWBAND_HISTORY - 1, 0, 1, bins, NARROWBAND_HISTORY - 1);
    const levels = line[this.options.kind];
    for (let i = 0; i < bins; i++) {
      const [r, g, b] = shade(levels[i]);
      this.row.data[i * 4] = r;
      this.row.data[i * 4 + 1] = g;
      this.row.data[i * 4 + 2] = b;
      this.row.data[i * 4 + 3] = 255;
    }
    ctx.putImageData(this.row, 0, 0);
  }

  draw(): void {
    const { ctx, width, height } = this.surface;
    const { bins, binHz, tickHz } = this.options;
    const maxHz = bins * binHz;
    const plotH = height - AXIS_HEIGHT;
    ctx.clearRect(0, 0, width, height);
    ctx.imageSmoothingEnabled = false;
    const rows = Math.min(NARROWBAND_HISTORY, Math.max(1, Math.floor(plotH / 2)));
    ctx.drawImage(this.history, 0, 0, bins, rows, 0, AXIS_HEIGHT, width, plotH);

    // Frequency scale.
    ctx.fillStyle = "#0b1a1e";
    ctx.fillRect(0, 0, width, AXIS_HEIGHT);
    ctx.font = "11px 'IBM Plex Sans', system-ui, sans-serif";
    ctx.textAlign = "center";
    for (let hz = 0; hz <= maxHz; hz += tickHz) {
      const x = (hz / maxHz) * width;
      ctx.fillStyle = "#8fa6ad";
      ctx.fillText(String(hz), Math.min(width - 12, Math.max(10, x)), 13);
      ctx.fillStyle = "rgba(230, 238, 240, 0.25)";
      ctx.fillRect(x, AXIS_HEIGHT - 4, 1, 4);
    }
    ctx.textAlign = "start";

    if (this.game.narrowbandBearing === null) {
      ctx.fillStyle = "#8fa6ad";
      ctx.fillText("Click the passive waterfall to train on a bearing", 12, AXIS_HEIGHT + 24);
    }

    if (this.cursorHz !== null) {
      const x = (this.cursorHz / maxHz) * width;
      ctx.strokeStyle = "rgba(200, 230, 111, 0.85)";
      ctx.setLineDash([4, 4]);
      ctx.beginPath();
      ctx.moveTo(x, AXIS_HEIGHT);
      ctx.lineTo(x, height);
      ctx.stroke();
      ctx.setLineDash([]);
    }
  }
}
