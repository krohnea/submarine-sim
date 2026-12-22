/**
 * lofar-display.test.ts — checks the evened-out LOFAR background and the
 * Gain and Contrast settings of the narrowband displays.
 *
 * Plain-language summary:
 *   - Evening out makes a flat hiss dark at any loudness and keeps a hum
 *     as far above its background as it was.
 *   - In Mission 2, a merchant ship close by floods the raw display but not
 *     the evened one, and its 60 Hz line keeps its strength.
 *   - It can't uncover a quiet sub's hum that a louder ship's hiss hides.
 *   - Gain and Contrast move the colour scale as described and stop at
 *     their limits.
 *   Run with:  npm test
 */

import assert from "node:assert/strict";
import { test } from "node:test";
import { CONTRAST_STEPS, GAIN, NORMAL_SCALE, brightness, stepContrast, stepGain } from "../src/game/display-scale.ts";
import { Game } from "../src/game/game.ts";
import { MISSIONS } from "../src/game/missions.ts";
import { LOFAR_BINS, NARROWBAND } from "../src/sensors/narrowband.ts";
import { evenBackground } from "../src/sensors/normalizer.ts";
import { createRandom } from "../src/world/random.ts";

const BIN = NARROWBAND.lofarBinHz;
const median = (levels: ArrayLike<number>) => Array.from(levels).sort((a, b) => a - b)[levels.length >> 1];
/** Strongest level within 1 Hz of a pitch. */
const near = (levels: Float32Array, hz: number) =>
  Math.max(...levels.slice(Math.round((hz - 1) / BIN), Math.round((hz + 1) / BIN) + 1));

test("evening out: a flat hiss goes to 0 dB at any loudness, and a hum keeps its height above it", () => {
  for (const hissDb of [0, 15, 30]) {
    const line = new Float32Array(LOFAR_BINS).fill(hissDb);
    line[120] = hissDb + 10; // a hum at 60 Hz
    const evened = evenBackground(line, BIN);
    assert.ok(Math.abs(evened[300]) < 0.01, `hiss at ${hissDb} dB: ${evened[300]}`);
    assert.ok(Math.abs(evened[120] - 10) < 0.2, `hum over ${hissDb} dB hiss: ${evened[120]}`);
    // Both ends of the display work too.
    assert.ok(Math.abs(evened[0]) < 0.01 && Math.abs(evened[LOFAR_BINS - 1]) < 0.01);
  }
});

test("Mission 2: a merchant floods the raw LOFAR but not the evened one, and its 60 Hz line stays", () => {
  const game = new Game(MISSIONS.circling, createRandom(5));
  game.own.orders.depth = 200;
  game.world.advance(1_200); // the merchant is about 3.4 km away
  const bearing = game.world.soundPath(game.own, game.world.getVessel("merchant")).bearingDeg;
  const line = game.narrowband.sample(bearing);
  const bright = (levels: Float32Array) => levels.filter((v) => brightness(v) >= 0.5).length / levels.length;
  assert.ok(bright(line.lofar) > 0.9, `raw: ${bright(line.lofar)} of the display at least half bright`);
  assert.ok(bright(line.lofarEvened) < 0.05, `evened: ${bright(line.lofarEvened)}`);
  const rawLine = near(line.lofar, 60) - median(line.lofar);
  const evenedLine = near(line.lofarEvened, 60) - median(line.lofarEvened);
  assert.ok(rawLine > 6, `raw 60 Hz line ${rawLine.toFixed(1)} dB above its background`);
  assert.ok(Math.abs(evenedLine - rawLine) < 1.5, `evened ${evenedLine.toFixed(1)} dB, raw ${rawLine.toFixed(1)} dB`);
});

test("evening out can't uncover a hum buried under a louder ship's hiss", () => {
  // A hum 15 dB above quiet sea; a ship then adds hiss 30 dB above that sea.
  const line = new Float32Array(LOFAR_BINS).fill(10 * Math.log10(1 + 10 ** 3));
  line[420] = 10 * Math.log10(1 + 10 ** 3 + 10 ** 1.5);
  const evened = evenBackground(line, BIN);
  assert.ok(evened[420] < 0.5, `buried hum: ${evened[420].toFixed(2)} dB`);
});

test("Gain and Contrast move the colour scale and nothing else", () => {
  assert.equal(brightness(1), 0); // dark up to 1 dB
  assert.equal(brightness(7), 0.5);
  assert.equal(brightness(13), 1); // white from 13 dB
  assert.equal(brightness(10, { gainDb: -3, contrast: 1 }), 0.5, "gain −3 dB darkens by 3 dB");
  assert.equal(brightness(4, { gainDb: 0, contrast: 2 }), 0.5, "2x contrast needs half the rise");
  assert.equal(brightness(-5, { gainDb: 0, contrast: 3 }), 0);
});

test("Gain and Contrast stop at their limits", () => {
  let gain = NORMAL_SCALE.gainDb;
  for (let i = 0; i < 50; i++) gain = stepGain(gain, -1);
  assert.equal(gain, GAIN.minDb);
  for (let i = 0; i < 50; i++) gain = stepGain(gain, 1);
  assert.equal(gain, GAIN.maxDb);
  let contrast: number = NORMAL_SCALE.contrast;
  assert.equal(stepContrast(contrast, 1), 1.5);
  for (let i = 0; i < 50; i++) contrast = stepContrast(contrast, 1);
  assert.equal(contrast, CONTRAST_STEPS.at(-1));
  for (let i = 0; i < 50; i++) contrast = stepContrast(contrast, -1);
  assert.equal(contrast, CONTRAST_STEPS[0]);
});
