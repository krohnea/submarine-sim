/**
 * scenario.ts — the recipe for one map: its size, seafloor features, water,
 * weather, and where each submarine starts.
 *
 * Plain-language summary:
 *   The world code is generic; this file holds the specific numbers for the
 *   first prototype ("find the circling sub"). A future mission is just
 *   another scenario object with different numbers. Every value here is in
 *   the units described in units.ts (metres, seconds, compass degrees).
 *
 * Distances are scaled down for pace, as the design doc describes: a real
 * hunt can span 100+ km, this map is 24 km across.
 */

import { ATTACK_SUB_PERFORMANCE, ENEMY_SUB_NOISE, PLAYER_SUB_NOISE } from "./hulls.ts";
import type { HullPerformance, NoiseProfile } from "./vessel.ts";

/** A long underwater mountain chain, described by a centre line. */
export interface RidgeSpec {
  /** Centre line runs from `start` to `end` (map x/y in metres). */
  start: { x: number; y: number };
  end: { x: number; y: number };
  /** Depth of the seafloor along the top (crest) of the ridge. */
  crestDepth: number;
  /** How wide the ridge is: roughly the distance from crest to its foot. */
  halfWidth: number;
  /** An optional low pass ("saddle") through the ridge. */
  gap?: { alongFraction: number; width: number; depth: number };
}

/** A single isolated underwater mountain. */
export interface SeamountSpec {
  x: number;
  y: number;
  summitDepth: number;
  radius: number;
}

/** A winding valley cut into the seafloor, running west to east. */
export interface CanyonSpec {
  /** North coordinate of the canyon at the west edge and east edge. */
  westY: number;
  eastY: number;
  /** How far the canyon snakes north and south of its straight line. */
  meander: number;
  /** Extra depth at the canyon's centre, and its half-width. */
  extraDepth: number;
  halfWidth: number;
}

/** Temperature and salinity at a few depths; the water model blends between them. */
export interface WaterSpec {
  /** Temperature (deg C) and salinity (parts per thousand) at the surface. */
  surfaceTemperature: number;
  surfaceSalinity: number;
  /** Bottom of the well-stirred top layer (the "mixed layer"). */
  mixedLayerDepth: number;
  /** Bottom of the thermocline, where temperature stops dropping sharply. */
  thermoclineBottomDepth: number;
  thermoclineBottomTemperature: number;
  thermoclineBottomSalinity: number;
  /** Very deep water temperature that the deep layer slowly approaches. */
  deepTemperature: number;
  deepSalinity: number;
  /** One steady current for the whole area: compass direction it flows TOWARD, and speed. */
  currentTowardDeg: number;
  currentKnots: number;
}

/** A submarine's starting state and standing orders. */
export interface VesselSpec {
  id: string;
  name: string;
  side: "player" | "enemy";
  x: number;
  y: number;
  depth: number;
  headingDeg: number;
  speedKnots: number;
  /** Which hull type and noise fingerprint (see hulls.ts). */
  performance: HullPerformance;
  noise: NoiseProfile;
  /** How this sub is driven. "hold" keeps the ordered course; "circle" drives a fixed circle. */
  controller:
    | { kind: "hold" }
    | { kind: "circle"; centerX: number; centerY: number; radius: number; clockwise: boolean };
}

export interface Scenario {
  name: string;
  /** Changing the seed reshuffles the small random bumps but keeps the big features. */
  seed: number;
  /** The map is a square this many metres on each side. */
  sizeMetres: number;
  /** Spacing of the stored seafloor depth grid. Smaller = more detail, more memory. */
  terrainCellMetres: number;
  /** General seafloor depth along the west edge and the east edge. */
  baseDepthWest: number;
  baseDepthEast: number;
  /** Size (metres) and height (metres up/down) of the random bumps. */
  roughnessFeatureSize: number;
  roughnessAmplitude: number;
  /** The seafloor is never shallower than this. */
  minimumDepth: number;
  ridges: RidgeSpec[];
  seamounts: SeamountSpec[];
  canyons: CanyonSpec[];
  water: WaterSpec;
  /** Sea state on the standard 0 (glassy calm) to 6 (very rough) scale. */
  seaState: number;
  vessels: VesselSpec[];
}

/** The first prototype map: an enemy sub circling below the layer, beyond a ridge. */
export const CIRCLING_SUB_SCENARIO: Scenario = {
  name: "Prototype: find the circling sub",
  seed: 20261209,
  sizeMetres: 24_000,
  terrainCellMetres: 100,
  baseDepthWest: 200,
  baseDepthEast: 700,
  roughnessFeatureSize: 3_000,
  roughnessAmplitude: 45,
  minimumDepth: 30,
  ridges: [
    {
      // Runs roughly north-south between the two subs, so it can block sound.
      start: { x: 9_000, y: 0 },
      end: { x: 13_000, y: 24_000 },
      crestDepth: 110,
      halfWidth: 900,
      // A saddle part-way along: sound can slip through when the angle is right.
      gap: { alongFraction: 0.48, width: 1_600, depth: 320 },
    },
  ],
  seamounts: [{ x: 14_500, y: 5_500, summitDepth: 60, radius: 1_600 }],
  canyons: [{ westY: 19_500, eastY: 21_000, meander: 900, extraDepth: 300, halfWidth: 450 }],
  water: {
    surfaceTemperature: 16,
    surfaceSalinity: 35.2,
    mixedLayerDepth: 60,
    thermoclineBottomDepth: 180,
    thermoclineBottomTemperature: 8,
    thermoclineBottomSalinity: 34.9,
    deepTemperature: 3.5,
    deepSalinity: 34.95,
    currentTowardDeg: 90,
    currentKnots: 0.3,
  },
  seaState: 3,
  vessels: [
    {
      id: "player",
      name: "Your sub",
      side: "player",
      // South end of the map, east of the ridge: the enemy is faintly
      // audible from here, but only after diving below the layer.
      x: 11_500,
      y: 2_500,
      depth: 50,
      headingDeg: 0,
      speedKnots: 4,
      performance: ATTACK_SUB_PERFORMANCE,
      noise: PLAYER_SUB_NOISE,
      controller: { kind: "hold" },
    },
    {
      id: "enemy",
      name: "Enemy sub",
      side: "enemy",
      // Starts on the circle, heading along it (clockwise circle -> heading 90 at the top).
      x: 16_000,
      y: 15_800,
      depth: 250,
      headingDeg: 90,
      speedKnots: 6,
      performance: ATTACK_SUB_PERFORMANCE,
      noise: ENEMY_SUB_NOISE,
      controller: { kind: "circle", centerX: 16_000, centerY: 15_000, radius: 800, clockwise: true },
    },
  ],
};
