/**
 * dice.ts — repeatable random choices for the map generator.
 *
 * Plain-language summary:
 *   The generator makes hundreds of choices (how deep, how many ships, which
 *   way the wind blows). They all come from one number, the seed, so the same
 *   seed always makes the same map. This wraps the seeded random numbers from
 *   src/world/random.ts in a few easy-to-read helpers.
 */

import { createRandom } from "../world/index.ts";

/** A set of dice that always falls the same way for the same seed. */
export class Dice {
  /** Gives the next number from 0 up to 1. */
  private readonly random: () => number;

  /** @param seed any whole number; it decides every roll that follows. */
  constructor(seed: number) {
    this.random = createRandom(seed);
  }

  /** Any number from min to max. */
  between(min: number, max: number): number {
    return min + (max - min) * this.random();
  }

  /** A whole number from min to max, both included. */
  whole(min: number, max: number): number {
    return Math.floor(this.between(min, max + 1));
  }

  /** True this share of the time (0 to 1). */
  chance(share: number): boolean {
    return this.random() < share;
  }

  /** One item from a list. */
  pick<T>(items: readonly T[]): T {
    return items[Math.floor(this.random() * items.length)];
  }

  /** A compass direction. */
  bearing(): number {
    return this.between(0, 360);
  }

  /** A fresh seed for something that rolls its own dice. */
  seed(): number {
    return Math.floor(this.random() * 4294967296);
  }
}

/** Mixes a seed with a label and an attempt number into a new, unrelated-looking seed. */
export function mixSeed(seed: number, label: string, attempt: number): number {
  let h = (seed ^ 0x9e3779b9) >>> 0;
  for (const part of `${label}/${attempt}`) h = Math.imul(h ^ part.charCodeAt(0), 0x01000193) >>> 0;
  h = Math.imul(h ^ (h >>> 15), 0x85ebca6b) >>> 0;
  return (h ^ (h >>> 13)) >>> 0;
}
