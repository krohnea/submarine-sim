/**
 * surface.ts — the sea surface: waves, wind, and the background noise they make.
 *
 * Plain-language summary:
 *   The ocean is never silent. Breaking waves and wind make a constant hiss
 *   that hides quiet targets, louder in rough weather. Sonar crews call this
 *   "ambient noise". The surface also acts like a mirror for sound.
 *
 *   Weather is described by the standard "sea state" scale (0 = glassy calm,
 *   6 = very rough). Noise levels follow the classic Knudsen curves measured
 *   during World War II, still the textbook reference today.
 */

/** Typical conditions for each sea state (WMO scale), rounded. */
const SEA_STATES = [
  { state: 0, description: "calm (glassy)", waveHeightM: 0, windKnots: 1, noiseAt1kHzDb: 44.5 },
  { state: 1, description: "calm (rippled)", waveHeightM: 0.1, windKnots: 5, noiseAt1kHzDb: 50 },
  { state: 2, description: "smooth", waveHeightM: 0.4, windKnots: 9, noiseAt1kHzDb: 55.5 },
  { state: 3, description: "slight", waveHeightM: 0.9, windKnots: 13, noiseAt1kHzDb: 61.5 },
  { state: 4, description: "moderate", waveHeightM: 1.9, windKnots: 19, noiseAt1kHzDb: 64.5 },
  { state: 5, description: "rough", waveHeightM: 3.3, windKnots: 24, noiseAt1kHzDb: 66.5 },
  { state: 6, description: "very rough", waveHeightM: 5, windKnots: 37, noiseAt1kHzDb: 68.5 },
] as const;

export class SeaSurface {
  readonly seaState: number;
  readonly description: string;
  readonly waveHeightM: number;
  readonly windKnots: number;
  private readonly noiseAt1kHzDb: number;

  constructor(seaState: number) {
    const entry = SEA_STATES[Math.max(0, Math.min(6, Math.round(seaState)))];
    this.seaState = entry.state;
    this.description = entry.description;
    this.waveHeightM = entry.waveHeightM;
    this.windKnots = entry.windKnots;
    this.noiseAt1kHzDb = entry.noiseAt1kHzDb;
  }

  /**
   * Background sea noise at a given pitch, in decibels (dB re 1 micropascal
   * squared per hertz, the standard sonar unit). Knudsen: noise falls about
   * 17 dB for every tenfold rise in frequency. Valid roughly 500 Hz - 25 kHz;
   * below that, distant shipping dominates and will be added with sonar.
   */
  ambientNoiseDb(frequencyHz: number): number {
    return this.noiseAt1kHzDb - 17 * Math.log10(frequencyHz / 1000);
  }
}
