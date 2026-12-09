/**
 * acoustics.ts — how sound fades between a noisy sub and a listener, and how
 * much background noise the listener has to hear it through.
 *
 * Plain-language summary:
 *   Real sonar crews use the "passive sonar equation", which is just a
 *   decibel budget:
 *
 *     signal excess = source level        (how loud the target is)
 *                   - transmission loss   (how much quieter it gets on the way)
 *                   - noise level         (sea noise + your own sub's noise)
 *                   + array gain          (how well your sonar picks out one direction)
 *                   + processing gain     (how well listening over time digs it out)
 *
 *   Above 0 dB the target stands out from the noise; below 0 it is buried.
 *   Each line of that budget is worked out below from the hidden world.
 *
 *   Which numbers are textbook and which are tuned:
 *     - spreading loss (20 log r), sea absorption (Thorp's formula) and the
 *       sea-noise curves are standard textbook physics
 *     - the extra loss across the layer and behind terrain, and the gains of
 *       our sonar, are simplified single numbers, tuned so the 24 km map
 *       plays at a good pace. They are all in ACOUSTICS so they're easy to tune.
 */

import type { SoundPathInfo, World } from "../world/index.ts";

export const ACOUSTICS = {
  /** Our sonar listens over this band of pitches (hertz). */
  bandLowHz: 300,
  bandHighHz: 3000,
  /** Extra loss when one sub is above the layer and the other below it. */
  acrossLayerLossDb: 10,
  /** Extra loss when the seafloor blocks the straight path (some sound still bends around). */
  terrainShadowLossDb: 20,
  /** How much a hull-mounted listening array favours the direction it listens in. */
  arrayGainDb: 23,
  /** Gain from averaging the sound over a couple of seconds. */
  processingGainDb: 18,
  /** How much of your own sub's noise the hull keeps away from your hydrophones. */
  hullIsolationDb: 32,
  /** Width of one listening beam: a contact smears across about this many degrees. */
  beamWidthDeg: 5,
  /** The "baffles": a blind zone behind you where your own propeller drowns everything. */
  baffleHalfWidthDeg: 30,
  baffleLossDb: 25,
} as const;

/** Sound absorption in seawater (dB per km), Thorp's formula, f in kHz. */
export function thorpAbsorptionDbPerKm(frequencyKhz: number): number {
  const f2 = frequencyKhz * frequencyKhz;
  return (0.11 * f2) / (1 + f2) + (44 * f2) / (4100 + f2) + 2.75e-4 * f2 + 0.003;
}

/** Adds sound levels in decibels the way sound actually adds (by power, not by dB). */
export function addDecibels(...levels: number[]): number {
  let power = 0;
  for (const level of levels) power += 10 ** (level / 10);
  return 10 * Math.log10(power);
}

/** Centre of the listening band, used for absorption. */
const BAND_CENTRE_KHZ = Math.sqrt(ACOUSTICS.bandLowHz * ACOUSTICS.bandHighHz) / 1000;

/**
 * Transmission loss (dB) along a path: spreading + absorption + layer + terrain.
 * Spherical spreading (20 log r) is the textbook value for open water.
 */
export function transmissionLossDb(path: SoundPathInfo): number {
  const range = Math.max(1, path.slantRange);
  let loss = 20 * Math.log10(range) + (thorpAbsorptionDbPerKm(BAND_CENTRE_KHZ) * range) / 1000;
  if (path.acrossLayer) loss += ACOUSTICS.acrossLayerLossDb;
  if (path.terrain.blocked) loss += ACOUSTICS.terrainShadowLossDb;
  return loss;
}

/**
 * Background sea noise across our whole listening band (dB), found by adding
 * up the sea-noise curve slice by slice from the low to the high pitch.
 */
export function ambientBandLevelDb(world: World): number {
  const steps = 60;
  const ratio = ACOUSTICS.bandHighHz / ACOUSTICS.bandLowHz;
  let power = 0;
  for (let i = 0; i < steps; i++) {
    const f0 = ACOUSTICS.bandLowHz * ratio ** (i / steps);
    const f1 = ACOUSTICS.bandLowHz * ratio ** ((i + 1) / steps);
    power += 10 ** (world.surface.ambientNoiseDb((f0 + f1) / 2) / 10) * (f1 - f0);
  }
  return 10 * Math.log10(power);
}
