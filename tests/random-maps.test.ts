/**
 * random-maps.test.ts — proves random maps are repeatable, realistic and fair.
 *
 * Plain-language summary:
 *   Makes a few dozen maps for each goal and checks that:
 *     - a code always gives the same map, and codes are read as people type them
 *     - every map obeys its rules: targets inside the search box, starts in
 *       deep water, mountains no steeper than measured ones
 *     - the chart really is drawn from soundings, so it misses things
 *     - the fairness checks do reject a hopeless map
 *     - what the player is told gives no secrets away
 *     - a scripted player that knows only what a player knows can win
 *   Run with:  npm test
 */

import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { test } from "node:test";
import { Game } from "../src/game/game.ts";
import { describeMap, missionFor } from "../src/game/random-map.ts";
import {
  checkSubmarine,
  formatCode,
  CONTACTS_LIMITS,
  freshSeed,
  generateMap,
  GOALS,
  LARGEST_SEED,
  parseCode,
  REGION_LIMITS,
  Routes,
  type GeneratedMap,
  type Goal,
  type MapSize,
} from "../src/generator/index.ts";
import { createRandom, Terrain, WanderController, World } from "../src/world/index.ts";
import { playRandomMap } from "./random-map-player.ts";

/** Maps made once and shared by the tests below: seeds 1 to 25 for each of the four goals. */
const maps: GeneratedMap[] = GOALS.flatMap((goal) =>
  Array.from({ length: 25 }, (_, i) => generateMap({ goal, size: "standard", seed: i + 1 })),
);

/** The same for Large (48 km) maps: seeds 1 to 10 for each goal. */
const largeMaps: GeneratedMap[] = GOALS.flatMap((goal) =>
  Array.from({ length: 10 }, (_, i) => generateMap({ goal, size: "large", seed: i + 1 })),
);
/** Every map above, for the rules that hold for both sizes. */
const allMaps = [...maps, ...largeMaps];

test("the same code always makes the same map, and other codes make others", () => {
  for (const map of [maps[0], maps[30], largeMaps[0], largeMaps[12]])
    assert.deepEqual(generateMap({ goal: map.goal, size: map.size, seed: map.seed }), map);
  const seafloors = new Set(allMaps.map((m) => JSON.stringify([m.scenario.seed, m.scenario.depthProfile])));
  assert.equal(seafloors.size, allMaps.length, "two codes gave the same seafloor");
});

test("Standard codes make exactly the maps they made in v0.5.5", () => {
  // A fingerprint of eight whole maps, taken from v0.5.5's own maps. Adding Large maps must not disturb them. If a later
  // version changes Standard maps on purpose, update the fingerprint and say so in the release notes.
  // Each ship carries its whole vessel class. What only the Database shows (descriptions, which sources a card cites,
  // which values get a "?") and the class's range of engine cylinders change nothing on the map, so they are left out.
  // This value was worked out from v0.5.8's own maps, which still had the fingerprint before it.
  const labels = new Set(["assumed", "assumedSigns", "sources", "description", "directDriveCylinders"]);
  const print = createHash("sha256");
  for (const goal of GOALS) {
    for (const seed of [1, 2]) {
      const { size: _new, ...map } = generateMap({ goal, size: "standard", seed });
      print.update(
        JSON.stringify(map, (key, v) =>
          labels.has(key) ? undefined : typeof v === "number" ? Number(v.toPrecision(9)) : v,
        ),
      );
    }
  }
  assert.equal(print.digest("hex").slice(0, 16), "5ebc61f76420b639");
});

test("a Large map is 48 km across: a longer approach to a search box of the same size", () => {
  for (const map of largeMaps) {
    const name = formatCode(map);
    assert.match(name, /-L-/);
    assert.equal(map.scenario.sizeMetres, 48_000, name);
    const box = map.searchArea;
    if (!box) continue;
    const twin = maps.find((m) => m.goal === map.goal)!.searchArea!;
    assert.equal(box.x1 - box.x0, twin.x1 - twin.x0, `${name}: the box has another size`);
    const own = map.scenario.vessels[0];
    const away = Math.hypot(own.x - (box.x0 + box.x1) / 2, own.y - (box.y0 + box.y1) / 2);
    assert.ok(away >= 9_900 && away <= 20_100, `${name}: starts ${away.toFixed(0)} m from the box's middle`);
  }
});

