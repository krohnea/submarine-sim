/**
 * narrowband.ts — the narrowband sonar: what is making a sound, rather than
 * where it is.
 *
 * Plain-language summary:
 *   The waterfall (passive-sonar.ts) adds up all pitches together and shows
 *   WHERE sounds come from. Real sonar crews then point a listening beam at
 *   one bearing and split the sound into its pitches, to find out WHAT it is.
 *   This file does two such analyses every 2 seconds, on the trained bearing
 *   (one 5° beam) or on a wider sector the player drags on the waterfall:
 *
 *   LOFAR (low-frequency analysis and recording), 0-250 Hz:
 *     Machinery hums at fixed pitches: generators (50 or 60 Hz), pumps,
 *     diesel engines. Each shows as a thin steady line. The set of lines is
 *     a fingerprint of the vessel type. Because a hum puts all its energy in
 *     one pitch, it stands out against sea noise far better than the
 *     vessel's hiss does. Lines shift with Doppler (higher while closing).
 *
 *   DEMON (demodulation of envelope modulation on noise), 0-30 Hz:
 *     A propeller makes its hiss pulse every time a blade passes. DEMON
 *     measures how fast the hiss pulses. It shows a line at the shaft rate
 *     (turns per second) and a stronger one at the blade rate (shaft rate x
 *     number of blades). Divide one by the other and you have counted the
 *     blades. Cavitating propellers pulse much more strongly.
 *
 *   Each line comes from the same sonar equation as everything else:
 *     line strength = hum level - transmission loss - sea and own noise in
 *                     that pitch + array gain + narrow-slice gain
 *                     - how far off the beam the contact is.
 *   The narrow-slice gain is for hums only. A hum sits whole inside one pitch
 *   slice, while a slice half as wide lets in half the noise, so each halving
 *   of the slice width lifts a hum 3 dB (J. O. Smith, Spectral Audio Signal
 *   Processing, https://ccrma.stanford.edu/~jos/sasp/Processing_Gain.html).
 *   A ship's hiss is noise too, so it gets no such gain. Averaging over time
 *   lifts neither: it only steadies the background, which is why the
 *   background flickers by just flickerDb.
 *
 *   DEMON lines follow a different sum. DEMON squares the sound to find its
 *   pulse, so the pulse of a hiss that fills only a share of what the beam
 *   hears comes out weaker by that share squared: a faint ship that gets 10 dB
 *   fainter loses 20 dB here. Then the narrow 0.1 Hz slices lift it:
 *     line strength = 20 log(pulse depth) + 20 log(ship's hiss / all hiss and
 *                     noise in the beam) + 10 log(listening band / slice width)
 *   Worked out from the pulsing-noise model in Zhang, Wang and Du 2025
 *   (Sensors 25(24):7434, eq. 11: hiss multiplied by [1 + A cos], plus other
 *   noise); the squared loss agrees with Vishnu and Chitre 2017 (IEEE Trans.
 *   Aerosp. Electron. Syst. 53(4)).
 *   tests/narrowband.test.ts checks it against simulated pulsing noise.
 *
 *   Each LOFAR line comes in two versions: as received ("raw"), and with the
 *   background evened out (normalizer.ts) so lines stand out beside a loud
 *   ship. The player's Raw / Evened switch picks which one is drawn.
 *
 *   Sources: LOFAR (https://en.wikipedia.org/wiki/Low_Frequency_Analyzer_and_Recorder);
 *   DEMON shaft and blade lines: Novel DEMON spectra analysis techniques
 *   (J. Electr. Eng. Technol., 2022, https://link.springer.com/article/10.1007/s42835-022-01167-3).
 *
 *   Simplified, with the reason:
 *     - Sea noise at these low pitches: the wind-and-wave noise
 *       (Hildebrand et al. 2021, see world/surface.ts) is held flat below
 *       400 Hz, and distant shipping takes over.
 *       We add a flat "moderate shipping" level of 70 dB re 1 µPa²/Hz up to
 *       100 Hz, falling 20 dB per tenfold rise in pitch above that, read off
 *       Wenz's ambient-noise curves (Wenz 1962, J. Acoust. Soc. Am. 34:1936;
 *       summarised at https://dosits.org/science/advanced-topics/introduction-to-ocean-noise/).
 *     - The hull array gain is a single tuned number, the same one the waterfall
 *       uses, so the 24 km map plays at a good pace.
 *     - How deeply a propeller's hiss pulses, and how much weaker the shaft
 *       and twice-blade lines are, are tuned: no measured values found yet.
 *     - A 0.1 Hz DEMON slice really needs 10 seconds of sound, and the steady
 *       background about 8 such stretches. We draw a finished line every 2 s.
 *     - A ship's hiss is given the same strength at every LOFAR pitch.
 *     - Your own machinery hums don't show on your own display (real
 *       operators have to learn and ignore them).
 */

