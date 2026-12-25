/**
 * figure-scenes.ts — the small made-up seas behind the Manual's pictures.
 *
 * Plain-language summary:
 *   The Manual's pictures are not stored images. When a player opens a topic,
 *   the game builds a tiny pretend sea, runs its real simulation for a few
 *   minutes, and draws the result with its real display code (see
 *   src/game/manual-figures.ts). This keeps the game file small and means
 *   each picture shows exactly what the game itself would show.
 *
 *   This file holds the recipes for those pretend seas. They are invented
 *   on purpose and never use a mission's map, so a picture can't give away
 *   where a mission's target or hidden rocks are. Everything here is plain
 *   data and runs without a browser, so the tests can check it.
 *
 *   The scenes:
 *     - passingShip: you lie stopped while a bulk carrier passes 1 km away
 *       and a fishing boat lies stopped far off. Feeds the waterfall and
 *       sonar budget pictures.
 *     - fishingBoat: a lone fishing boat under way, for LOFAR and DEMON.
 *     - echoes: a rocky outcrop, a wreck and a seamount around you, for the
 *       active sonar scope picture.
 *     - island: a small round island to the north-east, for the picture of
 *       what an island looks like on the active sonar scope.
 *     - ridge: you drive over a ridge with the fathometer on.
 *     - layer and deep: side views of sound bending (shadow zone, surface
 *       duct, convergence zones), traced with the game's own sound tracer.
 */

import type { MissionDefinition } from "../game/missions.ts";
import {
  BULK_CARRIER_CLASS,
  CIRCLING_SUB_SCENARIO,
  DEEP_TEST_DEPTH,
  FISHING_BOAT_CLASS,
  OWN_SUB_CLASS,
  PROPAGATION,
  World,
  buildSlice,
  deepOceanSlice,
  traceEnergyGrid,
  type IslandSpec,
  type Scenario,
  type VesselSpec,
} from "../world/index.ts";
import type { SoundFieldPicture } from "../ui/sound-field.ts";

/** Size of each pretend sea (m). Small and coarse, so it builds quickly. */
const SEA_SIZE = 12_000;
/** The middle of that sea, metres from its west and south edges. */
const CENTRE = SEA_SIZE / 2;

/** Your sub in the middle of the pretend sea, heading north. */
function ownSub(speedKnots: number, x = CENTRE, y = CENTRE): VesselSpec {
  return {
    id: "player",
    name: "Your sub",
    side: "player",
    x,
    y,
    depth: 60,
    headingDeg: 0,
    speedKnots,
    vesselClass: OWN_SUB_CLASS,
    controller: { kind: "hold" },
  };
}

/**
 * A plain sea: gently rolling seafloor about 400 m deep, the same water
 * layers as the training missions (a mixed layer over a thermocline), calm
 * sea state 2 and no tide or current, so nothing distracts from the lesson.
 */
function plainSea(name: string, vessels: VesselSpec[], extra: Partial<Scenario> = {}): Scenario {
  return {
    // Start from a real mission's sea and switch off everything the picture doesn't need.
    ...CIRCLING_SUB_SCENARIO,
    name,
    seed: 7,
    sizeMetres: SEA_SIZE,
    terrainCellMetres: 100,
    baseDepthWest: 400,
    baseDepthEast: 400,
    roughnessFeatureSize: 3_000,
    roughnessAmplitude: 10,
    minimumDepth: 30,
    ridges: [],
    seamounts: [],
    canyons: [],
    outcrops: [],
    wrecks: [],
    water: { ...CIRCLING_SUB_SCENARIO.water, currentKnots: 0 },
    tide: undefined,
    seaState: 2,
    vessels,
    ...extra,
  };
}

/** Wrap a pretend sea as a mission, so the game's sensors (Game) can run on it. */
function asMission(scenario: Scenario): MissionDefinition {
  return {
    id: "bench",
    number: 0,
    title: scenario.name,
    scenario,
    // A mission must have a goal. Nobody plays this one, so these are only stand-ins.
    target: { kind: "vessel", id: "player" },
    successRadiusMetres: 0,
    startSonar: "passive",
    targetName: "nothing",
  };
}

/** How long (simulated seconds) each scene runs before its picture is drawn. */
export const SCENE_SECONDS = { passingShip: 300, echoes: 6, ridge: 300 } as const;

/**
 * The passing ship. You lie stopped while a bulk carrier steams south at
 * 14 knots, passing 1 km east of you. Over the 5 minutes its bearing swings
 * from about 040 through 090 (closest point of approach, halfway through) to
 * about 130. A fishing boat lies stopped 4 km to the north-west, so its
 * bearing doesn't move.
 */
