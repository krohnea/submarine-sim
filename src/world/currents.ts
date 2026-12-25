/**
 * currents.ts — how the sea's current differs from place to place and from
 * depth to depth.
 *
 * Plain-language summary:
 *   A submerged sub is carried along by the water, and its navigator can't
 *   feel it. A map can have one steady current everywhere (the simple case),
 *   or give more detail (WaterSpec.currentDetail), adding up three parts:
 *
 *     1. The area's general current, which fades with depth.
 *     2. Eddies: slowly turning pools of water a few kilometres across. The
 *        water stands still in the middle, runs fastest at the eddy's radius
 *        and dies away outside it.
 *     3. Wind drift: wind drags the top of the sea along, 45° to the right of
 *        the wind (north of the equator). Each deeper slice is dragged by the
 *        one above, turns further right and moves more slowly: the "Ekman
 *        spiral". It is gone within about 60 m in a moderate breeze.
 *
 *   So going deep is one way to drift less, and the current you measured in
 *   one place does not hold in the next.
 *
 *   Sources: wind drift: Stewart, Introduction to Physical Oceanography, ch. 9
 *   (the later measured values of Ralph and Niiler 2000 given there). Eddies
 *   0.1-10 km across: McWilliams 2016. Our own choices: the eddy's
 *   cross-section (a common textbook "Gaussian" shape), and fading the
 *   general current and eddies by the same amount with depth.
 *   Simplified: eddies stay put for the length of a mission.
 */

import type { WaterSpec } from "./scenario.ts";
import { degToRad, knotsToMps } from "./units.ts";

/** A flow over the ground, metres per second. */
export interface CurrentVelocity {
  east: number;
  north: number;
}

/** A slowly turning pool of water. */
export interface EddySpec {
  x: number;
  y: number;
  /** Distance from the middle where the water moves fastest, metres. */
  radiusMetres: number;
  /** That fastest speed at the surface, knots. */
  peakKnots: number;
  clockwise: boolean;
}

/** Everything beyond one steady current. */
export interface CurrentDetailSpec {
  /** Depth at which the general current and the eddies have dropped to about a third (37%), metres. */
  fadeDepthMetres: number;
  eddies: EddySpec[];
  /** The way the wind blows TOWARD, and the latitude (10 to 80 degrees north), for the wind drift. */
  windTowardDeg: number;
  latitudeDeg: number;
}

/** Wind drift at a depth: Ekman's spiral with Ralph and Niiler's measured numbers. */
export function windDrift(windMps: number, windTowardDeg: number, latitudeDeg: number, depth: number): CurrentVelocity {
  if (windMps <= 0) return { east: 0, north: 0 };
  // The published formulas are for a wind speed and a latitude: the spiral is deeper and faster in strong wind, and
  // shallower nearer the pole.
  const root = Math.sqrt(Math.sin(degToRad(latitudeDeg)));
  const layerMetres = (7.12 / root) * windMps;
  const down = (Math.PI * depth) / layerMetres;
  const speed = (0.0068 / root) * windMps * Math.exp(-down);
  // 45 degrees (pi / 4) to the right of the wind at the surface, turning further with depth.
  const toward = degToRad(windTowardDeg) + Math.PI / 4 + down;
  return { east: Math.sin(toward) * speed, north: Math.cos(toward) * speed };
}

/** The current at a map point and depth. `steady` is the area's general current at the surface. */
export function currentAt(
  water: WaterSpec,
  steady: CurrentVelocity,
  windMps: number,
  p: { x: number; y: number; depth: number },
): CurrentVelocity {
  const detail = water.currentDetail;
  if (!detail) return steady;
  let { east, north } = steady;
  for (const e of detail.eddies) {
    const dx = p.x - e.x;
    const dy = p.y - e.y;
    // 0 in the middle, 1 at the radius, fading outside: (r/R) x exp((1 - (r/R)²) / 2).
    const r = Math.hypot(dx, dy) / e.radiusMetres;
    const perMetre = (knotsToMps(e.peakKnots) * Math.exp((1 - r * r) / 2)) / e.radiusMetres;
    const turn = e.clockwise ? 1 : -1;
    east += turn * perMetre * dy;
    north -= turn * perMetre * dx;
  }
  // Everything but the wind drift fades with depth, reaching 37% at the fade depth.
  const fade = Math.exp(-p.depth / detail.fadeDepthMetres);
  const wind = windDrift(windMps, detail.windTowardDeg, detail.latitudeDeg, p.depth);
  return { east: east * fade + wind.east, north: north * fade + wind.north };
}
