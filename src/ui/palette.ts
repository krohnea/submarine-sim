/**
 * palette.ts — colours shared by the debug map and the player's screens.
 *
 * Plain-language summary:
 *   One place for colours, so every map, chart and display
 *   always agree (the enemy is always the same coral, deep water always the
 *   same dark blue). Change a colour here and it changes everywhere.
 */

export const COLORS = {
  ink: "#e6eef0",
  inkMuted: "#8fa6ad",
  gridLine: "rgba(230, 238, 240, 0.10)",
  player: "#f4f7f2",
  enemy: "#ff7a59",
  /** Civilian ships (fishing boats, merchant ships). */
  neutral: "#9ecbff",
  soundClear: "#6fd3c1",
  soundBlocked: "#ff7a59",
  layerLine: "#c8e66f",
  surface: "#9fd6e8",
  contour: "rgba(4, 14, 20, 0.45)",
  contourMajor: "rgba(4, 14, 20, 0.8)",
} as const;

/** Bottom materials in the order of BOTTOM_TYPES ids: mud, sand, rock. */
export const BOTTOM_COLORS: [number, number, number][] = [
  [92, 104, 74], // mud: dull olive
  [196, 176, 128], // sand: pale tan
  [128, 116, 110], // rock: warm grey
];

/** Default colours for land and the line along its coast: a dim brown and a pale tan. */
export const LAND_COLORS = { land: [66, 56, 38], coast: [230, 214, 170] } as const;

/** Default seafloor colours by depth (fraction of the deepest point): shallow = pale teal, deep = dark blue. */
export const DEPTH_STOPS: readonly (readonly [number, readonly [number, number, number]])[] = [
  [0, [168, 222, 214]],
  [0.15, [86, 170, 176]],
  [0.4, [34, 104, 138]],
  [0.7, [18, 58, 98]],
  [1, [9, 26, 52]],
];

/**
 * Seafloor colour by depth, like a printed bathymetric chart. Uses
 * DEPTH_STOPS unless given other stops (the player's chart in light mode
 * passes the paper-chart stops from theme.ts). Returns [r, g, b].
 */
export function depthColor(
  depth: number,
  maxDepth: number,
  stops: readonly (readonly [number, readonly [number, number, number]])[] = DEPTH_STOPS,
): [number, number, number] {
  const t = Math.min(1, Math.max(0, depth / maxDepth));
  for (let i = 1; i < stops.length; i++) {
    const [t1, c1] = stops[i];
    const [t0, c0] = stops[i - 1];
    if (t <= t1) {
      const f = (t - t0) / (t1 - t0);
      return [c0[0] + (c1[0] - c0[0]) * f, c0[1] + (c1[1] - c0[1]) * f, c0[2] + (c1[2] - c0[2]) * f];
    }
  }
  const last = stops[stops.length - 1][1];
  return [last[0], last[1], last[2]];
}

/** Water colour by temperature for the cross-section: warm = lighter teal, cold = deep blue. */
export function temperatureColor(celsius: number): string {
  const t = Math.min(1, Math.max(0, (celsius - 2) / 16));
  const r = Math.round(10 + 40 * t);
  const g = Math.round(34 + 110 * t);
  const b = Math.round(70 + 90 * t);
  return `rgb(${r}, ${g}, ${b})`;
}

/** The colour for a vessel on the debug map and debrief, by whose it is. */
export function sideColor(side: "player" | "enemy" | "neutral"): string {
  return side === "enemy" ? COLORS.enemy : side === "neutral" ? COLORS.neutral : COLORS.player;
}
