/**
 * random.ts — repeatable ("seeded") randomness for building the world.
 *
 * Plain-language summary:
 *   The seafloor has random-looking bumps, but we want the SAME bumps every
 *   time a given map loads. That matters for testing, for after-action replays
 *   and for multiplayer, where every player's computer must agree on the world.
 *   So instead of Math.random() we use a small number generator that always
 *   produces the same sequence from the same starting number (the "seed").
 */

/** Returns a function that yields numbers in [0, 1), identical for identical seeds. */
export function createRandom(seed: number): () => number {
  // "mulberry32": a tiny, well-known generator. Quality is fine for terrain.
  // ">>> 0" keeps the number a whole number between 0 and about 4.29 billion (32 bits), as the recipe needs.
  let state = seed >>> 0;
  return () => {
    // Step to the next state, then scramble its bits with multiplications, shifts and "exclusive or" (^).
    // The odd-looking constants belong to the published recipe. Changing one would change every map.
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    // Divide by 2 to the power 32 to get a number from 0 up to, but not including, 1.
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Smooth "value noise": gentle random hills, used to roughen the seafloor.
 * A coarse grid of random heights is blended smoothly between grid points.
 * Several layers ("octaves") of finer and finer detail are added together.
 */
export class ValueNoise {
  /** The grid is 256 by 256 points, then repeats. */
  private readonly size = 256;
  /** The random height at each grid point, -1 to 1, stored row by row in one long list. */
  private readonly values: Float32Array;

  /** Fill the grid with random heights. The same seed always gives the same grid. */
  constructor(seed: number) {
    const random = createRandom(seed);
    this.values = new Float32Array(this.size * this.size);
    for (let i = 0; i < this.values.length; i++) this.values[i] = random() * 2 - 1;
  }

  /** One layer of noise in about -1..1 at grid coordinates (u, v). */
  private sample(u: number, v: number): number {
    // The grid cell the point is in (x0, y0), and how far across that cell it is (fx, fy: 0 to 1).
    const x0 = Math.floor(u);
    const y0 = Math.floor(v);
    const fx = u - x0;
    const fy = v - y0;
    // "Smoothstep" easing removes visible creases between grid cells.
    const sx = fx * fx * (3 - 2 * fx);
    const sy = fy * fy * (3 - 2 * fy);
    // Height at a grid point. The remainder arithmetic wraps round, so points beyond the edge reuse the grid.
    const at = (x: number, y: number) =>
      this.values[
        (((y % this.size) + this.size) % this.size) * this.size + (((x % this.size) + this.size) % this.size)
      ];
    // Blend across the cell's two horizontal edges first, then between those two results.
    const top = at(x0, y0) + (at(x0 + 1, y0) - at(x0, y0)) * sx;
    const bottom = at(x0, y0 + 1) + (at(x0 + 1, y0 + 1) - at(x0, y0 + 1)) * sx;
    return top + (bottom - top) * sy;
  }

  /**
   * Layered noise in about -1..1.
   * @param featureSize  size of the largest bumps, in the same units as u and v
   * @param octaves      how many layers of finer detail to add
   */
  fractal(u: number, v: number, featureSize: number, octaves = 4): number {
    let total = 0;
    let amplitude = 1;
    let frequency = 1 / featureSize;
    let norm = 0;
    // Each round adds a layer with bumps half as wide and half as high as the last.
    for (let i = 0; i < octaves; i++) {
      total += this.sample(u * frequency, v * frequency) * amplitude;
      norm += amplitude;
      amplitude *= 0.5;
      frequency *= 2;
    }
    // Dividing by the sum of the heights keeps the answer in about -1 to 1 however many layers were added.
    return total / norm;
  }
}
