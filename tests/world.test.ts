/**
 * world.test.ts — automatic checks that the hidden world behaves like the real thing.
 *
 * Plain-language summary:
 *   Each test sets up a situation and checks the answer against a known
 *   value (for example, a textbook sound-speed figure) or a rule the world
 *   must always follow (for example, "the enemy stays on its circle").
 *   Run them with:  npm test
 *   If any check fails, the command prints which one and why.
 */

import assert from "node:assert/strict";
import { test } from "node:test";
import {
  CIRCLING_SUB_SCENARIO,
  World,
  bearingTo,
  headingDifference,
  mackenzieSoundSpeed,
  normalizeHeading,
  type Scenario,
} from "../src/world/index.ts";

const freshWorld = (scenario: Scenario = CIRCLING_SUB_SCENARIO) => new World(scenario);

test("sound speed matches Mackenzie's published check value", () => {
  // Mackenzie (1981): T = 25 C, S = 35 ppt, D = 1000 m gives 1550.744 m/s.
  assert.ok(Math.abs(mackenzieSoundSpeed(25, 35, 1000) - 1550.744) < 0.01);
});

test("water pressure grows about 1 bar per 10 m of depth", () => {
  const world = freshWorld();
  const barAt100m = world.water.pressureAt(100) / 100;
  // 1 bar of air + about 10 bar of seawater.
  assert.ok(barAt100m > 10.9 && barAt100m < 11.2, `got ${barAt100m}`);
});

test("water has a mixed layer, a thermocline, and sound speed peaks at the layer", () => {
  const world = freshWorld();
  const w = world.water;
  assert.equal(w.temperatureAt(0), w.temperatureAt(50), "mixed layer has one temperature");
  assert.ok(w.temperatureAt(200) < w.temperatureAt(50) - 5, "thermocline is much colder below");
  const sld = w.sonicLayerDepth;
  assert.ok(Math.abs(sld - CIRCLING_SUB_SCENARIO.water.mixedLayerDepth) <= 2, `sonic layer at ${sld} m`);
  assert.ok(w.soundSpeedAt(sld) > w.soundSpeedAt(0), "sound speeds up with pressure in the mixed layer");
  assert.ok(w.soundSpeedAt(sld) > w.soundSpeedAt(250), "and slows below the thermocline");
  assert.ok(w.isAcrossLayer(50, 250), "a sub at 50 m and one at 250 m are on opposite sides");
  assert.ok(!w.isAcrossLayer(250, 300), "two deep subs are on the same side");
});

test("the same seed always builds the same seafloor", () => {
  const a = freshWorld().terrain;
  const b = freshWorld().terrain;
  assert.deepEqual(a.depths, b.depths);
});

test("a different seed changes the small bumps but keeps the big features", () => {
  const a = freshWorld().terrain;
  const b = freshWorld({ ...CIRCLING_SUB_SCENARIO, seed: 7 }).terrain;
  assert.notDeepEqual(a.depths, b.depths);
  const mount = CIRCLING_SUB_SCENARIO.seamounts[0];
  assert.ok(Math.abs(a.depthAt(mount.x, mount.y) - b.depthAt(mount.x, mount.y)) < 20);
});

test("seafloor features are where the scenario puts them", () => {
  const t = freshWorld().terrain;
  const mount = CIRCLING_SUB_SCENARIO.seamounts[0];
  assert.ok(t.depthAt(mount.x, mount.y) < 100, "seamount summit is shallow");
  assert.equal(t.bottomTypeAt(mount.x, mount.y), 2, "seamount summit is bare rock");
  assert.ok(t.depthAt(20_000, 12_000) > 450, "the eastern basin is deep");
  assert.ok(t.minDepth >= CIRCLING_SUB_SCENARIO.minimumDepth);
});

