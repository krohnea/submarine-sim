/**
 * deep-ocean.ts — a standard deep-ocean test slice, used to prove that the
 * sound tracer makes convergence zones.
 *
 * Plain-language summary:
 *   Today's mission maps are under about 1 km deep, too shallow for
 *   convergence zones (real ones need several km of water and form about
 *   50-70 km out). To show the tracer gets them right anyway, this file
 *   builds a 100 km slice of open ocean 5 km deep with the "Munk profile":
 *   the textbook idealised deep-ocean sound-speed curve that acousticians
 *   use to test propagation models (Munk 1974, "Sound channel in an
 *   exponentially stratified ocean", JASA 55; formula and values as given
 *   in Jensen, Kuperman, Porter & Schmidt, "Computational Ocean Acoustics").
 *
 *     c(z) = 1500 [1 + eps (eta - 1 + e^-eta)],  eta = 2 (z - 1300) / 1300,
 *     eps = 0.00737
 *
 *   Sound is slowest at 1,300 m (the deep sound channel) and faster above
 *   (warmer) and below (more pressure). A path that dives from near the
 *   surface bends back up and returns to the surface far away: that ring of
 *   loud sound is the convergence zone. This slice is only used by the
 *   proof suite and the tests, never in a mission (Austin, 2026-12-17).
 */

import type { SliceEnvironment } from "./rays.ts";

/** Munk profile sound speed (m/s) at a depth (m). */
export function munkSoundSpeed(depth: number): number {
  const eta = (2 * (depth - 1300)) / 1300;
  return 1500 * (1 + 0.00737 * (eta - 1 + Math.exp(-eta)));
}

/** Depth of the flat seafloor in the test slice (m). */
export const DEEP_TEST_DEPTH = 5_000;

/**
 * A flat-bottomed (mud), range-independent deep-ocean slice `length` metres
 * long with the Munk profile and the given significant wave height.
 */
export function deepOceanSlice(length = 100_000, waveHeightM = 0.9): SliceEnvironment {
  const speeds = new Float32Array(DEEP_TEST_DEPTH + 51);
  for (let z = 0; z < speeds.length; z++) speeds[z] = munkSoundSpeed(z);
  const step = 100;
  const n = Math.ceil(length / step) + 2;
  return {
    length: length + step,
    bottomStep: step,
    bottomDepths: new Float32Array(n).fill(DEEP_TEST_DEPTH),
    bottomTypes: new Uint8Array(n), // 0 = mud
    profiles: [
      { range: 0, speeds },
      { range: length, speeds },
    ],
    waveHeightM,
  };
}
