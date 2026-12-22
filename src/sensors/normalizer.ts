/**
 * normalizer.ts — evens out the background of a pitch display (LOFAR), so
 * that thin lines show whether the sea around them is quiet or loud.
 *
 * Plain-language summary:
 *   A big ship's propeller hiss covers every pitch at once. Drawn as it is,
 *   it lights up the whole LOFAR display and its own machinery lines lose
 *   their contrast. Sonar processing deals with this by asking, for each
 *   pitch, "how much louder is this than the pitches either side of it?"
 *   A thin hum is much louder than its neighbours, so it stays bright; the
 *   hiss is as loud as its neighbours, so it goes dark.
 *
 *   The method is the "two-pass split window":
 *     1. For each pitch, average the pitches on both sides of it, leaving a
 *        small gap around the pitch itself (the "split") so that a hum
 *        doesn't count towards its own background.
 *     2. Any pitch far above that average is probably a hum, not background:
 *        replace it with the average.
 *     3. Average again over what is left. That is the background, and the
 *        result is how far each pitch stands above it.
 *
 *   It changes the picture only. It can't bring back a quiet hum that a
 *   louder ship's hiss is covering: both are heard together, and no display
 *   setting separates them. It has two known side effects: the display no longer
 *   shows how loud the background is (the Raw view does), and very strong
 *   lines slightly dim faint lines within `halfWidthHz` of them.
 *
 *   Sources: the method is described in Lampert 2010, "Spectrogram Track
 *   Detection", section 2.3.2.1
 *   (https://bmva-archive.org.uk/theses/2010/2010-lampert.pdf), and applied
 *   to LOFAR pictures of military sonar recordings in Fernandes et al. 2022,
 *   Remote Sensing 14(11):2648 (https://mdpi.com/2072-4292/14/11/2648/htm).
 *   Its settings must be chosen for the display (Zhu et al. 2021, J. Mar.
 *   Sci. Eng. 9(8):803, https://mdpi.com/2077-1312/9/8/803); the ones below
 *   are our own choice for 0.5 Hz slices, not published figures.
 */

export const NORMALIZER = {
  /** How far either side of a pitch the background is averaged over, hertz. */
  halfWidthHz: 12,
  /** The gap left either side of the pitch itself, hertz. */
  gapHz: 1,
  /** A pitch more than this many times the first average (in power) is treated as a hum. */
  clipRatio: 2,
} as const;

/**
 * Average of `power` within `half` bins either side of each bin, leaving out
 * the `gap` bins either side of it and the bin itself (gap < 0: leave out
 * nothing). Near the ends of the display it uses the neighbours there are.
 */
function neighbourMean(power: Float64Array, half: number, gap: number): Float64Array {
  const n = power.length;
  // Running total, so each average is two or four look-ups however wide it is.
  const total = new Float64Array(n + 1);
  for (let i = 0; i < n; i++) total[i + 1] = total[i] + power[i];
  const mean = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    const from = Math.max(0, i - half);
    const to = Math.min(n, i + half + 1);
    let sum = total[to] - total[from];
    let count = to - from;
    if (gap >= 0) {
      const gapFrom = Math.max(0, i - gap);
      const gapTo = Math.min(n, i + gap + 1);
      sum -= total[gapTo] - total[gapFrom];
      count -= gapTo - gapFrom;
    }
    mean[i] = sum / count;
  }
  return mean;
}

/**
 * Even out one line of a pitch display.
 * @param levelsDb level of each pitch slice, dB
 * @param binHz width of a slice, hertz
 * @returns how far each slice stands above the background around it, dB
 */
export function evenBackground(levelsDb: ArrayLike<number>, binHz: number): Float32Array {
  const n = levelsDb.length;
  const half = Math.round(NORMALIZER.halfWidthHz / binHz);
  const gap = Math.round(NORMALIZER.gapHz / binHz);
  const power = new Float64Array(n);
  for (let i = 0; i < n; i++) power[i] = 10 ** (levelsDb[i] / 10);

  const firstPass = neighbourMean(power, half, gap);
  const withoutHums = power.map((p, i) => (p > NORMALIZER.clipRatio * firstPass[i] ? firstPass[i] : p));
  const background = neighbourMean(withoutHums, half, -1);

  const evened = new Float32Array(n);
  for (let i = 0; i < n; i++) evened[i] = 10 * Math.log10(power[i] / background[i]);
  return evened;
}
