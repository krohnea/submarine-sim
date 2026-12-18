/**
 * active-sonar.test.ts — checks the active sonar and fathometer obey the
 * real-world rules they are built on.
 *
 * Plain-language summary:
 *   Each test sets up the Mission 1 map, puts the sub somewhere chosen, and
 *   checks one rule: metal echoes brighter than mud, a wreck dead astern
 *   doesn't also appear dead ahead, high pitch fades faster with distance,
 *   a narrow beam only looks one way, every ping is heard in the world,
 *   the fathometer reads the true water under the keel, and the chart
 *   really leaves out the uncharted rocks and wreck, and auto ping keeps to
 *   its chosen ping interval. Run with:  npm test
 */

import assert from "node:assert/strict";
import { test } from "node:test";
import { ActiveSonar, type PingResult, type PingSettings } from "../src/sensors/active-sonar.ts";
import { Fathometer } from "../src/sensors/fathometer.ts";
import { Game } from "../src/game/game.ts";
import { MISSIONS } from "../src/game/missions.ts";
import { TREASURE_HUNT_SCENARIO, World, createRandom } from "../src/world/index.ts";

const LOW: PingSettings = { band: "low", power: "medium", beam: "wide", steerDeg: 0, rangeMetres: 2_000 };

function setup(x: number, y: number, depth: number) {
  const world = new World(TREASURE_HUNT_SCENARIO);
  const own = world.getVessel("player");
  Object.assign(own, { x, y, depth });
  return { world, own, sonar: new ActiveSonar(world, "player", createRandom(3)) };
}

/** Strongest level (dB above noise) within a bearing and range window. */
function peak(ping: PingResult, bearing: number, halfWidthDeg: number, r0: number, r1: number): number {
  let best = -Infinity;
  for (let b = 0; b < ping.bearingBins; b++) {
    const centre = ((b + 0.5) * 360) / ping.bearingBins;
    const off = Math.abs(((centre - bearing + 540) % 360) - 180);
    if (off > halfWidthDeg) continue;
    for (let r = Math.floor(r0 / ping.cellMetres); r < Math.min(ping.rangeBins, r1 / ping.cellMetres); r++) {
      best = Math.max(best, ping.levels[b * ping.rangeBins + r]);
    }
  }
  return best;
}

// The wreck lies at 6,700 E, 15,300 N on flat mud. Sit 1 km due south of it.
test("the metal wreck echoes far brighter than the mud around it", () => {
  const { sonar } = setup(6_700, 14_300, 250);
  const ping = sonar.ping(LOW);
  const wreck = peak(ping, 0, 3, 900, 1_100);
  const mud = peak(ping, 270, 3, 900, 1_100); // same range, due west: plain mud
  assert.ok(wreck > mud + 10, `wreck ${wreck.toFixed(0)} dB vs mud ${mud.toFixed(0)} dB`);
});

test("a wreck dead astern does not also show up dead ahead", () => {
  const { sonar } = setup(6_700, 14_300, 250);
  const ping = sonar.ping(LOW);
  const ahead = peak(ping, 0, 3, 900, 1_100);
  const mirror = peak(ping, 180, 3, 900, 1_100);
  assert.ok(ahead > mirror + 10, `wreck ${ahead.toFixed(0)} dB, opposite side ${mirror.toFixed(0)} dB`);
});

test("high pitch fades with distance much faster than low pitch", () => {
  const { sonar } = setup(6_700, 12_300, 250); // 3 km south of the wreck
  const low = peak(sonar.ping({ ...LOW, rangeMetres: 4_000 }), 0, 3, 2_900, 3_100);
  const high = peak(sonar.ping({ ...LOW, band: "high", rangeMetres: 4_000 }), 0, 3, 2_900, 3_100);
  assert.ok(low > 15, `low pitch should still see the wreck at 3 km (got ${low.toFixed(0)} dB)`);
  assert.ok(low > high + 10, `low ${low.toFixed(0)} dB vs high ${high.toFixed(0)} dB at 3 km`);
});

test("a narrow beam only looks where it is aimed", () => {
  const { sonar } = setup(6_700, 14_300, 250);
  const ping = sonar.ping({ ...LOW, beam: "narrow", steerDeg: 90 });
  const at = (bearing: number) => ping.levels[Math.floor((bearing / 360) * ping.bearingBins) * ping.rangeBins + 20];
  assert.ok(Number.isFinite(at(90)), "inside the beam has echoes");
  assert.ok(Number.isNaN(at(0)) && Number.isNaN(at(200)), "outside the beam is not looked at");
});

test("every ping and sounding is recorded as a sound in the world", () => {
  const { world, sonar } = setup(6_700, 14_300, 250);
  sonar.ping(LOW);
  new Fathometer(world, "player").sound();
  assert.deepEqual(
    world.transients.map((t) => t.kind),
    ["ping", "fathometer"],
  );
});

test("the fathometer reads the true water under the keel, including over the wreck", () => {
  const { world, own } = setup(5_000, 10_000, 100);
  const fathometer = new Fathometer(world, "player");
  const keel = own.depth + own.performance.keelOffsetMetres;
  // The beam is a cone (see fathometer.test.ts), so it reads the nearest echo:
  // never deeper than straight down, and within a few metres of it on gentle mud.
  const straightDown = world.terrain.depthAt(5_000, 10_000) - keel;
  const reading = fathometer.sound().underKeelMetres;
  assert.ok(reading <= straightDown + 1e-9 && reading > straightDown - 10, `${reading} vs ${straightDown}`);
  Object.assign(own, { x: 6_700, y: 15_300 });
  const wreck = world.getWreck("wreck");
  assert.ok(Math.abs(fathometer.sound().underKeelMetres - (wreck.topDepth - keel)) < 0.01);
});

test("the chart leaves out the uncharted rocks", () => {
  const world = new World(TREASURE_HUNT_SCENARIO);
  for (const rock of TREASURE_HUNT_SCENARIO.outcrops!) {
    const missing = world.chartTerrain.depthAt(rock.x, rock.y) - world.terrain.depthAt(rock.x, rock.y);
    assert.ok(missing > rock.height * 0.8, `rock at ${rock.x},${rock.y}: chart only ${missing.toFixed(0)} m deeper`);
  }
});

test("auto ping waits for the chosen ping interval (default 30 s), a ping by hand doesn't", () => {
  const game = new Game(MISSIONS.treasure, () => 0.5);
  game.pingSettings.rangeMetres = 1_000; // echoes back in 1.3 s
  game.autoPing = true;
  game.world.advance(121);
  // Pings at the start, then 30, 60, 90 and 120 s later.
  assert.equal(game.pingCount, 5);
  game.autoPing = false;
  game.requestPing();
  game.world.advance(3.1);
  assert.equal(game.pingCount, 6, "a ping by hand only waits for the echoes (3 s minimum)");
});

test("at 16x, auto ping on 'echo time' still waits 2 real seconds (32 game seconds)", () => {
  const game = new Game(MISSIONS.treasure, () => 0.5);
  game.pingSettings.rangeMetres = 1_000;
  game.autoPingIntervalSeconds = 0;
  game.timeScale = 16;
  game.autoPing = true;
  game.world.advance(100);
  // At the start, then 32, 64 and 96 game seconds later.
  assert.equal(game.pingCount, 4);
});
