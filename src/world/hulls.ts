/**
 * hulls.ts — the catalogue of vessel types (submarines and civilian ships):
 * how they perform and how they sound.
 *
 * Plain-language summary:
 *   Numbers here are believable for a modern attack submarine, then nudged for
 *   pace (the design doc's "real principles, scaled for pace"). The two noise
 *   profiles differ on purpose: each sub has its own machinery hum, so a
 *   listener can tell them apart, just as real sonar operators identify ships
 *   by their "acoustic fingerprint".
 *
 *   Civilian ships (bottom of the file) use published, measured noise levels;
 *   the notes there give the sources and the arithmetic.
 */

import type { HullPerformance, NoiseProfile } from "./vessel.ts";

/** How the player's sub, and the enemy sub, handle. Each line is explained in HullPerformance (vessel.ts). */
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

// ---- civilian traffic ------------------------------------------------------------
//
// Noise levels for ships come from published measurements. The source used is
// the RANDI ship-noise model as tabled in the US National Research Council's
// "Ocean Noise and Marine Mammals" (2003), Table 2-3, which gives the noise
// per hertz at 300 Hz for each ship type:
//     merchant (84-122 m, 10-15 kn): 137 dB re 1 µPa²/Hz at 1 m
//     fishing  (15-46 m, 7-10 kn):   117 dB re 1 µPa²/Hz at 1 m
// Our passive sonar listens from 300 to 3,000 Hz. Ship noise falls off above a
// few hundred hertz at about 20 dB per tenfold rise in pitch (the same table
// falls 17 dB from 100 to 300 Hz), so adding up the band 300-3,000 Hz gives
// about 24 dB more than the 300 Hz figure: merchant about 161 dB, fishing
// about 141 dB, at their usual speeds. That's 26 dB (about 400 times) louder
// than the deliberately noisy enemy sub for the merchant, and a little louder
// for the fishing boat: real merchant ships are heard from tens of kilometres.
// Whole-band levels for modern merchant ships (McKenna et al., 2012, JASA 131:92,
// "Underwater radiated noise from modern commercial ships": 177-188 dB over
// 20-1,000 Hz) agree once the louder low pitches are left out.
//
// Their "depth" is the depth of the propeller, where most of the noise comes
// from. They never dive (dive rates are zero).

/** A surface ship: cannot dive, turns slowly. Shared by both civilian types. */
const SURFACE_SHIP_BASE: HullPerformance = {
  maxSpeedKnots: 15,
  accelerationMps2: 0.03,
  maxTurnRateDeg: 1,
  fullRudderSpeedKnots: 6,
  maxDiveRateMps: 0,
  ballastOnlyDiveRateMps: 0,
  rudderRateDegPerSec: 2.5,
  planesRateDegPerSec: 0,
  keelOffsetMetres: 3,
  testDepthMetres: 0,
};

/** A mid-sized merchant ship (about 100 m) on a steady passage. */
export const MERCHANT_PERFORMANCE: HullPerformance = { ...SURFACE_SHIP_BASE, keelOffsetMetres: 4 };

/** A fishing boat (about 25 m): handier, turns faster. */
export const FISHING_BOAT_PERFORMANCE: HullPerformance = {
  ...SURFACE_SHIP_BASE,
  maxSpeedKnots: 10,
  accelerationMps2: 0.05,
  maxTurnRateDeg: 3,
  fullRudderSpeedKnots: 3,
};

/**
 * Merchant ship: about 161 dB in our band at 12 kn (see above), so 138.2 dB at
 * the 5 kn reference using the same 60 dB-per-tenfold-speed rule as the subs
 * (161 - 60 log10(12/5); SPEED_NOISE_DB_PER_DECADE in vessel.ts).
 * Big slow-turning propeller (about 90 rpm at 12 kn, 5 blades) driven
 * directly by a 6-cylinder two-stroke diesel, and 60 Hz generators (the usual
 * shipboard electrical frequency). Its propeller cavitates at any normal
 * speed; that noise is already inside the measured level, so no extra is added.
 */
export const MERCHANT_NOISE: NoiseProfile = {
  broadbandAt5KnotsDb: 138.2,
  machineryFloorDb: 135,
  cavitationOnsetSurfaceKnots: 5,
  cavitationExtraDb: 0,
  propellerBlades: 5,
  shaftRpmPerKnot: 7.5,
  directDriveCylinders: 6,
  machineryTonals: [{ hz: 60, levelDb: 140, label: "ship's generators (60 Hz)" }],
};

/**
 * Fishing boat: about 141 dB in our band at 8 kn (see above), so 128.8 dB
 * at 5 kn (141 - 60 log10(8/5)). A small, fast-turning diesel through a gearbox: the propeller (4 blades)
 * turns about 35 rpm per knot, and the engine runs at a steady 1,500 rpm whatever
 * the boat's speed, so its firing hum (6 cylinders, four-stroke: 75 Hz) stays
 * put. 50 Hz generator. It cavitates early: small, heavily loaded propeller.
 */
export const FISHING_BOAT_NOISE: NoiseProfile = {
  broadbandAt5KnotsDb: 128.8,
  machineryFloorDb: 126,
  cavitationOnsetSurfaceKnots: 3,
  cavitationExtraDb: 0,
  propellerBlades: 4,
  shaftRpmPerKnot: 35,
  machineryTonals: [
    { hz: 75, levelDb: 128, label: "diesel engine firing rate (1,500 rpm)" },
    { hz: 50, levelDb: 118, label: "generator (50 Hz)" },
  ],
};
