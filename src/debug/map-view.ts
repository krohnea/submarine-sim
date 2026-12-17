/**
 * map-view.ts — the top-down "god's eye" chart of the hidden world.
 *
 * Plain-language summary:
 *   Draws the true seafloor as a coloured depth chart with contour lines
 *   every 100 m (thicker every 500 m), then on top of it: both subs with
 *   their real headings, the trails they have left, the enemy's planned
 *   circle, any sunken ship, a dashed ring round each rock missing from the
 *   player's chart, and a straight line between the two subs that turns
 *   coral and dashed when the seafloor blocks it. Hovering shows the true
 *   depth, what the player's chart says plus the tide, and the bottom type
 *   under the mouse; clicking steers your sub toward that spot.
 *
 *   The seafloor picture is drawn once into a hidden image and reused every
 *   frame, because the seafloor never changes. Only the moving parts are
 *   redrawn each frame.
 */

import { BOTTOM_TYPES, CircleController, bearingTo, type Position, type Vessel, type World } from "../world/index.ts";
import { trackCanvasSize, type SizedCanvas } from "../ui/canvas.ts";
import { renderBathymetry } from "../ui/bathymetry.ts";
import { COLORS, sideColor } from "../ui/palette.ts";

/** Pixel resolution of the cached seafloor image (independent of screen size). */
const CHART_RESOLUTION = 600;

export class MapView {
  /** The world being shown. main.ts swaps in a fresh one on restart. */
  world: World;
  private readonly surface: SizedCanvas;
  private readonly chart = document.createElement("canvas");
  private hover: { x: number; y: number } | null = null;
  showBottomType = false;
  /** Called with a map point when the user clicks the map. */
  onPick: (point: { x: number; y: number }) => void = () => {};
  /** Called with a description of the point under the mouse (or "" when off the map). */
  onHover: (text: string) => void = () => {};
  /**
   * Text next to the mouse pointer, given the bearing from your sub to it.
   * The debug map steers there; the audio test bench uses it to say what a
   * click will place.
   */
  cursorLabel: (bearingDeg: number) => string = (b) => `click: steer ${b.toFixed(0).padStart(3, "0")}°`;

  constructor(canvas: HTMLCanvasElement, world: World) {
    this.world = world;
    this.renderChart();
    this.surface = trackCanvasSize(canvas, () => this.draw());
    canvas.addEventListener("mousemove", (e) => {
      this.hover = this.screenToWorld(e.offsetX, e.offsetY);
      this.onHover(this.describePoint(this.hover));
    });
    canvas.addEventListener("mouseleave", () => {
      this.hover = null;
      this.onHover("");
    });
    canvas.addEventListener("click", (e) => this.onPick(this.screenToWorld(e.offsetX, e.offsetY)));
  }

  /** Show a different world (for example a new mission's map) and redraw its seafloor. */
  setWorld(world: World): void {
    this.world = world;
    this.renderChart();
    this.draw();
  }

  /** Redraw the cached seafloor image (call after toggling bottom-type colours). */
  renderChart(): void {
    renderBathymetry(this.chart, this.world.terrain, {
      resolution: CHART_RESOLUTION,
      showBottomType: this.showBottomType,
    });
  }

  /** Draw one frame: seafloor image plus everything that moves. */
  draw(): void {
    const { ctx, width, height } = this.surface;
    const size = this.world.terrain.sizeMetres;
    ctx.clearRect(0, 0, width, height);
    ctx.imageSmoothingEnabled = true;
    ctx.drawImage(this.chart, 0, 0, width, height);
    this.drawGrid(size);
    this.drawEnemyPlan();
    this.drawUnchartedRocks();
    this.drawWrecks();
    for (const vessel of this.world.vessels) this.drawTrail(vessel);
    this.drawSoundLine();
    for (const vessel of this.world.vessels) this.drawVessel(vessel);
    this.drawScaleAndNorth();
    if (this.hover) this.drawCursor(this.hover);
  }

  // ---- coordinate conversion ------------------------------------------------

  private toScreen(p: { x: number; y: number }): [number, number] {
    const size = this.world.terrain.sizeMetres;
    return [(p.x / size) * this.surface.width, (1 - p.y / size) * this.surface.height];
  }

