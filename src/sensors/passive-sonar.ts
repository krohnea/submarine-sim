/**
 * passive-sonar.ts — your sub's listening sonar: the hull array.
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
 *     - any vessel or sea life whose sound reaches us, smeared across a few degrees
 *       (the beam width), and quieter if it is behind us in the "baffles"
 *   How loud a sub is here comes from the passive sonar equation in
 *   acoustics.ts, using the real geometry of the hidden world.
 *
 *   (The towed array, towed-array.ts, is the other set of hydrophones. Both
 *   answer the same questions, listed in sonar-array.ts.)
 *
 *   The two arrays are the ONLY way the player's screens learn about other subs. The
 *   sonar reads the world; the screens read the sonar.
 */

import { headingDifference, type SoundSource, type Vessel, type World } from "../world/index.ts";
import { ACOUSTICS, addDecibels, ambientBandLevelDb, rainRiseDb, transmissionLossDb } from "./acoustics.ts";
import {
  BEARING_BINS,
  budgetOf,
  gaussian,
  halfAngleOf,
  spreadLossDb,
  type NoiseBudget,
  type SonarArray,
  type SonarSweep,
} from "./sonar-array.ts";

/**
 * The hull array: hydrophones fixed to your sub. It works all the time, but has a blind zone behind you, and
 * your own noise reaches it easily.
 */
export class PassiveSonar implements SonarArray {
  /** How much it favours the direction it listens in, dB (see ACOUSTICS). */
  readonly arrayGainDb = ACOUSTICS.arrayGainDb;
  /** The hidden world it listens to. */
  private readonly world: World;
  /** Your own sub, which carries the array. */
  private readonly own: Vessel;
  /** Where random numbers come from. The tests put a fixed sequence here so results repeat. */
  private readonly random: () => number;
  /** Sea noise across the band, by whole metres of own depth (worked out once per depth). */
  private readonly ambientByDepth = new Map<number, number>();

  /** Fit the array to a vessel in the world. */
  constructor(world: World, ownVesselId: string, random: () => number = Math.random) {
    this.world = world;
    this.own = world.getVessel(ownVesselId);
    this.random = random;
  }

  /** The hull array listens from the sub itself. */
  get listener(): Vessel {
    return this.own;
  }

  /** Your own noise in one 1 Hz slice of pitch: the whole band's noise shared evenly over its width. */
  ownNoisePerHzDb(): number {
    return this.noiseBudget().selfNoiseDb - 10 * Math.log10(ACOUSTICS.bandHighHz - ACOUSTICS.bandLowHz);
  }

  /** The hull array can tell every bearing apart. */
  bearingsHeard(trueBearingDeg: number): number[] {
    return [trueBearingDeg];
  }

  /** The noise we have to listen through, including our own. */
  noiseBudget(): NoiseBudget {
    const selfNoiseDb = this.own.noiseSignature(this.world.water).broadbandDb - ACOUSTICS.hullIsolationDb;
    const ambient = this.ambientAtOwnDepthDb();
    return budgetOf(ambient, rainRiseDb(this.world, this.own, ambient), selfNoiseDb);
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
  signalExcessDb(source: SoundSource): number {
    const path = this.world.soundPath(this.own, source);
    const sourceLevel = source.noiseSignature(this.world.water).broadbandDb;
    const noise = this.noiseBudget().totalDb;
    return (
      // The passive sonar equation, one line per term: loud source, minus what fades on the way, minus the
      // noise in the way, plus what the array and the averaging gain, minus the blind zone, minus what one
      // beam misses of a wide source.
      sourceLevel -
      transmissionLossDb(path) -
      noise +
      ACOUSTICS.arrayGainDb +
      ACOUSTICS.processingGainDb -
      this.baffleLossDb(path.bearingDeg) -
      spreadLossDb(halfAngleOf(source, this.own), ACOUSTICS.beamWidthDeg)
    );
  }

  /** Extra loss for a true bearing that falls in the blind zone behind us. */
  baffleLossDb(trueBearingDeg: number): number {
    const relative = headingDifference(this.own.headingDeg, trueBearingDeg);
    return Math.abs(relative) > 180 - ACOUSTICS.baffleHalfWidthDeg ? ACOUSTICS.baffleLossDb : 0;
  }

  /** How badly it hears a direction: only the blind zone behind you matters for this array. */
  directionLossDb(trueBearingDeg: number): number {
    return this.baffleLossDb(trueBearingDeg);
  }

  /** Listen in every direction once and return one waterfall line. */
  sweep(): SonarSweep {
    // First work out where each source is and how loud. Then go round the compass, one degree at a time, and
    // add up everything heard in that direction.
    const levels = new Float32Array(BEARING_BINS);
    const sources = this.world.soundSources
      .filter((v) => v !== this.own)
      .map((v) => {
        const bearing = this.world.soundPath(this.own, v).bearingDeg;
        const half = halfAngleOf(v, this.own);
        // The baffles hide only the part of a wide source that lies in them, so its loss is taken bearing by bearing.
        const excess = this.signalExcessDb(v) + (half > 0 ? this.baffleLossDb(bearing) : 0);
        return { bearing, excess, half };
      });

    for (let bin = 0; bin < BEARING_BINS; bin++) {
      const bearing = bin + 0.5;
      // Background flickers by a couple of dB; it's a little louder in the
      // baffles, where your own propeller noise leaks in.
      const inBaffles = this.baffleLossDb(bearing) > 0;
      const parts = [gaussian(this.random) * 1.5 + (inBaffles ? 1.5 : 0)];
      for (const s of sources) {
        const offBeam = Math.max(0, Math.abs(headingDifference(s.bearing, bearing)) - s.half);
        if (offBeam > ACOUSTICS.beamWidthDeg * 3) continue;
        // Beam shape: full strength on the bearing, fading off to the sides.
        const beamLoss = 12 * (offBeam / ACOUSTICS.beamWidthDeg) ** 2;
        const hidden = s.half > 0 ? this.baffleLossDb(bearing) : 0;
        parts.push(s.excess - hidden - beamLoss + gaussian(this.random) * 1.5);
      }
      levels[bin] = addDecibels(...parts);
    }
    return { timeSeconds: this.world.timeSeconds, levels, ownHeadingDeg: this.own.headingDeg };
  }
}
