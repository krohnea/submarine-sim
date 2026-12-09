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
 */

import type { WaterSpec } from "./scenario.ts";
import { clamp, degToRad, knotsToMps, lerp } from "./units.ts";

/** Which of the three bands a depth falls in. */
export type WaterLayerName = "mixed layer" | "thermocline" | "deep water";

/** Atmospheric pressure at the sea surface, in kilopascals. */
const SURFACE_PRESSURE_KPA = 101.325;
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

export class WaterColumn {
  readonly spec: WaterSpec;
  /** Deepest depth covered by the lookup tables (deeper uses the last value). */
  readonly tableDepth: number;
  /** Lookup tables indexed by whole metres of depth. */
  private readonly speedTable: Float32Array;
  private readonly pressureTable: Float32Array;
  /**
   * "Sonic layer depth": the depth near the top where sound speed peaks.
   * Sound above it tends to stay above it; below it bends downward. Real sonar
   * operators watch this number closely.
   */
  readonly sonicLayerDepth: number;
  /** Current as an east/north velocity in metres per second. */
  readonly currentVelocity: { east: number; north: number };

  constructor(spec: WaterSpec, maxDepth: number) {
    this.spec = spec;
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

    const speed = knotsToMps(spec.currentKnots);
    const toward = degToRad(spec.currentTowardDeg);
    this.currentVelocity = { east: Math.sin(toward) * speed, north: Math.cos(toward) * speed };
  }

  /** Water temperature (deg C) at a depth. */
  temperatureAt(depth: number): number {
    const w = this.spec;
    if (depth <= w.mixedLayerDepth) return w.surfaceTemperature;
    if (depth <= w.thermoclineBottomDepth) {
      // Smooth S-shaped drop through the thermocline, steepest in the middle.
      const t = (depth - w.mixedLayerDepth) / (w.thermoclineBottomDepth - w.mixedLayerDepth);
      return lerp(w.surfaceTemperature, w.thermoclineBottomTemperature, t * t * (3 - 2 * t));
    }
    // Below the thermocline: slow approach to the deep temperature.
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

  private lookup(table: Float32Array, depth: number): number {
    const d = clamp(depth, 0, this.tableDepth);
    const i = Math.min(Math.floor(d), this.tableDepth - 1);
    return lerp(table[i], table[i + 1], d - i);
  }
}
