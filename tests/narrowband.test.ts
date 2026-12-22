/**
 * narrowband.test.ts — checks the narrowband sonar (LOFAR hums and DEMON
 * propeller beat) against the rules it is built on.
 *
 * Plain-language summary:
 *   - Trained on the enemy sub while below the layer, its 60 Hz generator
 *     and 210 Hz pump show as lines at those pitches.
 *   - Trained somewhere empty, nothing stands out.
 *   - On DEMON, the merchant's blade-rate line divided by its shaft-rate
 *     line gives its 5 blades.
 *   - A closing contact's hum reads higher than its true pitch (Doppler).
 *   - LOFAR's half-hertz slices lift a hum 3 dB over the noise; a ship's
 *     hiss, being noise itself, gets no lift.
 *   - DEMON's line strength matches a full DEMON analysis of made-up pulsing
 *     noise; a faint ship 10 dB fainter loses 20 dB; and a loud ship on the
 *     same bearing weakens a quiet one's beat.
 *   Run with:  npm test
 */

import assert from "node:assert/strict";
import { test } from "node:test";
import { Game } from "../src/game/game.ts";
import { MISSIONS } from "../src/game/missions.ts";
import { createRandom } from "../src/world/random.ts";
import { ACOUSTICS, transmissionLossDb } from "../src/sensors/acoustics.ts";
import { DEMON_SLICE_GAIN_DB, NARROWBAND, demonLineDb } from "../src/sensors/narrowband.ts";

/** Strongest bin between two pitches: [hertz, dB]. */
function peak(levels: Float32Array, binHz: number, loHz: number, hiHz: number): [number, number] {
  let best = Math.round(loHz / binHz);
  for (let i = best; i <= Math.round(hiHz / binHz); i++) if (levels[i] > levels[best]) best = i;
  return [best * binHz, levels[best]];
}

/** Mission 2 with the player dived below the layer, ten minutes in. */
function divedGame(): Game {
  const game = new Game(MISSIONS.circling, () => 0.5);
  game.own.orders.depth = 200;
  game.world.advance(600);
  return game;
}

test("LOFAR shows the enemy's 60 Hz generator and 210 Hz pump when trained on it", () => {
  const game = divedGame();
  const bearing = game.world.soundPath(game.own, game.world.getVessel("enemy")).bearingDeg;
  const line = game.narrowband.sample(bearing);
  const [hz60, db60] = peak(line.lofar, NARROWBAND.lofarBinHz, 55, 65);
  const [hz210, db210] = peak(line.lofar, NARROWBAND.lofarBinHz, 200, 220);
  // This particular enemy's pump pitch was picked from its class range (204-216 Hz).
  const pumpHz = game.world.getVessel("enemy").noise.machineryTonals.find((t) => t.label === "coolant pump")!.hz;
  assert.ok(Math.abs(hz60 - 60) <= 0.5 && db60 > 6, `60 Hz line: ${hz60} Hz, ${db60.toFixed(1)} dB`);
  assert.ok(
    Math.abs(hz210 - pumpHz) <= 1 && db210 > 3,
    `pump line: ${hz210} Hz (ship's pump ${pumpHz} Hz), ${db210.toFixed(1)} dB`,
  );
});

test("trained on an empty bearing, nothing stands out", () => {
  const game = divedGame();
  const line = game.narrowband.sample(200); // nothing out there to the south-south-west
  assert.ok(Math.max(...line.lofar) < 3, `LOFAR max ${Math.max(...line.lofar).toFixed(1)} dB`);
  assert.ok(Math.max(...line.demon) < 3, `DEMON max ${Math.max(...line.demon).toFixed(1)} dB`);
});

test("DEMON: the merchant's blade rate / shaft rate = 5 blades", () => {
  const game = divedGame();
  const bearing = game.world.soundPath(game.own, game.world.getVessel("merchant")).bearingDeg;
  const line = game.narrowband.sample(bearing);
  const [blade] = peak(line.demon, NARROWBAND.demonBinHz, 3, 12);
  const [shaft] = peak(line.demon, NARROWBAND.demonBinHz, 0.5, 3);
  assert.ok(Math.abs(blade / shaft - 5) < 0.4, `blade ${blade} Hz, shaft ${shaft} Hz`);
});

test("Doppler: a closing contact's hum reads higher than an opening one's", () => {
  const game = new Game(MISSIONS.circling, () => 0.5);
  const ship = game.world.getVessel("merchant");
  // The merchant 3 km due west at 12 kn, first steaming toward us, then away.
  ship.x = game.own.x - 3_000;
  ship.y = game.own.y;
  game.own.speedMps = 0;
  /** How much the 60 Hz hum leans toward the 60.5 Hz bin, dB. */
  const lean = () => {
    const line = game.narrowband.sample(270);
    return line.lofar[Math.round(60.5 / NARROWBAND.lofarBinHz)] - line.lofar[Math.round(60 / NARROWBAND.lofarBinHz)];
  };
  ship.headingDeg = 90; // closing: 60 x 1500 / (1500 - 6.2) = 60.25 Hz
  const closing = lean();
  ship.headingDeg = 270; // opening: 59.75 Hz
  const opening = lean();
  assert.ok(closing > opening + 3, `closing lean ${closing.toFixed(1)} dB, opening ${opening.toFixed(1)} dB`);
});

