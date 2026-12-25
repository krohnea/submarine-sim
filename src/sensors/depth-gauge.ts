/**
 * depth-gauge.ts — the sub's depth gauge: depth worked out from sea pressure,
 * as on a real submarine.
 *
 * Plain-language summary:
 *   A submerged sub can't see the surface, so it measures depth by feeling
 *   the weight of the water above it: a pressure sensor in the hull. The
 *   gauge turns pressure into metres with the standard oceanographers'
 *   formula (UNESCO 1983, Fofonoff and Millard), which assumes a "standard
 *   ocean" of 0 °C, salinity 35 water. Our simulated sea is warmer and its
 *   salinity changes with depth, so its real density differs a little, and
 *   the gauge is off by a small amount (well under 1 %), just like real
 *   gauges. The true depth only exists inside the hidden world.
 *
 *   What the gauge measures: the depth of the sensor, which we put at the
 *   middle of the hull ("hull-centre depth"). The keel (bottom of the hull)
 *   is half the hull's height deeper: KEEL depth = hull-centre depth +
 *   keelOffsetMetres (6 m on our sub). Water depth under you = keel depth +
 *   the fathometer's "under keel" reading.
 *
 *   Formula and check value: NOAA NODC, "Depth calculation for the CTD data
 *   files" (https://www.nodc.noaa.gov/archive/arc0022/0001155/1.1/data/0-data/docs/common/depthCTD-calculated.htm):
 *   10,000 dbar at latitude 30° gives 9,712.653 m.
 */

import type { Vessel, World } from "../world/index.ts";

/** Latitude the gauge is set for (gravity varies a little with latitude). Our sea area has none, so mid-latitudes. */
export const GAUGE_LATITUDE_DEG = 45;
/** Air pressure at the surface, kPa: the gauge reads water pressure only (gauge pressure). */
const AIR_PRESSURE_KPA = 101.325;

/**
 * Depth (m) from gauge pressure in decibars (1 dbar = 10 kPa, about 1 m of
 * water), UNESCO 1983 / Fofonoff and Millard.
 */
export function depthFromPressure(decibars: number, latitudeDeg: number = GAUGE_LATITUDE_DEG): number {
  // The published formula, term by term. The strange numbers are its fitted constants.
  const p = decibars;
  const x = Math.sin(latitudeDeg / 57.29578) ** 2;
  const gravity = 9.780318 * (1 + (5.2788e-3 + 2.36e-5 * x) * x) + 1.092e-6 * p;
  return ((((-1.82e-15 * p + 2.279e-10) * p - 2.2512e-5) * p + 9.72659) * p) / gravity;
}

/** The depth gauge on your console. */
export class DepthGauge {
  /** The hidden world, for the water's true pressure. */
  private readonly world: World;
  /** Your own sub. */
  private readonly own: Vessel;

  /** Fit a gauge to a sub. */
  constructor(world: World, own: Vessel) {
    this.world = world;
    this.own = own;
  }

  /** Sea pressure at the sensor right now, decibars (air pressure removed). */
  pressureDecibars(): number {
    return (this.world.water.pressureAt(this.own.depth) - AIR_PRESSURE_KPA) / 10;
  }

  /** What the gauge reads: hull-centre depth, metres. */
  hullCentreDepth(): number {
    return this.readingAt(this.own.depth);
  }

  /** What the gauge would read with the hull centre at a TRUE depth, metres. */
  readingAt(trueDepth: number): number {
    return depthFromPressure((this.world.water.pressureAt(trueDepth) - AIR_PRESSURE_KPA) / 10);
  }

  /** Keel depth (bottom of the hull), metres, from the gauge reading. */
  keelDepth(): number {
    return this.hullCentreDepth() + this.own.performance.keelOffsetMetres;
  }

  /**
   * The TRUE depth at which the gauge would read `gaugeDepth`. Used so a depth
   * order ("make your depth 250 m") is held on the gauge, as a real crew does.
   */
  trueDepthForReading(gaugeDepth: number): number {
    // The gauge error grows smoothly with depth, so a few correction steps converge.
    let depth = gaugeDepth;
    for (let i = 0; i < 4; i++) {
      // If the gauge would read 1 m too little here, try 1 m deeper, and so on.
      depth += gaugeDepth - this.readingAt(depth);
    }
    return depth;
  }
}
