/**
 * scattering.ts — how strongly the water itself echoes a ping, depth by depth.
 *
 * Plain-language summary:
 *   A ping does not only echo off the seafloor and targets. Tiny animals in
 *   the water (plankton, small fish with gas-filled swim bladders, krill)
 *   each scatter a little sound back. Added up, this "volume reverberation"
 *   is a haze of clutter on the scope that can hide a weak echo.
 *
 *   The animals gather in a "deep scattering layer" that moves every day:
 *   deep (a few hundred metres) by day, near the surface at night. It rises
 *   at sunset and sinks at sunrise ("diel vertical migration").
 *
 *   Sources:
 *     - DOSITS, "Sound scattering layers": layers mostly 200-1,000 m deep by
 *       day, rising at sunset and sinking at sunrise.
 *     - Volume scattering strength: about -70 dB in a dense layer, -90 dB in
 *       sparse water (measured -70 dB peak at 2 kHz, Smailes, "Low frequency
 *       volume reverberation in the North East Atlantic", Proc. IOA), rising
 *       slowly with pitch, +7 log10(f in kHz) (SEARAY model, as used in
 *       arXiv 2210.06535).
 *   Each map can give its own values (Scenario.scattering), so a future map
 *   generator can set them; otherwise DEFAULT_SCATTERING is used.
 *   Simplified: one layer of fixed thickness and strength; real layers vary
 *   by region, season and species. Patchy sea life comes in a later step.
 */

import type { ScatteringSpec } from "./scenario.ts";

/**
 * Typical open-ocean sea life, used when a map doesn't give its own
 * (Scenario.scattering). dB per cubic metre at 1 kHz.
 */
export const DEFAULT_SCATTERING: ScatteringSpec = {
  backgroundDb: -90,
  layerDb: -72,
  layerThicknessM: 100,
  dayDepthM: 400,
  nightDepthM: 80,
};

/**
 * Centre depth (m) of the deep scattering layer at a local time of day:
 * deep from 07:00 to 17:00, shallow from 20:00 to 04:00, moving in between.
 */
export function scatteringLayerDepth(hourOfDay: number, v: ScatteringSpec = DEFAULT_SCATTERING): number {
  const h = ((hourOfDay % 24) + 24) % 24;
  let dayFraction: number; // 1 = full day depth, 0 = full night depth
  if (h >= 7 && h <= 17) dayFraction = 1;
  else if (h > 17 && h < 20)
    dayFraction = 1 - (h - 17) / 3; // rising at dusk
  else if (h >= 4 && h < 7)
    dayFraction = (h - 4) / 3; // sinking at dawn
  else dayFraction = 0;
  return v.nightDepthM + (v.dayDepthM - v.nightDepthM) * dayFraction;
}

/** Volume scattering strength (dB per cubic metre) at a depth, time of day and pitch. */
export function volumeScatteringDb(
  depth: number,
  hourOfDay: number,
  frequencyHz: number,
  v: ScatteringSpec = DEFAULT_SCATTERING,
): number {
  const centre = scatteringLayerDepth(hourOfDay, v);
  const inLayer = Math.abs(depth - centre) <= v.layerThicknessM / 2;
  return (inLayer ? v.layerDb : v.backgroundDb) + 7 * Math.log10(Math.max(0.1, frequencyHz / 1000));
}
