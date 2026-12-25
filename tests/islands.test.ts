/**
 * islands.test.ts — proves that islands look right, block sound, and are safe
 * to sail near.
 *
 * Plain-language summary:
 *   Checks that:
 *     - about half of Large maps have islands, and no Standard map has one
 *     - every island keeps to the sizes and slopes real surveys measured
 *     - nothing ever starts on land, and ships steer round islands for hours
 *     - an island cuts off sound, lets a little bend round its ends (more at
 *       low pitches), and hides a ship from a ping
 *     - the slope up to the shore echoes a ping, and nothing beyond it does
 *     - a hill above the sub echoes up its side; go above it and the water behind it fills in again
 *     - a submarine that hits the shore backs off and can sail on
 *     - the chart shows the coast where it really is, and the briefing says so
 *   Run with:  npm test
 */

import assert from "node:assert/strict";
import { test } from "node:test";
import { describeMap } from "../src/game/random-map.ts";
import { generateMap, ISLAND_LIMITS, type GeneratedMap } from "../src/generator/index.ts";
import { ActiveSonar } from "../src/sensors/active-sonar.ts";
import { DeadReckoning } from "../src/sensors/navigation.ts";
import {
  CIRCLING_SUB_SCENARIO,
  coastDistance,
  createRandom,
  degToRad,
  islandDepth,
  metresOffshore,
  World,
  type IslandSpec,
  type Scenario,
  type VesselSpec,
} from "../src/world/index.ts";

/** Large freeplay maps 1 to 100: quick to make, because freeplay has the fewest fairness checks. */
const maps: GeneratedMap[] = Array.from({ length: 100 }, (_, i) =>
  generateMap({ goal: "free", size: "large", seed: i + 1 }),
);
/** Those of them with islands. */
const withIslands = maps.filter((m) => m.scenario.islands);

/** A plain round island in the middle of an open 24 km sea 1,000 m deep: 2 km from the middle to the coast. */
const ROUND: IslandSpec = {
  x: 12_000,
  y: 12_000,
  coastRadius: 2_000,
  coastWaves: [],
  heightMetres: 200,
  shelfWidth: 1_000,
  shelfEdgeDepth: 80,
  flankSlope: 0.19,
};

/** A vessel holding its course in the test sea: 100 m deep, stopped. */
const boat = (id: string, side: VesselSpec["side"], x: number, y: number): VesselSpec => ({
  ...CIRCLING_SUB_SCENARIO.vessels.find((v) => v.side === (side === "player" ? "player" : "enemy"))!,
  id,
  side,
  x,
  y,
  depth: 100,
  headingDeg: 90,
  speedKnots: 0,
  controller: { kind: "hold" },
});

/** That sea with or without the island: your sub to the west, another due east at a chosen distance north. */
const testSea = (islands: IslandSpec[], north = 0): Scenario => ({
  ...CIRCLING_SUB_SCENARIO,
  baseDepthWest: 1_000,
  baseDepthEast: 1_000,
  roughnessAmplitude: 0,
  ridges: [],
  seamounts: [],
  canyons: [],
  outcrops: [],
  wrecks: [],
  seaLife: [],
  tide: undefined,
  islands,
  vessels: [boat("player", "player", 5_000, 12_000), boat("other", "enemy", 19_000, 12_000 + north)],
});

/** Sound lost (dB) between the two subs of the test sea at one pitch. */
const lossBetween = (islands: IslandSpec[], hz: number, north = 0): number => {
  const world = new World(testSea(islands, north));
  return world.soundPath(world.getVessel("player"), world.getVessel("other")).propagation.lossDb(hz);
};

test("about half of Large maps have islands, and no Standard map has one", () => {
  assert.ok(withIslands.length >= 38 && withIslands.length <= 62, `${withIslands.length} of 100 have islands`);
  for (const goal of ["wreck", "sub", "free"] as const)
    for (let seed = 1; seed <= 5; seed++)
      assert.equal(generateMap({ goal, size: "standard", seed }).scenario.islands, undefined);
});

