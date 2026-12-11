/**
 * hulls.ts — the catalogue of submarine types: how they perform and how they sound.
 *
 * Plain-language summary:
 *   Numbers here are believable for a modern attack submarine, then nudged for
 *   pace (the design doc's "real principles, scaled for pace"). The two noise
 *   profiles differ on purpose: each sub has its own machinery hum, so a
 *   listener can tell them apart, just as real sonar operators identify ships
 *   by their "acoustic fingerprint".
 */

import type { HullPerformance, NoiseProfile } from "./vessel.ts";

export const ATTACK_SUB_PERFORMANCE: HullPerformance = {
  maxSpeedKnots: 25,
  accelerationMps2: 0.05,
  maxTurnRateDeg: 2,
  fullRudderSpeedKnots: 8,
  maxDiveRateMps: 1.5,
  ballastOnlyDiveRateMps: 0.2,
  // Rudder and planes swing at 2.5°/s: just above the 2.3°/s that ship steering
  // rules (SOLAS / 46 CFR 58.25-10) require. Full left to full right: 24 s.
  rudderRateDegPerSec: 2.5,
  planesRateDegPerSec: 2.5,
  keelOffsetMetres: 6,
  testDepthMetres: 450,
};

/** The player's sub: 50 Hz electrical system (European-style grid). */
export const PLAYER_SUB_NOISE: NoiseProfile = {
  broadbandAt5KnotsDb: 112,
  machineryFloorDb: 100,
  cavitationOnsetSurfaceKnots: 4,
  cavitationExtraDb: 20,
  propellerBlades: 7,
  shaftRpmPerKnot: 8,
  machineryTonals: [
    { hz: 50, levelDb: 108, label: "generator (50 Hz)" },
    { hz: 150, levelDb: 102, label: "cooling pump" },
  ],
};

/**
 * The enemy sub: an older, noisier design (on purpose, so the first prototype
 * target can be heard from several kilometres), with a 60 Hz electrical hum
 * and a different pump.
 */
export const ENEMY_SUB_NOISE: NoiseProfile = {
  broadbandAt5KnotsDb: 135,
  machineryFloorDb: 122,
  cavitationOnsetSurfaceKnots: 4,
  cavitationExtraDb: 20,
  propellerBlades: 5,
  shaftRpmPerKnot: 9,
  machineryTonals: [
    { hz: 60, levelDb: 130, label: "generator (60 Hz)" },
    { hz: 210, levelDb: 122, label: "coolant pump" },
  ],
};
