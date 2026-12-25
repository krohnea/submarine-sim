/**
 * sonar-audio-model.ts — works out what the sonar operator's headphones
 * should carry right now. It decides WHAT is heard; the browser sound engine
 * (src/game/sonar-audio.ts) turns that into actual sound.
 *
 * Plain-language summary:
 *   Real sonar operators listen as well as watch. They steer a listening beam
 *   onto a bearing and hear the water from that direction: the hiss of a
 *   ship's propeller, its steady machinery hums, and the "beat" of its
 *   propeller blades. This file builds that picture from the hidden world,
 *   using the same sonar equation as the waterfall (acoustics.ts), so what
 *   you hear always agrees with what you see:
 *
 *     - Loudness: how far each contact is above the background noise, on
 *       the listening beam. Off the beam, contacts fade fast (the same beam
 *       shape the waterfall uses). "All round" mode listens to every
 *       direction at once, without the beam's boost.
 *     - Background hiss: sea noise plus your own sub's noise. Speed up and
 *       the hiss gets louder: you are deafening yourself.
 *     - Muffling: sea water soaks up high pitches over distance (Thorp's
 *       absorption formula), and sound that has bent around a ridge loses
 *       its high pitches more (low pitches bend around obstacles better).
 *     - Blade beat: the propeller's hiss pulses once per blade pass, so a
 *       5-bladed propeller at 90 turns a minute beats 7.5 times a second.
 *       Cavitating propellers (bubbles) beat much more strongly. This is
 *       what real DEMON processing measures.
 *     - Tones: machinery hums at fixed pitches, shifted by Doppler: higher
 *       while a contact closes on you, lower as it opens. The sharp drop
 *       happens as it passes closest.
 *     - Direction: left/right in your ears follows the contact's bearing
 *       relative to your bow (dead ahead or astern = centre).
 *
 *   Simplified, with the reason:
 *     - The ear can't average for long the way the waterfall does, so a
 *       contact sounds about 18 dB (the waterfall's processing gain)
 *       quieter than it looks.
 *     - A pure tone competes only with the hiss in a narrow slice of
 *       pitch (the ear's "critical band", roughly 100 Hz wide at low
 *       pitches), not the whole 300-3,000 Hz band: about 14 dB easier to hear.
 *
 *   Textbook pieces: Doppler shift f' = f (c + v_listener) / (c + v_source)
 *   along the line of sight; Thorp absorption; the sonar equation.
 *
 *   This file also turns a ping's echoes into an "echo trace": the strength
 *   of what comes back over time, for the ping sound (echo delay = real
 *   travel time, so the gap you hear IS the range).
 */

import { degToRad, headingDifference, type NoiseSignature, type SoundSource, type World } from "../world/index.ts";
import { ACTIVE_SONAR, type PingResult } from "./active-sonar.ts";
import { ACOUSTICS, thorpAbsorptionDbPerKm } from "./acoustics.ts";
import { halfAngleOf, nearestBearing, pointingLossDb, type SonarArray } from "./sonar-array.ts";

/**
 * The listening model's settings. Not frozen: the audio test bench
 * (src/bench/) changes them live while a developer tunes the sound by ear.
 * The game itself never changes them, so the values below are what players hear.
 */
export const SONAR_AUDIO = {
  /** The ear doesn't get the waterfall's long averaging: contacts sound this much quieter (dB). */
  earPenaltyDb: ACOUSTICS.processingGainDb,
  /** Pure tones stand out from hiss by about this much: 10 log10(2,700 Hz band / 100 Hz critical band). */
  toneAdvantageDb: 14,
  /** Loudest a contact is allowed to get above the background (protects ears), dB. */
  maxAboveNoiseDb: 30,
  /** Below this a contact is silent (saves the sound engine work), dB. */
  silentBelowDb: -30,
  /** Most a contact fades when far off the listening beam, dB. */
  maxBeamLossDb: 40,
  /** Highest pitch of the hiss we model (top of the passive sonar band), hertz. */
  topHz: ACOUSTICS.bandHighHz,
  /** Lowest pitch of the hiss (bottom of the band), hertz. */
  bottomHz: ACOUSTICS.bandLowHz,
  /** Highest pitch left after bending around a ridge, hertz. */
  terrainMuffleHz: 800,
  /** Absorption (dB) at which we say a pitch has been "soaked up". */
  absorbedDb: 3,
  /** Speed of sound for the Doppler formula, m/s. */
  soundSpeed: 1_500,
  /** Beat strength (0-1) of a propeller's hiss: normal, and when cavitating. */
  beatDepth: 0.2,
  beatDepthCavitating: 0.6,
};

/** The ear hears changes this quick, seconds (our choice). */
const EAR_SECONDS = 0.1;

