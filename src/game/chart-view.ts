/**
 * chart-view.ts — the player's navigation chart.
 *
 * Plain-language summary:
 *   Like a real navigator's chart: it shows the CHARTED seafloor (depth
 *   colours and contour lines), which may be missing features that exist in
 *   the real world, and it never shows where anyone really is. On it:
 *     - your estimated position (dead reckoning) and estimated track, which
 *       slowly drift from the truth because of the unseen current
 *     - the bearing lines you've marked from the sonar, drawn from where you
 *       thought you were at the time
 *     - the cursor bearing as a faint dashed line from your current estimate
 *     - your report pin, and earlier reports that didn't find anything
 *     - the mission's search area, if it has one (dashed box)
 *     - your contacts (S-1, S-2...): the latest bearing line from the
 *       contact log, and, once you have a solution, where that solution
 *       puts the contact now, with a short line for its course and speed
 *       (dotted while the solution is weak, solid once it is good)
 *     - your hand-plotted marks and search areas (plot-marks.ts)
 *     - where you launched each water probe (P1, P2...)
 *     - the towed array, when it is out: a thin line astern for the cable,
 *       thicker for the hydrophones. Bearings heard with it start from its
 *       middle, not from the sub
 *   Clicking the chart does what the chosen chart tool says: move the
 *   report pin (the default), plot a mark, add a search-area corner, move
 *   or erase a mark.
 *
 *   The page has two charts on the same data: a small one always in view,
 *   and a detailed one on the Chart tab (finer grid, labelled bearing
 *   lines, sharper depth shading). They share the pin, the cursor line and
 *   the hand-plotted marks (ChartMarks), so anything put on either shows on
 *   both.
 */

import { degToRad } from "../world/index.ts";
import { renderBathymetry } from "../ui/bathymetry.ts";
import { trackCanvasSize, type SizedCanvas } from "../ui/canvas.ts";
import { onThemeChange, rgba, ui } from "../ui/theme.ts";
import { fitScore, legCount, ownAt, solutionPosition, type Contact } from "./contacts.ts";
import type { Game } from "./game.ts";
import { applyTool, drawPlotMarks, drawProbeMarks, emptyPlotState, type PlotState } from "./plot-marks.ts";

/**
 * How long bearing lines are drawn, metres. A bearing says "somewhere along here" but not how far, so the
 * line runs
 * right off the chart.
 */
const LINE_LENGTH_METRES = 40_000;

/** What the player has put on the chart, shared by every chart view. */
export interface ChartMarks {
  /** Where the player has placed the report pin, in map metres. */
  pin: { x: number; y: number } | null;
  /** Bearing cursor from the waterfall, drawn as a preview line. */
  cursorBearing: number | null;
  /** Hand-plotted marks, search areas and the chosen chart tool. */
  plot: PlotState;
  /** The contact picked in the contact log (drawn brighter), by label. */
  selectedContact: string | null;
}

/** A solution counts as good (drawn solid) when it fits within this many degrees, over two or more legs. */
export const GOOD_FIT_DEG = 1.5;

/** Is this contact's solution good enough to draw solid? */
export function solutionIsGood(c: Contact): boolean {
  return c.solution !== null && fitScore(c, c.solution) <= GOOD_FIT_DEG && legCount(c) >= 2;
}

/** One chart on the page. The game makes two of these, small and detailed. */
export class ChartView {
  /** The mission it is showing. */
  private game: Game;
  /** The pin, cursor line and plotted marks. Both charts hold the very same set. */
  readonly marks: ChartMarks;
  /** Called after the player clicks to move the pin. */
  onPin: () => void = () => {};
  /** Called after a click changed the hand-plotted marks. */
  onPlot: () => void = () => {};
  /** True for the large chart on the Chart tab. */
  private readonly detailed: boolean;
  /** The canvas it draws on, with its present size and drawing tools. */
  private readonly surface: SizedCanvas;
  /** The seafloor picture, painted once out of sight and copied to the screen each time. */
  private readonly chart = document.createElement("canvas");

  /**
   * @param options.detailed the big Chart-tab version: 1 km grid, labelled bearing lines.
   * @param options.marks share pin and cursor with another chart view.
   */
  constructor(canvas: HTMLCanvasElement, game: Game, options: { detailed?: boolean; marks?: ChartMarks } = {}) {
    this.game = game;
    this.detailed = options.detailed ?? false;
    this.marks = options.marks ?? { pin: null, cursorBearing: null, plot: emptyPlotState(), selectedContact: null };
    this.renderChart();
    // Light/dark switch: repaint the seafloor picture in the new colours.
    onThemeChange(() => {
      this.renderChart();
      this.draw();
    });
    this.surface = trackCanvasSize(canvas, () => this.draw());
    canvas.addEventListener("pointerdown", (e) => this.pressAt(e.offsetX, e.offsetY));
  }

