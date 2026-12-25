/**
 * narrowband-view.ts — the narrowband displays: LOFAR (machinery hums) and
 * DEMON (propeller beat). One class draws either; main.ts makes one of each.
 *
 * Plain-language summary:
 *   Across: pitch (or, for DEMON, how many times a second the hiss pulses),
 *           from 0 at the left to the top of the range at the right, in hertz.
 *   Down:   time. The newest line is at the top and older lines slide down,
 *           like the waterfall.
 *   Brightness: how strong that pitch is above the background. The Gain and
 *   Contrast settings (display-scale.ts) move that colour scale. LOFAR can
 *   be drawn as received (raw) or with its background evened out (the
 *   default; see ../sensors/normalizer.ts). Changing any of these recolours
 *   the lines already on the screen too.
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
import { sonar, onThemeChange, rgba } from "../ui/theme.ts";
import { NORMAL_SCALE, brightness, type DisplayScale } from "./display-scale.ts";
import { NARROWBAND_HISTORY, type Game } from "./game.ts";

/** Height of the frequency scale along the top, pixels. */
const AXIS_HEIGHT = 20;

/** Brightness (0 to 1) to colour, through the palette's narrowband map (Standard: dark, then amber, then white). */
function shade(t: number): readonly [number, number, number] {
  return sonar.narrowband(t ** 1.1);
}

/** What makes one display a LOFAR and another a DEMON: which data it shows and its frequency scale. */
export interface NarrowbandViewOptions {
  /** Which part of each line to draw. */
  kind: "lofar" | "demon";
  /** Hertz per bin and number of bins (from the sensor). */
  binHz: number;
  bins: number;
  /** Spacing of the labelled ticks on the frequency scale, hertz. */
  tickHz: number;
}

/** One narrowband display. The game makes two: LOFAR (steady tones) and DEMON (the propeller's beat). */
export class NarrowbandView {
  /** The session it reads. Swapped when a new mission starts. */
  game: Game;
  /** Frequency under the cursor, hertz, or null before the first click. */
  cursorHz: number | null = null;
  /** Called when a click moves the frequency cursor. */
  onCursor: (hz: number) => void = () => {};
  /** Which display this is (LOFAR or DEMON), how many pitches it shows and how they are spaced. */
  private readonly options: NarrowbandViewOptions;
  /** The canvas it draws on, with its present size and drawing tools. */
  private readonly surface: SizedCanvas;
  /** Off-screen image: one pixel per bin across, one row per line. */
  private readonly history = document.createElement("canvas");
  /** The drawing tools for that off-screen image. */
  private readonly historyCtx: CanvasRenderingContext2D;
  /** One row of coloured pixels, reused for every line. */
  private readonly row: ImageData;
  /** The lines on the display, newest first, kept so they can be recoloured. */
  private readonly lines: NarrowbandLine[] = [];
  /** The Gain and Contrast in use now. */
  private currentScale: Readonly<DisplayScale> = NORMAL_SCALE;
  /** True while LOFAR's background is evened out. */
  private showEvened: boolean;

  /** Attach the display to its canvas and listen for clicks on it. */
  constructor(canvas: HTMLCanvasElement, game: Game, options: NarrowbandViewOptions) {
    this.game = game;
    this.options = options;
    this.showEvened = this.canEven;
    this.history.width = options.bins;
    this.history.height = NARROWBAND_HISTORY;
    this.historyCtx = this.history.getContext("2d")!;
    this.row = this.historyCtx.createImageData(options.bins, 1);
    this.clear();
    this.surface = trackCanvasSize(canvas, () => this.draw());
    // A new palette repaints the kept lines in its colours.
    onThemeChange(() => {
      this.historyCtx.fillStyle = rgba(sonar.narrowband(0));
      this.historyCtx.fillRect(0, 0, this.options.bins, NARROWBAND_HISTORY);
      this.recolour();
    });
    canvas.addEventListener("pointerdown", (e) => this.pressAt(e.offsetX));
  }