test("map codes are read however people type them, and nonsense is refused", () => {
  assert.deepEqual(parseCode("SUB-482913", "wreck"), { goal: "sub", size: "standard", seed: 482913 });
  assert.deepEqual(parseCode("sub-l-482913", "wreck"), { goal: "sub", size: "large", seed: 482913 });
  assert.deepEqual(parseCode("SUB-7", "sub", "large")!.size, "standard", "a full code says its own size");
  assert.deepEqual(parseCode("7", "sub", "large")!.size, "large", "a number alone keeps the chosen size");
  assert.deepEqual(parseCode("  wreck 7051 ", "sub"), { goal: "wreck", size: "standard", seed: 7051 });
  assert.deepEqual(
    parseCode("7051", "sub"),
    { goal: "sub", size: "standard", seed: 7051 },
    "a number alone keeps the chosen goal",
  );
  for (const bad of ["", "hello", "SUB-", "SUB-0", "SUB-1234567", "BOAT-12", "SUB-1.5"])
    assert.equal(parseCode(bad, "sub"), null, bad);
  for (const { goal, size, seed } of allMaps)
    assert.deepEqual(parseCode(formatCode({ goal, size, seed }), "sub"), { goal, size, seed });
  assert.equal(
    freshSeed(() => 0),
    1,
  );
  assert.equal(
    freshSeed(() => 0.9999999),
    LARGEST_SEED,
  );
});

test("every random map keeps its own rules", () => {
  for (const map of allMaps) {
    const name = formatCode(map);
    const { scenario, searchArea: box } = map;
    const terrain = new Terrain(scenario);
    const own = scenario.vessels[0];
    assert.equal(own.id, "player");
    assert.ok(terrain.depthAt(own.x, own.y) >= 90, `${name}: the start is too shallow`);
    const target = map.goal === "wreck" ? scenario.wrecks![0] : scenario.vessels.find((v) => v.id === "enemy");
    if (map.goal === "contacts") {
      const count = map.targetIds.length;
      assert.ok(count >= CONTACTS_LIMITS.fewest && count <= CONTACTS_LIMITS.most, `${name}: ${count} contacts`);
      // The number given to the player is exact: everything on the map that makes a sound is on the list.
      assert.equal(count, scenario.vessels.length - 1 + scenario.seaLife!.length, `${name}: something is left out`);
    }
    if (box && target)
      assert.ok(
        target.x > box.x0 && target.x < box.x1 && target.y > box.y0 && target.y < box.y1,
        `${name}: the target is outside the box`,
      );
    if (box && target)
      assert.ok(Math.hypot(target.x - own.x, target.y - own.y) > 3_500, `${name}: the target is beside the start`);
    assert.ok(map.attempts < 40, `${name}: took ${map.attempts} attempts`);
    const water = scenario.water;
    assert.ok(water.surfaceTemperature > water.thermoclineBottomTemperature, `${name}: water warmer below`);
    assert.ok(water.thermoclineBottomTemperature > water.deepTemperature, `${name}: deep water too warm`);
    assert.ok(water.mixedLayerDepth >= 10 && water.mixedLayerDepth <= 200, `${name}: layer outside 10 to 200 m`);
  }
});

test("a submarine on patrol never hits the bottom, on any of the maps, in 40 minutes", () => {
  for (const map of [
    ...maps.filter((m) => m.goal === "sub").slice(0, 12),
    ...largeMaps.filter((m) => m.goal === "sub"),
  ]) {
    // Only the patrolling submarine is needed; the player's boat would drive on and may ground.
    const world = new World({
      ...map.scenario,
      seaLife: [],
      vessels: map.scenario.vessels.filter((v) => v.side === "enemy"),
    });
    world.advance(2_400);
    assert.ok(!world.vessels[0].grounded, `${formatCode(map)}: the submarine ran aground`);
  }
});

test("seamounts and ridges are no steeper than measured ones", () => {
  let mountains = 0;
  const mountainous = ["seamounts", "ridge", "seamount-chain", "ridge-and-seamounts"];
  for (const map of allMaps.filter((m) => mountainous.includes(m.region.kind))) {
    const smooth = new Terrain({ ...map.scenario, roughnessAmplitude: 0, outcrops: [] });
    let steepest = 0;
    for (let x = 200; x < smooth.sizeMetres; x += 200)
      for (let y = 200; y < smooth.sizeMetres; y += 200)
        // Only seafloor: the ground of an island is checked in islands.test.ts.
        if (smooth.depthAt(x, y) > 5) steepest = Math.max(steepest, smooth.slopeAt(x, y));
    // Two seamounts side by side may add up to a little more than one alone.
    assert.ok(steepest < REGION_LIMITS.mountainSlope.max * 1.3, `${formatCode(map)}: slope ${steepest.toFixed(2)}`);
    mountains++;
  }
  assert.ok(mountains > 0, "no map with mountains to check");
});

test("the chart is drawn from soundings: close where they were taken, wrong between them", () => {
  let missedRocks = 0;
  let rocks = 0;
  for (const map of allMaps.filter((m) => m.goal === "wreck")) {
    const real = new Terrain(map.scenario);
    const chart = new Terrain(map.scenario, { chartedOnly: true });
    const lines = map.scenario.survey!.lineSpacingMetres;
    assert.ok(
      chart.soundings.length > (map.scenario.sizeMetres / lines) ** 2 * 0.8,
      `${formatCode(map)}: too few soundings`,
    );
    // At a sounding the chart shows what was measured there.
    for (const s of chart.soundings.slice(0, 50)) assert.ok(Math.abs(chart.depthAt(s.x, s.y) - s.depth) < 8);
    // A rock is missed when the chart shows less than half its height.
    for (const rock of map.scenario.outcrops!) {
      const without = new Terrain({ ...map.scenario, outcrops: [] }, { chartedOnly: true });
      rocks++;
      if (without.depthAt(rock.x, rock.y) - chart.depthAt(rock.x, rock.y) < rock.height / 2) missedRocks++;
    }
    assert.ok(real.soundings.length === 0, "the real seafloor isn't made of soundings");
  }
  assert.ok(missedRocks > rocks * 0.6, `only ${missedRocks} of ${rocks} rocks were missed`);
});