test("every island keeps to the sizes and slopes that surveys of real islands measured", () => {
  const within = (v: number, r: { min: number; max: number }) => v >= r.min - 1e-9 && v <= r.max + 1e-9;
  const l = ISLAND_LIMITS;
  for (const map of withIslands) {
    const volcanic = !map.scenario.depthProfile;
    for (const island of map.scenario.islands!) {
      assert.ok(within(island.coastRadius, volcanic ? l.volcanicIslandRadius : l.shelfIslandRadius));
      assert.ok(
        within(island.heightMetres / island.coastRadius, volcanic ? l.volcanicLandSlope : l.shelfLandSlope),
        "land slope",
      );
      assert.ok(within(island.shelfWidth, l.shelfWidth));
      assert.ok(within(island.shelfEdgeDepth, l.shelfEdgeDepth));
      assert.ok(island.shelfEdgeDepth / island.shelfWidth <= l.shelfSlope + 0.001);
      assert.ok(within(island.flankSlope, l.flankSlope));
      for (let deg = 0; deg < 360; deg += 5) {
        const bulge = coastDistance(island, degToRad(deg)) / island.coastRadius - 1;
        assert.ok(Math.abs(bulge) <= l.coastWobble, `the coast bulges ${bulge}`);
      }
      // The real seafloor grid agrees: dry in the middle, water beyond the coast, the shelf's edge where it should be.
      assert.ok(islandDepth(island, island.x, island.y) === -island.heightMetres);
    }
  }
});

test("nothing starts on land, and every vessel has water under it for 4 hours", () => {
  for (const map of withIslands.slice(0, 12)) {
    const world = new World({ ...map.scenario, seaLife: [] });
    for (const animal of map.scenario.seaLife ?? [])
      if (world.terrain.contains(animal.x, animal.y))
        assert.ok(world.terrain.depthAt(animal.x, animal.y) > 5, `${animal.id} on land in FREE-L-${map.seed}`);
    // Your own sub keeps its starting place: this is about the others.
    world.getVessel("player").orders.speedKnots = 0;
    for (const w of map.scenario.wrecks ?? []) assert.ok(world.terrain.depthAt(w.x, w.y) > 90);
    for (let minute = 0; minute < 240; minute += 2) {
      world.advance(120);
      for (const v of world.vessels.filter((v) => v.side !== "player"))
        assert.ok(!v.grounded, `${v.name} ran aground in FREE-L-${map.seed}`);
    }
  }
});

test("some shipping lanes bend round an island, and a ship on one sails the bend both ways", () => {
  const bent = withIslands.flatMap((map) =>
    map.scenario.vessels.flatMap((v) => (v.controller.kind === "transit" && v.controller.via ? [{ map, v }] : [])),
  );
  assert.ok(bent.length >= 5, `only ${bent.length} bent lanes in 100 maps`);
  const { map, v } = bent[0];
  const world = new World({ ...map.scenario, seaLife: [], vessels: [map.scenario.vessels[0], v] });
  world.getVessel("player").orders.speedKnots = 0;
  const ship = world.getVessel(v.id);
  const turn = v.controller.kind === "transit" ? v.controller.via![0] : { x: 0, y: 0 };
  let near = 0;
  let was = false;
  for (let minute = 0; minute < 16 * 60; minute++) {
    world.advance(60);
    const is = Math.hypot(ship.x - turn.x, ship.y - turn.y) < 1_500;
    if (is && !was) near++;
    was = is;
  }
  assert.ok(near >= 2, `passed its turning point ${near} times in 16 hours`);
});

test("an island cuts off sound: a sub behind one is far fainter", () => {
  for (const hz of [100, 1_000, 3_500]) {
    const [open, behind] = [lossBetween([], hz), lossBetween([ROUND], hz)];
    assert.ok(behind - open > 20, `${hz} Hz: ${open.toFixed(0)} dB open, ${behind.toFixed(0)} dB behind the island`);
  }
  // Well clear of the island, 9 km to its side, it changes nothing much.
  const clear = { ...ROUND, y: 21_500, coastRadius: 1_000 };
  assert.ok(Math.abs(lossBetween([clear], 1_000) - lossBetween([], 1_000)) < 3);
});

