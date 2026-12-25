/**
 * bathymetry.ts — paints a seafloor depth chart into an image.
 *
 * Plain-language summary:
 *   Turns the seafloor depth grid into a picture like a printed nautical
 *   chart: colour by depth (pale = shallow, dark = deep), gentle hill shading
 *   so slopes are readable, and contour lines every 100 m (darker every
 *   500 m). Used by the developer debug map and by the player's chart.
 *   The picture is drawn once and reused, because the seafloor never moves
 *   (and redrawn when the player switches between dark and light mode).
 */

import type { Terrain } from "../world/index.ts";
import { BOTTOM_COLORS, depthColor } from "./palette.ts";

/** How the picture should be drawn. */
export interface BathymetryOptions {
  /** Width and height of the image in pixels. */
  resolution: number;
  /** Colour by bottom material (rock, sand, mud) instead of by depth. */
  showBottomType?: boolean;
  /** 1 = full colour; lower values dim the chart so overlays stand out. */
  brightness?: number;
  /** Depth colours to use (default: DEPTH_STOPS in palette.ts). Light mode passes paper-chart colours. */
  depthStops?: Parameters<typeof depthColor>[2];
}

/**
 * Paint a seafloor into a canvas, pixel by pixel. The steps: read the depth under every pixel, choose its
 * colour, then shade slopes and draw contour lines.
 */
export function renderBathymetry(canvas: HTMLCanvasElement, terrain: Terrain, options: BathymetryOptions): void {
  const n = options.resolution;
  const brightness = options.brightness ?? 1;
  canvas.width = n;
  canvas.height = n;
  const ctx = canvas.getContext("2d")!;
  const image = ctx.createImageData(n, n);
  const metresPerPixel = terrain.sizeMetres / n;
  // Image row 0 is the top (north) of the map.
  const worldX = (px: number) => (px + 0.5) * metresPerPixel;
  const worldY = (py: number) => (n - py - 0.5) * metresPerPixel;
  const depths = new Float32Array(n * n);
  for (let py = 0; py < n; py++) {
    for (let px = 0; px < n; px++) depths[py * n + px] = terrain.depthAt(worldX(px), worldY(py));
  }
  for (let py = 0; py < n; py++) {
    for (let px = 0; px < n; px++) {
      const i = py * n + px;
      const depth = depths[i];
      // Colour by depth, or by seafloor material with deeper parts darker.
      let [r, g, b] = depthColor(depth, terrain.maxDepth, options.depthStops);
      if (options.showBottomType) {
        const [br, bg, bb] = BOTTOM_COLORS[terrain.bottomTypeAt(worldX(px), worldY(py))];
        const shade = 1 - (depth / terrain.maxDepth) * 0.55;
        [r, g, b] = [br * shade, bg * shade, bb * shade];
      }
      // Hill shading: light from the north-west. A slope that rises toward the
      // south-east faces the light and is drawn brighter.
      const east = depths[py * n + Math.min(n - 1, px + 1)];
      const south = depths[Math.min(n - 1, py + 1) * n + px];
      const light = 1 + Math.max(-0.35, Math.min(0.35, (depth - east + (depth - south)) * 0.012));
      // Contour line where this pixel and its neighbour fall in different 100 m bands.
      const crosses = (step: number) =>
        Math.floor(depth / step) !== Math.floor(east / step) || Math.floor(depth / step) !== Math.floor(south / step);
      const contour = crosses(500) ? 0.45 : crosses(100) ? 0.72 : 1;
      const k = light * contour * brightness;
      image.data[i * 4] = r * k;
      image.data[i * 4 + 1] = g * k;
      image.data[i * 4 + 2] = b * k;
      image.data[i * 4 + 3] = 255;
    }
  }
  ctx.putImageData(image, 0, 0);
}
