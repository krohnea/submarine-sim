/**
 * water.ts — the water itself: temperature, saltiness, pressure and the speed
 * of sound at every depth, plus the area's steady current.
 *
 * Plain-language summary:
 *   Sound travels at about 1,500 m/s in seawater, but the exact speed depends
 *   on temperature, salinity (saltiness) and pressure. Where the speed changes
 *   with depth, sound bends, which is why a sub can hide under a layer. This
 *   file models the water as horizontal layers, as the design doc describes:
 *
 *     1. Mixed layer   - near the surface, stirred by waves, same temperature
 *     2. Thermocline   - temperature drops quickly with depth (the "layer")
 *     3. Deep water    - cold, slowly getting colder
 *
 *   Sound speed comes from the Mackenzie (1981) equation, a standard formula
 *   oceanographers use. Values are precomputed every metre so lookups are fast.
 *
 *   The layers are not the same everywhere or all the time (WaterField below):
 *     - the mixed layer can be deeper on one side of the map than the other
 *     - wind keeps stirring, so the mixed layer slowly deepens over hours
 *     - in the afternoon the sun warms the top few metres. Warm water is
 *       faster, so sound near the surface now bends DOWN instead of being
 *       trapped: the surface duct weakens. Sonar crews have known this
 *       "afternoon effect" since the 1930s (Urick, Principles of Underwater
 *       Sound, ch. 5; NOAA Ocean Explorer, "mixed layer").
 *   WaterField hands out one WaterColumn per place and time, cached.
 */

import type { WaterSpec } from "./scenario.ts";
import { clamp, degToRad, knotsToMps, lerp } from "./units.ts";

/** Which of the three bands a depth falls in. */
export type WaterLayerName = "mixed layer" | "thermocline" | "deep water";

/** Atmospheric pressure at the sea surface, in kilopascals. */
const SURFACE_PRESSURE_KPA = 101.325;
/** Pull of gravity, metres per second squared. Used to turn the weight of the water above into pressure. */
const GRAVITY = 9.81;

/**
 * Speed of sound in seawater (m/s), Mackenzie 1981.
 * Valid for 2-30 deg C, 25-40 ppt salinity, 0-8,000 m depth.
 * @param t temperature in deg C, s salinity in parts per thousand, d depth in metres
 */
export function mackenzieSoundSpeed(t: number, s: number, d: number): number {
  return (
    1448.96 +
    4.591 * t -
    5.304e-2 * t * t +
    2.374e-4 * t * t * t +
    1.34 * (s - 35) +
    1.63e-2 * d +
    1.675e-7 * d * d -
    1.025e-2 * t * (s - 35) -
    7.139e-13 * t * d * d * d
  );
}

/**
 * Seawater density (kg/m^3) from a simple linear "equation of state".
 * Colder and saltier water is denser. Good to about 0.1% near typical values,
 * which is plenty for working out pressure.
 */
export function seawaterDensity(t: number, s: number): number {
  return 1027 * (1 - 1.7e-4 * (t - 10) + 7.6e-4 * (s - 35));
}

/**
 * The water at one place and time, from the surface to the bottom. Think of it as one straight-down core
 * through the sea: it answers "how warm, how salty, how much pressure, how fast does sound travel, at this
 * depth?"
 */
export class WaterColumn {
  /** The numbers this column was made from (layer depths, temperatures, salinities), from the map's recipe. */
  readonly spec: WaterSpec;
  /** Deepest depth covered by the lookup tables (deeper uses the last value). */
  readonly tableDepth: number;
  /** Lookup tables indexed by whole metres of depth. */
  readonly speedTable: Float32Array;
  /** Pressure at each whole metre of depth, kPa. */
  private readonly pressureTable: Float32Array;
  /**
   * "Sonic layer depth": the depth near the top where sound speed peaks.
   * Sound above it tends to stay above it; below it bends downward. Real sonar
   * operators watch this number closely.
   */
  readonly sonicLayerDepth: number;
  /** Current as an east/north velocity in metres per second. */
  readonly currentVelocity: { east: number; north: number };

  /** Afternoon warming of the top layer: extra deg C at the surface, fading to 0 at `depth`. */
  readonly warming: { celsius: number; depth: number };

