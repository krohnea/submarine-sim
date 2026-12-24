/**
 * pops.ts — makes a stretch of the separate pops and clicks that fish and
 * snapping shrimp are heard as.
 *
 * Plain-language summary:
 *   Each pop starts sharply and dies away. A shrimp's snap is a tiny burst of
 *   random noise; a fish's pop rings at a pitch like a struck bubble. They
 *   come at random moments, with random strengths, and each pop differs a
 *   little from the last. The sound engine (sonar-audio.ts) asks for a new
 *   stretch every few seconds, so what you hear never repeats.
 *
 *   How long a pop lasts and its pitch come from src/world/sea-life.ts.
 *   No browser needed, so the tests can measure the result.
 */

import type { PopSound } from "../world/index.ts";

/** Extra room after a stretch for its last pops to die away, seconds. */
export const POP_TAIL_SECONDS = 0.05;

/**
 * `seconds` of pops plus the tail, one sample per 1/`rate` second. Its average
 * power is close to 1 over the whole pitch range, whatever the pops are like.
 */
export function makePops(
  pop: PopSound,
  seconds: number,
  rate: number,
  random: () => number,
): Float32Array<ArrayBuffer> {
  const data = new Float32Array(Math.ceil((seconds + POP_TAIL_SECONDS) * rate));
  const fade = pop.fadeSeconds * rate;
  // Average energy of one pop: strength² (mean of 0.3-1.3 squared) x the wave's mean square x its fade.
  const meanStrengthSquared = (1.3 ** 3 - 0.3 ** 3) / 3;
  const energy = meanStrengthSquared * (pop.ringHz ? 1 / 2 : 1 / 3) * (fade / 2);
  const scale = 1 / Math.sqrt((energy * pop.pulsesPerSecond) / rate);
  const count = Math.round(pop.pulsesPerSecond * seconds);
  for (let n = 0; n < count; n++) {
    const start = Math.floor(random() * seconds * rate);
    const strength = scale * (0.3 + random());
    // Fish differ in size, so their pitches do too: up to 15% either way (our choice).
    const step = pop.ringHz ? (2 * Math.PI * pop.ringHz * (0.85 + 0.3 * random())) / rate : 0;
    for (let i = 0; i < fade * 8 && start + i < data.length; i++)
      data[start + i] += strength * (step ? Math.sin(step * i) : random() * 2 - 1) * Math.exp(-i / fade);
  }
  return data;
}