test("a ridge or seamount blocks a straight line; open water does not", () => {
  const t = freshWorld().terrain;
  const mount = CIRCLING_SUB_SCENARIO.seamounts[0];
  const west = { x: mount.x - 3_000, y: mount.y, depth: 150 };
  const east = { x: mount.x + 3_000, y: mount.y, depth: 150 };
  assert.ok(t.checkLine(west, east).blocked, "seamount is in the way");
  const a = { x: 18_000, y: 10_000, depth: 100 };
  const b = { x: 20_000, y: 13_000, depth: 100 };
  assert.ok(!t.checkLine(a, b).blocked, "deep basin is clear");
});

test("the enemy sub keeps driving its circle for two hours", () => {
  const world = freshWorld();
  const enemy = world.getVessel("enemy");
  const spec = CIRCLING_SUB_SCENARIO.vessels.find((v) => v.id === "enemy")!;
  assert.equal(spec.controller.kind, "circle");
  if (spec.controller.kind !== "circle") return;
  const { centerX, centerY, radius } = spec.controller;
  for (let minute = 0; minute < 120; minute++) {
    world.advance(60);
    const r = Math.hypot(enemy.x - centerX, enemy.y - centerY);
    // Within 60 m: at its slow 4.5 kn patrol speed the autopilot wanders a little more.
    assert.ok(Math.abs(r - radius) < 60, `minute ${minute}: ${r.toFixed(0)} m from centre`);
    assert.ok(!enemy.grounded);
    assert.ok(Math.abs(enemy.speedKnots - spec.speedKnots) < 0.1);
  }
});

test("a sub turns, changes depth and speed toward its orders at realistic rates", () => {
  const world = freshWorld();
  const player = world.getVessel("player");
  player.orders = { speedKnots: 10, headingDeg: 150, rudderDeg: null, depth: 120, planesDeg: null };
  world.advance(5);
  assert.ok(player.depth < 60, "can't drop 70 m in 5 seconds");
  world.advance(180);
  assert.ok(Math.abs(headingDifference(player.headingDeg, 150)) < 1, `heading ${player.headingDeg}`);
  assert.ok(Math.abs(player.depth - 120) < 3, `depth ${player.depth}`);
  assert.ok(Math.abs(player.speedKnots - 10) < 0.1, `speed ${player.speedKnots}`);
});

test("a fixed rudder turns the sub at a rate set by rudder angle and speed", () => {
  const world = freshWorld();
  const player = world.getVessel("player");
  player.speedMps = 8 * 0.5144;
  player.orders = { speedKnots: 8, headingDeg: 0, rudderDeg: 15, depth: 50, planesDeg: null };
  // Start with the rudder already at the ordered angle (its swing is tested separately).
  player.rudderAngleDeg = 15;
  const start = player.headingDeg;
  world.advance(10);
  // Half rudder at full-rudder speed: 1 degree per second, to the right.
  assert.ok(Math.abs(headingDifference(start, player.headingDeg) - 10) < 0.5, `turned ${player.headingDeg - start}`);
  player.orders.rudderDeg = -30;
  world.advance(20); // let the rudder swing over (45° at 2.5°/s = 18 s)
  const mid = player.headingDeg;
  world.advance(10);
  assert.ok(Math.abs(headingDifference(mid, player.headingDeg) + 20) < 0.5, "full left rudder: 2 degrees per second");
});

test("left and right rudder turn equally fast", () => {
  const turnWith = (rudderDeg: number) => {
    const world = freshWorld();
    const player = world.getVessel("player");
    player.speedMps = 10 * 0.5144;
    player.orders = { speedKnots: 10, headingDeg: 0, rudderDeg, depth: 50, planesDeg: null };
    const start = player.headingDeg;
    world.advance(20);
    return headingDifference(start, player.headingDeg);
  };
  for (const angle of [5, 15, 30]) {
    const right = turnWith(angle);
    const left = turnWith(-angle);
    assert.ok(right > 0 && left < 0);
    assert.ok(Math.abs(right + left) < 1e-6, `${angle} deg: right ${right}, left ${left}`);
  }
});

