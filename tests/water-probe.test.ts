/**
 * water-probe.test.ts — checks the water probes read the simulated sea, and that Mission 3 works.
 *
 * Plain-language summary:
 *   The probes must report the hidden water where and when they were
 *   launched, wrong by no more than real probes are, stop at the seafloor or
 *   the end of their wire, and run out. Mission 3 must teach what it claims:
 *   the submarine too faint above the layer, clear below it, and the whole
 *   mission winnable from the screens alone.
 */

import assert from "node:assert/strict";
import { test } from "node:test";
import { Game } from "../src/game/game.ts";
import { MISSIONS, type MissionDefinition } from "../src/game/missions.ts";
import { lineSource, roundStep } from "../src/game/water-view.ts";
import { BEARING_BINS } from "../src/sensors/passive-sonar.ts";
import {
  PROBES,
  probeDepthAt,
  probeFallSeconds,
  WaterProbes,
  type ProbeKind,
  type ProbeReading,
} from "../src/sensors/water-probe.ts";
import { createRandom, degToRad, World } from "../src/world/index.ts";

/** Launch a probe on Mission 3's map and run it to its end. */
function probeAt(kind: ProbeKind, seed: number, place = { x: 10_000, y: 9_500 }, timeSeconds = 0) {
  const world = new World(MISSIONS.layer.scenario);
  const own = world.getVessel("player");
  Object.assign(own, place);
  world.timeSeconds = timeSeconds;
  const probes = new WaterProbes(world, own, createRandom(seed));
  const reading = probes.launch(kind, own)!;
  while (reading.phase !== "done") probes.update(1);
  return { reading, water: world.waterAt(own.x, own.y), seafloor: world.terrain.depthAt(own.x, own.y) };
}

/** Where a crew would put the layer: the first peak of the sound-speed line in the top 250 m. */
function layerFromGraph(r: ProbeReading): number {
  return r.samples.slice(0, 250).reduce((a, b) => (b.soundSpeed > a.soundSpeed ? b : a)).depth;
}

test("a probe falls by the published formula: 760 m in about two minutes", () => {
  assert.ok(Math.abs(probeDepthAt(60) - (6.691 * 60 - 0.00225 * 3_600)) < 1e-9);
  assert.ok(Math.abs(probeDepthAt(probeFallSeconds(760)) - 760) < 1e-6);
  assert.ok(probeFallSeconds(760) > 115 && probeFallSeconds(760) < 121, `${probeFallSeconds(760)} s`);
});

test("the temperature probe reports the true water, within the errors real probes have", () => {
  for (const seed of [1, 2, 3, 4, 5]) {
    const { reading, water } = probeAt("temperature", seed);
    for (const s of reading.samples) {
      // The true value anywhere within the depth error, plus the thermometer's own error.
      const slack = s.depth * PROBES.depthErrorFraction;
      const coldest = water.temperatureAt(s.depth + slack) - PROBES.temperatureErrorC;
      const warmest = water.temperatureAt(Math.max(0, s.depth - slack)) + PROBES.temperatureErrorC;
      assert.ok(s.temperature! >= coldest - 1e-6 && s.temperature! <= warmest + 1e-6, `seed ${seed}, ${s.depth} m`);
    }
  }
});

test("the sound-speed probe measures sound speed directly and gives no temperature", () => {
  const { reading, water } = probeAt("soundSpeed", 3);
  // In the evenly mixed top layer the depth error hardly matters: only the probe's own error is left.
  for (const s of reading.samples.slice(0, 90)) {
    assert.equal(s.temperature, null);
    assert.ok(Math.abs(s.soundSpeed - water.soundSpeedAt(s.depth)) < PROBES.soundSpeedErrorMps + 0.05, `${s.depth} m`);
  }
});

test("a probe stops at the seafloor, or at the end of its wire in deep water", () => {
  const shallow = probeAt("temperature", 1);
  assert.equal(shallow.reading.endedBy, "seafloor");
  assert.ok(Math.abs(shallow.reading.samples.length - shallow.seafloor) <= shallow.seafloor * 0.02 + 2);
  const deepScenario = { ...MISSIONS.layer.scenario, baseDepthWest: 1_200, baseDepthEast: 1_200, ridges: [] };
  const world = new World(deepScenario);
  for (const kind of ["temperature", "soundSpeed"] as const) {
    const probes = new WaterProbes(world, world.getVessel("player"), createRandom(1));
    const reading = probes.launch(kind, { x: 0, y: 0 })!;
    while (reading.phase !== "done") probes.update(1);
    assert.equal(reading.endedBy, "wire");
    assert.equal(reading.samples.at(-1)!.depth, PROBES.maxDepthMetres[kind]);
  }
});

test("the layer read off a probe follows the real layer from place to place and hour to hour", () => {
  const cases = [
    { place: { x: 1_000, y: 9_500 }, time: 0 },
    { place: { x: 23_000, y: 9_500 }, time: 0 },
    { place: { x: 10_000, y: 9_500 }, time: 4 * 3_600 },
  ].map(({ place, time }) => probeAt("temperature", 9, place, time));
  for (const { reading, water } of cases)
    assert.ok(Math.abs(layerFromGraph(reading) - water.sonicLayerDepth) <= 5, `true ${water.sonicLayerDepth} m`);
  // Deeper in the east than the west, as the map says.
  assert.ok(layerFromGraph(cases[1].reading) > layerFromGraph(cases[0].reading) + 10);
});