  /**
   * Work out the whole column once, one metre at a time, so that later questions are a quick look-up.
   * `maxDepth` is the deepest seafloor on the map; the tables go 50 m past it so a point near the bottom
   * never runs off the end.
   */
  constructor(
    spec: WaterSpec,
    maxDepth: number,
    warming: { celsius: number; depth: number } = { celsius: 0, depth: 1 },
  ) {
    this.spec = spec;
    this.warming = warming;
    this.tableDepth = Math.ceil(maxDepth) + 50;
    this.speedTable = new Float32Array(this.tableDepth + 1);
    this.pressureTable = new Float32Array(this.tableDepth + 1);

    // Build tables, adding up the weight of the water above for pressure.
    let pressure = SURFACE_PRESSURE_KPA;
    let bestSpeed = -Infinity;
    let sonicLayer = 0;
    for (let d = 0; d <= this.tableDepth; d++) {
      const t = this.temperatureAt(d);
      const s = this.salinityAt(d);
      if (d > 0) pressure += (seawaterDensity(t, s) * GRAVITY) / 1000; // one metre of water, in kPa
      this.pressureTable[d] = pressure;
      const c = mackenzieSoundSpeed(t, s, d);
      this.speedTable[d] = c;
      // The sonic layer is the first speed peak; only search the upper water.
      if (d <= spec.thermoclineBottomDepth && c > bestSpeed) {
        bestSpeed = c;
        sonicLayer = d;
      }
    }
    this.sonicLayerDepth = sonicLayer;

    // The current's speed and direction, split into an eastward part and a northward part.
    const speed = knotsToMps(spec.currentKnots);
    const toward = degToRad(spec.currentTowardDeg);
    this.currentVelocity = { east: Math.sin(toward) * speed, north: Math.cos(toward) * speed };
  }

  /** Water temperature (deg C) at a depth. */
  temperatureAt(depth: number): number {
    // The sun's extra warmth is greatest at the surface and fades in a straight line to nothing.
    const warm = depth < this.warming.depth ? this.warming.celsius * (1 - depth / this.warming.depth) : 0;
    return this.baseTemperatureAt(depth) + warm;
  }

  /** Temperature without the afternoon warming. */
  private baseTemperatureAt(depth: number): number {
    const w = this.spec;
    if (depth <= w.mixedLayerDepth) return w.surfaceTemperature;
    if (depth <= w.thermoclineBottomDepth) {
      // Smooth S-shaped drop through the thermocline, steepest in the middle.
      const t = (depth - w.mixedLayerDepth) / (w.thermoclineBottomDepth - w.mixedLayerDepth);
      return lerp(w.surfaceTemperature, w.thermoclineBottomTemperature, t * t * (3 - 2 * t));
    }
    // Below the thermocline: slow approach to the deep temperature.
    // Every 600 m further down, the remaining difference shrinks to about a third (37%).
    const below = depth - w.thermoclineBottomDepth;
    return w.deepTemperature + (w.thermoclineBottomTemperature - w.deepTemperature) * Math.exp(-below / 600);
  }

  /** Salinity (parts per thousand) at a depth. Same three-band shape as temperature. */
  salinityAt(depth: number): number {
    const w = this.spec;
    if (depth <= w.mixedLayerDepth) return w.surfaceSalinity;
    if (depth <= w.thermoclineBottomDepth) {
      const t = (depth - w.mixedLayerDepth) / (w.thermoclineBottomDepth - w.mixedLayerDepth);
      return lerp(w.surfaceSalinity, w.thermoclineBottomSalinity, t);
    }
    const below = depth - w.thermoclineBottomDepth;
    return w.deepSalinity + (w.thermoclineBottomSalinity - w.deepSalinity) * Math.exp(-below / 600);
  }

  /** Speed of sound (m/s) at a depth, from the lookup table. */
  soundSpeedAt(depth: number): number {
    return this.lookup(this.speedTable, depth);
  }

  /** Total water pressure (kPa, including the air above) at a depth. 100 kPa is about 1 bar. */
  pressureAt(depth: number): number {
    return this.lookup(this.pressureTable, depth);
  }

  /** Which band a depth falls in. */
  layerAt(depth: number): WaterLayerName {
    if (depth <= this.spec.mixedLayerDepth) return "mixed layer";
    if (depth <= this.spec.thermoclineBottomDepth) return "thermocline";
    return "deep water";
  }