export function passingShipMission(): MissionDefinition {
  const from = { x: CENTRE + 1_000, y: CENTRE + 1_080 };
  const to = { x: CENTRE + 1_000, y: CENTRE - 20_000 };
  return asMission(
    plainSea("Manual picture: a passing ship", [
      // You, stopped, so every change on the waterfall is the carrier's doing.
      ownSub(0),
      {
        id: "carrier",
        name: "Bulk carrier",
        side: "neutral",
        ...from,
        depth: 6,
        headingDeg: 180,
        speedKnots: 14,
        vesselClass: BULK_CARRIER_CLASS,
        controller: { kind: "transit", from, to, speedKnots: 14 },
      },
      {
        id: "boat",
        name: "Fishing boat",
        side: "neutral",
        x: CENTRE - 2_830,
        y: CENTRE + 2_830,
        depth: 3,
        headingDeg: 0,
        speedKnots: 0,
        vesselClass: FISHING_BOAT_CLASS,
        controller: { kind: "hold" },
      },
    ]),
  );
}

/**
 * A fishing boat on its own, 3 km east of you, steaming straight toward you
 * at 7 knots, for the narrowband (LOFAR and DEMON) pictures. A lone, modest
 * source, so its few lines are easy to pick out. Over 5 minutes it closes to
 * about 2 km on a steady bearing of 090, so one listening beam holds it and
 * its lines grow brighter.
 */
export function fishingBoatMission(): MissionDefinition {
  const from = { x: CENTRE + 3_000, y: CENTRE };
  const to = { x: CENTRE - 20_000, y: CENTRE };
  return asMission(
    plainSea("Manual picture: a fishing boat", [
      ownSub(0),
      {
        id: "boat",
        name: "Fishing boat",
        side: "neutral",
        ...from,
        depth: 3,
        headingDeg: 270,
        speedKnots: 7,
        vesselClass: FISHING_BOAT_CLASS,
        controller: { kind: "transit", from, to, speedKnots: 7 },
      },
    ]),
  );
}

/** Where the narrowband sonar listens for the fishing boat: one 5° beam on bearing 090 true. */
export const FISHING_BOAT_SECTOR = { centreDeg: 90, widthDeg: 5 } as const;

/**
 * Echoes: a rocky outcrop 1.5 km north-east (on a finer 50 m seafloor grid,
 * as in Mission 1, so the small rock keeps its shape), a 120 m wreck 2.2 km
 * north-west, and the flank of a seamount 3 km to the south-east. You ping
 * once on the low band, wide beam, 4 km range.
 */
export function echoesMission(): MissionDefinition {
  return asMission(
    plainSea("Manual picture: echoes", [ownSub(0)], {
      terrainCellMetres: 50,
      outcrops: [{ x: CENTRE + 1_060, y: CENTRE + 1_060, radius: 120, height: 60, charted: false }],
      wrecks: [
        {
          id: "wreck",
          name: "Wreck",
          x: CENTRE - 1_550,
          y: CENTRE + 1_550,
          headingDeg: 60,
          lengthMetres: 120,
          beamMetres: 16,
          heightMetres: 12,
          charted: false,
        },
      ],
      seamounts: [{ x: CENTRE + 3_000, y: CENTRE - 2_400, summitDepth: 150, radius: 1_200 }],
    }),
  );
}

/**
 * The little island in the Manual's picture: 1.8 km across, with a 400 m wide
 * shelf 60 m deep at its edge and then a flank as steep as the game's own
 * islands (src/generator/islands.ts). Its south-western shore is about 2 km
 * from you.
 */
export const PICTURE_ISLAND: IslandSpec = {
  x: CENTRE + 2_050,
  y: CENTRE + 2_050,
  coastRadius: 900,
  // An uneven coast, like a real one.
  coastWaves: [{ count: 3, size: 0.1, phase: 0.6 }],
  heightMetres: 120,
  shelfWidth: 400,
  shelfEdgeDepth: 60,
  flankSlope: 0.19,
};

/** An island: you lie 60 m deep, south-west of it, and ping once on the low band, wide beam, 4 km range. */
export function islandMission(): MissionDefinition {
  return asMission(plainSea("Manual picture: an island", [ownSub(0)], { islands: [PICTURE_ISLAND] }));
}

/**
 * The ridge: you head north at 8 knots for 5 minutes across a ridge whose
 * crest rises from 400 m to about 150 m, with the fathometer sounding.
 */
export function ridgeMission(): MissionDefinition {
  return asMission(
    plainSea("Manual picture: crossing a ridge", [ownSub(8, CENTRE, CENTRE - 600)], {
      ridges: [
        {
          start: { x: CENTRE - 5_000, y: CENTRE },
          end: { x: CENTRE + 5_000, y: CENTRE },
          crestDepth: 150,
          halfWidth: 400,
        },
      ],
    }),
  );
}

/**
 * The layer: sound from a source 30 m deep, inside the mixed layer, traced
 * 12 km across a flat 400 m sea at 3.5 kHz. Shows the surface duct (sound
 * trapped above the layer) and the shadow zone below it.
 */
