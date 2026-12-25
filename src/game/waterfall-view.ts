/**
 * waterfall-view.ts — the passive sonar "waterfall" display.
 *
 * Plain-language summary:
 *   Across: compass bearing (true, like the chart), all the way round. The
 *   player chooses which true bearing sits in the centre (default 000°, so
 *   north is in the middle and 180° is at both edges); everything else wraps round. An optional
 *   relative mode instead puts your bow in the centre (000 = dead ahead,
 *   090 = off your right side, 180 = astern at both edges): then your own
 *   turns slide contacts sideways, but the baffles stay put.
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
 *   Clicking (or tapping) puts the bearing cursor on a spot, for marking
 *   (a dashed lime line). Dragging sideways instead shades a LISTENING
 *   SECTOR (a see-through amber band, no edge lines, so it can't be taken
 *   for a bearing line): the narrowband displays and the sound then listen
 *   to that whole sector. The cursor and the sector are separate: clicking
 *   moves the cursor without touching the sector.
 */

import { BEARING_BINS, type SonarSweep } from "../sensors/sonar-array.ts";
import { ACOUSTICS } from "../sensors/acoustics.ts";
import { headingDifference, normalizeHeading } from "../world/index.ts";
import { trackCanvasSize, type SizedCanvas } from "../ui/canvas.ts";
import { sonar, onThemeChange, rgba } from "../ui/theme.ts";
import { SWEEP_HISTORY, type Game } from "./game.ts";

/** Height of the bearing scale along the top, pixels. */
const AXIS_HEIGHT = 22;
/** Height of the thin strip under it that shows where the sonar is deaf, pixels. */
const BAFFLE_STRIP = 8;
/** A press that moves less than this many pixels sideways is a click, not a drag. */
const DRAG_THRESHOLD_PX = 6;
/** Widest listening sector you can drag, degrees. */
export const MAX_SECTOR_DEG = 120;

/** A listening sector: everything from `fromDeg` clockwise to `fromDeg + widthDeg` (true bearings). */
export interface ListeningSector {
  fromDeg: number;
  widthDeg: number;
}

/** The true bearing in the middle of a sector. */
export const sectorCentre = (s: ListeningSector) => normalizeHeading(s.fromDeg + s.widthDeg / 2);

/**
 * Maps loudness above noise (dB) to a display colour through the palette's
 * waterfall colour map (Standard: dark → teal → white).
 */
function shade(levelDb: number): readonly [number, number, number] {
  // 0 dB (plain background) is the map's darkest colour; about +8 dB is its brightest.
  const t = Math.min(1, Math.max(0, (levelDb - 0.5) / 8));
  return sonar.waterfall(t ** 1.2);
}

/** The waterfall display: its picture, its bearing cursor and its listening sector. */
export class WaterfallView {
  /** The session it reads. Swapped when a new mission starts. */
  game: Game;
  /** Bearing under the cursor, or null before the first click. */
  cursorBearing: number | null = null;
  /** Called when the cursor moves, with its true bearing. */
  onCursor: (bearing: number) => void = () => {};
  /** The listening sector dragged across the display, or null for none. */
  sector: ListeningSector | null = null;
  /** Called while a sector is dragged out (and with null when it's cleared). */
  onSector: (sector: ListeningSector | null) => void = () => {};
  /** Show relative bearing (bow at centre) instead of true bearing. */
  private relative = false;
  /** True bearing shown in the centre in true mode (degrees, 0-359). */
  private trueCentre = 0;
  /** The canvas it draws on, with its present size and drawing tools. */
  private readonly surface: SizedCanvas;
  /** Off-screen image: one pixel per degree across, one row per sweep. */
  private readonly history = document.createElement("canvas");
  /** The drawing tools for that off-screen image. */
  private readonly historyCtx: CanvasRenderingContext2D;
  /** One row of coloured pixels, reused for every sweep. */
  private readonly row: ImageData;