import { addDecibels, ACOUSTICS, transmissionLossDb } from "./acoustics.ts";
import { evenBackground } from "./normalizer.ts";
import { gaussian, halfAngleOf, nearestBearing, pointingLossDb, type SonarArray } from "./sonar-array.ts";
import { dopplerFactor } from "./sonar-audio-model.ts";
import type { SoundSource, Vessel, World } from "../world/index.ts";

/** Fixed facts about the two narrowband displays. */
export const NARROWBAND = {
  /** LOFAR covers 0 to this many hertz, in bins this wide. */
  lofarMaxHz: 250,
  lofarBinHz: 0.5,
  /** DEMON covers 0 to this many hertz (pulse rates), in bins this wide. */
  demonMaxHz: 30,
  demonBinHz: 0.1,
  /** How strongly the hiss pulses (fraction): normal, and when cavitating. */
  modulationDepth: 0.2,
  modulationDepthCavitating: 0.6,
  /** The shaft-rate line is this much weaker than the blade-rate line, dB. */
  shaftLineDb: -10,
  /** Twice the blade rate (the first harmonic) is this much weaker, dB. */
  bladeHarmonicDb: -6,
  /** Random flicker of the background, dB spread: what about 8 averages leave. */
  flickerDb: 1.5,
  /** Distant-shipping noise per hertz up to 100 Hz (Wenz "moderate shipping"), dB re 1 µPa²/Hz. */
  shippingNoiseDb: 70,
  /** Width of the hiss band used to work out "hiss per hertz" (the passive sonar band). */
  hissBandHz: ACOUSTICS.bandHighHz - ACOUSTICS.bandLowHz,
} as const;

/**
 * How much a hum gains over noise measured per hertz, because LOFAR's pitch
 * slices are narrower than 1 Hz: 3 dB for half-hertz slices.
 */
export const NARROW_SLICE_GAIN_DB = 10 * Math.log10(1 / NARROWBAND.lofarBinHz);

/** How much a DEMON line gains because its slices are far narrower than the listening band: 44.3 dB. */
export const DEMON_SLICE_GAIN_DB = 10 * Math.log10(NARROWBAND.hissBandHz / NARROWBAND.demonBinHz);

/**
 * Strength (dB above the background) of the DEMON line of a pulsing hiss.
 * `pulseDepth`: how strongly it pulses (0-1). `share`: its part of all the
 * hiss and noise power in the beam (0-1). See the file header for the source.
 */
export function demonLineDb(pulseDepth: number, share: number): number {
  return 20 * Math.log10(pulseDepth) + 20 * Math.log10(share) + DEMON_SLICE_GAIN_DB;
}

/** How many pitch slices LOFAR has. */
export const LOFAR_BINS = Math.round(NARROWBAND.lofarMaxHz / NARROWBAND.lofarBinHz);
/** How many beat-rate slices DEMON has. */
export const DEMON_BINS = Math.round(NARROWBAND.demonMaxHz / NARROWBAND.demonBinHz);

/** One line of the narrowband displays. Levels are dB above the background. */
export interface NarrowbandLine {
  timeSeconds: number;
  bearingDeg: number;
  /** LOFAR as received: one value per lofarBinHz from 0 Hz. */
  lofar: Float32Array;
  /** The same LOFAR line with its background evened out (see normalizer.ts). */
  lofarEvened: Float32Array;
  /** DEMON: one value per demonBinHz from 0 Hz. */
  demon: Float32Array;
}