test("diving planes change depth both ways at a rate set by angle and speed", () => {
  const world = freshWorld();
  const player = world.getVessel("player");
  player.speedMps = 8 * 0.5144;
  player.depth = 150;
  player.orders = { speedKnots: 8, headingDeg: 0, rudderDeg: null, depth: 150, planesDeg: 20 };
  // Start with the planes already at the ordered angle (their swing is tested separately).
  player.planesAngleDeg = 20;
  world.advance(10);
  assert.ok(Math.abs(player.depth - 165) < 0.5, `full dive: ${player.depth.toFixed(1)} m`);
  player.orders.planesDeg = -10;
  world.advance(12); // let the planes swing over (30° at 2.5°/s = 12 s)
  const mid = player.depth;
  world.advance(10);
  assert.ok(Math.abs(player.depth - (mid - 7.5)) < 0.5, `half rise: ${(player.depth - mid).toFixed(1)} m`);
  // Planes need water flowing past them: stopped, they do nothing.
  player.speedMps = 0;
  player.orders.speedKnots = 0;
  const before = player.depth;
  world.advance(10);
  assert.ok(Math.abs(player.depth - before) < 0.01);
});

test("the rudder and planes swing to their orders at 2.5° per second, not instantly", () => {
  const world = freshWorld();
  const player = world.getVessel("player");
  player.speedMps = 10 * 0.5144;
  player.orders = { speedKnots: 10, headingDeg: 0, rudderDeg: 30, depth: 150, planesDeg: 20 };
  const startHeading = player.headingDeg;
  world.advance(4.05); // a hair over 4 s so float rounding can't drop the last 0.1 s tick
  // Ordered at once, but the gear has only moved 4 s x 2.5°/s = 10° so far.
  assert.equal(player.orderedRudderDeg, 30);
  assert.ok(Math.abs(player.rudderAngleDeg - 10) < 0.01, `rudder ${player.rudderAngleDeg}`);
  assert.equal(player.orderedPlanesDeg, 20);
  assert.ok(Math.abs(player.planesAngleDeg - 10) < 0.01, `planes ${player.planesAngleDeg}`);
  // The sub answers late: less turn than full rudder from the start would give (8°).
  assert.ok(headingDifference(startHeading, player.headingDeg) < 4);
  world.advance(10);
  assert.equal(player.rudderAngleDeg, 30);
  assert.equal(player.planesAngleDeg, 20);
  // Hard over the other way: full right to full left takes 60° / 2.5°/s = 24 s.
  player.orders.rudderDeg = -30;
  world.advance(23);
  assert.ok(player.rudderAngleDeg > -30, "not there yet after 23 s");
  world.advance(1.1);
  assert.equal(player.rudderAngleDeg, -30);
});

test("on autopilot the rudder and planes also lag, and a 90° turn still ends without overshoot", () => {
  const world = freshWorld();
  const player = world.getVessel("player");
  player.speedMps = 10 * 0.5144;
  const target = normalizeHeading(player.headingDeg + 90);
  player.orders = { speedKnots: 10, headingDeg: target, rudderDeg: null, depth: 100, planesDeg: null };
  world.advance(2);
  assert.ok(player.orderedRudderDeg > player.rudderAngleDeg, "the order runs ahead of the rudder");
  assert.ok(player.orderedPlanesDeg > player.planesAngleDeg, "the order runs ahead of the planes");
  let overshoot = 0;
  for (let t = 0; t < 120; t++) {
    world.advance(1);
    overshoot = Math.max(overshoot, -headingDifference(player.headingDeg, target));
  }
  assert.ok(overshoot < 0.5, `overshoot ${overshoot.toFixed(1)}°`);
  assert.ok(Math.abs(headingDifference(player.headingDeg, target)) < 0.5);
  assert.ok(Math.abs(player.depth - 100) < 1, `depth ${player.depth.toFixed(1)}`);
});

