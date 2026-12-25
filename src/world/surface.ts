/**
 * surface.ts — the sea surface: waves, wind, and the background noise they make.
 *
 * Plain-language summary:
 *   The ocean is never silent. Breaking waves and wind make a constant hiss
 *   that hides quiet targets, louder in rough weather. Sonar crews call this
 *   "ambient noise". The surface also acts like a mirror for sound.
 *
 *   Weather is described by the standard "sea state" scale (0 = glassy calm,
 *   6 = very rough), each with a typical wave height and wind speed.
 *
 *   Sea noise comes from a modern measured model: Hildebrand, Frasier,
 *   Baumann-Pickering & Wiggins (2021), "An empirical model for
 *   wind-generated ocean noise", J. Acoust. Soc. Am. 149(6):4516-4533,
 *   built from 291 long recordings. The game uses:
 *     - the model's level at 1 kHz for each Beaufort wind force, at 100 m
 *       and 1,000 m listening depth (Table IV), blended by wind speed;
 *     - the model's depth effect (Eq. 7: about 2.8 dB extra near the surface,
 *       fading over 600 m) to blend between those two depths;
 *     - below Beaufort 1, the model's low-wind rule (noise grows with
 *       10 log10 of wind speed, n = 0.5);
 *     - above 1 kHz, a fall of 15 dB per tenfold rise in pitch (m = -1.5);
 *     - below 400 Hz, flat: the model's low-wind noise peaks near 400 Hz.
 *   Simplified, with the reason: the full model's shape between 400 Hz and
 *   1 kHz and above 10 kHz depends on more coefficients than the paper
 *   prints in readable form, so those stretches use the straight -15 dB
 *   slope. The model is fitted from 200 Hz to 20 kHz; the 25 kHz high-pitch
 *   ping band uses the same slope a little beyond that.
 *   This replaced the Knudsen (1948) sea-state table in 2026-12; the two
 *   agree within about 1 dB at sea state 3.
 */

/**
 * Typical conditions for each sea state, rounded. Wave heights follow the
 * WMO sea-state code; wind speeds are the middle of the matching Beaufort
 * force (sea state 3 = Beaufort 4, 13 kn = 6.7 m/s).
 */
const SEA_STATES = [
  { state: 0, description: "calm (glassy)", waveHeightM: 0, windKnots: 1 },
  { state: 1, description: "calm (rippled)", waveHeightM: 0.1, windKnots: 5 },
  { state: 2, description: "smooth", waveHeightM: 0.4, windKnots: 9 },
  { state: 3, description: "slight", waveHeightM: 0.9, windKnots: 13 },
  { state: 4, description: "moderate", waveHeightM: 1.9, windKnots: 19 },
  { state: 5, description: "rough", waveHeightM: 3.3, windKnots: 24 },
  { state: 6, description: "very rough", waveHeightM: 5, windKnots: 37 },
] as const;

/**
 * Hildebrand et al. (2021), Table IV: wind-noise level at 1 kHz
 * (dB re 1 µPa²/Hz) for Beaufort 1-8, at 100 m and 1,000 m depth, with the
 * average wind speed of each Beaufort force (m/s at 10 m height, WMO scale,
 * the paper's Table I).
 */
export const WIND_NOISE_1KHZ = {
  windMps: [0.9, 2.4, 4.4, 6.7, 9.3, 12.3, 15.5, 18.9],
  at100mDb: [52.5, 55.3, 58.4, 62.6, 66.4, 69.3, 71.8, 74.0],
  at1000mDb: [50.5, 53.4, 56.5, 60.7, 64.4, 67.4, 69.9, 72.1],
} as const;

/** The model's depth effect (Eq. 7): e-folding depth in metres. */
const DEPTH_EFFECT_METRES = 600;
/** Below this pitch the wind noise is held flat (the model's ~400 Hz peak). */
export const WIND_NOISE_FLAT_BELOW_HZ = 400;
/** Fall above 1 kHz: dB per tenfold rise in pitch (the model's m = -1.5). */
const WIND_NOISE_DB_PER_DECADE = 15;

/** Wind-noise level at 1 kHz (dB re 1 µPa²/Hz) for a wind speed (m/s) and listening depth (m). */
export function windNoiseAt1kHzDb(windMps: number, depthM: number): number {
  const t = WIND_NOISE_1KHZ;
  // Read one column of the table at this wind speed.
  const at = (table: readonly number[]): number => {
    const u = Math.max(0.1, windMps);
    // Lighter than the table's first row: follow the model's low-wind rule downward.
    if (u <= t.windMps[0]) return table[0] + 10 * Math.log10(u / t.windMps[0]);
    const last = t.windMps.length - 1;
    // Stronger than its last row: hold the last value.
    if (u >= t.windMps[last]) return table[last];
    // Otherwise find the two rows either side of the wind speed and blend between them.
    let i = 0;
    while (t.windMps[i + 1] < u) i++;
    const f = Math.log10(u / t.windMps[i]) / Math.log10(t.windMps[i + 1] / t.windMps[i]);
    return table[i] + (table[i + 1] - table[i]) * f;
  };
  const shallow = at(t.at100mDb);
  const deep = at(t.at1000mDb);
  // How much of the near-surface extra noise is left at a depth (1 at the surface, fading with depth).
  const e = (d: number): number => Math.exp(-d / DEPTH_EFFECT_METRES);
  const d = Math.min(1000, Math.max(100, depthM));
  const w = (e(d) - e(1000)) / (e(100) - e(1000)); // 1 at 100 m, 0 at 1,000 m
  return deep + (shallow - deep) * w;
}

/**
 * The state of the sea surface over the whole map for one mission: how rough it is, how windy, and the noise
 * that makes. It doesn't change during a mission.
 */
export class SeaSurface {
  /** Sea state on the standard scale, 0 (glassy) to 6 (very rough). */
  readonly seaState: number;
  /** The scale's own word for it, such as "slight". */
  readonly description: string;
  /** Significant wave height, metres: about the average height of the highest third of the waves. */
  readonly waveHeightM: number;
  /** Wind speed, knots. */
  readonly windKnots: number;

  /** Look up a sea state. It is rounded and held to 0 to 6, so a value outside the scale can't cause an error. */
  constructor(seaState: number) {
    const entry = SEA_STATES[Math.max(0, Math.min(6, Math.round(seaState)))];
    this.seaState = entry.state;
    this.description = entry.description;
    this.waveHeightM = entry.waveHeightM;
    this.windKnots = entry.windKnots;
  }

  /**
   * Background sea noise at a given pitch and listening depth, in decibels
   * (dB re 1 micropascal squared per hertz, the standard sonar unit), from
   * the Hildebrand et al. (2021) wind-noise model (see top of file).
   * Distant shipping, which dominates below a few hundred hertz, is added
   * by the narrowband sonar.
   * @param depthM listener depth in metres (default 100 m). Held between 100 m and
   *   1,000 m, the two depths the model's table gives.
   */
  ambientNoiseDb(frequencyHz: number, depthM: number = 100): number {
    const windMps = (this.windKnots * 1852) / 3600;
    const f = Math.max(WIND_NOISE_FLAT_BELOW_HZ, frequencyHz);
    return windNoiseAt1kHzDb(windMps, depthM) - WIND_NOISE_DB_PER_DECADE * Math.log10(f / 1000);
  }
}
