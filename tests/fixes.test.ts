/**
 * fixes.test.ts — checks for the two milestone 3 fixes: the chart-depth
 * readout and the edge of the operating area.
 *
 * Plain-language summary:
 *   1. The chart must not show the uncharted rocks of Mission 1 (only the
 *      fathometer, a real measurement, may find them).
 *   2. The player's sub must stop at the map edge, and the panel must warn
 *      at 2 km and again at 1 km.
 *   Run with:  npm test
 */

import assert from "node:assert/strict";
import { test } from "node:test";
import { EDGE_CAUTION_METRES, EDGE_WARNING_METRES, edgeWarning } from "../src/game/map-edge.ts";
import { Game } from "../src/game/game.ts";
import { MISSIONS } from "../src/game/missions.ts";
import { TREASURE_HUNT_SCENARIO, World } from "../src/world/index.ts";

test("chart depth over an uncharted rock shows the charted seafloor, not the rock", () => {
  const world = new World(TREASURE_HUNT_SCENARIO);
  const rock = TREASURE_HUNT_SCENARIO.outcrops![1]; // 40 m high, not charted
  const real = world.terrain.depthAt(rock.x, rock.y);
  const charted = world.chartTerrain.depthAt(rock.x, rock.y);
  // The real seafloor is shallower (the rock sticks up); the chart doesn't know.
  assert.ok(charted - real > 30, `chart ${charted.toFixed(0)} m, real ${real.toFixed(0)} m`);
});

test("edge warnings: none in the middle, caution inside 2 km, warning inside 1 km", () => {
  const size = 24_000;
  assert.equal(edgeWarning(12_000, 12_000, size).level, "none");
  const caution = edgeWarning(12_000, size - EDGE_CAUTION_METRES + 100, size);
  assert.equal(caution.level, "caution");
  assert.equal(caution.edge, "north");
  const warning = edgeWarning(EDGE_WARNING_METRES - 100, 12_000, size);
  assert.equal(warning.level, "warning");
  assert.equal(warning.edge, "west");
  assert.equal(warning.awayCourseDeg, 90);
  assert.equal(edgeWarning(0, 12_000, size, true).level, "at-edge");
});

test("the player's sub is held on the map edge but can turn away", () => {
  const game = new Game(MISSIONS.circling, () => 0.5);
  const own = game.own;
  own.x = 23_900;
  own.y = 12_000;
  own.headingDeg = 90;
  own.orders.headingDeg = 90;
  own.orders.speedKnots = 12;
  game.world.advance(120);
  assert.ok(own.x <= 24_000, `x = ${own.x}`);
  assert.ok(own.atMapEdge, "sub should be held on the edge");
  assert.ok(game.navigation.x <= 24_000, "estimate stays on the chart");
  // Turn back west: it leaves the edge.
  own.orders.headingDeg = 270;
  game.world.advance(300);
  assert.ok(own.x < 23_500, `x = ${own.x}`);
  assert.ok(!own.atMapEdge);
});