export function layerPicture(): SoundFieldPicture {
  const world = new World(plainSea("Manual picture: the layer", [ownSub(0)], { roughnessAmplitude: 0 }));
  const length = 12_000;
  const source = { x: 0, y: CENTRE, depth: 30 };
  const far = { x: length, y: CENTRE, depth: 0 };
  // Cut a slice through the sea, then trace a fan of sound paths across it.
  const env = buildSlice(world.terrain, world.waterField, world.surface.waveHeightM, 0, source, far);
  const maxDepth = 420;
  const fan = { rayCount: PROPAGATION.rayCount, maxAngleDeg: PROPAGATION.maxAngleDeg, stepMetres: 25 };
  const paths: { r: number; z: number }[][] = [];
  const grid = traceEnergyGrid(
    env,
    source.depth,
    3_500,
    { rangeStep: length / 240, depthStep: maxDepth / 120, maxRange: length, maxDepth },
    fan,
    paths,
  );
  // The layer's depth, for the dashed line.
  const sld = world.waterField.columnAt(CENTRE, CENTRE, 0).sonicLayerDepth;
  return {
    env,
    length,
    maxDepth,
    grid,
    paths,
    fan,
    layer: [
      [0, sld],
      [length, sld],
    ],
    // A narrower loudness scale than the suite's, so the 10-15 dB step
    // between the duct and the shadow below the layer shows clearly.
    lossRange: [55, 100],
    marks: [{ range: 0, depth: source.depth, label: "" }],
  };
}

/**
 * The deep ocean: a source 300 m down in 5,000 m of water with the standard
 * "Munk" deep-sea sound-speed profile (src/world/deep-ocean.ts), traced
 * 100 km at 300 Hz. Shows convergence zones about every 60 km.
 */
export function deepPicture(): SoundFieldPicture {
  const length = 100_000;
  // Fewer paths than the suite uses, so the picture appears quickly.
  const env = deepOceanSlice(length, 0.6);
  const fan = { rayCount: 161, maxAngleDeg: 30, stepMetres: 100 };
  const paths: { r: number; z: number }[][] = [];
  const grid = traceEnergyGrid(
    env,
    300,
    300,
    { rangeStep: length / 240, depthStep: DEEP_TEST_DEPTH / 120, maxRange: length, maxDepth: DEEP_TEST_DEPTH },
    fan,
    paths,
  );
  return {
    env,
    length,
    maxDepth: DEEP_TEST_DEPTH,
    grid,
    paths,
    fan,
    layer: [],
    lossRange: [60, 125],
    marks: [{ range: 0, depth: 300, label: "" }],
  };
}

/** The two seafloors the bounce pictures compare (see BOTTOM_TYPES in src/world/terrain.ts). */
export const BOUNCE_FLOORS = { sand: 1, mud: 0 } as const;

/** Size of the bounce pictures: a flat 120 m deep sea, 8 km across, at 1 kHz. */
export const BOUNCE_SCENE = { length: 8_000, depth: 120, sourceDepth: 90, frequencyHz: 1_000 } as const;

/**
 * Seafloor bounces: the same shallow sea twice, once over sand and once over
 * mud. A source 90 m down, below the layer, sounds at 1 kHz. In water this
 * shallow almost every path reaches the seafloor again and again, so what the
 * seafloor is made of decides how far the sound carries. Only the seafloor
 * material differs between the two pictures.
 */
export function bouncePicture(floor: keyof typeof BOUNCE_FLOORS): SoundFieldPicture {
  const { length, depth, sourceDepth, frequencyHz } = BOUNCE_SCENE;
  const world = new World(
    plainSea("Manual picture: seafloor bounces", [ownSub(0)], {
      baseDepthWest: depth,
      baseDepthEast: depth,
      roughnessAmplitude: 0,
    }),
  );
  const source = { x: 0, y: CENTRE, depth: sourceDepth };
  const far = { x: length, y: CENTRE, depth: 0 };
  // Build the same slice both times, then swap only what the seafloor is made of.
  const env = buildSlice(world.terrain, world.waterField, world.surface.waveHeightM, 0, source, far);
  env.bottomTypes.fill(BOUNCE_FLOORS[floor]);
  const maxDepth = depth + 10;
  const fan = { rayCount: PROPAGATION.rayCount, maxAngleDeg: PROPAGATION.maxAngleDeg, stepMetres: 10 };
  const paths: { r: number; z: number }[][] = [];
  const grid = traceEnergyGrid(
    env,
    sourceDepth,
    frequencyHz,
    { rangeStep: length / 240, depthStep: maxDepth / 60, maxRange: length, maxDepth },
    fan,
    paths,
  );
  // The layer's depth, for the dashed line.
  const sld = world.waterField.columnAt(CENTRE, CENTRE, 0).sonicLayerDepth;
  return {
    env,
    length,
    maxDepth,
    grid,
    paths,
    fan,
    layer: [
      [0, sld],
      [length, sld],
    ],
    lossRange: [55, 100],
    marks: [{ range: 0, depth: sourceDepth, label: `Over ${floor}` }],
  };
}