/** Put a line of `db` at `hz` into `levels` (power), shared with the neighbouring bin. */
function addLine(power: Float64Array, binHz: number, hz: number, db: number): void {
  // A line rarely falls exactly on a slice, so its power is split between the two nearest.
  const exact = hz / binHz;
  const bin = Math.floor(exact);
  const share = exact - bin;
  const p = 10 ** (db / 10);
  if (bin >= 0 && bin < power.length) power[bin] += p * (1 - share);
  if (bin + 1 >= 0 && bin + 1 < power.length) power[bin + 1] += p * share;
}

/**
 * Listens closely on one bearing and splits the sound up by pitch (LOFAR) and by how fast it pulses (DEMON).
 * These are the player's best tools for telling what a contact is.
 */
export class NarrowbandSonar {
  /** The hidden world it listens to. */
  private readonly world: World;
  /** Your own sub. */
  private readonly own: Vessel;
  /** The array it listens through: hull or towed. */
  private readonly sonar: SonarArray;
  /** Where random numbers come from (for the flicker of the background). Tests use a fixed sequence. */
  private readonly random: () => number;

  /** Connect the processor to one array. */
  constructor(world: World, own: Vessel, sonar: SonarArray, random: () => number = Math.random) {
    this.world = world;
    this.own = own;
    this.sonar = sonar;
    this.random = random;
  }

  /** Background noise per hertz at a pitch: sea noise plus our own hiss, dB re 1 µPa²/Hz. */
  noisePerHzDb(hz: number): number {
    const wind = this.world.seaNoiseDb(hz, this.sonar.listener);
    const shipping = NARROWBAND.shippingNoiseDb - 20 * Math.log10(Math.max(1, hz / 100));
    const sea = addDecibels(wind, shipping);
    return addDecibels(sea, this.sonar.ownNoisePerHzDb(hz));
  }

  /** Loss (dB) from a contact to us at a low pitch, from the traced sound paths. */
  private lossDb(source: SoundSource, hz: number): number {
    return transmissionLossDb(this.world.soundPath(this.sonar.listener, source), hz);
  }

  /**
   * Strength (dB above the background, before flicker) of one hum from
   * `source` on a beam trained at `bearingDeg`, `widthDeg` wide. Exposed for tests.
   */
  toneExcessDb(
    source: SoundSource,
    toneHz: number,
    toneLevelDb: number,
    bearingDeg: number,
    widthDeg: number = ACOUSTICS.beamWidthDeg,
  ): number {
    return this.excessPerHzDb(source, toneHz, toneLevelDb, bearingDeg, widthDeg) + NARROW_SLICE_GAIN_DB;
  }

  /**
   * Strength (dB above the background) of a contact's hiss on the same beam.
   * Both are noise, so the width of a pitch slice makes no difference.
   * Exposed for tests.
   */
  hissExcessDb(source: SoundSource, bearingDeg: number, widthDeg: number = ACOUSTICS.beamWidthDeg): number {
    const signature = source.noiseSignature(this.world.water);
    // Animals say so themselves: their calls are not spread evenly down to LOFAR's pitches.
    const hissPerHz = signature.lowHissPerHzDb ?? signature.broadbandDb - 10 * Math.log10(NARROWBAND.hissBandHz);
    return this.excessPerHzDb(source, 100, hissPerHz, bearingDeg, widthDeg);
  }

  /**
   * A contact's hiss across the whole listening band, against the noise in
   * the beam, dB. The waterfall's figure without its averaging gain, because
   * averaging steadies noise but doesn't change how loud the hiss is.
   * Exposed for tests.
   */
  bandHissDb(source: SoundSource, bearingDeg: number, widthDeg: number = ACOUSTICS.beamWidthDeg): number {
    const path = this.world.soundPath(this.sonar.listener, source);
    return (
      this.sonar.signalExcessDb(source) -
      ACOUSTICS.processingGainDb -
      this.pointingLossDb(source, bearingDeg, path.bearingDeg, widthDeg)
    );
  }

  /** What the beam loses by not pointing at the source (for a wide school of fish, at its nearest part). */
  private pointingLossDb(source: SoundSource, beamDeg: number, sourceDeg: number, widthDeg: number): number {
    const half = halfAngleOf(source, this.sonar.listener);
    return pointingLossDb(this.sonar, beamDeg, nearestBearing(beamDeg, sourceDeg, half), widthDeg);
  }

