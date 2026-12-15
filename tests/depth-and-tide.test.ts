/**
 * depth-and-tide.test.ts — checks for the pressure depth gauge, the tide and
 * the listening sector.
 *
 * Plain-language summary:
 *   1. The depth-from-pressure formula matches its published check value.
 *   2. The gauge reads close to (but not exactly) the true depth, and a depth
 *      order is held on the gauge.
 *   3. The tide rises and falls between 0 and its range every 12.42 hours,
 *      and chart depth + tide matches the real water depth at a charted spot.
 *   4. The wreck's seafloor moves with the tide too.
 *   5. A wide listening sector hears contacts inside it fully, but with less
 *      boost than a single beam; the narrowband sonar can be trained on one.
 *   Run with:  npm test
 */

import assert from "node:assert/strict";
import { test } from "node:test";
import { Game } from "../src/game/game.ts";
import { MISSIONS } from "../src/game/missions.ts";
import { ACOUSTICS } from "../src/sensors/acoustics.ts";
import { depthFromPressure } from "../src/sensors/depth-gauge.ts";
import { beamLossDb } from "../src/sensors/sonar-audio-model.ts";
import { M2_PERIOD_SECONDS, tideHeight, tideTrend } from "../src/world/index.ts";

test("depth from pressure matches the UNESCO check value (10,000 dbar at 30° = 9,712.653 m)", () => {
  assert.ok(Math.abs(depthFromPressure(10_000, 30) - 9712.653) < 0.01);
});

test("the depth gauge reads within 1 % of the true depth, and a depth order is held on the gauge", () => {
  const game = new Game(MISSIONS.circling, () => 0.5);
  for (const trueDepth of [50, 150, 250, 350]) {
    const reading = game.depthGauge.readingAt(trueDepth);
    assert.ok(Math.abs(reading - trueDepth) / trueDepth < 0.01, `${trueDepth} m reads ${reading.toFixed(2)} m`);
    // Turning a reading back into a true depth gets the same depth back.
    assert.ok(Math.abs(game.depthGauge.trueDepthForReading(reading) - trueDepth) < 0.01);
  }
  assert.equal(game.depthGauge.keelDepth() - game.depthGauge.hullCentreDepth(), game.own.performance.keelOffsetMetres);
});

test("the tide swings between 0 and its range every 12.42 hours", () => {
  const spec = { rangeMetres: 2, startHoursAfterHighWater: 0 };
  assert.ok(Math.abs(tideHeight(spec, 0) - 2) < 1e-9); // high water
  assert.ok(Math.abs(tideHeight(spec, M2_PERIOD_SECONDS / 2)) < 1e-9); // low water
  assert.ok(Math.abs(tideHeight(spec, M2_PERIOD_SECONDS) - 2) < 1e-9);
  assert.equal(tideTrend(spec, 1000), "falling");
  assert.equal(tideTrend(spec, M2_PERIOD_SECONDS / 2 + 1000), "rising");
  assert.equal(tideHeight(undefined, 1234), 0);
});

test("chart depth + tide = real water depth where the chart is right; the wreck's seafloor follows the tide", () => {
  const game = new Game(MISSIONS.treasure, () => 0.5);
  const world = game.world;
  // A spot on open seafloor near the start, away from the uncharted rocks.
  const x = game.own.x;
  const y = game.own.y;
  const check = () => {
    const tide = tideHeight(world.scenario.tide, world.timeSeconds);
    const real = world.terrain.depthAt(x, y);
    assert.ok(Math.abs(world.chartTerrain.depthAt(x, y) + tide - real) < 0.01);
    return { tide, real };
  };
  const start = check();
  const wreck = world.wrecks[0];
  const wreckBefore = wreck.bottomDepth;
  world.advance(3 * 3600); // three hours on: the tide has fallen
  const later = check();
  assert.ok(later.tide < start.tide - 0.5, `tide ${start.tide.toFixed(2)} -> ${later.tide.toFixed(2)} m`);
  assert.ok(Math.abs(wreck.bottomDepth - wreckBefore - (later.tide - start.tide)) < 0.01);
});

test("a wide listening sector hears inside it fully, with less boost than one beam", () => {
  const oneBeam = beamLossDb(90, 90);
  const sector40 = beamLossDb(90, 105, 40); // 15° off centre, inside a 40° sector
  assert.equal(oneBeam, 0);
  // Inside: only the widening penalty, 10 log10(40 / 5) = 9 dB.
  assert.ok(Math.abs(sector40 - 10 * Math.log10(40 / ACOUSTICS.beamWidthDeg)) < 0.01);
  // The same contact on a single beam at the sector's centre is lost far more.
  assert.ok(beamLossDb(90, 105) > sector40);
  // Outside the sector, it fades as off one beam.
  assert.ok(beamLossDb(90, 140, 40) > sector40 + 10);
});

test("the narrowband sonar can be trained on a sector, and a new sector starts its history afresh", () => {
  const game = new Game(MISSIONS.circling, () => 0.5);
  game.trainNarrowband(90, 30);
  assert.equal(game.narrowbandWidth, 30);
  game.world.advance(10);
  assert.ok(game.narrowbandLines.length > 0);
  game.trainNarrowband(120, 30);
  assert.equal(game.narrowbandLines.length, 0);
  // Back to a single beam on the cursor.
  game.narrowbandBearing = 45;
  assert.equal(game.narrowbandWidth, ACOUSTICS.beamWidthDeg);
});