  /**
   * A click at a point on the chart (canvas pixels): uses the chosen chart
   * tool there, or moves the report pin. The mouse and the keyboard pointer
   * (keyboard.ts) both come here.
   */
  pressAt(sx: number, sy: number): void {
    const size = this.game.world.terrain.sizeMetres;
    // Turn the click from pixels into map metres.
    const x = (sx / this.surface.width) * size;
    const y = (1 - sy / this.surface.height) * size;
    // Marks within 12 screen pixels of the click can be picked up or erased.
    const pickMetres = (12 / this.surface.width) * size;
    if (applyTool(this.marks.plot, x, y, this.game.world.timeSeconds, pickMetres)) {
      this.onPlot();
    } else {
      this.marks.pin = { x, y };
      this.onPin();
    }
    this.draw();
  }

  /** Where the report pin is, or null. */
  get pin(): ChartMarks["pin"] {
    return this.marks.pin;
  }
  /** Move the pin, or take it away with null. The other chart shows it too. */
  set pin(pin: ChartMarks["pin"]) {
    this.marks.pin = pin;
  }
  /** The bearing under the waterfall's cursor, or null. */
  get cursorBearing(): number | null {
    return this.marks.cursorBearing;
  }
  /** Move the faint preview line. The other chart shows it too. */
  set cursorBearing(bearing: number | null) {
    this.marks.cursorBearing = bearing;
  }

  /** Switch to a new game (possibly a different map) and redraw the chart. */
  setGame(game: Game): void {
    this.game = game;
    this.marks.pin = null;
    this.marks.cursorBearing = null;
    // A new mission starts with a clean plot (keep the chosen tool).
    const tool = this.marks.plot.tool;
    this.marks.plot = { ...emptyPlotState(), tool };
    this.marks.selectedContact = null;
    this.renderChart();
    this.draw();
  }

  /**
   * Paint the seafloor picture from the CHARTED depths. Slow, so it is only done for a new map or new
   * colours.
   */
  private renderChart(): void {
    renderBathymetry(this.chart, this.game.world.chartTerrain, {
      resolution: this.detailed ? 960 : 480,
      brightness: ui.chartBrightness,
      depthStops: ui.depthStops,
      land: ui.land,
      coast: ui.coast,
    });
  }

  /**
   * Turn a map position (metres) into a place on the canvas (pixels). North is up, but pixels count downward,
   * hence "1 -".
   */
  private toScreen(x: number, y: number): [number, number] {
    const size = this.game.world.terrain.sizeMetres;
    return [(x / size) * this.surface.width, (1 - y / size) * this.surface.height];
  }

  /** Draw a long straight line from a map position along a compass bearing. */
  private line(fromX: number, fromY: number, bearingDeg: number): void {
    const { ctx } = this.surface;
    const b = degToRad(bearingDeg);
    const [ax, ay] = this.toScreen(fromX, fromY);
    const [bx, by] = this.toScreen(fromX + Math.sin(b) * LINE_LENGTH_METRES, fromY + Math.cos(b) * LINE_LENGTH_METRES);
    ctx.beginPath();
    ctx.moveTo(ax, ay);
    ctx.lineTo(bx, by);
    ctx.stroke();
  }

