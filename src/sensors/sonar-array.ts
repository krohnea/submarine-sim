/**
 * sonar-array.ts — what any listening array must be able to tell the rest of
 * the sonar, whichever array it is.
 *
 * Plain-language summary:
 *   Your sub has two sets of underwater microphones (hydrophones): the hull
 *   array (passive-sonar.ts) and the towed array (towed-array.ts), a long
 *   line trailed behind you. The narrowband displays and the sound engine
 *   work the same with either. This file lists the questions they ask:
 *   where do you listen from, how much noise is in the way, which way does a
 *   contact seem to be, and how strongly is it heard.
 */

import { addDecibels } from "./acoustics.ts";
import { beamLossDb } from "./sonar-audio-model.ts";
import type { Position, Vessel } from "../world/index.ts";

/** The arrays the player can listen with. */
export type ArrayName = "hull" | "towed";

export const BEARING_BINS = 360;

/** One line of the waterfall: what an array heard in every direction at one moment. */
export interface SonarSweep {
  timeSeconds: number;
  /** Loudness relative to the average background, in dB, one per degree of true bearing. */
  levels: Float32Array;
  /** Own heading when the sweep was taken, to show where the baffles were. */
  ownHeadingDeg: number;
}

/** The noise budget at an array's hydrophones right now. */
export interface NoiseBudget {
  /** Sea noise across the listening band. */
  ambientDb: number;
  /** Noise you make yourself: your machinery and propeller, and water flowing past the hydrophones. */
  selfNoiseDb: number;
  /** Both together. */
  totalDb: number;
  /** How much your own noise is raising the background (0 = not at all). */
  selfDeafeningDb: number;
}

export interface SonarArray {
  /** The point the array listens from (its middle). */
  readonly listener: Position;
  /** How much the array favours the direction it listens in, dB. */
  readonly arrayGainDb: number;
  noiseBudget(): NoiseBudget;
  /** Your own noise at the array in a 1 Hz slice at this pitch, dB re 1 µPa²/Hz. */
  ownNoisePerHzDb(hz: number): number;
  /** Signal excess (dB) of a source on the beam pointed straight at it, before random flicker. */
  signalExcessDb(source: Vessel): number;
  /** Extra loss (dB) for a true bearing the array hears badly (e.g. the baffles), at a pitch (default: mid-band). */
  directionLossDb(trueBearingDeg: number, hz?: number): number;
  /**
   * The true bearings a sound from this direction seems to come from: just
   * the real one, or the real one and its mirror image for a line of
   * hydrophones, which can't tell its left side from its right.
   */
  bearingsHeard(trueBearingDeg: number): number[];
  /** Listen in every direction once and return one waterfall line. */
  sweep(): SonarSweep;
}

/**
 * How much a contact fades (dB) because of where a listening beam points.
 * The beam hears the contact at its best on any bearing it seems to be on.
 * Null bearing = listening all round, without the array's directional boost.
 */
export function pointingLossDb(
  array: SonarArray,
  beamBearingDeg: number | null,
  contactBearingDeg: number,
  widthDeg?: number,
): number {
  if (beamBearingDeg === null) return array.arrayGainDb;
  return Math.min(...array.bearingsHeard(contactBearingDeg).map((b) => beamLossDb(beamBearingDeg, b, widthDeg)));
}

/** Adds up a noise budget from sea noise and your own. */
export function budgetOf(ambientDb: number, selfNoiseDb: number): NoiseBudget {
  const totalDb = addDecibels(ambientDb, selfNoiseDb);
  return { ambientDb, selfNoiseDb, totalDb, selfDeafeningDb: totalDb - ambientDb };
}

/** Normally distributed random number (mean 0, spread 1), Box-Muller method. */
export function gaussian(random: () => number): number {
  const u = Math.max(1e-12, random());
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * random());
}
