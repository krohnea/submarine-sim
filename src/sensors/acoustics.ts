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
 *     - transmission loss comes from tracing real bent sound paths through
 *       the hidden water (src/world/rays.ts and propagation.ts): spreading,
 *       bending through the layers, bounces off the seafloor and surface,
 *       ridges in the way, and sea absorption (Thorp's formula)
 *     - the sea-noise curves are standard textbook physics
 *     - the gains of our sonar are simplified single numbers, tuned so the
 *       24 km map plays at a good pace. They are all in ACOUSTICS so they're
 *       easy to tune. The physics itself is never tuned for gameplay.
 */

import { rainNoiseDb, type Position, type SoundPathInfo, type World } from "../world/index.ts";

/**
 * The settings of your listening sonar: which pitches it hears, and how well it digs a contact out of the
 * noise. In one place so they are easy to find.
 */
export const ACOUSTICS = {
  /** Our sonar listens over this band of pitches (hertz). */
  bandLowHz: 300,
  bandHighHz: 3000,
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

/** Centre of the listening band (Hz), the pitch broadband losses are worked out at. */
export const BAND_CENTRE_HZ = Math.sqrt(ACOUSTICS.bandLowHz * ACOUSTICS.bandHighHz);

/**
 * Transmission loss (dB) along a path at a pitch (default: the centre of our
 * listening band), from the traced bent sound paths.
 */
export function transmissionLossDb(path: SoundPathInfo, frequencyHz: number = BAND_CENTRE_HZ): number {
  return path.propagation.lossDb(frequencyHz);
}

/**
 * Background sea noise across our whole listening band (dB) at a listening
 * depth (m), found by adding up the sea-noise curve slice by slice from the
 * low to the high pitch.
 */
export function ambientBandLevelDb(world: World, depthM: number): number {
  return bandLevelDb((hz) => world.surface.ambientNoiseDb(hz, depthM));
}

/** How much rain overhead raises the sea noise `ambientDb` across the listening band, dB (0 when dry). */
export function rainRiseDb(world: World, at: Position, ambientDb: number): number {
  const rate = world.rainAt(at.x, at.y);
  return rate > 0
    ? addDecibels(
        ambientDb,
        bandLevelDb((hz) => rainNoiseDb(hz, rate)),
      ) - ambientDb
    : 0;
}

/** Adds up a noise curve (dB per hertz) over the listening band. */
function bandLevelDb(perHzDb: (hz: number) => number): number {
  const steps = 60;
  // Each slice is a fixed ratio wider than the last, so low and high pitches are covered equally finely.
  const ratio = ACOUSTICS.bandHighHz / ACOUSTICS.bandLowHz;
  let power = 0;
  for (let i = 0; i < steps; i++) {
    const f0 = ACOUSTICS.bandLowHz * ratio ** (i / steps);
    const f1 = ACOUSTICS.bandLowHz * ratio ** ((i + 1) / steps);
    // Noise per hertz, times the slice's width in hertz, is that slice's share of the total power.
    power += 10 ** (perHzDb((f0 + f1) / 2) / 10) * (f1 - f0);
  }
  return 10 * Math.log10(power);
}
