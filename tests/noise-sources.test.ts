/**
 * noise-sources.test.ts — proves the two noise models match their published
 * sources (decided in the source audit, 2026-12-21).
 *
 * Plain-language summary:
 *   1. Ship noise rises 60 dB for every tenfold rise in speed, the speed term
 *      of the JOMOPANS-ECHO ship model (MacGillivray & de Jong 2021, from
 *      Ross 1976). Doubling speed adds 18.1 dB.
 *   2. Civilian ship classes still make their MEASURED level at their
 *      MEASURED speed after the speed rule changed (NRC 2003 / McKenna 2012
 *      figures, as worked out in hulls.ts and vessel-classes.ts).
 *   3. Sea noise matches Hildebrand et al. (2021), Table IV, at 1 kHz for
 *      Beaufort 4 (sea state 3 in the game): 62.6 dB at 100 m depth and
 *      60.7 dB at 1,000 m. Above 1 kHz it falls 15 dB per tenfold pitch;
 *      below 400 Hz it is flat.
 *   Run with:  npm test
 */

import assert from "node:assert/strict";
import { test } from "node:test";
import {
  BULK_CARRIER_CLASS,
  CONTAINER_SHIP_CLASS,
  ENEMY_SUB_NOISE,
  ATTACK_SUB_PERFORMANCE,
  FISHING_BOAT_CLASS,
  ROPAX_FERRY_CLASS,
  SPEED_NOISE_DB_PER_DECADE,
  SeaSurface,
  Vessel,
  WaterColumn,
  windNoiseAt1kHzDb,
  type VesselClass,
} from "../src/world/index.ts";

/** A plain water column for noise checks (cavitation depends on pressure). */
const water = new WaterColumn(
  {
    surfaceTemperature: 16,
    surfaceSalinity: 35,
    mixedLayerDepth: 60,
    thermoclineBottomDepth: 180,
    thermoclineBottomTemperature: 8,
    thermoclineBottomSalinity: 35,
    deepTemperature: 4,
    deepSalinity: 35,
    currentTowardDeg: 0,
    currentKnots: 0,
  },
  1000,
);

function vesselAt(knots: number, depth: number, noise = ENEMY_SUB_NOISE): Vessel {
  return new Vessel({
    id: "test",
    name: "test",
    side: "enemy",
    performance: ATTACK_SUB_PERFORMANCE,
    noise: { ...noise, machineryFloorDb: 0, cavitationOnsetSurfaceKnots: 99 },
    start: { x: 0, y: 0, depth, headingDeg: 0, speedKnots: knots },
  });
}

test("ship noise rises 60 dB per tenfold speed (doubling speed adds 18.1 dB)", () => {
  assert.equal(SPEED_NOISE_DB_PER_DECADE, 60);
  const slow = vesselAt(5, 200).noiseSignature(water).broadbandDb;
  const fast = vesselAt(10, 200).noiseSignature(water).broadbandDb;
  assert.ok(Math.abs(fast - slow - 60 * Math.log10(2)) < 0.01, `difference ${fast - slow}`);
});

test("civilian classes keep their measured level at their measured speed", () => {
  // [class, measured speed (kn), level in our 300-3,000 Hz band (dB)]
  const cases: [VesselClass, number, number][] = [
    [BULK_CARRIER_CLASS, 12, 161],
    [CONTAINER_SHIP_CLASS, 21, 161],
    [ROPAX_FERRY_CLASS, 17, 156],
    [FISHING_BOAT_CLASS, 8, 141],
  ];
  for (const [cls, knots, measured] of cases) {
    const middle = (cls.broadbandAt5KnotsDb.min + cls.broadbandAt5KnotsDb.max) / 2;
    const level = middle + SPEED_NOISE_DB_PER_DECADE * Math.log10(knots / 5);
    assert.ok(Math.abs(level - measured) < 0.6, `${cls.id}: ${level.toFixed(1)} dB vs measured ${measured}`);
  }
});

test("sea noise at 1 kHz matches Hildebrand et al. (2021) Table IV for Beaufort 4", () => {
  assert.ok(Math.abs(windNoiseAt1kHzDb(6.7, 100) - 62.6) < 0.05);
  assert.ok(Math.abs(windNoiseAt1kHzDb(6.7, 1000) - 60.7) < 0.05);
  // Sea state 3 in the game is 13 kn of wind (6.7 m/s, Beaufort 4).
  const sea = new SeaSurface(3);
  assert.ok(Math.abs(sea.ambientNoiseDb(1000, 1000) - 60.7) < 0.1);
  // Deeper is quieter, and the blend stays between the two table depths.
  const mid = sea.ambientNoiseDb(1000, 400);
  assert.ok(mid < sea.ambientNoiseDb(1000, 100) && mid > sea.ambientNoiseDb(1000, 1000));
});

test("sea noise falls 15 dB per tenfold pitch above 1 kHz and is flat below 400 Hz", () => {
  const sea = new SeaSurface(3);
  assert.ok(Math.abs(sea.ambientNoiseDb(1000) - sea.ambientNoiseDb(10_000) - 15) < 0.01);
  assert.equal(sea.ambientNoiseDb(100), sea.ambientNoiseDb(400));
  // Rougher sea is louder.
  assert.ok(new SeaSurface(5).ambientNoiseDb(1000) > sea.ambientNoiseDb(1000));
});