test("the fairness check rejects a submarine too quiet and too far away to hear", () => {
  const map = maps.find((m) => m.goal === "sub")!;
  const start = map.scenario.vessels[0];
  const check = (world: World) => checkSubmarine(world, new Routes(world.terrain, start), "enemy");
  assert.equal(check(new World(map.scenario)), null, "the map as made is fair");
  // The same map in the roughest sea, whose noise covers the submarine.
  const silent = new World({ ...map.scenario, seaState: 6 });
  silent.getVessel("enemy").noise.broadbandAt5KnotsDb -= 30;
  silent.getVessel("enemy").noise.machineryFloorDb -= 30;
  assert.notEqual(check(silent), null, "a silent submarine must be rejected");
});

test("the briefing describes the place but gives no secrets away", () => {
  for (const map of allMaps) {
    const mission = missionFor(map);
    if ("id" in mission.target) assert.deepEqual([mission.target.id], map.targetIds);
    if ("ids" in mission.target) assert.deepEqual(mission.target.ids, map.targetIds);
    const told = [mission.title, mission.randomMap!.orders, ...describeMap(map).map((f) => f.text)].join(" ");
    assert.doesNotMatch(told, /undefined|NaN/);
    assert.doesNotMatch(told, /whale|shrimp|merchant|ferry|fishing|layer/i, `${formatCode(map)}: ${told}`);
  }
});

test("some fishing boats stop to work their gear, and those of the hand-built missions never do", () => {
  const stops = (stopChance?: number) => {
    const boat = new WanderController({
      centerX: 0, centerY: 0, radius: 1e6, minKnots: 3, maxKnots: 8, seed: 5, stopChance,
    }); // prettier-ignore
    const vessel = { x: 0, y: 0, depth: 3, orders: { headingDeg: 0, speedKnots: 5 } };
    let stopped = 0;
    for (let i = 0; i < 400; i++) {
      boat.update(vessel as never, 100);
      if (vessel.orders.speedKnots === 0) stopped++;
    }
    return stopped / 400;
  };
  assert.equal(stops(), 0);
  const share = stops(0.4);
  assert.ok(share > 0.25 && share < 0.55, `stopped ${share} of the time`);
});

test("identify every contact: only a complete, correct list wins, and the answer never says which is wrong", () => {
  const map = maps.find((m) => m.goal === "contacts")!;
  const game = new Game(missionFor(map), createRandom(1));
  game.mission.state = "running";
  assert.deepEqual([game.mission.reportContacts([]).right, game.mission.state], [0, "running"], "an empty log");
  const played = playRandomMap(map, 1);
  assert.ok(played.won);
});

test("freeplay has nothing to win, but a report says whether something is there", () => {
  const map = maps.find((m) => m.goal === "free" && (m.scenario.wrecks?.length ?? 0) > 0)!;
  const game = new Game(missionFor(map), createRandom(1));
  game.mission.state = "running";
  const wreck = map.scenario.wrecks![0];
  assert.equal(game.mission.report(wreck.x + 300, wreck.y).found, true);
  assert.equal(game.mission.report(wreck.x + 3_000, wreck.y).found, false);
  assert.equal(game.mission.state, "running", "finding something must not end freeplay");
  // About half the maps should have something to find, and some nothing.
  const free = maps.filter((m) => m.goal === "free");
  const withSomething = free.filter((m) => m.scenario.wrecks || m.scenario.vessels.some((v) => v.id === "enemy"));
  assert.ok(
    withSomething.length > 5 && withSomething.length < free.length,
    `${withSomething.length} of ${free.length}`,
  );
});

// The full measurement is scripts/play-random-maps.ts; these few keep every later change honest.
/** Plays each of these maps with the scripted player, which must win without touching the seafloor. */
function mustWin(goal: Goal, seeds: number[], size: MapSize = "standard"): void {
  for (const seed of seeds) {
    const code = formatCode({ goal, size, seed });
    const game = playRandomMap(generateMap({ goal, size, seed }), seed);
    assert.ok(game.won, `${code}: not found in ${game.minutes.toFixed(0)} minutes and ${game.reports} reports`);
    assert.ok(!game.ranAground, `${code}: the scripted player ran aground`);
  }
}

test("a scripted player wins random wreck maps using only the instruments", () => mustWin("wreck", [1, 2]));

test("a scripted player wins random submarine maps using only the instruments", () => mustWin("sub", [1, 3, 5, 8]));

test("a scripted player wins Large submarine maps too", () => mustWin("sub", [1, 2, 3], "large"));