  /** Redraw the whole chart, from the bottom layer to the top: later things are drawn over earlier ones. */
  draw(): void {
    const { ctx, width, height } = this.surface;
    const { navigation, mission, own } = this.game;
    ctx.clearRect(0, 0, width, height);
    ctx.drawImage(this.chart, 0, 0, width, height);

    // Grid lines (every 4 km; every 1 km on the detailed chart), labelled in km. A Large (48 km) map gets them twice
    // as far apart, so the numbers and lines are no more crowded than on a 24 km one.
    const size = this.game.world.terrain.sizeMetres;
    const spread = size > 30_000 ? 2 : 1;
    ctx.strokeStyle = ui.gridLine;
    ctx.fillStyle = ui.gridLabel;
    ctx.font = "10px 'IBM Plex Sans', system-ui, sans-serif";
    const gridKm = (this.detailed ? 1 : 4) * spread;
    for (let km = gridKm; km < size / 1000; km += gridKm) {
      if (this.detailed && (km / gridKm) % 2 !== 0) {
        // Every other line on the detailed chart is fainter and has no number.
        const [gx, gy] = this.toScreen(km * 1000, km * 1000);
        ctx.save();
        ctx.globalAlpha = 0.45;
        ctx.beginPath();
        ctx.moveTo(gx, 0);
        ctx.lineTo(gx, height);
        ctx.moveTo(0, gy);
        ctx.lineTo(width, gy);
        ctx.stroke();
        ctx.restore();
        continue;
      }
      const [gx, gy] = this.toScreen(km * 1000, km * 1000);
      ctx.beginPath();
      ctx.moveTo(gx, 0);
      ctx.lineTo(gx, height);
      ctx.moveTo(0, gy);
      ctx.lineTo(width, gy);
      ctx.stroke();
      ctx.fillText(`${km}`, gx + 2, height - 3);
      ctx.fillText(`${km}`, 2, gy - 2);
    }

    // Random maps, detailed chart: a dot at every depth the surveyors measured. Between the dots the chart is a guess.
    if (this.detailed) {
      const { soundings } = this.game.world.chartTerrain;
      // A shallow Large map has about ten thousand soundings. Packed that tightly (under 50 square pixels each) full-size
      // dots would hide the seafloor's colours, so they are drawn smaller and fainter.
      const crowded = width * height < 50 * soundings.length;
      const dot = crowded ? 1 : 2;
      ctx.save();
      ctx.fillStyle = ui.gridLabel;
      if (crowded) ctx.globalAlpha = 0.7;
      for (const s of soundings) {
        const [sx, sy] = this.toScreen(s.x, s.y);
        ctx.fillRect(sx - 1, sy - 1, dot, dot);
      }
      ctx.restore();
    }

    // Search area.
    const area = this.game.definition.searchArea;
    if (area) {
      const [ax0, ay0] = this.toScreen(area.x0, area.y1);
      const [ax1, ay1] = this.toScreen(area.x1, area.y0);
      ctx.strokeStyle = rgba(ui.peach, 0.8);
      ctx.setLineDash([6, 4]);
      ctx.strokeRect(ax0, ay0, ax1 - ax0, ay1 - ay0);
      ctx.setLineDash([]);
      ctx.fillStyle = rgba(ui.peach, 0.9);
      ctx.fillText("search area", ax0 + 4, ay0 + 12);
    }

    // Bearing lines, oldest faintest.
    ctx.lineWidth = 1.5;
    mission.marks.forEach((m, i) => {
      const age = mission.marks.length - 1 - i;
      ctx.strokeStyle = rgba(ui.lime, Math.max(0.35, 0.95 - age * 0.15));
      this.line(m.fromX, m.fromY, m.bearingDeg);
      const [mx, my] = this.toScreen(m.fromX, m.fromY);
      ctx.fillStyle = rgba(ui.lime);
      ctx.beginPath();
      ctx.arc(mx, my, 2.5, 0, Math.PI * 2);
      ctx.fill();
      if (this.detailed) {
        // Label each line with its bearing and the mission time it was taken.
        const t = Math.floor(m.timeSeconds);
        const time = `${Math.floor(t / 3600)}:${String(Math.floor((t % 3600) / 60)).padStart(2, "0")}`;
        ctx.font = "11px 'IBM Plex Sans', system-ui, sans-serif";
        ctx.fillText(`${String(Math.round(m.bearingDeg) % 360).padStart(3, "0")}° at ${time}`, mx + 6, my - 6);
      }
    });

    // Hand-plotted marks and search areas.
    drawPlotMarks(ctx, this.marks.plot, (x, y) => this.toScreen(x, y), this.detailed);

    drawProbeMarks(ctx, this.game.probes.readings, (x, y) => this.toScreen(x, y));

    // Contacts from the contact log.
    for (const c of this.game.contacts.contacts) this.drawContact(c);

    // Cursor preview line.
    if (this.cursorBearing !== null) {
      ctx.strokeStyle = rgba(ui.lime, 0.4);
      ctx.setLineDash([3, 5]);
      const from = this.game.arrayPosition();
      this.line(from.x, from.y, this.cursorBearing + 0.5);
      ctx.setLineDash([]);
    }

    // Estimated track and position.
    ctx.strokeStyle = rgba(ui.own, 0.55);
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    navigation.track.forEach((p, i) => {
      const [tx, ty] = this.toScreen(p.x, p.y);
      if (i === 0) ctx.moveTo(tx, ty);
      else ctx.lineTo(tx, ty);
    });
    const [ox, oy] = this.toScreen(navigation.x, navigation.y);
    ctx.lineTo(ox, oy);
    ctx.stroke();
    this.drawTowedArray();
    ctx.save();
    ctx.translate(ox, oy);
    ctx.rotate(degToRad(own.headingDeg));
    ctx.fillStyle = rgba(ui.own);
    ctx.strokeStyle = rgba(ui.halo, 0.9);
    ctx.beginPath();
    ctx.moveTo(0, -10);
    ctx.lineTo(5.5, 6);
    ctx.lineTo(0, 3);
    ctx.lineTo(-5.5, 6);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();

    // Earlier reports that found nothing.
    ctx.strokeStyle = rgba(ui.ink, 0.6);
    for (const r of mission.reports.filter((r) => !r.found)) {
      const [rx, ry] = this.toScreen(r.x, r.y);
      ctx.beginPath();
      ctx.moveTo(rx - 4, ry - 4);
      ctx.lineTo(rx + 4, ry + 4);
      ctx.moveTo(rx + 4, ry - 4);
      ctx.lineTo(rx - 4, ry + 4);
      ctx.stroke();
    }

    // Report pin.
    if (this.pin) {
      const [px, py] = this.toScreen(this.pin.x, this.pin.y);
      ctx.strokeStyle = rgba(ui.coral);
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(px, py, 7, 0, Math.PI * 2);
      ctx.moveTo(px - 11, py);
      ctx.lineTo(px + 11, py);
      ctx.moveTo(px, py - 11);
      ctx.lineTo(px, py + 11);
      ctx.stroke();
      ctx.lineWidth = 1;
    }
  }

