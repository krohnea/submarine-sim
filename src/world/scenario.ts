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
 * The first two maps also carry civilian traffic: a bulk carrier on a shipping lane
 * across the south of the area and two fishing boats working their own
 * patches; Mission 1 adds a container ship on the lane and Mission 2 a
 * twin-screw ferry on a crossing to the west. Mission 3 (the layer training
 * mission) is a quieter patch of sea of its own. They are harmless, but they
 * fill the sonar picture, as real traffic does. Every vessel names its class
 * (vessel-classes.ts) and the world builds a slightly different ship from
 * the class's ranges, seeded by the scenario seed.
 *
 * Distances are scaled down for pace, as the design doc describes: a real
 * hunt can span 100+ km, this map is 24 km across.
 */

import {
  BULK_CARRIER_CLASS,
  CONTAINER_SHIP_CLASS,
  ENEMY_SUB_CLASS,
  FISHING_BOAT_CLASS,
  OWN_SUB_CLASS,
  ROPAX_FERRY_CLASS,
  type VesselClass,
} from "./vessel-classes.ts";
import type { CurrentDetailSpec } from "./currents.ts";
import type { ShowerSpec } from "./rain.ts";
import { FIN_WHALE, FISH_CHORUS, HUMPBACK, SNAPPING_SHRIMP, type SeaLifeSpec } from "./sea-life.ts";
import type { TideSpec } from "./tide.ts";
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

/**
 * How the general seafloor deepens in one direction, as a list of points: used
 * for a flat shelf that breaks into a steeper slope and levels out below it.
 */
export interface DepthProfileSpec {
  /** Compass direction in which the points are laid out. */
  towardDeg: number;
  /** Depth at distances along that direction, measured from the middle of the map (metres, in rising order). */
  points: { metres: number; depth: number }[];
}

/** A submarine canyon running from its head to its mouth in any direction. */
export interface ValleySpec {
  head: { x: number; y: number };
  mouth: { x: number; y: number };
  /** How far it snakes to either side of the straight line. */
  meander: number;
  /** Extra depth along its centre once it has cut in fully, and its half-width. */
  extraDepth: number;
  halfWidth: number;
}

/** How the area was surveyed for the player's chart (see survey.ts). */
export interface SurveySpec {
  /** Compass direction the survey ship ran its lines, and the gap between lines. */
  lineHeadingDeg: number;
  lineSpacingMetres: number;
  /** Gap between depth measurements along a line. */
  soundingSpacingMetres: number;
  /** Largest error in where a sounding was taken, metres. */
  positionErrorMetres: number;
  /** Largest error in the depth measured, as a share of the depth (0.023 = 2.3%). */
  depthErrorFraction: number;
  seed: number;
}

/**
 * A small rocky outcrop on the seafloor. If `charted` is false it exists in the
 * real world but is missing from the player's chart, as on real charts.
 */
export interface OutcropSpec {
  x: number;
  y: number;
  /** Rough radius of the outcrop's base, metres. */
  radius: number;
  /** How far it rises above the surrounding seafloor, metres. */
  height: number;
  charted: boolean;
}

/**
 * An island: land that stands above the sea, with a shallow shelf round its
 * coast and a steeper flank below that. islands.ts turns these numbers into a
 * shape.
 */
export interface IslandSpec {
  /** Middle of the island, metres east and north of the map's corner. */
  x: number;
  y: number;
  /** Average distance from the middle to the coast, metres. */
  coastRadius: number;
  /**
   * What makes the coast uneven: each wave pushes it in and out `count` times
   * on the way round, by `size` of the radius (0.1 = 10%). `phase` turns the
   * wave round the island, radians.
   */
  coastWaves: { count: number; size: number; phase: number }[];
  /** Height of the highest point above the sea, metres. */
  heightMetres: number;
  /** Width of the shallow shelf round the coast, and how deep its outer edge lies, metres. */
  shelfWidth: number;
  shelfEdgeDepth: number;
  /** Steepness of the flank below the shelf: metres of depth per metre across. */
  flankSlope: number;
}