/** One steady hum as heard here. */
export interface HeardTone {
  /** Real pitch after Doppler, hertz (the sound engine shifts it up for speakers). */
  hz: number;
  /** How far above the background hiss, dB. */
  aboveNoiseDb: number;
  label: string;
}

/** Everything heard from one contact. */
export interface ContactSound {
  /** Key for the sound engine's voice. Never shown to the player. */
  key: string;
  trueBearingDeg: number;
  /** Left (-1) to right (+1), from the bearing relative to the bow. */
  pan: number;
  /** How far the hiss is above the background, dB (after beam and ear losses). */
  aboveNoiseDb: number;
  /** Highest pitch still present after absorption and terrain, hertz. */
  lowpassHz: number;
  /** How many times a second the hiss beats (blade rate), hertz. 0 = stopped. */
  bladeRateHz: number;
  /** Beat strength, 0-1. */
  beatDepth: number;
  /** Doppler factor (1 = no shift, above 1 = closing). */
  doppler: number;
  tones: HeardTone[];
  /** Not a steady hiss: separate pulses (fish, shrimp), or only notes (whales). Left out for vessels. */
  texture?: NoiseSignature["texture"];
}

/** What the headphones carry at one moment. */
export interface AudioScene {
  /** True bearing the listening beam points at, or null for "all round". */
  beamBearingDeg: number | null;
  /** How much your own noise, and any rain overhead, raise the background hiss, dB. */
  selfDeafeningDb: number;
  contacts: ContactSound[];
}

/** Highest pitch (Hz) that loses less than SONAR_AUDIO.absorbedDb over this range. */
export function absorptionCutoffHz(rangeMetres: number): number {
  const km = rangeMetres / 1000;
  let lo = 100;
  let hi = 20_000;
  if (thorpAbsorptionDbPerKm(hi / 1000) * km < SONAR_AUDIO.absorbedDb) return hi;
  // Absorption rises with pitch, so a simple halving search finds the cutoff.
  for (let i = 0; i < 30; i++) {
    const mid = Math.sqrt(lo * hi);
    if (thorpAbsorptionDbPerKm(mid / 1000) * km < SONAR_AUDIO.absorbedDb) lo = mid;
    else hi = mid;
  }
  return lo;
}

/** Velocity (m/s east, north) of a vessel through the water. */
function velocity(v: SoundSource): { east: number; north: number } {
  const h = degToRad(v.headingDeg);
  return { east: Math.sin(h) * v.speedMps, north: Math.cos(h) * v.speedMps };
}

/**
 * Doppler factor for sound from `source` heard by `listener`:
 * f' = f (c + v_l) / (c + v_s), with v_l = listener speed toward the source
 * and v_s = source speed away from the listener, both along the line between them.
 */
export function dopplerFactor(
  listener: SoundSource,
  source: SoundSource,
  soundSpeed: number = SONAR_AUDIO.soundSpeed,
): number {
  const dx = source.x - listener.x;
  const dy = source.y - listener.y;
  const d = Math.hypot(dx, dy) || 1;
  const ux = dx / d;
  const uy = dy / d;
  // Only movement along the line between the two matters. A contact passing side-on has no shift.
  const vl = velocity(listener);
  const vs = velocity(source);
  const listenerToward = vl.east * ux + vl.north * uy;
  const sourceAway = vs.east * ux + vs.north * uy;
  return (soundSpeed + listenerToward) / (soundSpeed + sourceAway);
}

/**
 * How much a contact fades because of where the listening beam points (dB).
 *
 * `widthDeg` is how wide a sector the beam covers: one normal beam
 * (ACOUSTICS.beamWidthDeg, 5°), or a wider sector the player drags on the
 * waterfall. A wider sector hears everything inside it at full strength, but
 * it also collects sea noise from that whole width, so the array's
 * directional boost shrinks: about 10 x log10(width / one beam's width) dB
 * (the directivity index of a line array falls as its beam widens; see
 * Urick, "Principles of Underwater Sound", ch. 3, and DOSITS "Sonar
 * equation"). Outside the sector, a contact fades as it does off one beam.
 */
export function beamLossDb(
  beamBearingDeg: number | null,
  contactBearingDeg: number,
  widthDeg: number = ACOUSTICS.beamWidthDeg,
): number {
  // All round: no beam to point, and so none of the array's directional boost.
  if (beamBearingDeg === null) return ACOUSTICS.arrayGainDb;
  const width = Math.max(ACOUSTICS.beamWidthDeg, widthDeg);
  const widening = Math.min(ACOUSTICS.arrayGainDb, 10 * Math.log10(width / ACOUSTICS.beamWidthDeg));
  // Distance outside the sector's flat middle part (0 anywhere inside it).
  const off = Math.max(
    0,
    Math.abs(headingDifference(beamBearingDeg, contactBearingDeg)) - (width - ACOUSTICS.beamWidthDeg) / 2,
  );
  return Math.min(SONAR_AUDIO.maxBeamLossDb, widening + 12 * (off / ACOUSTICS.beamWidthDeg) ** 2);
}

