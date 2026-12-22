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
 *                     that pitch + array gain + narrowband processing gain
 *                     - how far off the beam the contact is.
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
 *     - The gains (NARROWBAND below) are single tuned numbers, like the
 *       waterfall's, so the 24 km map plays at a good pace.
 *     - A ship's hiss is given the same strength at every LOFAR pitch.
 *     - Your own machinery hums don't show on your own display (real
 *       operators have to learn and ignore them).
 */

import { addDecibels, ACOUSTICS, transmissionLossDb } from "./acoustics.ts";
import { evenBackground } from "./normalizer.ts";
import type { PassiveSonar } from "./passive-sonar.ts";
import { beamLossDb, dopplerFactor } from "./sonar-audio-model.ts";
import type { Vessel, World } from "../world/index.ts";

export const NARROWBAND = {
  /** LOFAR covers 0 to this many hertz, in bins this wide. */
  lofarMaxHz: 250,
  lofarBinHz: 0.5,
  /** DEMON covers 0 to this many hertz (pulse rates), in bins this wide. */
  demonMaxHz: 30,
  demonBinHz: 0.1,
  /** Gain from averaging the narrow pitch slices over each 2-second line, dB (tuned). */
  processingGainDb: 10,
  /** Gain of the DEMON pulse-rate analysis, dB (tuned). */
  demonGainDb: 10,
  /** How strongly the hiss pulses (fraction): normal, and when cavitating. */
  modulationDepth: 0.2,
  modulationDepthCavitating: 0.6,
  /** The shaft-rate line is this much weaker than the blade-rate line, dB. */
  shaftLineDb: -10,
  /** Twice the blade rate (the first harmonic) is this much weaker, dB. */
  bladeHarmonicDb: -6,
  /** Random flicker of the background, dB spread. */
  flickerDb: 1.5,
  /** Distant-shipping noise per hertz up to 100 Hz (Wenz "moderate shipping"), dB re 1 µPa²/Hz. */
  shippingNoiseDb: 70,
  /** Width of the hiss band used to work out "hiss per hertz" (the passive sonar band). */
  hissBandHz: ACOUSTICS.bandHighHz - ACOUSTICS.bandLowHz,
} as const;

export const LOFAR_BINS = Math.round(NARROWBAND.lofarMaxHz / NARROWBAND.lofarBinHz);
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

/** Normally distributed random number (mean 0, spread 1). */
function gaussian(random: () => number): number {
  const u = Math.max(1e-12, random());
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * random());
}

/** Put a line of `db` at `hz` into `levels` (power), shared with the neighbouring bin. */
function addLine(power: Float64Array, binHz: number, hz: number, db: number): void {
  const exact = hz / binHz;
  const bin = Math.floor(exact);
  const share = exact - bin;
  const p = 10 ** (db / 10);
  if (bin >= 0 && bin < power.length) power[bin] += p * (1 - share);
  if (bin + 1 >= 0 && bin + 1 < power.length) power[bin + 1] += p * share;
}

export class NarrowbandSonar {
  private readonly world: World;
  private readonly own: Vessel;
  private readonly sonar: PassiveSonar;
  private readonly random: () => number;

  constructor(world: World, own: Vessel, sonar: PassiveSonar, random: () => number = Math.random) {
    this.world = world;
    this.own = own;
    this.sonar = sonar;
    this.random = random;
  }

  /** Background noise per hertz at a pitch: sea noise plus our own hiss, dB re 1 µPa²/Hz. */
  noisePerHzDb(hz: number): number {
    const wind = this.world.surface.ambientNoiseDb(hz, this.own.depth);
    const shipping = NARROWBAND.shippingNoiseDb - 20 * Math.log10(Math.max(1, hz / 100));
    const sea = addDecibels(wind, shipping);
    const self = this.sonar.noiseBudget().selfNoiseDb - 10 * Math.log10(NARROWBAND.hissBandHz);
    return addDecibels(sea, self);
  }

  /** Loss (dB) from a contact to us at a low pitch, from the traced sound paths. */
  private lossDb(source: Vessel, hz: number): number {
    return transmissionLossDb(this.world.soundPath(this.own, source), hz);
  }

  /**
   * Strength (dB above the background, before flicker) of one hum from
   * `source` on a beam trained at `bearingDeg`, `widthDeg` wide. Exposed for tests.
   */
  toneExcessDb(
    source: Vessel,
    toneHz: number,
    toneLevelDb: number,
    bearingDeg: number,
    widthDeg: number = ACOUSTICS.beamWidthDeg,
  ): number {
    const path = this.world.soundPath(this.own, source);
    return (
      toneLevelDb -
      this.lossDb(source, toneHz) -
      this.noisePerHzDb(toneHz) +
      ACOUSTICS.arrayGainDb +
      NARROWBAND.processingGainDb -
      beamLossDb(bearingDeg, path.bearingDeg, widthDeg) -
      this.sonar.baffleLossDb(path.bearingDeg)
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
    for (const source of this.world.vessels) {
      if (source === this.own) continue;
      const signature = source.noiseSignature(this.world.water);
      const doppler = dopplerFactor(this.own, source);
      // LOFAR: each hum is a line; the hiss raises the whole floor.
      const hissPerHz = signature.broadbandDb - 10 * Math.log10(NARROWBAND.hissBandHz);
      const floor = this.toneExcessDb(source, 100, hissPerHz, bearingDeg, widthDeg);
      hissPower += 10 ** (floor / 10);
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
        const path = this.world.soundPath(this.own, source);
        const hissExcess =
          this.sonar.signalExcessDb(source) -
          beamLossDb(bearingDeg, path.bearingDeg, widthDeg) +
          NARROWBAND.demonGainDb;
        const depth = signature.cavitating ? NARROWBAND.modulationDepthCavitating : NARROWBAND.modulationDepth;
        const bladeDb = hissExcess + 20 * Math.log10(depth);
        // One set of lines per propeller shaft. A twin-shaft ship's two shafts
        // turn at slightly different rates, so its lines come in close pairs;
        // the shared hiss is split between them (3 dB each).
        const shafts = source.shaftRatesHz();
        const perShaftDb = bladeDb - 10 * Math.log10(shafts.length);
        for (const rate of shafts) {
          const shaftHz = rate * doppler;
          const bladeHz = shaftHz * source.noise.propellerBlades;
          addLine(demonPower, NARROWBAND.demonBinHz, shaftHz, perShaftDb + NARROWBAND.shaftLineDb);
          addLine(demonPower, NARROWBAND.demonBinHz, bladeHz, perShaftDb);
          addLine(demonPower, NARROWBAND.demonBinHz, 2 * bladeHz, perShaftDb + NARROWBAND.bladeHarmonicDb);
        }
      }
    }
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
