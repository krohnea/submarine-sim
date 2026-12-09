/**
 * navigation.ts — dead reckoning: your best guess of where you are.
 *
 * Plain-language summary:
 *   A submerged sub has no GPS. The navigator starts from a known position
 *   and adds up "I went this fast, on this heading, for this long". That
 *   estimate is called dead reckoning (DR). It knows your speed through the
 *   water but NOT the current, so the guess slowly drifts away from the truth,
 *   exactly as on a real sub. The chart shows this estimate, never the truth.
 */

import { degToRad, type Vessel } from "../world/index.ts";

export interface FixPoint {
  x: number;
  y: number;
}

export class DeadReckoning {
  x: number;
  y: number;
  /** Past estimated positions, for drawing your track on the chart. */
  readonly track: FixPoint[] = [];
  private sinceTrackPoint = 0;

  constructor(start: FixPoint) {
    this.x = start.x;
    this.y = start.y;
    this.track.push({ ...start });
  }

  /** Add `dt` seconds of travel using only what the ship's own instruments know. */
  update(dt: number, own: Vessel): void {
    const heading = degToRad(own.headingDeg);
    this.x += Math.sin(heading) * own.speedMps * dt;
    this.y += Math.cos(heading) * own.speedMps * dt;
    this.sinceTrackPoint += dt;
    if (this.sinceTrackPoint >= 10) {
      this.sinceTrackPoint = 0;
      this.track.push({ x: this.x, y: this.y });
    }
  }
}