/**
 * Build the audio picture for `own`'s sonar (hull or towed array), listening on `beamBearingDeg`
 * (null = all round) with a beam `beamWidthDeg` wide (default: one beam).
 */
export function listenScene(
  world: World,
  own: SoundSource,
  sonar: SonarArray,
  beamBearingDeg: number | null,
  beamWidthDeg: number = ACOUSTICS.beamWidthDeg,
): AudioScene {
  const budget = sonar.noiseBudget();
  const contacts: ContactSound[] = [];
  for (const source of world.soundSources) {
    if (source === own) continue;
    const path = world.soundPath(sonar.listener, source);
    // The displays average over 2 s; the ear follows a whale's notes one by one.
    const signature = source.noiseSignature(world.water, EAR_SECONDS);
    const averaged = source.noiseSignature(world.water);
    const middle = path.bearingDeg;
    const aboveNoiseDb = Math.min(
      SONAR_AUDIO.maxAboveNoiseDb,
      sonar.signalExcessDb(source) +
        (signature.broadbandDb - averaged.broadbandDb) -
        SONAR_AUDIO.earPenaltyDb -
        pointingLossDb(
          sonar,
          beamBearingDeg,
          nearestBearing(beamBearingDeg, middle, halfAngleOf(source, sonar.listener)),
          beamWidthDeg,
        ),
    );
    let lowpassHz = Math.min(SONAR_AUDIO.topHz, absorptionCutoffHz(path.slantRange));
    // Sound that only reaches us by bending over a ridge loses its high pitches.
    if (path.propagation.dominantPath() === "diffracted") lowpassHz = Math.min(lowpassHz, SONAR_AUDIO.terrainMuffleHz);
    // The ear hears the first shaft's beat (a twin-shaft ship's two beats are
    // within a couple of per cent of each other).
    const bladeRateHz = (source.shaftRatesHz()[0] ?? 0) * source.noise.propellerBlades;
    const doppler = dopplerFactor(own, source);
    const tones = signature.tonals.map((t) => ({
      hz: t.hz * doppler,
      aboveNoiseDb: Math.min(
        SONAR_AUDIO.maxAboveNoiseDb,
        aboveNoiseDb + (t.levelDb - signature.broadbandDb) + SONAR_AUDIO.toneAdvantageDb,
      ),
      label: t.label,
    }));
    // Left or right in your headphones: dead ahead and dead astern are both in the middle.
    const relative = headingDifference(own.headingDeg, path.bearingDeg);
    contacts.push({
      key: source.id,
      trueBearingDeg: path.bearingDeg,
      pan: Math.sin(degToRad(relative)),
      aboveNoiseDb,
      lowpassHz,
      bladeRateHz: bladeRateHz * doppler,
      beatDepth: signature.cavitating ? SONAR_AUDIO.beatDepthCavitating : SONAR_AUDIO.beatDepth,
      doppler,
      tones,
      ...(signature.texture ? { texture: signature.texture } : {}),
    });
  }
  return { beamBearingDeg, selfDeafeningDb: budget.selfDeafeningDb + budget.rainDb, contacts };
}

/** A ping's echoes as a sound: echo strength over time since the ping left. */
export interface EchoTrace {
  /** Seconds (simulated) covered by each entry: out-and-back time across one range cell. */
  secondsPerBin: number;
  /** Strongest echo above the noise in each range cell, dB (-Infinity = nothing). */
  levelsDb: Float32Array;
}

/**
 * Turn a ping's echoes into an echo trace, as heard on the listening beam
 * (or all round). Echo time = 2 x range / sound speed, the real travel time.
 */
export function echoTrace(ping: PingResult, beamBearingDeg: number | null): EchoTrace {
  const levelsDb = new Float32Array(ping.rangeBins).fill(-Infinity);
  const degPerBin = 360 / ping.bearingBins;
  for (let b = 0; b < ping.bearingBins; b++) {
    const loss = beamBearingDeg === null ? 0 : beamLossDb(beamBearingDeg, (b + 0.5) * degPerBin);
    if (loss >= SONAR_AUDIO.maxBeamLossDb) continue;
    for (let r = 0; r < ping.rangeBins; r++) {
      const db = ping.levels[b * ping.rangeBins + r] - loss;
      if (db > levelsDb[r]) levelsDb[r] = db; // NaN (not looked at) never wins
    }
  }
  return { secondsPerBin: (2 * ping.cellMetres) / ACTIVE_SONAR.soundSpeed, levelsDb };
}
