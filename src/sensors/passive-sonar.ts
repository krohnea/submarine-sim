/**
 * passive-sonar.ts — your sub's listening sonar.
 *
 * Plain-language summary:
 *   Every couple of seconds the sonar "listens" in all directions at once,
 *   split into 360 slices of one degree each (true compass bearings). For each
 *   slice it reports how loud that direction is compared with the background
 *   noise, in decibels. That row of 360 numbers is one line of the waterfall
 *   display.
 *
 *   What goes into each slice:
 *     - background noise, which flickers randomly (as real noise does)
 *     - any sub whose sound reaches us, smeared across a few degrees
 *       (the beam width), and quieter if it is behind us in the "baffles"
 *   How loud a sub is here comes from the passive sonar equation in
 *   acoustics.ts, using the real geometry of the hidden world.
 *
 *   This is the ONLY way the player's screens learn about other subs. The
 *   sonar reads the world; the screens read the sonar.
 */

import { headingDifference, type Vessel, type World } from "../world/index.ts";
import { ACOUSTICS, addDecibels, ambientBandLevelDb, transmissionLossDb } from "./acoustics.ts";

export const BEARING_BINS = 360;

/** One line of the waterfall: what the sonar heard in every direction at one moment. */
export interface SonarSweep {
  timeSeconds: number;
  /** Loudness relative to the average background, in dB, one per degree of true bearing. */
  levels: Float32Array;
  /** Own heading when the sweep was taken, to show where the baffles were. */
  ownHeadingDeg: number;
}

/** The noise budget at our hydrophones right now, for the instrument panel. */
export interface NoiseBudget {
  /** Sea noise across the listening band. */
  ambientDb: number;
  /** Our own machinery and flow noise reaching our hydrophones. */
  selfNoiseDb: number;
  /** Both together. */
  totalDb: number;
  /** How much our own noise is raising the background (0 = not at all). */
  selfDeafeningDb: number;
}

/** Normally distributed random number (mean 0, spread 1), Box-Muller method. */
function gaussian(random: () => number): number {
  const u = Math.max(1e-12, random());
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * random());
}

export class PassiveSonar {
  private readonly world: World;
  private readonly own: Vessel;
  private readonly random: () => number;
  /** Sea noise across the band, by whole metres of own depth (worked out once per depth). */
  private readonly ambientByDepth = new Map<number, number>();

  constructor(world: World, ownVesselId: string, random: () => number = Math.random) {
    this.world = world;
    this.own = world.getVessel(ownVesselId);
    this.random = random;
  }

  /** The noise we have to listen through, including our own. */
  noiseBudget(): NoiseBudget {
    const selfNoiseDb = this.own.noiseSignature(this.world.water).broadbandDb - ACOUSTICS.hullIsolationDb;
    const ambientDb = this.ambientAtOwnDepthDb();
    const totalDb = addDecibels(ambientDb, selfNoiseDb);
    return { ambientDb, selfNoiseDb, totalDb, selfDeafeningDb: totalDb - ambientDb };
  }

  /** Sea noise across the listening band at our current depth (sea noise is a little quieter deeper down). */
  private ambientAtOwnDepthDb(): number {
    const key = Math.round(this.own.depth);
    let level = this.ambientByDepth.get(key);
    if (level === undefined) {
      level = ambientBandLevelDb(this.world, key);
      this.ambientByDepth.set(key, level);
    }
    return level;
  }

  /**
   * Signal excess (dB) of a source as heard on the beam pointed straight at it,
   * before random flicker. Above about 0 it shows on the waterfall.
   * Exposed so tests and the debug map can check what the sonar "should" hear.
   */
  signalExcessDb(source: Vessel): number {
    const path = this.world.soundPath(this.own, source);
    const sourceLevel = source.noiseSignature(this.world.water).broadbandDb;
    const noise = this.noiseBudget().totalDb;
    return (
      sourceLevel -
      transmissionLossDb(path) -
      noise +
      ACOUSTICS.arrayGainDb +
      ACOUSTICS.processingGainDb -
      this.baffleLossDb(path.bearingDeg)
    );
  }

  /** Extra loss for a true bearing that falls in the blind zone behind us. */
  baffleLossDb(trueBearingDeg: number): number {
    const relative = headingDifference(this.own.headingDeg, trueBearingDeg);
    return Math.abs(relative) > 180 - ACOUSTICS.baffleHalfWidthDeg ? ACOUSTICS.baffleLossDb : 0;
  }

  /** Listen in every direction once and return one waterfall line. */
  sweep(): SonarSweep {
    const levels = new Float32Array(BEARING_BINS);
    const sources = this.world.vessels
      .filter((v) => v !== this.own)
      .map((v) => ({ bearing: this.world.soundPath(this.own, v).bearingDeg, excess: this.signalExcessDb(v) }));

    for (let bin = 0; bin < BEARING_BINS; bin++) {
      const bearing = bin + 0.5;
      // Background flickers by a couple of dB; it's a little louder in the
      // baffles, where your own propeller noise leaks in.
      const inBaffles = this.baffleLossDb(bearing) > 0;
      const parts = [gaussian(this.random) * 1.5 + (inBaffles ? 1.5 : 0)];
      for (const s of sources) {
        const offBeam = Math.abs(headingDifference(s.bearing, bearing));
        if (offBeam > ACOUSTICS.beamWidthDeg * 3) continue;
        // Beam shape: full strength on the bearing, fading off to the sides.
        const beamLoss = 12 * (offBeam / ACOUSTICS.beamWidthDeg) ** 2;
        parts.push(s.excess - beamLoss + gaussian(this.random) * 1.5);
      }
      levels[bin] = addDecibels(...parts);
    }
    return { timeSeconds: this.world.timeSeconds, levels, ownHeadingDeg: this.own.headingDeg };
  }
}
