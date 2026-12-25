/**
 * controllers.ts — who gives each sub its orders.
 *
 * Plain-language summary:
 *   A Vessel only knows how to follow orders (speed, heading, depth). A
 *   controller decides those orders each tick:
 *     - HoldController: keeps whatever orders were last given. Used for the
 *       player's sub: the game's helm and the debug page's
 *       developer sliders change its orders directly.
 *     - CircleController: an autopilot that drives a fixed circle on the map,
 *       steering against the current so the circle doesn't drift. Used for the
 *       prototype's enemy sub.
 *     - TransitController: a merchant ship on passage. Steers a straight
 *       shipping lane from one end to the other (the ends lie outside the
 *       map, so it sails in, across and out), then sails back the other way,
 *       standing in for the next ship along the lane. On a map with an island
 *       the lane may have turning points that take it round.
 *     - WanderController: a fishing boat working a patch of sea. Every few
 *       minutes it picks a new course and speed, as boats do when trawling
 *       or searching for fish, and turns back toward the middle of its patch
 *       if it strays too far. On random maps it may also lie stopped for a
 *       leg while it works its gear. Its choices come from a seeded random sequence,
 *       so the same mission always plays out the same way.
 *   Later controllers could be a smarter enemy that reacts to noise, or a
 *   remote human player in multiplayer.
 */

import { createRandom } from "./random.ts";
import { bearingTo, clamp, normalizeHeading } from "./units.ts";
import type { Vessel } from "./vessel.ts";

/** What every driver must be able to do. The world calls `update` without knowing or caring which kind it is. */
export interface Controller {
  /** Called every tick before the vessel moves, so it can update `vessel.orders`. */
  update(vessel: Vessel, dt: number): void;
  /** Short description for the debug map. */
  describe(): string;
}

/** Leaves the orders alone, so whoever set them last (you, at the helm) stays in charge. */
export class HoldController implements Controller {
  /** Nothing to do each tick. */
  update(): void {
    // Orders are changed from outside (debug sliders now, helm controls later).
  }
  /** Shown on the debug map. */
  describe(): string {
    return "holding ordered course";
  }
}

/** Drives round and round a fixed circle. */
export class CircleController implements Controller {
  /** The middle of the circle, metres east and north of the map's corner. */
  readonly centerX: number;
  readonly centerY: number;
  /** How far from the middle to sail, metres. */
  readonly radius: number;
  /** Which way round: true is clockwise seen from above. */
  readonly clockwise: boolean;
  /** How hard to steer back toward the circle: degrees of correction per metre off. */
  private readonly correctionDegPerMetre = 0.08;

  /** Just remembers the circle. The steering happens in `update`. */
  constructor(centerX: number, centerY: number, radius: number, clockwise: boolean) {
    this.centerX = centerX;
    this.centerY = centerY;
    this.radius = radius;
    this.clockwise = clockwise;
  }

  /** Pick the heading that keeps the sub on its circle. */
  update(vessel: Vessel): void {
    const center = { x: this.centerX, y: this.centerY, depth: vessel.depth };
    const fromCenter = bearingTo(center, vessel);
    const distance = Math.hypot(vessel.x - this.centerX, vessel.y - this.centerY);
    // Positive when outside the circle, negative when inside.
    const offCircle = distance - this.radius;
    // Head along the circle, then lean inward or outward to fix any error.
    const correction = clamp(offCircle * this.correctionDegPerMetre, -45, 45);
    vessel.orders.headingDeg = this.clockwise
      ? normalizeHeading(fromCenter + 90 + correction)
      : normalizeHeading(fromCenter - 90 - correction);
  }

  /** Shown on the debug map. */
  describe(): string {
    const direction = this.clockwise ? "clockwise" : "anticlockwise";
    return `circling ${direction}, radius ${this.radius} m`;
  }
}

/**
 * Sails a lane to its far end, then turns round and comes back. A lane is
 * straight unless it has turning points, which take it round an island.
 */
export class TransitController implements Controller {
  /** The two ends of the lane, metres. They swap over at each end, so `to` is always where the ship is bound. */
  readonly from: { x: number; y: number };
  readonly to: { x: number; y: number };
  /** The speed it keeps, knots. */
  readonly speedKnots: number;
  /** The turning points between the ends, in the order the ship meets them on this passage. */
  private readonly via: { x: number; y: number }[];
  /** How many of those turning points it has already passed. */
  private passed: number;
  /** Turn when this close to a turning point or the end of the lane, metres. */
  private readonly arriveMetres = 500;