  /**
   * True if the straight path between two depths crosses the thermocline,
   * i.e. one end is above the sonic layer and the other is below the
   * thermocline. That is the classic "other side of the layer" situation.
   */
  isAcrossLayer(depthA: number, depthB: number): boolean {
    const top = Math.min(depthA, depthB);
    const bottom = Math.max(depthA, depthB);
    return top <= this.sonicLayerDepth && bottom >= this.spec.thermoclineBottomDepth;
  }

  /**
   * Read a table at any depth, blending between the two whole metres either side. Depths outside the table
   * use its first or last value.
   */
  private lookup(table: Float32Array, depth: number): number {
    const d = clamp(depth, 0, this.tableDepth);
    const i = Math.min(Math.floor(d), this.tableDepth - 1);
    return lerp(table[i], table[i + 1], d - i);
  }
}

/**
 * The water across the whole map and over time: hands out the right
 * WaterColumn for a place and moment. Columns are cached by their (rounded)
 * mixed-layer depth and warming, so asking again is cheap.
 */
export class WaterField {
  /** The map's average water, before it varies with place and time. */
  readonly base: WaterSpec;
  /** Width of the square map, metres. */
  private readonly sizeMetres: number;
  /** Deepest seafloor on the map, metres. */
  private readonly maxDepth: number;
  /** Columns already worked out, so each is only built once. */
  private readonly cache = new Map<string, WaterColumn>();

  /** Remember the average water and the map's size. Columns are built later, when somebody asks for one. */
  constructor(base: WaterSpec, sizeMetres: number, maxDepth: number) {
    this.base = base;
    this.sizeMetres = sizeMetres;
    this.maxDepth = maxDepth;
  }

  /** Mixed-layer depth (m) at a place and time, before rounding. */
  mixedLayerDepthAt(x: number, y: number, timeSeconds: number): number {
    const v = this.base.variation;
    if (!v) return this.base.mixedLayerDepth;
    // Position across the map from -0.5 (west or south edge) to 0.5 (east or north edge), so the middle keeps
    // the average.
    const fx = clamp(x / this.sizeMetres, 0, 1) - 0.5;
    const fy = clamp(y / this.sizeMetres, 0, 1) - 0.5;
    const depth =
      this.base.mixedLayerDepth +
      v.mixedLayerChangeWestToEastM * fx +
      v.mixedLayerChangeSouthToNorthM * fy +
      (v.mixedLayerDeepeningMPerHour * timeSeconds) / 3600;
    // The stirred layer can't reach the bottom of the thermocline.
    return clamp(depth, 5, this.base.thermoclineBottomDepth - 30);
  }

  /** Local time of day (hours, 0-24) at a mission time. */
  hourOfDay(timeSeconds: number): number {
    const start = this.base.variation?.startHourLocal ?? 12;
    return (((start + timeSeconds / 3600) % 24) + 24) % 24;
  }

  /**
   * Afternoon surface warming (deg C) at a mission time: none at night,
   * rising after 08:00, peaking about 13:00, gone by 18:00.
   */
  warmingAt(timeSeconds: number): number {
    const v = this.base.variation;
    if (!v || v.afternoonWarmingC <= 0) return 0;
    const h = this.hourOfDay(timeSeconds);
    return h > 8 && h < 18 ? v.afternoonWarmingC * Math.sin((Math.PI * (h - 8)) / 10) : 0;
  }

  /** The water column at a map point and mission time. */
  columnAt(x: number, y: number, timeSeconds: number): WaterColumn {
    // Rounding to a whole metre and a tenth of a degree means thousands of nearby places share one column.
    const mixed = Math.round(this.mixedLayerDepthAt(x, y, timeSeconds));
    const warmth = Math.round(this.warmingAt(timeSeconds) * 10) / 10;
    const key = `${mixed}|${warmth}`;
    let column = this.cache.get(key);
    if (!column) {
      if (this.cache.size > 200) this.cache.clear();
      column = new WaterColumn({ ...this.base, mixedLayerDepth: mixed }, this.maxDepth, {
        celsius: warmth,
        depth: this.base.variation?.afternoonWarmingDepthM ?? 1,
      });
      this.cache.set(key, column);
    }
    return column;
  }
}
