/**
 * map-view.ts — the top-down "god's eye" chart of the hidden world.
 *
 * Plain-language summary:
 *   Draws the true seafloor as a coloured depth chart with contour lines
 *   every 100 m (thicker every 500 m), then on top of it: both subs with
 *   their real headings, the trails they have left, the enemy's planned
 *   circle, and a straight line between the two subs that turns coral and
 *   dashed when the seafloor blocks it. Hovering shows the depth and bottom
 *   type under the mouse; clicking steers your sub toward that spot.
 *
 *   The seafloor picture is drawn once into a hidden image and reused every
 *   frame, because the seafloor never changes. Only the moving parts are
 *   redrawn each frame.
 */

import { BOTTOM_TYPES, CircleController, bearingTo, type Position, type Vessel, type World } from "../world/index.ts";
import { trackCanvasSize, type SizedCanvas } from "./canvas.ts";
import { BOTTOM_COLORS, COLORS, depthColor } from "./palette.ts";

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

  /** Redraw the cached seafloor image (call after toggling bottom-type colours). */
  renderChart(): void {
    const terrain = this.world.terrain;
    const n = CHART_RESOLUTION;
    this.chart.width = n;
    this.chart.height = n;
    const ctx = this.chart.getContext("2d")!;
    const image = ctx.createImageData(n, n);
    const metresPerPixel = terrain.sizeMetres / n;
    const depths = new Float32Array(n * n);
    for (let py = 0; py < n; py++) {
      for (let px = 0; px < n; px++) {
        // Image row 0 is the top (north) of the map.
        depths[py * n + px] = terrain.depthAt((px + 0.5) * metresPerPixel, (n - py - 0.5) * metresPerPixel);
      }
    }
    for (let py = 0; py < n; py++) {
      for (let px = 0; px < n; px++) {
        const i = py * n + px;
        const depth = depths[i];
        let [r, g, b] = depthColor(depth, terrain.maxDepth);
        if (this.showBottomType) {
          const type = terrain.bottomTypeAt((px + 0.5) * metresPerPixel, (n - py - 0.5) * metresPerPixel);
          const [br, bg, bb] = BOTTOM_COLORS[type];
          const shade = 1 - (depth / terrain.maxDepth) * 0.55;
          [r, g, b] = [br * shade, bg * shade, bb * shade];
        }
        // Hill shading: light from the north-west makes slopes readable.
        // A slope that rises toward the south-east faces the light (brighter).
        const east = depths[py * n + Math.min(n - 1, px + 1)];
        const south = depths[Math.min(n - 1, py + 1) * n + px];
        const light = Math.max(-0.35, Math.min(0.35, (depth - east + (depth - south)) * 0.012));
        const factor = 1 + light;
        // Contour line where this pixel and its neighbour fall in different 100 m bands.
        const band = Math.floor(depth / 100);
        const isContour = band !== Math.floor(east / 100) || band !== Math.floor(south / 100);
        const isMajor =
          isContour &&
          (Math.floor(depth / 500) !== Math.floor(east / 500) || Math.floor(depth / 500) !== Math.floor(south / 500));
        const contourDim = isMajor ? 0.45 : isContour ? 0.72 : 1;
        image.data[i * 4] = r * factor * contourDim;
        image.data[i * 4 + 1] = g * factor * contourDim;
        image.data[i * 4 + 2] = b * factor * contourDim;
        image.data[i * 4 + 3] = 255;
      }
    }
    ctx.putImageData(image, 0, 0);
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
    return `${(p.x / 1000).toFixed(1)} km E, ${(p.y / 1000).toFixed(1)} km N · seafloor ${t.depthAt(p.x, p.y).toFixed(0)} m · ${type}`;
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
    ctx.strokeStyle = vessel.side === "enemy" ? "rgba(255, 122, 89, 0.7)" : "rgba(244, 247, 242, 0.7)";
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
    const color = vessel.side === "enemy" ? COLORS.enemy : COLORS.player;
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
    ctx.fillText(`click: steer ${bearingTo(player, target).toFixed(0).padStart(3, "0")}°`, x + 10, y + 16);
  }
}