/** A sunken ship lying on the seafloor. Charted or not, like outcrops. */
export interface WreckSpec {
  id: string;
  name: string;
  x: number;
  y: number;
  /** Direction the bow points (compass degrees). */
  headingDeg: number;
  lengthMetres: number;
  beamMetres: number;
  /** How far the hull stands up off the seafloor. */
  heightMetres: number;
  charted: boolean;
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
  /** The area's general current: compass direction it flows TOWARD, and speed (at the surface). */
  currentTowardDeg: number;
  currentKnots: number;
  /** Optional: how the current differs by place and depth (see currents.ts). Left out = the same everywhere. */
  currentDetail?: CurrentDetailSpec;
  /** Optional: how the layers change from place to place and over time (see water.ts). */
  variation?: WaterVariationSpec;
}

/**
 * How strongly the water's sea life echoes a ping. Volume scattering
 * strengths are dB per cubic metre at 1 kHz.
 */
export interface ScatteringSpec {
  /** Sparse water outside the deep scattering layer. */
  backgroundDb: number;
  /** Inside the deep scattering layer. */
  layerDb: number;
  /** Thickness of the layer (m). */
  layerThicknessM: number;
  /** Centre depth of the layer by day and by night (m). */
  dayDepthM: number;
  nightDepthM: number;
  /** How fast it rises at dusk and sinks at dawn, metres per second. */
  migrationMps: number;
}

/**
 * How the water layers vary across the map and during a mission. Real
 * oceans are never one profile everywhere: the stirred top layer (mixed
 * layer) is deeper in some places than others, wind deepens it over hours,
 * and sunshine warms the top few metres in the afternoon (sonar crews call
 * the result the "afternoon effect": the surface duct weakens).
 */
export interface WaterVariationSpec {
  /** Change in mixed-layer depth (m) from the west edge of the map to the east edge. */
  mixedLayerChangeWestToEastM: number;
  /** Change in mixed-layer depth (m) from the south edge to the north edge. */
  mixedLayerChangeSouthToNorthM: number;
  /** How fast wind stirring deepens the mixed layer during the mission (m per hour). */
  mixedLayerDeepeningMPerHour: number;
  /** Local time of day when the mission starts, in hours (0-24). */
  startHourLocal: number;
  /** Extra warming of the sea surface at the afternoon peak (deg C); 0 = none. */
  afternoonWarmingC: number;
  /** How deep the afternoon warming reaches (m). */
  afternoonWarmingDepthM: number;
}

/** A vessel's (submarine's or ship's) starting state and standing orders. */
export interface VesselSpec {
  id: string;
  name: string;
  side: "player" | "enemy" | "neutral";
  x: number;
  y: number;
  depth: number;
  headingDeg: number;
  speedKnots: number;
  /**
   * Which vessel class (see vessel-classes.ts). The world builds this
   * particular ship from the class's ranges, seeded by the scenario seed and
   * the vessel id, so every ship differs a little but the same mission
   * always gives the same ships.
   */
  vesselClass?: VesselClass;
  /**
   * Or give the exact hull and noise directly (tests and special cases).
   * Used only when `vesselClass` is left out.
   */
  performance?: HullPerformance;
  noise?: NoiseProfile;
  /** Start in the quiet state (nonessential machinery secured). Default false. */
  quiet?: boolean;
  /**
   * How this vessel is driven (see controllers.ts): "hold" keeps the ordered
   * course; "circle" drives a fixed circle; "transit" sails a shipping lane
   * back and forth, round any islands; "wander" fishes around a patch of sea.
   */
  controller:
    | { kind: "hold" }
    | { kind: "circle"; centerX: number; centerY: number; radius: number; clockwise: boolean }
    | {
        kind: "transit";
        from: { x: number; y: number };
        to: { x: number; y: number };
        speedKnots: number;
        /** Turning points on the way, for a lane that bends round an island. Left out: straight there. */
        via?: { x: number; y: number }[];
        /** Which stretch of a bent lane the ship starts on: 0 is from `from` to the first turning point (the default). */
        startLeg?: number;
      }
    | {
        kind: "wander";
        centerX: number;
        centerY: number;
        radius: number;
        minKnots: number;
        maxKnots: number;
        seed: number;
        /** How often a new leg is spent stopped, working the gear: 0 (never, the default) to 1. */
        stopChance?: number;
      };
}