test("a little sound bends round the ends: more at low pitch, and more near the edge of the shadow", () => {
  assert.ok(lossBetween([ROUND], 100) < lossBetween([ROUND], 1_000) - 5);
  // 9 km north the line only brushes the slope; 7 km north it crosses the shallows.
  assert.ok(lossBetween([ROUND], 1_000, 9_000) < lossBetween([ROUND], 1_000, 7_000) - 5);
  const world = new World(testSea([ROUND]));
  const path = world.soundPath(world.getVessel("player"), world.getVessel("other"));
  assert.equal(path.propagation.dominantPath(), "diffracted");
  assert.equal(path.propagation.crossings.length, 0, "a traced path came through the land");
});

test("a ship behind an island gives a ping no echo", () => {
  /** Echo of the other sub on the loudest low-pitch ping, dB: how far it stands above the same picture without it. */
  const echo = (islands: IslandSpec[]): number => {
    const sea = testSea(islands);
    // Side-on to the ping, where a hull echoes best.
    sea.vessels[1].headingDeg = 0;
    const levels = [sea.vessels, sea.vessels.slice(0, 1)].map((vessels) => {
      const sonar = new ActiveSonar(new World({ ...sea, vessels }), "player", () => 0.4); // no flicker, so the two can be compared
      const ping = sonar.ping({ band: "low", power: "high", beam: "narrow", steerDeg: 90, rangeMetres: 16_000 });
      const near = Math.round(14_000 / ping.cellMetres);
      let peak = -Infinity;
      for (let bin = 88; bin <= 91; bin++)
        for (let r = near - 4; r <= near + 4; r++) peak = Math.max(peak, ping.levels[bin * ping.rangeBins + r]);
      return peak;
    });
    return levels[0] - levels[1];
  };
  const [open, behind] = [echo([]), echo([ROUND])];
  assert.ok(open > 6, `only ${open.toFixed(1)} dB in open water`);
  assert.ok(Math.abs(behind) < 0.5, `${behind.toFixed(1)} dB from behind the island`);
});

/**
 * Average echo (dB above noise, never less than 0) of a low-pitch ping due east in the test sea, over bearings 085
 * to 095 and between two ranges. The sub lies 7 km west of the middle of the map.
 */
const eastEcho = (sea: Partial<Scenario>, depth: number, from: number, to: number): number => {
  const world = new World({ ...testSea([]), ...sea });
  world.getVessel("player").depth = depth;
  const sonar = new ActiveSonar(world, "player", createRandom(3));
  const ping = sonar.ping({ band: "low", power: "high", beam: "narrow", steerDeg: 90, rangeMetres: 8_000 });
  let sum = 0;
  let cells = 0;
  for (let bin = Math.floor((85 / 360) * ping.bearingBins); bin < (95 / 360) * ping.bearingBins; bin++)
    for (let r = Math.ceil(from / ping.cellMetres); r < to / ping.cellMetres; r++, cells++)
      sum += Math.max(0, ping.levels[bin * ping.rangeBins + r]);
  return sum / cells;
};

test("the slope above your own depth echoes right up to an island's shore, and nothing beyond it does", () => {
  // From 60 m deep, the seafloor is higher than the sub for the last 700 m or so before the shore, 5 km away.
  const beach = eastEcho({ islands: [ROUND] }, 60, 4_400, 4_900);
  const inland = eastEcho({ islands: [ROUND] }, 60, 5_300, 7_800);
  assert.ok(beach > 12, `only ${beach.toFixed(1)} dB from the slope below the shore`);
  assert.ok(inland < 4, `${inland.toFixed(1)} dB from the land and beyond`);
});