  private screenToWorld(sx: number, sy: number): { x: number; y: number } {
    const size = this.world.terrain.sizeMetres;
    return { x: (sx / this.surface.width) * size, y: (1 - sy / this.surface.height) * size };
  }

  private describePoint(p: { x: number; y: number }): string {
    const t = this.world.terrain;
    if (!t.contains(p.x, p.y)) return "";
    const type = BOTTOM_TYPES[t.bottomTypeAt(p.x, p.y)].name;
    // True depth includes the tide; the chart is at chart datum (no tide), as on real charts.
    const chart = this.world.chartTerrain.depthAt(p.x, p.y);
    return (
      `${(p.x / 1000).toFixed(1)} km E, ${(p.y / 1000).toFixed(1)} km N · seafloor ${t.depthAt(p.x, p.y).toFixed(0)} m` +
      ` (chart says ${chart.toFixed(0)} m + tide ${t.tideMetres.toFixed(1)} m) · ${type}`
    );
  }

  // ---- overlay layers -------------------------------------------------------

  private drawGrid(size: number): void {
    const { ctx, width } = this.surface;
    ctx.strokeStyle = COLORS.gridLine;
    ctx.lineWidth = 1;
    ctx.fillStyle = "rgba(230, 238, 240, 0.55)";
    ctx.font = "11px system-ui, sans-serif";
    const stepKm = width < 420 ? 4 : 2;
    for (let km = stepKm; km < size / 1000; km += stepKm) {
      const [x] = this.toScreen({ x: km * 1000, y: 0 });
      const [, y] = this.toScreen({ x: 0, y: km * 1000 });
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, this.surface.height);
      ctx.moveTo(0, y);
      ctx.lineTo(width, y);
      ctx.stroke();
      ctx.fillText(`${km}`, x + 3, this.surface.height - 4);
      ctx.fillText(`${km}`, 3, y - 3);
    }
  }

  /**
   * Rocky outcrops that are missing from the player's chart (Mission 1's
   * decoy rocks): a dashed ring around each, so you can find them and
   * compare true depth with chart depth by hovering.
   */
  private drawUnchartedRocks(): void {
    const { ctx } = this.surface;
    const scale = this.surface.width / this.world.terrain.sizeMetres;
    ctx.setLineDash([2, 3]);
    ctx.strokeStyle = "rgba(255, 209, 102, 0.8)";
    ctx.fillStyle = "rgba(255, 209, 102, 0.8)";
    ctx.font = "11px system-ui, sans-serif";
    ctx.lineWidth = 1;
    for (const rock of this.world.scenario.outcrops ?? []) {
      if (rock.charted) continue;
      const [x, y] = this.toScreen(rock);
      ctx.beginPath();
      ctx.arc(x, y, Math.max(rock.radius * scale, 5), 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillText("uncharted rock", x + 8, y - 6);
    }
    ctx.setLineDash([]);
  }

  /** Sunken ships, drawn to scale (enlarged if too small to see) with a label. */
  private drawWrecks(): void {
    const { ctx } = this.surface;
    for (const wreck of this.world.wrecks) {
      const [cx, cy] = this.toScreen(wreck);
      const corners = wreck.corners().map((c) => this.toScreen(c));
      ctx.fillStyle = "#ffd166";
      ctx.strokeStyle = "rgba(4, 14, 20, 0.9)";
      ctx.beginPath();
      corners.forEach(([x, y], i) => {
        // Enlarge 3x around the centre so a 110 m hull is visible on a 24 km map.
        const ex = cx + (x - cx) * 3;
        const ey = cy + (y - cy) * 3;
        if (i === 0) ctx.moveTo(ex, ey);
        else ctx.lineTo(ex, ey);
      });
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.font = "600 12px system-ui, sans-serif";
      ctx.fillStyle = "#ffd166";
      ctx.fillText(`${wreck.spec.name} · ${wreck.bottomDepth.toFixed(0)} m`, cx + 10, cy + 16);
    }
  }

  private drawEnemyPlan(): void {
    const { ctx } = this.surface;
    for (const vessel of this.world.vessels) {
      const controller = this.world.controllers.get(vessel.id);
      if (!(controller instanceof CircleController)) continue;
      const [cx, cy] = this.toScreen({ x: controller.centerX, y: controller.centerY });
      const r = (controller.radius / this.world.terrain.sizeMetres) * this.surface.width;
      ctx.setLineDash([3, 4]);
      ctx.strokeStyle = "rgba(255, 122, 89, 0.55)";
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
    }
  }

  private drawTrail(vessel: Vessel): void {
    const track = this.world.history.get(vessel.id);
    if (!track || track.length < 2) return;
    const { ctx } = this.surface;
    ctx.strokeStyle = sideColor(vessel.side) + "b3" /* 70% opaque */;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    track.forEach((p, i) => {
      const [x, y] = this.toScreen(p);
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    });
    const [x, y] = this.toScreen(vessel);
    ctx.lineTo(x, y);
    ctx.stroke();
  }

  private drawSoundLine(): void {
    const player = this.world.vessels.find((v) => v.side === "player");
    const enemy = this.world.vessels.find((v) => v.side === "enemy");
    if (!player || !enemy) return;
    const path = this.world.soundPath(player, enemy);
    const { ctx } = this.surface;
    const [ax, ay] = this.toScreen(player);
    const [bx, by] = this.toScreen(enemy);
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = path.terrain.blocked ? COLORS.soundBlocked : COLORS.soundClear;
    ctx.setLineDash(path.terrain.blocked ? [6, 5] : []);
    ctx.beginPath();
    ctx.moveTo(ax, ay);
    ctx.lineTo(bx, by);
    ctx.stroke();
    ctx.setLineDash([]);
    if (path.terrain.firstHit) {
      const [hx, hy] = this.toScreen(path.terrain.firstHit);
      ctx.fillStyle = COLORS.soundBlocked;
      ctx.beginPath();
      ctx.arc(hx, hy, 4, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  private drawVessel(vessel: Vessel): void {
    const { ctx } = this.surface;
    const [x, y] = this.toScreen(vessel);
    const color = sideColor(vessel.side);
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate((vessel.headingDeg * Math.PI) / 180);
    ctx.fillStyle = color;
    ctx.strokeStyle = "rgba(4, 14, 20, 0.9)";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(0, -11);
    ctx.lineTo(6, 7);
    ctx.lineTo(0, 3);
    ctx.lineTo(-6, 7);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();

    const label = `${vessel.name} · ${vessel.depth.toFixed(0)} m${vessel.grounded ? " · AGROUND" : ""}`;
    ctx.font = "600 12px system-ui, sans-serif";
    const w = ctx.measureText(label).width;
    // Keep the label on screen: put it on the left if it would run off the right edge.
    const lx = x + 12 + w > this.surface.width ? x - 12 - w : x + 12;
    ctx.fillStyle = "rgba(4, 14, 20, 0.72)";
    ctx.fillRect(lx - 4, y - 21, w + 8, 18);
    ctx.fillStyle = color;
    ctx.fillText(label, lx, y - 8);
  }

  private drawScaleAndNorth(): void {
    const { ctx, width } = this.surface;
    const pxPerKm = (1000 / this.world.terrain.sizeMetres) * width;
    const x = width - 18 - pxPerKm * 2;
    const y = 22;
    ctx.strokeStyle = COLORS.ink;
    ctx.fillStyle = COLORS.ink;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + pxPerKm * 2, y);
    ctx.stroke();
    ctx.font = "11px system-ui, sans-serif";
    ctx.fillText("2 km", x, y + 14);
    // North arrow
    ctx.beginPath();
    ctx.moveTo(18, 14);
    ctx.lineTo(24, 30);
    ctx.lineTo(18, 26);
    ctx.lineTo(12, 30);
    ctx.closePath();
    ctx.fill();
    ctx.fillText("N", 14, 44);
  }

  private drawCursor(p: { x: number; y: number }): void {
    const player = this.world.vessels.find((v) => v.side === "player");
    if (!player) return;
    const { ctx } = this.surface;
    const [x, y] = this.toScreen(p);
    ctx.strokeStyle = "rgba(244, 247, 242, 0.6)";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(x, y, 6, 0, Math.PI * 2);
    ctx.stroke();
    const target: Position = { x: p.x, y: p.y, depth: player.depth };
    ctx.font = "11px system-ui, sans-serif";
    ctx.fillStyle = "rgba(244, 247, 242, 0.8)";
    const label = this.cursorLabel(bearingTo(player, target));
    if (label) ctx.fillText(label, x + 10, y + 16);
  }
}