  /** Attach the waterfall to its canvas and listen for clicks and drags on it. */
  constructor(canvas: HTMLCanvasElement, game: Game) {
    this.game = game;
    this.history.width = BEARING_BINS;
    this.history.height = SWEEP_HISTORY;
    this.historyCtx = this.history.getContext("2d")!;
    this.row = this.historyCtx.createImageData(BEARING_BINS, 1);
    this.clear();
    this.surface = trackCanvasSize(canvas, () => this.draw());
    // A new palette repaints the kept sweeps in its colours.
    onThemeChange(() => this.repaint());
    // Press and release in place = move the cursor; press and drag sideways = shade a sector.
    let pressColumn: number | null = null;
    let pressX = 0;
    let dragging = false;
    canvas.addEventListener("pointerdown", (e) => {
      pressColumn = this.columnAt(e.offsetX);
      pressX = e.offsetX;
      dragging = false;
      canvas.setPointerCapture?.(e.pointerId);
    });
    canvas.addEventListener("pointermove", (e) => {
      if (pressColumn === null) return;
      // A tiny wobble of the hand is still a click.
      if (!dragging && Math.abs(e.offsetX - pressX) < DRAG_THRESHOLD_PX) return;
      dragging = true;
      const here = this.columnAt(e.offsetX);
      // The sector runs from where the press began to here, whichever way the drag went, up to the widest allowed.
      const left = Math.min(pressColumn, here);
      const width = Math.min(MAX_SECTOR_DEG, Math.max(1, Math.abs(here - pressColumn) + 1));
      this.sector = {
        fromDeg: this.trueBearingOfColumn(here < pressColumn ? pressColumn - width + 1 : left),
        widthDeg: width,
      };
      this.onSector(this.sector);
      this.draw();
    });
    const release = (e: PointerEvent) => {
      if (pressColumn === null) return;
      if (!dragging) this.pressAt(e.offsetX);
      pressColumn = null;
      dragging = false;
    };
    canvas.addEventListener("pointerup", release);
    canvas.addEventListener("pointercancel", () => {
      pressColumn = null;
      dragging = false;
    });
  }
  /**
   * A click (no drag) at a point across the waterfall (canvas pixels) moves
   * the cursor there. Mouse and keyboard pointer (keyboard.ts) both use it.
   * The cursor is always kept as a TRUE bearing, whichever way it's shown.
   */
  pressAt(x: number): void {
    this.setCursor(this.trueBearingOfColumn(this.columnAt(x)));
  }

  /** Put the cursor on a true bearing (whole degrees) and tell the game. Used by the sonar cursor keys too. */
  setCursor(bearingDeg: number): void {
    this.cursorBearing = ((Math.round(bearingDeg) % 360) + 360) % 360;
    this.onCursor(this.cursorBearing);
    this.draw();
  }

  /** Display column (0-359) under a horizontal pixel position. */
  private columnAt(offsetX: number): number {
    return Math.min(359, Math.max(0, Math.floor((offsetX / this.surface.width) * 360)));
  }

  /** The TRUE bearing (start of its 1° bin) shown in a display column right now. */
  private trueBearingOfColumn(column: number): number {
    return this.relative
      ? normalizeHeading(Math.round(this.game.own.headingDeg) + column - 180)
      : normalizeHeading(this.trueCentre + column - 180);
  }

  /** Remove the listening sector. */
  clearSector(): void {
    this.sector = null;
    this.onSector(null);
    this.draw();
  }

  /** Wipe the display (used when a new game starts). */
  clear(): void {
    this.historyCtx.fillStyle = rgba(sonar.waterfall(0));
    this.historyCtx.fillRect(0, 0, BEARING_BINS, SWEEP_HISTORY);
  }

  /** Switch between true and relative bearing, redrawing the whole history. */
  setRelative(relative: boolean): void {
    this.relative = relative;
    this.repaint();
  }

