/**
 * tide.ts — the tide: the sea surface rising and falling twice a day.
 *
 * Plain-language summary:
 *   Charts give depths measured from a low-water reference level (the
 *   "chart datum"; in the US, mean lower low water), so that the real water
 *   is almost always at least as deep as the chart says. The tide then adds
 *   a height on top that rises and falls over about 12 hours 25 minutes
 *   (the main lunar tide, called M2), so the sea is deepest at high water.
 *
 *   Here: tide height above chart datum = range / 2 x (1 + cos(...)), so it
 *   swings from 0 (low water, exactly the charted depth) to the full range
 *   (high water) and back every 12.42 hours. Only the surface moves: a sub
 *   keeps its depth below the surface, while the seafloor ends up further
 *   below it. That's why chart depth + tide = real water depth.
 *
 *   Simplified: one tidal constituent only (real tides mix several, giving
 *   spring and neap tides), no tidal currents, the same tide everywhere on
 *   the map, and the prediction (the "tide table") is exact.
 *
 *   Sources: NOAA, "Tidal Datums" (https://tidesandcurrents.noaa.gov/datum_options.html);
 *   NOAA nautical chart tutorial, hydrography
 *   (https://oceanservice.noaa.gov/education/tutorial_nautical_charts/nautical_charts07_hydrography_7a.html).
 */

/** Period of the main lunar (M2) tide, seconds: 12.42 hours. */
export const M2_PERIOD_SECONDS = 12.42 * 3600;

/** One map's tide: how big it is, and where in its cycle the mission starts. Part of the map's recipe. */
export interface TideSpec {
  /** Difference between high and low water, metres. */
  rangeMetres: number;
  /** Hours after high water at which the mission starts. */
  startHoursAfterHighWater: number;
}

/** Height of the sea surface above chart datum, metres, at a mission time. */
export function tideHeight(spec: TideSpec | undefined, timeSeconds: number): number {
  if (!spec) return 0;
  const sinceHigh = timeSeconds + spec.startHoursAfterHighWater * 3600;
  return (spec.rangeMetres / 2) * (1 + Math.cos((2 * Math.PI * sinceHigh) / M2_PERIOD_SECONDS));
}

/** "Rising" or "falling" at a mission time. */
export function tideTrend(spec: TideSpec | undefined, timeSeconds: number): "rising" | "falling" | "none" {
  // Compare the height now with the height a minute from now.
  if (!spec) return "none";
  return tideHeight(spec, timeSeconds + 60) > tideHeight(spec, timeSeconds) ? "rising" : "falling";
}
