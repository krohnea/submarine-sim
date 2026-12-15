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
 *   Clicking the chart moves the report pin.
 *
 *   The page has two charts on the same data: a small one always in view,
 *   and a detailed one on the Chart tab (finer grid, labelled bearing
 *   lines, sharper depth shading). They share the pin and the cursor line
 *   (ChartMarks), so a pin dropped on either shows on both.
 */

import { degToRad } from "../world/index.ts";
import { renderBathymetry } from "../ui/bathymetry.ts";
import { trackCanvasSize, type SizedCanvas } from "../ui/canvas.ts";
import { COLORS } from "../ui/palette.ts";
import type { Game } from "./game.ts";

const LINE_LENGTH_METRES = 40_000;

/** What the player has put on the chart, shared by every chart view. */
export interface ChartMarks {
  /** Where the player has placed the report pin, in map metres. */
  pin: { x: number; y: number } | null;
  /** Bearing cursor from the waterfall, drawn as a preview line. */
  cursorBearing: number | null;
}

export class ChartView {
  private game: Game;
  readonly marks: ChartMarks;
  /** Called after the player clicks to move the pin. */
  onPin: () => void = () => {};
  private readonly detailed: boolean;
  private readonly surface: SizedCanvas;
  private readonly chart = document.createElement("canvas");

  /**
   * @param options.detailed the big Chart-tab version: 1 km grid, labelled bearing lines.
   * @param options.marks share pin and cursor with another chart view.
   */
  constructor(canvas: HTMLCanvasElement, game: Game, options: { detailed?: boolean; marks?: ChartMarks } = {}) {
    this.game = game;
    this.detailed = options.detailed ?? false;
    this.marks = options.marks ?? { pin: null, cursorBearing: null };
    this.renderChart();
    this.surface = trackCanvasSize(canvas, () => this.draw());
    canvas.addEventListener("pointerdown", (e) => {
      const size = this.game.world.terrain.sizeMetres;
      this.marks.pin = { x: (e.offsetX / this.surface.width) * size, y: (1 - e.offsetY / this.surface.height) * size };
      this.onPin();
      this.draw();
    });
  }

  get pin(): ChartMarks["pin"] {
    return this.marks.pin;
  }
  set pin(pin: ChartMarks["pin"]) {
    this.marks.pin = pin;
  }
  get cursorBearing(): number | null {
    return this.marks.cursorBearing;
  }
  set cursorBearing(bearing: number | null) {
    this.marks.cursorBearing = bearing;
  }

  /** Switch to a new game (possibly a different map) and redraw the chart. */
  setGame(game: Game): void {
    this.game = game;
    this.marks.pin = null;
    this.marks.cursorBearing = null;
    this.renderChart();
    this.draw();
  }

  private renderChart(): void {
    renderBathymetry(this.chart, this.game.world.chartTerrain, {
      resolution: this.detailed ? 960 : 480,
      brightness: 0.78,
    });
  }

  private toScreen(x: number, y: number): [number, number] {
    const size = this.game.world.terrain.sizeMetres;
    return [(x / size) * this.surface.width, (1 - y / size) * this.surface.height];
  }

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

  draw(): void {
    const { ctx, width, height } = this.surface;
    const { navigation, mission, own } = this.game;
    ctx.clearRect(0, 0, width, height);
    ctx.drawImage(this.chart, 0, 0, width, height);

    // Grid lines (every 4 km; every 1 km on the detailed chart), labelled in km.
    const size = this.game.world.terrain.sizeMetres;
    ctx.strokeStyle = COLORS.gridLine;
    ctx.fillStyle = "rgba(230, 238, 240, 0.5)";
    ctx.font = "10px 'IBM Plex Sans', system-ui, sans-serif";
    const gridKm = this.detailed ? 1 : 4;
    for (let km = gridKm; km < size / 1000; km += gridKm) {
      if (this.detailed && km % 2 !== 0) {
        // Unlabelled 1 km lines, fainter.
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

    // Search area.
    const area = this.game.definition.searchArea;
    if (area) {
      const [ax0, ay0] = this.toScreen(area.x0, area.y1);
      const [ax1, ay1] = this.toScreen(area.x1, area.y0);
      ctx.strokeStyle = "rgba(255, 179, 138, 0.8)";
      ctx.setLineDash([6, 4]);
      ctx.strokeRect(ax0, ay0, ax1 - ax0, ay1 - ay0);
      ctx.setLineDash([]);
      ctx.fillStyle = "rgba(255, 179, 138, 0.9)";
      ctx.fillText("search area", ax0 + 4, ay0 + 12);
    }

    // Bearing lines, oldest faintest.
    ctx.lineWidth = 1.5;
    mission.marks.forEach((m, i) => {
      const age = mission.marks.length - 1 - i;
      ctx.strokeStyle = `rgba(200, 230, 111, ${Math.max(0.35, 0.95 - age * 0.15)})`;
      this.line(m.fromX, m.fromY, m.bearingDeg);
      const [mx, my] = this.toScreen(m.fromX, m.fromY);
      ctx.fillStyle = COLORS.layerLine;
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

    // Cursor preview line.
    if (this.cursorBearing !== null) {
      ctx.strokeStyle = "rgba(200, 230, 111, 0.4)";
      ctx.setLineDash([3, 5]);
      this.line(navigation.x, navigation.y, this.cursorBearing + 0.5);
      ctx.setLineDash([]);
    }

    // Estimated track and position.
    ctx.strokeStyle = "rgba(244, 247, 242, 0.55)";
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
    ctx.save();
    ctx.translate(ox, oy);
    ctx.rotate(degToRad(own.headingDeg));
    ctx.fillStyle = COLORS.player;
    ctx.strokeStyle = "rgba(4, 14, 20, 0.9)";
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
    ctx.strokeStyle = "rgba(230, 238, 240, 0.6)";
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
      ctx.strokeStyle = COLORS.enemy;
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
}
