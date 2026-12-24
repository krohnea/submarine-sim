/**
 * sensors.test.ts — automatic checks for the sonar, navigation and mission rules.
 *
 * Plain-language summary:
 *   Checks that the sonar hears what physics says it should: louder when
 *   close, quieter across the layer or behind terrain, deafened by your own
 *   speed, blind behind you, and pointing the right way. Also checks that dead
 *   reckoning drifts with the current, that reports are judged fairly, and
 *   that giving up ends only a mission that is under way.
 *   Run with:  npm test
 */

import assert from "node:assert/strict";
import { test } from "node:test";
import { Mission } from "../src/game/mission.ts";
import { MISSIONS } from "../src/game/missions.ts";
import { ACOUSTICS, addDecibels, thorpAbsorptionDbPerKm } from "../src/sensors/acoustics.ts";
import { DeadReckoning } from "../src/sensors/navigation.ts";
import { PassiveSonar } from "../src/sensors/passive-sonar.ts";
import { BEARING_BINS } from "../src/sensors/sonar-array.ts";
import { CIRCLING_SUB_SCENARIO, World, bearingTo, headingDifference } from "../src/world/index.ts";

/** A world with both subs placed by hand in open deep water, nothing in between. */
function openWaterSetup(rangeMetres: number, playerDepth = 250) {
  const world = new World(CIRCLING_SUB_SCENARIO);
  const player = world.getVessel("player");
  const enemy = world.getVessel("enemy");
  Object.assign(player, { x: 19_000, y: 9_000, depth: playerDepth, headingDeg: 0, speedMps: 2 });
  Object.assign(enemy, { x: 19_000, y: 9_000 + rangeMetres, depth: 250 });
  // Fixed "random" numbers so results repeat exactly.
  const sonar = new PassiveSonar(world, "player", () => 0.5);
  return { world, player, enemy, sonar };
}

test("decibels add by power: two equal sounds are 3 dB louder", () => {
  assert.ok(Math.abs(addDecibels(60, 60) - 63.01) < 0.01);
});

test("Thorp absorption at 1 kHz is about 0.07 dB per km", () => {
  assert.ok(Math.abs(thorpAbsorptionDbPerKm(1) - 0.069) < 0.005);
});

test("a contact gets quieter with range: about 6 dB per doubling up close", () => {
  const near = openWaterSetup(1_000);
  const far = openWaterSetup(2_000);
  const drop = near.sonar.signalExcessDb(near.enemy) - far.sonar.signalExcessDb(far.enemy);
  // Spherical spreading is 6.0 dB; the surface and seafloor bounces add a little.
  assert.ok(drop > 4 && drop < 8, `dropped ${drop.toFixed(2)} dB`);
  const veryFar = openWaterSetup(8_000);
  assert.ok(far.sonar.signalExcessDb(far.enemy) - veryFar.sonar.signalExcessDb(veryFar.enemy) > 6);
});

test("the layer hides a deep contact from a shallow listener (at range)", () => {
  const same = openWaterSetup(4_000, 250);
  const across = openWaterSetup(4_000, 40);
  const loss = same.sonar.signalExcessDb(same.enemy) - across.sonar.signalExcessDb(across.enemy);
  assert.ok(loss > 4, `layer cost ${loss.toFixed(1)} dB`);
});

test("terrain between the subs cuts the signal", () => {
  const { world, player, enemy, sonar } = openWaterSetup(4_000);
  const mount = CIRCLING_SUB_SCENARIO.seamounts[0];
  Object.assign(player, { x: mount.x - 3_000, y: mount.y, depth: 150, headingDeg: 90 });
  Object.assign(enemy, { x: mount.x + 3_000, y: mount.y, depth: 150 });
  assert.ok(world.soundPath(player, enemy).terrain.blocked);
  const blocked = sonar.signalExcessDb(enemy);
  Object.assign(player, { y: mount.y + 6_000 });
  Object.assign(enemy, { y: mount.y + 6_000 });
  assert.ok(sonar.signalExcessDb(enemy) - blocked > 15);
});