test("holding a steady course, the autopilot leaves the rudder still (no hunting)", () => {
  const world = freshWorld();
  const player = world.getVessel("player");
  player.orders = { speedKnots: 12, headingDeg: 90, rudderDeg: null, depth: 100, planesDeg: null };
  world.advance(300); // finish the turn
  let moves = 0;
  let last = player.rudderAngleDeg;
  for (let i = 0; i < 600; i++) {
    world.advance(0.1);
    if (player.rudderAngleDeg !== last) moves++;
    last = player.rudderAngleDeg;
  }
  assert.equal(moves, 0, `rudder moved on ${moves} of 600 ticks`);
  assert.ok(Math.abs(headingDifference(player.headingDeg, 90)) < 0.1);
});

test("the current pushes a stopped sub along", () => {
  const world = freshWorld();
  const player = world.getVessel("player");
  player.speedMps = 0;
  player.orders.speedKnots = 0;
  const startX = player.x;
  world.advance(600);
  // 0.3 knots east for 10 minutes is about 93 m.
  assert.ok(Math.abs(player.x - startX - 92.6) < 2, `drifted ${(player.x - startX).toFixed(1)} m`);
});

test("driving into the seamount runs aground and logs it", () => {
  const world = freshWorld();
  const player = world.getVessel("player");
  const mount = CIRCLING_SUB_SCENARIO.seamounts[0];
  player.x = mount.x - 2_500;
  player.y = mount.y;
  player.depth = 120;
  player.headingDeg = 90;
  player.orders = { speedKnots: 8, headingDeg: 90, rudderDeg: null, depth: 120, planesDeg: null };
  world.advance(20 * 60);
  assert.ok(player.grounded, "sub is aground");
  assert.equal(player.speedKnots, 0);
  assert.match(world.events.at(-1)?.message ?? "", /ran aground/);
  // Blowing up to a shallower depth frees it.
  player.orders.depth = 40;
  world.advance(30);
  assert.ok(!player.grounded);
});

test("going faster is louder, and deep water delays cavitation", () => {
  const world = freshWorld();
  const player = world.getVessel("player");
  player.speedMps = 5 * 0.5144;
  const slow = player.noiseSignature(world.water).broadbandDb;
  player.speedMps = 10 * 0.5144;
  const fast = player.noiseSignature(world.water);
  assert.ok(fast.broadbandDb - slow > 14, "10 kn is about 15 dB louder than 5 kn");
  player.depth = 20;
  const shallowOnset = player.cavitationOnsetKnots(world.water);
  player.depth = 300;
  assert.ok(player.cavitationOnsetKnots(world.water) > shallowOnset * 2);
  player.depth = 20;
  player.speedMps = 15 * 0.5144;
  assert.ok(player.noiseSignature(world.water).cavitating, "15 kn at 20 m cavitates");
});

test("sound path reports bearing, range, layer and travel time", () => {
  const world = freshWorld();
  const player = world.getVessel("player");
  const enemy = world.getVessel("enemy");
  const path = world.soundPath(player, enemy);
  assert.equal(path.bearingDeg, bearingTo(player, enemy));
  assert.ok(path.acrossLayer, "player starts above the layer, enemy below");
  // Roughly 1,500 m/s.
  assert.ok(Math.abs(path.slantRange / path.travelTimeSeconds - 1500) < 40);
});

test("simulation runs identically regardless of how time is chopped up", () => {
  const a = freshWorld();
  const b = freshWorld();
  a.advance(300);
  for (let i = 0; i < 3000; i++) b.advance(0.1);
  // Allow tiny rounding differences from adding many small numbers.
  const sa = a.snapshot().vessels[1];
  const sb = b.snapshot().vessels[1];
  assert.ok(Math.abs(sa.x - sb.x) < 0.5 && Math.abs(sa.y - sb.y) < 0.5);
});

test("a snapshot is plain data that survives a trip through JSON", () => {
  const world = freshWorld();
  world.advance(60);
  const snap = world.snapshot();
  assert.deepEqual(JSON.parse(JSON.stringify(snap)), snap);
});