  /** The sonar equation both share: a level at the source, against the noise in 1 Hz at that pitch, dB. */
  private excessPerHzDb(
    source: SoundSource,
    hz: number,
    levelDb: number,
    bearingDeg: number,
    widthDeg: number,
  ): number {
    const path = this.world.soundPath(this.sonar.listener, source);
    return (
      levelDb -
      this.lossDb(source, hz) -
      this.noisePerHzDb(hz) +
      this.sonar.arrayGainDb -
      this.pointingLossDb(source, bearingDeg, path.bearingDeg, widthDeg) -
      this.sonar.directionLossDb(path.bearingDeg, hz)
    );
  }

  /**
   * Listen on `bearingDeg` and return one line for each narrowband display.
   * `widthDeg`: one beam (default) or a wider sector dragged on the waterfall,
   * which hears every contact inside it but with a higher noise floor.
   */
  sample(bearingDeg: number, widthDeg: number = ACOUSTICS.beamWidthDeg): NarrowbandLine {
    const lofarPower = new Float64Array(LOFAR_BINS);
    const demonPower = new Float64Array(DEMON_BINS);
    /** Every contact's hiss in one pitch slice, as a multiple of the background. */
    let hissPower = 0;
    const beamHiss = new Map<SoundSource, number>();
    for (const source of this.world.soundSources) {
      if (source !== this.own) beamHiss.set(source, 10 ** (this.bandHissDb(source, bearingDeg, widthDeg) / 10));
    }
    /** Everything the beam hears across the listening band: background (1) plus every contact's hiss. */
    const totalInBeam = [...beamHiss.values()].reduce((sum, power) => sum + power, 1);
    for (const source of this.world.soundSources) {
      if (source === this.own) continue;
      const signature = source.noiseSignature(this.world.water);
      const doppler = dopplerFactor(this.own, source);
      // LOFAR: each hum is a line; the hiss raises the whole floor.
      hissPower += 10 ** (this.hissExcessDb(source, bearingDeg, widthDeg) / 10);
      for (const tone of signature.tonals) {
        const hz = tone.hz * doppler;
        addLine(
          lofarPower,
          NARROWBAND.lofarBinHz,
          hz,
          this.toneExcessDb(source, hz, tone.levelDb, bearingDeg, widthDeg),
        );
      }
      // DEMON: how strongly the hiss pulses, at shaft rate, blade rate and twice blade rate.
      if (source.speedKnots > 0.5) {
        const depth = signature.cavitating ? NARROWBAND.modulationDepthCavitating : NARROWBAND.modulationDepth;
        // One set of lines per propeller shaft. A twin-shaft ship's two shafts
        // turn at slightly different rates, so its lines come in close pairs;
        // each shaft makes an equal part of the ship's hiss.
        const shafts = source.shaftRatesHz();
        const share = beamHiss.get(source)! / totalInBeam / shafts.length;
        const perShaftDb = demonLineDb(depth, share);
        for (const rate of shafts) {
          const shaftHz = rate * doppler;
          const bladeHz = shaftHz * source.noise.propellerBlades;
          addLine(demonPower, NARROWBAND.demonBinHz, shaftHz, perShaftDb + NARROWBAND.shaftLineDb);
          addLine(demonPower, NARROWBAND.demonBinHz, bladeHz, perShaftDb);
          addLine(demonPower, NARROWBAND.demonBinHz, 2 * bladeHz, perShaftDb + NARROWBAND.bladeHarmonicDb);
        }
      }
    }
    // Turn a line of added-up power into what the display shows: decibels, over a flickering background.
    const finish = (power: Float64Array, hiss: number) => {
      const out = new Float32Array(power.length);
      for (let i = 0; i < power.length; i++) {
        // Background noise (0 dB) and the contacts' hiss are both random
        // noise, so they flicker together; steady hums add on top by power.
        const background = (1 + hiss) * 10 ** ((gaussian(this.random) * NARROWBAND.flickerDb) / 10);
        out[i] = 10 * Math.log10(background + power[i]);
      }
      return out;
    };
    const lofar = finish(lofarPower, hissPower);
    return {
      timeSeconds: this.world.timeSeconds,
      bearingDeg,
      lofar,
      lofarEvened: evenBackground(lofar, NARROWBAND.lofarBinHz),
      demon: finish(demonPower, 0),
    };
  }
}
