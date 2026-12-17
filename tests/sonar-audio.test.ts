/**
 * sonar-audio.test.ts — checks the "what the headphones hear" model
 * (src/sensors/sonar-audio-model.ts) against physics and against the waterfall.
 *
 * Plain-language summary:
 *   - Doppler: a source closing at 10 m/s raises pitch by about 0.67 %
 *     (10 / 1,500), and opening lowers it by the same amount.
 *   - Absorption: sea water soaks up high pitches over distance, so the
 *     hiss sounds duller far away (Thorp's formula).
 *   - Beam: a contact on the listening beam is much louder than one off it.
 *   - Blade beat: the merchant's 5-bladed propeller at 12 knots (about 90 rpm)
 *     beats 7.5 times a second.
 *   - Echoes: an echo from a target 1.5 km away arrives 2 seconds after
 *     the ping (out and back at 1,500 m/s).
 *   Run with:  npm test
 */

import assert from "node:assert/strict";
import { test } from "node:test";
import { Game } from "../src/game/game.ts";
import { MISSIONS } from "../src/game/missions.ts";
import {
  absorptionCutoffHz,
  beamLossDb,
  dopplerFactor,
  echoTrace,
  listenScene,
} from "../src/sensors/sonar-audio-model.ts";
import type { PingResult } from "../src/sensors/active-sonar.ts";

test("Doppler: closing raises pitch, opening lowers it, by speed / sound speed", () => {
  const game = new Game(MISSIONS.circling, () => 0.5);
  const own = game.own;
  const other = game.world.getVessel("merchant");
  own.x = 0;
  own.y = 0;
  own.speedMps = 0;
  other.x = 0;
  other.y = 5_000; // due north
  other.speedMps = 10;
  other.headingDeg = 180; // coming straight at us
  const closing = dopplerFactor(own, other);
  assert.ok(Math.abs(closing - 1 / (1 - 10 / 1500)) < 1e-6, `closing ${closing}`);
  other.headingDeg = 0; // going straight away
  const opening = dopplerFactor(own, other);
  assert.ok(Math.abs(opening - 1 / (1 + 10 / 1500)) < 1e-6, `opening ${opening}`);
  other.headingDeg = 90; // crossing: no shift at that instant
  assert.ok(Math.abs(dopplerFactor(own, other) - 1) < 1e-9);
});

test("far sounds are duller: the absorption cutoff falls with range", () => {
  const near = absorptionCutoffHz(1_000);
  const far = absorptionCutoffHz(50_000);
  assert.ok(near > far, `near ${near.toFixed(0)} Hz, far ${far.toFixed(0)} Hz`);
  assert.ok(near >= 3_000, "1 km of water barely touches the sonar band");
});

test("off the listening beam a contact fades; all round has no beam boost", () => {
  assert.equal(beamLossDb(90, 90), 0);
  assert.ok(beamLossDb(90, 95) >= 12);
  assert.equal(beamLossDb(90, 180), 40);
  assert.ok(beamLossDb(null, 123) > 20);
});

test("the merchant is loudest when the beam points at it, and beats at its blade rate", () => {
  const game = new Game(MISSIONS.circling, () => 0.5);
  const merchant = game.world.getVessel("merchant");
  const bearing = game.world.soundPath(game.own, merchant).bearingDeg;
  const on = listenScene(game.world, game.own, game.sonar, bearing).contacts.find((c) => c.key === "merchant")!;
  const off = listenScene(game.world, game.own, game.sonar, bearing + 90).contacts.find((c) => c.key === "merchant")!;
  assert.ok(on.aboveNoiseDb - off.aboveNoiseDb > 20, `on ${on.aboveNoiseDb}, off ${off.aboveNoiseDb}`);
  // 12 kn x this ship's rpm per knot (6.7-8.3 for its class) / 60 x 5 blades (tiny Doppler aside).
  const expected = ((12 * merchant.noise.shaftRpmPerKnot) / 60) * 5;
  assert.ok(Math.abs(on.bladeRateHz - expected) < 0.1, `blade rate ${on.bladeRateHz}, expected ${expected}`);
  assert.ok(on.beatDepth > 0.5, "a cavitating merchant propeller beats strongly");
  // Its 60 Hz generator hum is in the tones.
  assert.ok(on.tones.some((t) => Math.abs(t.hz - 60) < 1));
});

test("speeding up raises your own background hiss", () => {
  const game = new Game(MISSIONS.circling, () => 0.5);
  game.own.speedMps = 2;
  const slow = listenScene(game.world, game.own, game.sonar, null).selfDeafeningDb;
  game.own.speedMps = 10;
  const fast = listenScene(game.world, game.own, game.sonar, null).selfDeafeningDb;
  assert.ok(fast > slow + 5, `slow ${slow.toFixed(1)} dB, fast ${fast.toFixed(1)} dB`);
});

test("echo trace: an echo from 1.5 km comes back 2 seconds after the ping", () => {
  const rangeBins = 100;
  const cellMetres = 30;
  const levels = new Float32Array(360 * rangeBins).fill(-10);
  levels[45 * rangeBins + 50] = 20; // bearing 045, 50 cells x 30 m = 1.5 km
  const ping = { bearingBins: 360, rangeBins, cellMetres, levels } as unknown as PingResult;
  const trace = echoTrace(ping, 45);
  const loudest = trace.levelsDb.indexOf(Math.max(...trace.levelsDb));
  assert.equal(loudest, 50);
  assert.ok(Math.abs(loudest * trace.secondsPerBin - 2) < 1e-9);
  // Listening the other way, that echo is (almost) gone.
  assert.ok(echoTrace(ping, 225).levelsDb[50] < 0);
});
