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
 *       standing in for the next ship along the lane.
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

export interface Controller {
  /** Called every tick before the vessel moves, so it can update `vessel.orders`. */
  update(vessel: Vessel, dt: number): void;
  /** Short description for the debug map. */
  describe(): string;
}

export class HoldController implements Controller {
  update(): void {
    // Orders are changed from outside (debug sliders now, helm controls later).
  }
  describe(): string {
    return "holding ordered course";
  }
}

export class CircleController implements Controller {
  readonly centerX: number;
  readonly centerY: number;
  readonly radius: number;
  readonly clockwise: boolean;
  /** How hard to steer back toward the circle: degrees of correction per metre off. */
  private readonly correctionDegPerMetre = 0.08;

  constructor(centerX: number, centerY: number, radius: number, clockwise: boolean) {
    this.centerX = centerX;
    this.centerY = centerY;
    this.radius = radius;
    this.clockwise = clockwise;
  }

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

  describe(): string {
    const direction = this.clockwise ? "clockwise" : "anticlockwise";
    return `circling ${direction}, radius ${this.radius} m`;
  }
}

export class TransitController implements Controller {
  readonly from: { x: number; y: number };
  readonly to: { x: number; y: number };
  readonly speedKnots: number;
  /** Turn around when this close to the end of the lane, metres. */
  private readonly arriveMetres = 500;

  constructor(from: { x: number; y: number }, to: { x: number; y: number }, speedKnots: number) {
    this.from = { ...from };
    this.to = { ...to };
    this.speedKnots = speedKnots;
  }

  update(vessel: Vessel): void {
    if (Math.hypot(this.to.x - vessel.x, this.to.y - vessel.y) < this.arriveMetres) {
      const end = { ...this.to };
      Object.assign(this.to, this.from);
      Object.assign(this.from, end);
    }
    vessel.orders.headingDeg = bearingTo(vessel, { ...this.to, depth: vessel.depth });
    vessel.orders.speedKnots = this.speedKnots;
  }

  describe(): string {
    return `on passage at ${this.speedKnots} kn toward ${(this.to.x / 1000).toFixed(0)} km E, ${(this.to.y / 1000).toFixed(0)} km N`;
  }
}

export class WanderController implements Controller {
  readonly centerX: number;
  readonly centerY: number;
  readonly radius: number;
  readonly minKnots: number;
  readonly maxKnots: number;
  readonly stopChance: number;
  private readonly random: () => number;
  /** Simulated seconds until the next change of course. */
  private untilChange = 0;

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

  describe(): string {
    return `fishing within ${(this.radius / 1000).toFixed(1)} km of ${(this.centerX / 1000).toFixed(1)} km E, ${(this.centerY / 1000).toFixed(1)} km N`;
  }
}