test("one probe in the water at a time, and the stock comes from the map and runs out", () => {
  const scenario = { ...MISSIONS.layer.scenario, probes: { temperature: 2, soundSpeed: 0 } };
  const game = new Game({ ...MISSIONS.layer, scenario }, createRandom(1));
  assert.equal(game.launchProbe("soundSpeed"), null);
  const first = game.launchProbe("temperature")!;
  assert.equal(first.label, "P1");
  assert.equal(game.launchProbe("temperature"), null, "the first is still in the water");
  game.world.advance(240);
  assert.equal(first.phase, "done");
  assert.equal(game.launchProbe("temperature")!.label, "P2");
  game.world.advance(240);
  assert.equal(game.launchProbe("temperature"), null, "none left");
});

test("a probe's chart mark is where you thought you were, not where you were", () => {
  const game = new Game(MISSIONS.layer, createRandom(1));
  game.world.advance(1_800); // half an hour of unseen current
  const p = game.launchProbe("temperature")!;
  assert.deepEqual([p.estimatedX, p.estimatedY], [game.navigation.x, game.navigation.y]);
  assert.ok(Math.hypot(p.trueX - p.estimatedX, p.trueY - p.estimatedY) > 50);
});

test("Mission 3: the submarine is too faint above the layer and clear below it", () => {
  const average = (depth: number) => {
    const game = new Game(MISSIONS.layer, createRandom(1));
    game.own.depth = depth;
    game.own.orders.depth = depth;
    game.own.orders.speedKnots = 0;
    let sum = 0;
    for (let i = 0; i < 20; i++) {
      sum += game.sonar.signalExcessDb(game.world.getVessel("enemy"));
      game.world.advance(30);
    }
    return sum / 20;
  };
  const above = average(50);
  const below = average(250);
  assert.ok(above < -2, `above the layer ${above.toFixed(1)} dB`);
  assert.ok(below > 5, `below the layer ${below.toFixed(1)} dB`);
});

test("Mission 3 ends only when both the layer and the submarine are found, in either order", () => {
  for (const layerFirst of [true, false]) {
    const game = new Game(MISSIONS.layer, createRandom(1));
    game.mission.state = "running";
    const probe = game.launchProbe("temperature")!;
    game.world.advance(240);
    const reportSub = () => {
      const enemy = game.mission.targetPosition();
      assert.ok(game.mission.report(enemy.x, enemy.y).found);
    };
    assert.equal(game.mission.reportLayer(probe, 60).confirmed, false, "60 m is Mission 2's layer, not this one");
    if (layerFirst) assert.ok(game.mission.reportLayer(probe, layerFromGraph(probe)).confirmed);
    else reportSub();
    assert.equal(game.mission.state, "running");
    if (layerFirst) reportSub();
    else game.mission.reportLayer(probe, layerFromGraph(probe));
    assert.equal(game.mission.state, "found");
  }
});

test("a player using only the probe, the sonar and the chart can win Mission 3", () => {
  // As in playthrough.test.ts: without the civilian ships, because this simple player follows the loudest sound.
  const quiet: MissionDefinition = {
    ...MISSIONS.layer,
    scenario: {
      ...MISSIONS.layer.scenario,
      vessels: MISSIONS.layer.scenario.vessels.filter((v) => v.side !== "neutral"),
    },
  };
  const game = new Game(quiet, createRandom(42));
  game.mission.state = "running";
  const orders = game.own.orders;
  const listen = (seconds: number) => {
    const power = new Float64Array(BEARING_BINS);
    game.onSweep = (sweep) => sweep.levels.forEach((db, i) => (power[i] += 10 ** (db / 10)));
    game.world.advance(seconds);
    const best = power.indexOf(Math.max(...power));
    return { bearing: best + 0.5, x: game.navigation.x, y: game.navigation.y };
  };

  const probe = game.launchProbe("temperature")!;
  game.world.advance(200);
  const layer = layerFromGraph(probe);
  assert.ok(game.mission.reportLayer(probe, layer).confirmed, `read ${layer} m`);

  orders.depth = layer + 130;
  game.world.advance(240);
  const first = listen(120);
  orders.headingDeg = 90;
  orders.speedKnots = 8;
  game.world.advance(1_200);
  orders.speedKnots = 4;
  orders.headingDeg = 0;
  game.world.advance(180);
  const second = listen(120);

  const a = [Math.sin(degToRad(first.bearing)), Math.cos(degToRad(first.bearing))];
  const b = [Math.sin(degToRad(second.bearing)), Math.cos(degToRad(second.bearing))];
  const det = -a[0] * b[1] + a[1] * b[0];
  const t = (-(second.x - first.x) * b[1] + (second.y - first.y) * b[0]) / det;
  const report = game.mission.report(first.x + a[0] * t, first.y + a[1] * t);
  assert.ok(report.found, `estimate was ${report.errorMetres.toFixed(0)} m from the submarine`);
  assert.equal(game.mission.state, "found");
  assert.ok(game.world.timeSeconds < 45 * 60, "within 45 minutes of mission time");
});

test("the graph's scales use round steps", () => {
  assert.equal(roundStep(200, 5), 50);
  assert.equal(roundStep(23, 6), 5);
  assert.equal(roundStep(0.9, 5), 0.2);
});

test("the graph says which lines were measured and which were calculated", () => {
  assert.equal(lineSource("temperature", "temperature"), "measured");
  assert.equal(lineSource("temperature", "soundSpeed"), "calculated");
  assert.equal(lineSource("soundSpeed", "soundSpeed"), "measured");
});