  /** A click at a point across the display (canvas pixels) puts the frequency cursor there. Mouse and keyboard pointer both use it. */
  pressAt(x: number): void {
    const maxHz = this.options.bins * this.options.binHz;
    this.cursorHz = Math.max(0, Math.min(maxHz, (x / this.surface.width) * maxHz));
    this.onCursor(this.cursorHz);
    this.draw();
  }

  /** True if this display has a Raw / Evened choice (LOFAR does, DEMON doesn't). */
  get canEven(): boolean {
    return this.options.kind === "lofar";
  }

  /** Draw with the background evened out (true, LOFAR's default) or as received (false). */
  get evened(): boolean {
    return this.showEvened;
  }
  /** Change it, and recolour what is on the display. */
  set evened(on: boolean) {
    this.showEvened = on && this.canEven;
    this.recolour();
  }

  /** The Gain and Contrast settings. */
  get scale(): Readonly<DisplayScale> {
    return this.currentScale;
  }
  /** Change them, and recolour what is on the display. */
  set scale(scale: Readonly<DisplayScale>) {
    this.currentScale = scale;
    this.recolour();
  }

  /** Wipe the display (new game, or a new trained bearing). The settings stay. */
  clear(): void {
    this.lines.length = 0;
    this.historyCtx.fillStyle = rgba(sonar.narrowband(0));
    this.historyCtx.fillRect(0, 0, this.options.bins, NARROWBAND_HISTORY);
  }

  /** Add the newest line at the top, sliding older ones down one row. */
  addLine(line: NarrowbandLine): void {
    this.lines.unshift(line);
    if (this.lines.length > NARROWBAND_HISTORY) this.lines.pop();
    const { bins } = this.options;
    const ctx = this.historyCtx;
    ctx.drawImage(this.history, 0, 0, bins, NARROWBAND_HISTORY - 1, 0, 1, bins, NARROWBAND_HISTORY - 1);
    this.paintRow(line, 0);
  }

  /** Paint every line on the display again, after a setting changed. */
  private recolour(): void {
    this.lines.forEach((line, y) => this.paintRow(line, y));
    this.draw();
  }

  /** Colour one line into row `y` of the off-screen image. */
  private paintRow(line: NarrowbandLine, y: number): void {
    const levels = this.showEvened ? line.lofarEvened : line[this.options.kind];
    for (let i = 0; i < this.options.bins; i++) {
      const [r, g, b] = shade(brightness(levels[i], this.currentScale));
      this.row.data[i * 4] = r;
      this.row.data[i * 4 + 1] = g;
      this.row.data[i * 4 + 2] = b;
      this.row.data[i * 4 + 3] = 255;
    }
    this.historyCtx.putImageData(this.row, 0, y);
  }

  /** Draw the display: the kept lines, then the frequency scale and cursor on top. */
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
    ctx.fillStyle = rgba(sonar.bg);
    ctx.fillRect(0, 0, width, AXIS_HEIGHT);
    ctx.font = "11px 'IBM Plex Sans', system-ui, sans-serif";
    ctx.textAlign = "center";
    for (let hz = 0; hz <= maxHz; hz += tickHz) {
      const x = (hz / maxHz) * width;
      ctx.fillStyle = rgba(sonar.muted);
      ctx.fillText(String(hz), Math.min(width - 12, Math.max(10, x)), 13);
      ctx.fillStyle = rgba(sonar.ink, 0.25);
      ctx.fillRect(x, AXIS_HEIGHT - 4, 1, 4);
    }
    ctx.textAlign = "start";

    // Nothing to show until the player picks a bearing: say how.
    if (this.game.narrowbandBearing === null) {
      ctx.fillStyle = rgba(sonar.muted);
      ctx.fillText("Click the passive waterfall to train on a bearing", 12, AXIS_HEIGHT + 24);
    }

    // The frequency cursor, a dashed line.
    if (this.cursorHz !== null) {
      const x = (this.cursorHz / maxHz) * width;
      ctx.strokeStyle = rgba(sonar.lime, 0.85);
      ctx.setLineDash([4, 4]);
      ctx.beginPath();
      ctx.moveTo(x, AXIS_HEIGHT);
      ctx.lineTo(x, height);
      ctx.stroke();
      ctx.setLineDash([]);
    }
  }
}
