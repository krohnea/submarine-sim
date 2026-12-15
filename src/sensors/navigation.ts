/**
 * navigation.ts — dead reckoning: your best guess of where you are.
 *
 * Plain-language summary:
 *   A submerged sub has no GPS. The navigator starts from a known position
 *   and adds up "I went this fast, on this heading, for this long". That
 *   estimate is called dead reckoning (DR). It knows your speed through the
 *   water but NOT the current, so the guess slowly drifts away from the truth,
 *   exactly as on a real sub. The chart shows this estimate, never the truth.
 *
 *   The estimate is kept on the chart: if it would run past the edge of the
 *   operating area it stops at the edge (the real sub is held there too, see
 *   world.ts), rather than wandering off the chart.
 */

import { clamp, degToRad, type Vessel } from "../world/index.ts";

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

  /** Size of the square chart, metres (the estimate is kept within 0..this). */
  private readonly mapSizeMetres: number;

  constructor(start: FixPoint, mapSizeMetres = Infinity) {
    this.mapSizeMetres = mapSizeMetres;
    this.x = start.x;
    this.y = start.y;
    this.track.push({ ...start });
  }

  /** Add `dt` seconds of travel using only what the ship's own instruments know. */
  update(dt: number, own: Vessel): void {
    const heading = degToRad(own.headingDeg);
    this.x += Math.sin(heading) * own.speedMps * dt;
    this.y += Math.cos(heading) * own.speedMps * dt;
    this.x = clamp(this.x, 0, this.mapSizeMetres);
    this.y = clamp(this.y, 0, this.mapSizeMetres);
    this.sinceTrackPoint += dt;
    if (this.sinceTrackPoint >= 10) {
      this.sinceTrackPoint = 0;
      this.track.push({ x: this.x, y: this.y });
    }
  }
}