/**
 * Everything needed to build one map: seafloor, water, weather, animals and vessels. World (world.ts) turns
 * it into a
 * living sea. The three hand-built maps are at the end of this file; random maps are written by
 * src/generator/.
 */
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
  /** The seafloor is never shallower than this, except round an island. */
  minimumDepth: number;
  ridges: RidgeSpec[];
  seamounts: SeamountSpec[];
  canyons: CanyonSpec[];
  /** Optional: a general seafloor shape that replaces the plain west-to-east slope. */
  depthProfile?: DepthProfileSpec;
  /** Optional: canyons that can run in any direction. */
  valleys?: ValleySpec[];
  /** Optional: flat seafloor shallower than this is bare rock, metres (default 130). Steep seafloor always is. */
  shallowRockDepth?: number;
  /**
   * Optional: draw the player's chart only from these survey soundings, so it
   * misses what lies between them. Left out, the chart is the true seafloor
   * without the uncharted features.
   */
  survey?: SurveySpec;
  /** Optional islands. Always on the chart. Leave out for open sea. */
  islands?: IslandSpec[];
  /** Optional small rocky outcrops (some may be missing from the chart). */
  outcrops?: OutcropSpec[];
  /** Optional sunken ships. */
  wrecks?: WreckSpec[];
  water: WaterSpec;
  /** The tide (see tide.ts). Leave out for no tide. */
  tide?: TideSpec;
  /** Sea state on the standard 0 (glassy calm) to 6 (very rough) scale. */
  seaState: number;
  /**
   * Optional: the sea life that echoes pings (see scattering.ts). Leave out
   * for typical open-ocean values (DEFAULT_SCATTERING).
   */
  scattering?: ScatteringSpec;
  /** Optional: animals that make sound (see sea-life.ts). Leave out for none. */
  seaLife?: SeaLifeSpec[];
  /** Optional: rain showers (see rain.ts). Leave out for dry weather. */
  rain?: ShowerSpec[];
  /**
   * Optional: how many water probes the player's sub carries (see
   * src/sensors/water-probe.ts). Leave out for the usual load.
   */
  probes?: { temperature: number; soundSpeed: number };
  /**
   * Optional: the towed array the player's sub carries (see
   * src/sensors/towed-array.ts), metres. Leave out for the usual one.
   */
  towedArray?: { cableMetres: number; arrayMetres: number };
  vessels: VesselSpec[];
}

// ---- civilian traffic ------------------------------------------------------------

/**
 * The shipping lane: from 14 km west of the map to 14 km east of it, rising
 * gently northward. Ships come in from beyond the map and leave again.
 */
const SHIPPING_LANE = { from: { x: -14_000, y: 4_000 }, to: { x: 38_000, y: 10_000 } };
/** The same lane sailed east to west. */
const SHIPPING_LANE_WESTBOUND = { from: SHIPPING_LANE.to, to: SHIPPING_LANE.from };

/**
 * A ship sailing a route back and forth, starting `alongMetres` from the
 * route's `from` end. Used for the shipping lane and the ferry route.
 */
function routeShip(
  vesselClass: VesselClass,
  id: string,
  name: string,
  route: { from: { x: number; y: number }; to: { x: number; y: number } },
  alongMetres: number,
  speedKnots: number,
): VesselSpec {
  const { from, to } = route;
  const length = Math.hypot(to.x - from.x, to.y - from.y);
  const t = alongMetres / length;
  return {
    id,
    name,
    side: "neutral",
    x: from.x + (to.x - from.x) * t,
    y: from.y + (to.y - from.y) * t,
    depth: 6, // propeller depth
    headingDeg: (Math.atan2(to.x - from.x, to.y - from.y) * 180) / Math.PI,
    speedKnots,
    vesselClass,
    controller: { kind: "transit", from, to, speedKnots },
  };
}

/** A bulk carrier on the shipping lane, starting `alongMetres` east of the lane's west end. */
function merchantShip(id: string, name: string, alongMetres: number, speedKnots: number): VesselSpec {
  return routeShip(BULK_CARRIER_CLASS, id, name, SHIPPING_LANE, alongMetres, speedKnots);
}

/**
 * The ferry route: a straight north-south crossing over the west of the
 * map, from 12 km south of it to 12 km north. Ferries keep to a timetable
 * and a fixed route, so its steady course is itself a clue.
 */
const FERRY_ROUTE = { from: { x: 2_000, y: -12_000 }, to: { x: 3_500, y: 36_000 } };

