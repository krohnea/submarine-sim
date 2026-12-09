/**
 * controllers.ts — who gives each sub its orders.
 *
 * Plain-language summary:
 *   A Vessel only knows how to follow orders (speed, heading, depth). A
 *   controller decides those orders each tick:
 *     - HoldController: keeps whatever orders were last given. Used for the
 *       player's sub until the helm controls exist (step 3); the debug page's
 *       developer sliders change its orders directly.
 *     - CircleController: an autopilot that drives a fixed circle on the map,
 *       steering against the current so the circle doesn't drift. Used for the
 *       prototype's enemy sub.
 *   Later controllers could be a smarter enemy that reacts to noise, or a
 *   remote human player in multiplayer.
 */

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