  /** The true bearing shown in the centre (true mode). */
  get centreBearing(): number {
    return this.trueCentre;
  }

  /** Choose which true bearing sits in the centre (true mode), redrawing the whole history. */
  setCentre(bearingDeg: number): void {
    this.trueCentre = normalizeHeading(Math.round(bearingDeg));
    this.repaint();
  }

  /** Redraw everything from the kept sweeps (also after switching between the hull and towed arrays). */
  repaint(): void {
    this.clear();
    this.game.sweeps.forEach((sweep, rowIndex) => this.paintRow(sweep, rowIndex));
    this.draw();
  }

  /** Add the newest sweep at the top, sliding older ones down one row. */
  addSweep(sweep: SonarSweep): void {
    // Copy the picture onto itself one row lower, then paint the new line in the gap at the top.
    const ctx = this.historyCtx;
    ctx.drawImage(this.history, 0, 0, BEARING_BINS, SWEEP_HISTORY - 1, 0, 1, BEARING_BINS, SWEEP_HISTORY - 1);
    this.paintRow(sweep, 0);
  }

  /** Paint one sweep into history row `rowIndex` (0 = top). */
  private paintRow(sweep: SonarSweep, rowIndex: number): void {
    for (let column = 0; column < BEARING_BINS; column++) {
      // In relative mode each row uses the heading the sub had at that moment.
      const bin = this.relative
        ? Math.floor(normalizeHeading(sweep.ownHeadingDeg + column - 180 + 0.5)) % BEARING_BINS
        : (this.trueCentre + column - 180 + 360) % BEARING_BINS;
      const [r, g, b] = shade(sweep.levels[bin]);
      this.row.data[column * 4] = r;
      this.row.data[column * 4 + 1] = g;
      this.row.data[column * 4 + 2] = b;
      this.row.data[column * 4 + 3] = 255;
    }
    this.historyCtx.putImageData(this.row, 0, rowIndex);
  }