  /** The towed array where you think it is: thin cable, thick hydrophone section. */
  private drawTowedArray(): void {
    const { towed, navigation } = this.game;
    if (!towed.inWater) return;
    const { ctx } = this.surface;
    ctx.save();
    ctx.strokeStyle = rgba(ui.peach);
    const points = towed.line();
    // Two passes along the same line: thin for all of it, then thick for the part that listens.
    for (const hydrophones of [false, true]) {
      ctx.lineWidth = hydrophones ? 3.5 : 1.2;
      ctx.beginPath();
      let started = false;
      for (const p of points) {
        if (hydrophones && !p.hydrophones) continue;
        const [sx, sy] = this.toScreen(navigation.x + p.x, navigation.y + p.y);
        if (started) ctx.lineTo(sx, sy);
        else ctx.moveTo(sx, sy);
        started = true;
      }
      ctx.stroke();
    }
    ctx.restore();
  }

  /**
   * One contact: its latest bearing line (from where you thought you were
   * when you heard it), its label, and its solution if it has one.
   */
  private drawContact(c: Contact): void {
    const last = c.bearings.at(-1);
    if (!last) return;
    const { ctx } = this.surface;
    const selected = this.marks.selectedContact === c.label;
    const colour = rgba(ui.teal, selected ? 1 : 0.6);
    ctx.save();
    ctx.strokeStyle = colour;
    ctx.fillStyle = colour;
    ctx.lineWidth = selected ? 2 : 1.2;
    ctx.setLineDash(c.tracking ? [] : [2, 4]);
    this.line(last.ownX, last.ownY, last.bearingDeg);
    ctx.setLineDash([]);
    ctx.font = `${selected ? "bold " : ""}11px 'IBM Plex Sans', system-ui, sans-serif`;
    // Label the line 2 km out (or at its solution position, below).
    const b = degToRad(last.bearingDeg);
    let [lx, ly] = this.toScreen(last.ownX + Math.sin(b) * 2_000, last.ownY + Math.cos(b) * 2_000);
    if (c.solution) {
      const now = this.game.world.timeSeconds;
      // Where the solution says the contact should be by now.
      const p = solutionPosition(c.solution, ownAt(c, c.solution.timeSeconds), now);
      const [sx, sy] = this.toScreen(p.x, p.y);
      const good = solutionIsGood(c);
      ctx.setLineDash(good ? [] : [2, 3]);
      ctx.beginPath();
      ctx.arc(sx, sy, 6, 0, Math.PI * 2);
      ctx.stroke();
      // Course and speed: where it will be in 6 minutes.
      const ahead = solutionPosition(c.solution, ownAt(c, c.solution.timeSeconds), now + 360);
      const [ax, ay] = this.toScreen(ahead.x, ahead.y);
      ctx.beginPath();
      ctx.moveTo(sx, sy);
      ctx.lineTo(ax, ay);
      ctx.stroke();
      ctx.setLineDash([]);
      [lx, ly] = [sx, sy];
    }
    // Keep the label on the chart.
    const { width, height } = this.surface;
    lx = Math.min(width - 30, Math.max(4, lx + 8));
    ly = Math.min(height - 4, Math.max(12, ly - 6));
    ctx.fillText(c.label, lx, ly);
    ctx.restore();
  }
}