test("going fast deafens your own sonar", () => {
  const { player, sonar } = openWaterSetup(4_000);
  player.speedMps = 3 * 0.5144;
  const slow = sonar.noiseBudget();
  player.speedMps = 18 * 0.5144;
  const fast = sonar.noiseBudget();
  assert.ok(slow.selfDeafeningDb < 1, "slow is quiet");
  assert.ok(fast.selfDeafeningDb > 10, "fast is loud");
});

test("the sonar is nearly deaf directly behind (the baffles)", () => {
  const { player, enemy, sonar } = openWaterSetup(4_000);
  const ahead = sonar.signalExcessDb(enemy);
  player.headingDeg = 180; // enemy is now dead astern
  assert.equal(ahead - sonar.signalExcessDb(enemy), ACOUSTICS.baffleLossDb);
});

test("the waterfall's brightest slice points at the contact", () => {
  const { player, enemy, sonar } = openWaterSetup(3_000);
  Object.assign(enemy, { x: player.x + 2_000, y: player.y + 2_000 });
  const sweep = sonar.sweep();
  assert.equal(sweep.levels.length, BEARING_BINS);
  let best = 0;
  for (let i = 1; i < BEARING_BINS; i++) if (sweep.levels[i] > sweep.levels[best]) best = i;
  const truth = bearingTo(player, enemy);
  assert.ok(Math.abs(headingDifference(truth, best + 0.5)) <= 1, `peak ${best}, truth ${truth.toFixed(1)}`);
  assert.ok(sweep.levels[best] > 5, "contact is well above the noise at this range");
});

test("from the start position the enemy is faint, and only below the layer", () => {
  const world = new World(CIRCLING_SUB_SCENARIO);
  const sonar = new PassiveSonar(world, "player", () => 0.5);
  const player = world.getVessel("player");
  const enemy = world.getVessel("enemy");
  assert.ok(sonar.signalExcessDb(enemy) < -5, "inaudible at 50 m");
  player.depth = 150;
  const below = sonar.signalExcessDb(enemy);
  assert.ok(below > -3 && below < 6, `faint at 150 m: ${below.toFixed(1)} dB`);
});

test("dead reckoning drifts with the current it cannot sense", () => {
  const world = new World(CIRCLING_SUB_SCENARIO);
  const player = world.getVessel("player");
  const dr = new DeadReckoning({ x: player.x, y: player.y });
  world.tickListeners.push((_w, dt) => dr.update(dt, player));
  world.advance(3600);
  const error = Math.hypot(player.x - dr.x, player.y - dr.y);
  // 0.3 knots for an hour is about 556 m.
  assert.ok(Math.abs(error - 556) < 5, `drift ${error.toFixed(0)} m`);
});

test("a report counts only if it's close to where the enemy really is", () => {
  const world = new World(CIRCLING_SUB_SCENARIO);
  const enemy = world.getVessel("enemy");
  const mission = new Mission(world, MISSIONS.circling);
  const SUCCESS_RADIUS_METRES = MISSIONS.circling.successRadiusMetres;
  assert.equal(mission.report(enemy.x + SUCCESS_RADIUS_METRES * 2, enemy.y).found, false);
  assert.equal(mission.state, "briefing");
  assert.equal(mission.report(enemy.x + SUCCESS_RADIUS_METRES * 0.5, enemy.y).found, true);
  assert.equal(mission.state, "found");
  assert.equal(mission.reports.length, 2);
});

test("giving up ends a running mission, and only a running one", () => {
  const mission = new Mission(new World(CIRCLING_SUB_SCENARIO), MISSIONS.circling);
  mission.giveUp();
  assert.equal(mission.state, "briefing", "not started yet: nothing to give up");
  mission.state = "running";
  mission.giveUp();
  assert.equal(mission.state, "gaveUp");
});