test("a hill higher than you leaves black behind it; go above its top and the haze comes back", () => {
  const hill = { seamounts: [{ x: 10_000, y: 12_000, summitDepth: 100, radius: 4_000 }] };
  const side = eastEcho(hill, 200, 4_200, 4_800);
  const [below, above] = [eastEcho(hill, 200, 6_000, 7_800), eastEcho(hill, 30, 6_000, 7_800)];
  assert.ok(side > 12, `only ${side.toFixed(1)} dB from the side of the hill above the sub`);
  assert.ok(above > below + 3, `behind the hill: ${below.toFixed(1)} dB from below its top, ${above.toFixed(1)} from above`);
});

test("a sub that hits the shore backs off by itself and can sail on", () => {
  const world = new World(testSea([ROUND]));
  const own = world.getVessel("player");
  Object.assign(own, { x: 8_500, depth: 20 });
  own.orders = { ...own.orders, speedKnots: 6, headingDeg: 90, depth: 20 };
  const log = new DeadReckoning(own);
  world.tickListeners.push((_w, dt) => log.update(dt, own));
  const start = { x: own.x, y: own.y };
  world.advance(900);
  assert.ok(world.events.some((e) => e.message.includes("aground")));
  // Ordering a rise again and again is what a player would do.
  for (let i = 0; i < 60 && own.grounded; i++) {
    own.orders.depth = Math.max(0, own.depth - 5);
    world.advance(60);
  }
  assert.equal(own.grounded, false, "still aground after an hour");
  assert.equal(own.asternMps, 0);
  assert.ok(metresOffshore(ROUND, own.x, own.y) > 0);
  assert.ok(world.terrain.depthAt(own.x, own.y) > own.depth + 10);
  // The log followed it back out, apart from the current nobody told it about.
  const drift = Math.hypot(own.x - start.x, own.y - start.y) - Math.hypot(log.x - start.x, log.y - start.y);
  assert.ok(Math.abs(drift) < 1_500, `the log is ${drift.toFixed(0)} m out`);
  Object.assign(own.orders, { speedKnots: 6, headingDeg: 270, depth: 30 });
  world.advance(900);
  assert.equal(own.grounded, false);
  assert.ok(own.x < 9_000, "it never got away");
  // The controls can't order less than 20 m, so a sub that touches bottom near there must be able to get off as well.
  for (const depth of [20, 20.5, 21, 25, 35, 60]) {
    const again = new World(testSea([ROUND]));
    const sub = again.getVessel("player");
    Object.assign(sub, { x: 8_500, depth });
    sub.orders = { ...sub.orders, speedKnots: 15, headingDeg: 90, depth };
    again.advance(900);
    // Stop looking once it is free: left alone after that, the current could carry it back.
    for (let i = 0; i < 60 && sub.grounded; i++) {
      if (sub.orders.depth > 20) sub.orders.depth = Math.max(20, sub.orders.depth - 10);
      again.advance(60);
    }
    assert.ok(
      again.events.some((e) => e.message.includes("aground")),
      `${depth} m: never touched`,
    );
    assert.equal(sub.grounded, false, `${depth} m: stuck on the shore`);
  }
});

test("the chart shows the coast where it really is, with no soundings on land", () => {
  for (const map of withIslands.slice(0, 10)) {
    const world = new World({ ...map.scenario, tide: undefined, vessels: [map.scenario.vessels[0]], seaLife: [] });
    const [real, chart] = [world.terrain, world.chartTerrain];
    let land = 0;
    for (let i = 0; i < real.depths.length; i++) {
      if (real.depths[i] <= 0) land++;
      assert.equal(real.depths[i] <= 0, chart.depths[i] <= 0, "chart and sea disagree about the coast");
    }
    assert.ok(land > 0, "an island with no land");
    assert.ok(chart.soundings.every((s) => s.depth > 0));
  }
});

test("the briefing mentions islands when there are some, and only then", () => {
  for (const map of maps.slice(0, 40)) {
    const line = describeMap(map).find((f) => f.label.startsWith("Island"));
    assert.equal(Boolean(line), Boolean(map.scenario.islands));
    if (line) assert.match(line.text, /land blocks sound/);
  }
});
