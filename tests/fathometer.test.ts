/**
 * fathometer.test.ts — checks the echo sounder behaves like a real
 * single-beam sounder with a 30 degree cone.
 *
 * Plain-language summary:
 *   The fathometer shows the distance to the NEAREST echo anywhere in its
 *   beam, not just the point straight down. These tests build small test
 *   seafloors (flat, sloping, one rock, one wreck) and check:
 *     - over a flat bottom it reads the depth straight down;
 *     - on a slope it reads shallower than straight down, from the up-slope side;
 *     - a rock inside the beam's footprint shows up, one outside it doesn't;
 *     - a wreck just off to the side shows up before you're over it;
 *     - the footprint is 2 x depth x tan(15 deg) wide (about 0.54 x depth).
 */

import assert from "node:assert/strict";
import { test } from "node:test";

import { FATHOMETER, Fathometer, nearestEcho } from "../src/sensors/fathometer.ts";
import { TREASURE_HUNT_SCENARIO, World } from "../src/world/index.ts";
import type { Scenario } from "../src/world/scenario.ts";

const TAN_HALF = Math.tan(((FATHOMETER.beamWidthDeg / 2) * Math.PI) / 180);

/** A plain test seafloor: no ridges, bumps, tide or traffic; depth runs from west to east edge. */
function testWorld(west: number, east: number, extra: Partial<Scenario> = {}): World {
  return new World({
    ...TREASURE_HUNT_SCENARIO,
    baseDepthWest: west,
    baseDepthEast: east,
    roughnessAmplitude: 0,
    ridges: [],
    seamounts: [],
    canyons: [],
    outcrops: [],
    wrecks: [],
    tide: undefined,
    ...extra,
  });
}

test("over a flat bottom the fathometer reads straight down, with a footprint about 0.54 x depth wide", () => {
  const world = testWorld(300, 300);
  const keel = 100;
  const echo = nearestEcho(world, 12_000, 12_000, keel);
  const straightDown = world.terrain.depthAt(12_000, 12_000) - keel;
  assert.ok(Math.abs(echo.range - straightDown) < 0.01);
  assert.ok(Math.abs((2 * echo.footprintRadius) / straightDown - 2 * TAN_HALF) < 1e-9);
  assert.ok(Math.abs(2 * TAN_HALF - 0.536) < 0.001);
});

test("on a slope the fathometer reads shallower than straight down, from the up-slope side", () => {
  // Shallow in the west, deep in the east.
  const world = testWorld(100, 2_500);
  const keel = 50;
  const echo = nearestEcho(world, 12_000, 12_000, keel);
  const straightDown = world.terrain.depthAt(12_000, 12_000) - keel;
  assert.ok(echo.range < straightDown - 0.5, `${echo.range} vs ${straightDown}`);
  assert.ok(echo.echo.dx < 0, "the nearest echo is on the shallow (west) side");
});

test("a rock inside the footprint shows up; one outside it does not", () => {
  const keel = 60;
  const rock = { x: 12_000, y: 12_000, radius: 15, height: 30, charted: false };
  // 240 m of water under the keel: the footprint is about 64 m in radius.
  const world = testWorld(300, 300, { outcrops: [rock] });
  const flat = 300 - keel;
  const near = nearestEcho(world, 12_000 - 40, 12_000, keel);
  assert.ok(near.range < flat - 5, `rock 40 m to the side should read shallower: ${near.range}`);
  const far = nearestEcho(world, 12_000 - 150, 12_000, keel);
  assert.ok(Math.abs(far.range - flat) < 0.5, `rock 150 m away is outside the beam: ${far.range}`);
});

test("a wreck just off to the side shows up before you are over it, and reads its top when right over it", () => {
  const wreck = {
    id: "wreck",
    name: "test wreck",
    x: 12_000,
    y: 12_000,
    headingDeg: 0,
    lengthMetres: 80,
    beamMetres: 12,
    heightMetres: 12,
    charted: false,
  };
  const world = testWorld(200, 200, { wrecks: [wreck] as Scenario["wrecks"] });
  const keel = 60;
  // 25 m east of the hull's side: not over it, but well inside the ~37 m footprint.
  const beside = nearestEcho(world, 12_000 + 6 + 25, 12_000, keel);
  assert.equal(beside.echo.from, "wreck");
  assert.ok(beside.range < 200 - keel - 5);
  const fathometer = new Fathometer(world, "player");
  const own = world.getVessel("player");
  Object.assign(own, { x: 12_000, y: 12_000, depth: keel - own.performance.keelOffsetMetres });
  const over = fathometer.sound();
  assert.equal(over.echoFrom, "wreck");
  assert.ok(Math.abs(over.underKeelMetres - (world.getWreck("wreck").topDepth - keel)) < 0.01);
  assert.ok(over.echoOffsetMetres < 0.01);
});