test("LOFAR's half-hertz slices lift a hum 3 dB over the noise, but not a ship's hiss", () => {
  const game = divedGame();
  const ship = game.world.getVessel("merchant");
  const path = game.world.soundPath(game.own, ship);
  // The sonar equation worked out here step by step, for a beam on the ship.
  const before = (levelDb: number) =>
    levelDb -
    transmissionLossDb(path, 100) -
    game.narrowband.noisePerHzDb(100) +
    ACOUSTICS.arrayGainDb -
    game.sonar.baffleLossDb(path.bearingDeg);
  const hum = game.narrowband.toneExcessDb(ship, 100, 140, path.bearingDeg) - before(140);
  assert.ok(Math.abs(hum - 3.01) < 0.01, `hum gains ${hum.toFixed(2)} dB`);
  const hissPerHz = ship.noiseSignature(game.world.water).broadbandDb - 10 * Math.log10(NARROWBAND.hissBandHz);
  const hiss = game.narrowband.hissExcessDb(ship, path.bearingDeg) - before(hissPerHz);
  assert.ok(Math.abs(hiss) < 0.01, `hiss gains ${hiss.toFixed(2)} dB`);
});

/**
 * A full DEMON analysis of made-up sound, with none of the game's sums: noise
 * filling the listening band, plus a ship's hiss pulsing 7.5 times a second.
 * Square it, split the result into 0.1 Hz slices (10 seconds of sound) and
 * return how far the 7.5 Hz slice stands above its neighbours, dB.
 */
function simulatedLineDb(pulseDepth: number, hissPower: number, repeats: number): number {
  const random = createRandom(7);
  const gaussianPair = () => {
    const size = Math.sqrt(-Math.log(Math.max(1e-12, random()))); // average power 1
    const angle = 2 * Math.PI * random();
    return [size * Math.cos(angle), size * Math.sin(angle)];
  };
  const rate = NARROWBAND.hissBandHz; // samples per second that just hold the band
  const count = rate / NARROWBAND.demonBinHz;
  const lineSlice = 75; // 7.5 Hz
  const slices = [lineSlice, ...Array.from({ length: 16 }, (_, i) => lineSlice + 5 + i)];
  const power = slices.map(() => 0);
  for (let run = 0; run < repeats; run++) {
    const re = slices.map(() => 0);
    const im = slices.map(() => 0);
    const turn = slices.map((k) => [Math.cos((2 * Math.PI * k) / count), Math.sin((2 * Math.PI * k) / count)]);
    const spin = slices.map(() => [1, 0]);
    for (let i = 0; i < count; i++) {
      const swell = Math.sqrt(hissPower) * (1 + pulseDepth * Math.cos((2 * Math.PI * lineSlice * i) / count));
      const [a, b] = gaussianPair();
      const [c, d] = gaussianPair();
      const squared = (swell * a + c) ** 2 + (swell * b + d) ** 2;
      for (let j = 0; j < slices.length; j++) {
        const [x, y] = spin[j];
        re[j] += squared * x;
        im[j] += squared * y;
        spin[j][0] = x * turn[j][0] - y * turn[j][1];
        spin[j][1] = x * turn[j][1] + y * turn[j][0];
      }
    }
    for (let j = 0; j < slices.length; j++) power[j] += re[j] ** 2 + im[j] ** 2;
  }
  const background = power.slice(1).reduce((sum, p) => sum + p, 0) / (power.length - 1);
  return 10 * Math.log10(power[0] / background - 1);
}

test("DEMON's line strength matches a full analysis of made-up pulsing noise", () => {
  for (const hissDb of [-10, 0, 10]) {
    const hiss = 10 ** (hissDb / 10);
    const simulated = simulatedLineDb(NARROWBAND.modulationDepth, hiss, 24);
    const formula = demonLineDb(NARROWBAND.modulationDepth, hiss / (1 + hiss));
    assert.ok(
      Math.abs(simulated - formula) < 1.5,
      `hiss ${hissDb} dB: simulated ${simulated.toFixed(1)}, formula ${formula.toFixed(1)}`,
    );
  }
});

test("DEMON: a faint ship 10 dB fainter loses 20 dB, and the loudest possible line has a ceiling", () => {
  const share = (hissDb: number) => 10 ** (hissDb / 10) / (1 + 10 ** (hissDb / 10));
  assert.ok(Math.abs(demonLineDb(0.2, share(-20)) - demonLineDb(0.2, share(-30)) - 20) < 0.2);
  assert.ok(Math.abs(DEMON_SLICE_GAIN_DB - 44.3) < 0.05, `slice gain ${DEMON_SLICE_GAIN_DB}`);
  assert.ok(demonLineDb(0.6, share(60)) <= 20 * Math.log10(0.6) + DEMON_SLICE_GAIN_DB);
});

test("DEMON: a loud ship on the same bearing weakens a quiet ship's beat", () => {
  const game = divedGame();
  const enemy = game.world.getVessel("enemy");
  const merchant = game.world.getVessel("merchant");
  enemy.x = game.own.x + 4_000;
  enemy.y = game.own.y;
  const bladeHz = enemy.shaftRatesHz()[0] * enemy.noise.propellerBlades;
  const beat = () => {
    const bearing = game.world.soundPath(game.own, enemy).bearingDeg;
    return peak(game.narrowband.sample(bearing).demon, NARROWBAND.demonBinHz, bladeHz - 0.2, bladeHz + 0.2)[1];
  };
  const alone = beat();
  merchant.x = game.own.x + 5_000; // now right behind the enemy
  merchant.y = game.own.y;
  const hidden = beat();
  assert.ok(alone > 5, `alone ${alone.toFixed(1)} dB`);
  assert.ok(hidden < 1, `behind the merchant ${hidden.toFixed(1)} dB`);
});