/** A fishing boat working a round patch of sea at 3-8 knots. */
function fishingBoat(id: string, name: string, x: number, y: number, radius: number, seed: number): VesselSpec {
  return {
    id,
    name,
    side: "neutral",
    x,
    y,
    depth: 3, // propeller depth
    headingDeg: 0,
    speedKnots: 5,
    vesselClass: FISHING_BOAT_CLASS,
    controller: { kind: "wander", centerX: x, centerY: y, radius, minKnots: 3, maxKnots: 8, seed },
  };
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
    // The mixed layer is a little deeper offshore (east) and thickens slowly
    // as the wind keeps stirring. The mission starts in the evening, after
    // the afternoon warming has faded, so a surface duct is present.
    variation: {
      mixedLayerChangeWestToEastM: 20,
      mixedLayerChangeSouthToNorthM: -6,
      mixedLayerDeepeningMPerHour: 4,
      startHourLocal: 19,
      afternoonWarmingC: 0.8,
      afternoonWarmingDepthM: 15,
    },
  },
  seaState: 3,
  // A 2 m tidal range, typical of an open coast; the missions start an hour
  // after high water, so the tide is falling.
  tide: { rangeMetres: 2, startHoursAfterHighWater: 1 },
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
      vesselClass: OWN_SUB_CLASS,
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
      // 4.5 knots: a quiet patrol speed. Chosen (decided 2026-12-17) to keep
      // this training hunt as hard as before once real sound bending arrived:
      // a quieter enemy, not weaker physics or sonar.
      speedKnots: 4.5,
      vesselClass: ENEMY_SUB_CLASS,
      controller: { kind: "circle", centerX: 16_000, centerY: 15_000, radius: 800, clockwise: true },
    },
    // Traffic, placed well away from the enemy's bearing so this training
    // mission stays a fair first hunt: the merchant passes about 4-5 km north
    // of your start half an hour in; the boats fish to the north-west and east.
    merchantShip("merchant", "Merchant ship", 15_300, 12),
    // A twin-screw ferry on its crossing well to the west (M4: more classes).
    // It enters the map about 10 minutes in and leaves about 40 minutes later.
    routeShip(ROPAX_FERRY_CLASS, "ferry", "Ferry", FERRY_ROUTE, 6_500, 18),
    fishingBoat("fishing-1", "Fishing boat 1", 4_000, 14_000, 2_500, 101),
    fishingBoat("fishing-2", "Fishing boat 2", 20_000, 6_000, 2_000, 202),
  ],
};

/**
 * Mission 1 map: the same sea area, searched for a sunken cargo ship.
 * The wreck and several rocky outcrops are NOT on the player's chart; the
 * outcrops are there so that "an echo where the chart shows nothing" is not
 * by itself proof of the wreck. A finer seafloor grid (50 m) gives the small
 * outcrops a proper shape.
 */
export const TREASURE_HUNT_SCENARIO: Scenario = {
  ...CIRCLING_SUB_SCENARIO,
  name: "Mission 1: Sunken Ship Treasure Hunt",
  terrainCellMetres: 50,
  // A gentler current than Mission 2: the wreck must be reported within
  // 500 m, so navigation drift (about 280 m an hour here) must stay smaller.
  water: { ...CIRCLING_SUB_SCENARIO.water, currentKnots: 0.15 },
  outcrops: [
    { x: 5_300, y: 13_900, radius: 220, height: 30, charted: false },
    { x: 8_400, y: 16_800, radius: 260, height: 40, charted: false },
    { x: 6_000, y: 17_700, radius: 180, height: 25, charted: false },
    { x: 8_000, y: 13_200, radius: 200, height: 35, charted: false },
    { x: 4_200, y: 16_200, radius: 240, height: 30, charted: false },
  ],
  wrecks: [
    {
      id: "wreck",
      name: "Sunken cargo ship",
      x: 6_700,
      y: 15_300,
      headingDeg: 35,
      lengthMetres: 110,
      beamMetres: 15,
      heightMetres: 12,
      charted: false,
    },
  ],
  vessels: [
    {
      ...CIRCLING_SUB_SCENARIO.vessels[0],
      x: 5_500,
      y: 8_000,
      depth: 100,
      headingDeg: 0,
      speedKnots: 4,
    },
    // Fishermen like wrecks (fish gather around them), so one boat works the
    // search area: its echo moves, the wreck's doesn't.
    merchantShip("merchant", "Merchant ship", 15_300, 12),
    // A container ship on the same lane, westbound and faster (M4: more classes).
    routeShip(CONTAINER_SHIP_CLASS, "container", "Container ship", SHIPPING_LANE_WESTBOUND, 12_000, 20),
    fishingBoat("fishing-1", "Fishing boat 1", 7_500, 16_500, 1_500, 303),
    fishingBoat("fishing-2", "Fishing boat 2", 16_000, 19_000, 2_000, 404),
  ],
};