  /**
   * Copies the two ends, because `update` swaps them and the scenario's own numbers must not change.
   * `startLeg` is how many turning points lie behind the ship when it starts.
   */
  constructor(
    from: { x: number; y: number },
    to: { x: number; y: number },
    speedKnots: number,
    via: readonly { x: number; y: number }[] = [],
    startLeg = 0,
  ) {
    this.from = { ...from };
    this.to = { ...to };
    this.speedKnots = speedKnots;
    this.via = [...via];
    this.passed = startLeg;
  }

  /** Point at the next turning point, or the far end of the lane, and swap the ends on arrival. */
  update(vessel: Vessel): void {
    const turn = this.via[this.passed];
    if (turn && Math.hypot(turn.x - vessel.x, turn.y - vessel.y) < this.arriveMetres) this.passed++;
    // Arrived? Then the two ends change places, and the next leg is the way back.
    if (Math.hypot(this.to.x - vessel.x, this.to.y - vessel.y) < this.arriveMetres) {
      const end = { ...this.to };
      Object.assign(this.to, this.from);
      Object.assign(this.from, end);
      // The turning points come in the opposite order on the way back.
      this.via.reverse();
      this.passed = 0;
    }
    vessel.orders.headingDeg = bearingTo(vessel, { ...(this.via[this.passed] ?? this.to), depth: vessel.depth });
    vessel.orders.speedKnots = this.speedKnots;
  }

  /** Shown on the debug map. */
  describe(): string {
    return `on passage at ${this.speedKnots} kn toward ${(this.to.x / 1000).toFixed(0)} km E, ${(this.to.y / 1000).toFixed(0)} km N`;
  }
}

/** Works a patch of sea, one short leg after another. */
export class WanderController implements Controller {
  /** The middle of the patch, metres east and north of the map's corner. */
  readonly centerX: number;
  readonly centerY: number;
  /** How far from the middle it may stray before turning back, metres. */
  readonly radius: number;
  /** The slowest and fastest it sails, knots. */
  readonly minKnots: number;
  readonly maxKnots: number;
  /** How often a new leg is spent stopped, from 0 (never) to 1 (always). */
  readonly stopChance: number;
  /**
   * Gives the next number of its private random sequence, 0 to 1. The same seed always gives the same
   * sequence.
   */
  private readonly random: () => number;
  /** Simulated seconds until the next change of course. */
  private untilChange = 0;

  /** Remember the patch and start the random sequence from its seed. */
  constructor(options: {
    centerX: number;
    centerY: number;
    radius: number;
    minKnots: number;
    maxKnots: number;
    seed: number;
    stopChance?: number;
  }) {
    this.centerX = options.centerX;
    this.centerY = options.centerY;
    this.radius = options.radius;
    this.minKnots = options.minKnots;
    this.maxKnots = options.maxKnots;
    this.stopChance = options.stopChance ?? 0;
    this.random = createRandom(options.seed);
  }

  /** Turn back if it has strayed, and choose a new leg when the present one is over. */
  update(vessel: Vessel, dt: number): void {
    const distance = Math.hypot(vessel.x - this.centerX, vessel.y - this.centerY);
    if (distance > this.radius) {
      // Strayed outside the patch: head back toward the middle (give or take 30°).
      vessel.orders.headingDeg = bearingTo(vessel, { x: this.centerX, y: this.centerY, depth: vessel.depth });
      this.untilChange = Math.min(this.untilChange, 60);
    }
    this.untilChange -= dt;
    if (this.untilChange > 0) return;
    // A new leg: 3 to 10 minutes long, at a new course and speed.
    this.untilChange = 180 + this.random() * 420;
    const toCenter = bearingTo(vessel, { x: this.centerX, y: this.centerY, depth: vessel.depth });
    const nearEdge = distance > this.radius * 0.7;
    vessel.orders.headingDeg = nearEdge
      ? normalizeHeading(toCenter + (this.random() - 0.5) * 60)
      : normalizeHeading(this.random() * 360);
    vessel.orders.speedKnots = Math.round(this.minKnots + this.random() * (this.maxKnots - this.minKnots));
    // Only boats that stop draw this extra number, so the hand-built missions play out as before.
    if (this.stopChance > 0 && this.random() < this.stopChance) vessel.orders.speedKnots = 0;
  }

  /** Shown on the debug map. */
  describe(): string {
    return `fishing within ${(this.radius / 1000).toFixed(1)} km of ${(this.centerX / 1000).toFixed(1)} km E, ${(this.centerY / 1000).toFixed(1)} km N`;
  }
}
