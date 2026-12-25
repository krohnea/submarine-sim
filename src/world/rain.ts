/**
 * rain.ts — rain showers that drift across the map, and the noise they make
 * under water.
 *
 * Plain-language summary:
 *   Raindrops hitting the sea make a loud hiss. Heavy rain can bury a faint
 *   contact as well as a storm can, and stops as suddenly as it came. Each
 *   shower here is a round patch, heaviest in the middle, that moves with the
 *   wind. The noise depends on how hard it rains straight above you.
 *
 *   How loud: Ma et al. (2005), as given in Zhao and D'Asaro (2023, eq. 2),
 *   turn the noise level at 5 kHz into a rain rate. Turned round:
 *       level at 5 kHz = 42.4 + 15.4 x log10(rain rate in mm per hour)
 *   Rain noise is nearly the same at every depth.
 *
 *   Simplified: the level is held flat from 1 to 10 kHz (heavy rain is strong
 *   over that whole range). The falls outside it, 20 dB per tenfold drop in
 *   pitch below 1 kHz and 15 dB per tenfold rise above 10 kHz, are our
 *   assumption: published rain spectra reach down to several hundred hertz
 *   but we found no slope for it. Rain falls only straight overhead: a shower
 *   some way off is not heard.
 *
 *   Showers are scenario data (Scenario.rain); a map without any is unchanged.
 */

import { degToRad, knotsToMps } from "./units.ts";

/** One shower: where its middle is at the start, how it moves, how wide and how heavy it is. */
export interface ShowerSpec {
  x: number;
  y: number;
  towardDeg: number;
  knots: number;
  /** Distance from the middle at which the rain has dropped to about a third, metres. */
  radiusMetres: number;
  /** Rain in the middle, millimetres per hour (above about 10 is heavy). */
  peakMmPerHour: number;
}

/** Less rain than this makes no difference to the noise, mm per hour. */
const LEAST_RAIN = 0.1;

/** Where a shower's middle is at a mission time. */
export function showerCentre(s: ShowerSpec, timeSeconds: number): { x: number; y: number } {
  const gone = knotsToMps(s.knots) * timeSeconds;
  const a = degToRad(s.towardDeg);
  return { x: s.x + Math.sin(a) * gone, y: s.y + Math.cos(a) * gone };
}

/** How hard it is raining at a map point, millimetres per hour. */
export function rainRateAt(showers: readonly ShowerSpec[] | undefined, x: number, y: number, seconds: number): number {
  // Overlapping showers simply add up. Each fades outward in a bell shape from its middle.
  let rate = 0;
  for (const s of showers ?? []) {
    const c = showerCentre(s, seconds);
    rate += s.peakMmPerHour * Math.exp(-((x - c.x) ** 2 + (y - c.y) ** 2) / s.radiusMetres ** 2);
  }
  return rate < LEAST_RAIN ? 0 : rate;
}

/** Noise of rain under water at a pitch, dB re 1 µPa²/Hz (-Infinity when dry). */
export function rainNoiseDb(frequencyHz: number, mmPerHour: number): number {
  if (mmPerHour <= 0) return -Infinity;
  const level = 42.4 + 15.4 * Math.log10(mmPerHour);
  if (frequencyHz < 1_000) return level + 20 * Math.log10(Math.max(1, frequencyHz) / 1_000);
  return frequencyHz > 10_000 ? level - 15 * Math.log10(frequencyHz / 10_000) : level;
}