/**
 * Mission 3 map ("Below the Layer"): a training patch of its own, with a
 * deeper layer than Missions 1 and 2, so the player has to measure it.
 * You start 50 m deep, inside the surface duct. A slow, quiet sub patrols a
 * small circle (small, so two bearings a while apart still cross close to
 * it) about 11 km away at 280 m, well below the layer. It takes two things
 * to hear it clearly: go below the layer, and stream the towed array. The
 * hull array alone finds it too faint above the layer and only just there
 * below it. That comes only from where everything is placed and how fast it
 * moves (tests/water-probe.test.ts and tests/towed-array.test.ts check it);
 * the sound rules and the sonar are the same as everywhere else.
 */
export const LAYER_TRAINING_SCENARIO: Scenario = {
  ...CIRCLING_SUB_SCENARIO,
  name: "Mission 3: Below the Layer",
  seed: 5150,
  baseDepthWest: 420,
  baseDepthEast: 620,
  ridges: [{ start: { x: 0, y: 3_000 }, end: { x: 7_000, y: 24_000 }, crestDepth: 220, halfWidth: 900 }],
  seamounts: [
    { x: 20_000, y: 19_000, summitDepth: 150, radius: 1_500 },
    // A bank shallow and warm enough for snapping shrimp.
    { x: 22_000, y: 14_000, summitDepth: 40, radius: 1_800 },
  ],
  canyons: [],
  water: {
    ...CIRCLING_SUB_SCENARIO.water,
    surfaceTemperature: 15,
    // Stirred deeper than in Missions 1 and 2 (about 60 m there).
    mixedLayerDepth: 100,
    thermoclineBottomDepth: 220,
    // An eddy sits between you and the submarine, and everything slows with depth:
    // the estimate on the chart drifts differently here than there, and less below the layer.
    currentDetail: {
      fadeDepthMetres: 200,
      eddies: [{ x: 14_000, y: 14_000, radiusMetres: 3_500, peakKnots: 0.4, clockwise: true }],
      windTowardDeg: 60,
      latitudeDeg: 38,
    },
  },
  // Sea life on every side except the north, where the submarine is: a whale
  // singing beyond the western edge, a fin whale far outside the area, a school of fish
  // to the south, and shrimp on the shallow bank to the south-east.
  seaLife: [
    { id: "humpback", name: "Humpback whale", kind: HUMPBACK, x: -4_000, y: 5_000, depth: 20, swimKnots: 1.9, swimRadiusMetres: 700 }, // prettier-ignore
    { id: "fin-whale", name: "Fin whale", kind: FIN_WHALE, x: -12_000, y: 27_000, depth: 15, swimKnots: 3, swimRadiusMetres: 2_000 }, // prettier-ignore
    { id: "fish", name: "Fish chorus", kind: FISH_CHORUS, x: 4_000, y: 4_000, depth: 110, radiusMetres: 1_200 },
    {
      id: "shrimp",
      name: "Snapping shrimp",
      kind: SNAPPING_SHRIMP,
      x: 22_000,
      y: 14_000,
      depth: 40,
      radiusMetres: 700,
    },
  ],
  // One heavy shower, blown from the west across the middle of the area about half an hour in.
  rain: [{ x: 3_500, y: 7_600, towardDeg: 60, knots: 10, radiusMetres: 3_000, peakMmPerHour: 30 }],
  vessels: [
    {
      ...CIRCLING_SUB_SCENARIO.vessels[0],
      x: 10_000,
      y: 9_500,
      depth: 50,
      headingDeg: 0,
      speedKnots: 4,
    },
    {
      ...CIRCLING_SUB_SCENARIO.vessels[1],
      x: 14_500,
      y: 20_200,
      depth: 280,
      speedKnots: 4,
      controller: { kind: "circle", centerX: 14_500, centerY: 20_000, radius: 200, clockwise: true },
    },
    // One ship leaving to the east, and one fishing boat to the west: enough to practise telling them apart.
    merchantShip("merchant", "Merchant ship", 36_000, 12),
    fishingBoat("fishing-1", "Fishing boat 1", 3_500, 17_000, 1_500, 505),
  ],
};
