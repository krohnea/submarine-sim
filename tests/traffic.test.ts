/**
 * traffic.test.ts — checks for the civilian ships (merchant ship and fishing boats).
 *
 * Plain-language summary:
 *   - The merchant ship sails its lane in a straight line, and turns back
 *     at the far end.
 *   - Fishing boats stay roughly inside their fishing patch and change course
 *     now and then.
 *   - Neither kind ever dives.
 *   - Their noise matches the published levels the hull file is built on, and
 *     they show on the waterfall at their true bearing.
 *   Run with:  npm test
 */

import assert from "node:assert/strict";
import { test } from "node:test";
import { Game } from "../src/game/game.ts";
import { MISSIONS } from "../src/game/missions.ts";
import { BEARING_BINS } from "../src/sensors/sonar-array.ts";
import { TransitController, WanderController, createRandom, headingDifference } from "../src/world/index.ts";

test("merchant ship holds a steady course along its lane and never dives", () => {
  const game = new Game(MISSIONS.circling, () => 0.5);
  const ship = game.world.getVessel("merchant");
  game.world.advance(60);
  const course = ship.headingDeg;
  for (let i = 0; i < 30; i++) {
    game.world.advance(60);
    assert.ok(Math.abs(headingDifference(course, ship.headingDeg)) < 2, `heading ${ship.headingDeg}`);
    assert.equal(ship.depth, 6);
  }
  // 12 knots for 31 minutes is about 11.5 km.
  assert.ok(Math.abs(ship.speedKnots - 12) < 0.1);
});

test("merchant ship turns back at the end of the lane", () => {
  const c = new TransitController({ x: 0, y: 0 }, { x: 10_000, y: 0 }, 12);
  const game = new Game(MISSIONS.circling, () => 0.5);
  const ship = game.world.getVessel("merchant");
  ship.x = 9_800;
  ship.y = 0;
  c.update(ship);
  assert.equal(c.to.x, 0, "now heading back to the start");
  assert.ok(Math.abs(headingDifference(270, ship.orders.headingDeg)) < 1);
});

test("fishing boats stay near their patch and change course", () => {
  const game = new Game(MISSIONS.treasure, () => 0.5);
  const boat = game.world.getVessel("fishing-1");
  const c = game.world.controllers.get("fishing-1") as WanderController;
  const headings = new Set<number>();
  let furthest = 0;
  for (let i = 0; i < 240; i++) {
    game.world.advance(30); // two hours in all
    headings.add(Math.round(boat.orders.headingDeg));
    furthest = Math.max(furthest, Math.hypot(boat.x - c.centerX, boat.y - c.centerY));
    assert.ok(boat.speedKnots <= 8.01);
    assert.equal(boat.depth, 3);
  }
  assert.ok(headings.size >= 5, `only ${headings.size} different courses`);
  assert.ok(furthest < c.radius + 800, `strayed ${furthest.toFixed(0)} m from the middle`);
});

test("ship noise matches the published levels used in hulls.ts", () => {
  const game = new Game(MISSIONS.circling, () => 0.5);
  const merchant = game.world.getVessel("merchant").noiseSignature(game.world.water);
  // About 161 dB in our 300-3,000 Hz band at 12 kn (NRC 2003, Table 2-3, plus the band sum),
  // give or take the class's +/-2 dB ship-to-ship spread.
  assert.ok(Math.abs(merchant.broadbandDb - 161) < 2.5, `merchant ${merchant.broadbandDb.toFixed(1)} dB`);
  const boat = game.world.getVessel("fishing-1");
  boat.speedMps = (8 * 1852) / 3600;
  const fishing = boat.noiseSignature(game.world.water);
  assert.ok(Math.abs(fishing.broadbandDb - 141) < 2.5, `fishing ${fishing.broadbandDb.toFixed(1)} dB`);
  // The merchant's engine hum is locked to its shaft: shaft turns per second x 6 cylinders (this ship's own; the class has 5 or 6).
  const shaftHz = game.world.getVessel("merchant").shaftRatesHz()[0];
  const firing = merchant.tonals.find((t) => t.label.startsWith("engine firing"));
  assert.ok(firing && Math.abs(firing.hz - shaftHz * 6) < 0.01, `firing ${firing?.hz}`);
  assert.ok(shaftHz * 60 >= 80 && shaftHz * 60 <= 100, `shaft ${shaftHz * 60} rpm, class range 80-100 at 12 kn`);
});

test("the merchant ship shows on the waterfall at its true bearing", () => {
  const game = new Game(MISSIONS.circling, createRandom(7));
  game.world.advance(600);
  const truth = game.world.soundPath(game.own, game.world.getVessel("merchant")).bearingDeg;
  const power = new Float64Array(BEARING_BINS);
  for (const sweep of game.sweeps.slice(0, 10)) sweep.levels.forEach((db, i) => (power[i] += 10 ** (db / 10)));
  let best = 0;
  for (let i = 1; i < BEARING_BINS; i++) if (power[i] > power[best]) best = i;
  assert.ok(Math.abs(headingDifference(truth, best + 0.5)) <= 3, `loudest ${best + 0.5}, truth ${truth.toFixed(1)}`);
});