  /**
   * Draw the whole display: the picture, the deaf strip, the bearing scale, then the sector and cursor on
   * top.
   */
  draw(): void {
    const { ctx, width, height } = this.surface;
    const top = AXIS_HEIGHT + BAFFLE_STRIP;
    const plotH = height - top;
    ctx.clearRect(0, 0, width, height);
    ctx.imageSmoothingEnabled = false;
    // Show as many rows as fit at 2 screen pixels per row, newest at the top.
    const rows = Math.min(SWEEP_HISTORY, Math.max(1, Math.floor(plotH / 2)));
    ctx.drawImage(this.history, 0, 0, BEARING_BINS, rows, 0, top, width, plotH);

    const heading = this.game.own.headingDeg;
    /** Screen position of a TRUE bearing in the current display mode. */
    const x = (bearing: number) =>
      (normalizeHeading(bearing - (this.relative ? heading : this.trueCentre) + 180) / 360) * width;
    /** Screen position of a display column (0-360 across). */
    const col = (c: number) => (c / 360) * width;

    // Baffles strip: where you are deaf right now (behind you).
    ctx.fillStyle = rgba(sonar.strip);
    ctx.fillRect(0, AXIS_HEIGHT, width, BAFFLE_STRIP);
    ctx.fillStyle = rgba(sonar.coral, 0.55);
    const { towed } = this.game;
    const onTowed = this.game.listeningWith === "towed";
    // The towed array has no baffles, but all of it goes deaf while it is bent or drooping.
    if (onTowed && (towed.bent || !towed.listening)) ctx.fillRect(0, AXIS_HEIGHT, width, BAFFLE_STRIP);
    for (let c = 0; c < 360 && !onTowed; c++) {
      const trueBearing = (this.relative ? heading : this.trueCentre) + c - 180 + 0.5;
      if (Math.abs(headingDifference(heading, trueBearing)) > 180 - ACOUSTICS.baffleHalfWidthDeg) {
        ctx.fillRect(col(c), AXIS_HEIGHT, col(c + 1) - col(c) + 0.5, BAFFLE_STRIP);
      }
    }

    // Bearing scale.
    ctx.fillStyle = rgba(sonar.bg);
    ctx.fillRect(0, 0, width, AXIS_HEIGHT);
    ctx.font = "11px 'IBM Plex Sans', system-ui, sans-serif";
    ctx.textAlign = "center";
    const step = width < 480 ? 60 : 30;
    for (let b = 0; b < 360; b += step) {
      // Relative labels count clockwise from the bow, which sits at the centre.
      // True labels sit on round bearings, wherever the chosen centre puts them.
      const label = this.relative ? normalizeHeading(b - 180) : b;
      const c = this.relative ? b : normalizeHeading(b - this.trueCentre + 180);
      ctx.fillStyle = rgba(sonar.muted);
      ctx.fillText(String(label).padStart(3, "0"), Math.min(width - 12, Math.max(12, col(c))), 14);
      ctx.fillStyle = rgba(sonar.ink, 0.25);
      ctx.fillRect(col(c), AXIS_HEIGHT - 4, 1, 4);
    }
    // Own heading marker.
    ctx.fillStyle = rgba(sonar.player);
    const hx = x(heading);
    ctx.beginPath();
    ctx.moveTo(hx, AXIS_HEIGHT);
    ctx.lineTo(hx - 5, AXIS_HEIGHT - 7);
    ctx.lineTo(hx + 5, AXIS_HEIGHT - 7);
    ctx.closePath();
    ctx.fill();
    ctx.textAlign = "start";

    // Listening sector: a see-through amber band with no edge lines, so it never
    // looks like the cursor or a bearing line. (In relative mode it slides when
    // you turn, because it stays on the same true bearings.)
    if (this.sector) {
      const a = x(this.sector.fromDeg);
      const span = (this.sector.widthDeg / 360) * width;
      ctx.fillStyle = rgba(sonar.amber, 0.22);
      // A sector can straddle the display's edge: draw both pieces.
      ctx.fillRect(a, top, Math.min(span, width - a), plotH);
      if (a + span > width) ctx.fillRect(0, top, a + span - width, plotH);
      ctx.fillStyle = rgba(sonar.amber, 0.9);
      ctx.fillRect(a, AXIS_HEIGHT + BAFFLE_STRIP - 3, Math.min(span, width - a), 3);
      if (a + span > width) ctx.fillRect(0, AXIS_HEIGHT + BAFFLE_STRIP - 3, a + span - width, 3);
    }

    // Bearing cursor.
    if (this.cursorBearing !== null) {
      const cx = x(this.cursorBearing + 0.5);
      ctx.strokeStyle = rgba(sonar.lime, 0.85);
      ctx.setLineDash([4, 4]);
      ctx.beginPath();
      ctx.moveTo(cx, top);
      ctx.lineTo(cx, height);
      ctx.stroke();
      ctx.setLineDash([]);
      // The towed array can't tell left from right: a faint line shows the cursor's mirror image across it.
      if (onTowed) {
        const mx = x(towed.bearingsHeard(this.cursorBearing + 0.5)[1]);
        ctx.strokeStyle = rgba(sonar.lime, 0.45);
        ctx.setLineDash([1, 6]);
        ctx.beginPath();
        ctx.moveTo(mx, top);
        ctx.lineTo(mx, height);
        ctx.stroke();
        ctx.setLineDash([]);
      }
    }
    // The way the towed array points: a line, because everything to its left is mirrored to its right.
    if (onTowed) {
      const ax = x(towed.shape.headingDeg);
      ctx.fillStyle = rgba(sonar.peach);
      ctx.fillRect(ax - 1.5, AXIS_HEIGHT - 9, 3, 9);
    }
  }
}
