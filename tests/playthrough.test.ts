/**
 * playthrough.test.ts — proves the mission can be won using only what the
 * player can see.
 *
 * Plain-language summary:
 *   A scripted "player" plays the prototype the way the guide describes,
 *   using only the sonar waterfall lines and the dead-reckoning chart
 *   position (never the enemy's true position):
 *     1. dive below the layer and listen; take the brightest bearing
 *     2. drive east about 8 km and listen again (a wider crossing angle)
 *     3. where the two bearing lines cross is the estimate; report it
 *   If this ever fails, a change has made the mission unwinnable or the
 *   sonar misleading. Run with:  npm test
 *
 *   The scripted player can only pick "the loudest bearing", so it plays a
 *   copy of the mission WITHOUT the civilian ships: a real player tells the
 *   merchant ship and fishing boats apart by ear and by how they move, which
 *   this simple script can't. A separate test (traffic.test.ts) checks that
 *   the ships show up where they really are.
 */

import assert from "node:assert/strict";
import { test } from "node:test";
import { Game } from "../src/game/game.ts";
import { MISSIONS, type MissionDefinition } from "../src/game/missions.ts";
import { BEARING_BINS } from "../src/sensors/passive-sonar.ts";
import { createRandom, degToRad } from "../src/world/index.ts";

test("a player using only sonar and chart can find the circling sub", () => {
  const definition = MISSIONS.circling;
  const quiet: MissionDefinition = {
    ...definition,
    scenario: { ...definition.scenario, vessels: definition.scenario.vessels.filter((v) => v.side !== "neutral") },
  };
  const game = new Game(quiet, createRandom(42));
  game.mission.state = "running";
  const orders = game.own.orders;

  /** Listen for a while, averaging sweeps; return the loudest bearing and where we think we are. */
  const listen = (seconds: number) => {
    const power = new Float64Array(BEARING_BINS);
    game.onSweep = (sweep) => sweep.levels.forEach((db, i) => (power[i] += 10 ** (db / 10)));
    game.world.advance(seconds);
    let best = 0;
    for (let i = 1; i < BEARING_BINS; i++) if (power[i] > power[best]) best = i;
    return { bearing: best + 0.5, x: game.navigation.x, y: game.navigation.y };
  };

  // 1. Dive below the layer, slow, and listen.
  orders.depth = 150;
  orders.speedKnots = 4;
  game.world.advance(240);
  const first = listen(120);

  // 2. Drive east across the bearing line, slow down, and listen again.
  orders.headingDeg = 90;
  orders.speedKnots = 8;
  game.world.advance(2000);
  orders.speedKnots = 4;
  orders.headingDeg = 0;
  game.world.advance(180);
  const second = listen(120);

  // 3. Cross the two bearing lines.
  const a = [Math.sin(degToRad(first.bearing)), Math.cos(degToRad(first.bearing))];
  const b = [Math.sin(degToRad(second.bearing)), Math.cos(degToRad(second.bearing))];
  const det = -a[0] * b[1] + a[1] * b[0];
  const t = (-(second.x - first.x) * b[1] + (second.y - first.y) * b[0]) / det;
  const fix = { x: first.x + a[0] * t, y: first.y + a[1] * t };

  const report = game.mission.report(fix.x, fix.y);
  assert.ok(report.found, `estimate was ${report.errorMetres.toFixed(0)} m from the enemy`);
  assert.equal(game.mission.state, "found");
});
