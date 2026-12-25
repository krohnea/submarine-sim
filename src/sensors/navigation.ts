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

/** How often (seconds) the estimated position is added to the track. */
export const TRACK_INTERVAL_SECONDS = 10;

/** A point on the chart, metres east (x) and north (y) of its south-west corner. */
export interface FixPoint {
  x: number;
  y: number;
}

/**
 * The navigator's running guess of where the sub is. The chart draws this. The difference between it and the
 * truth is the current you were never told about.
 */
export class DeadReckoning {
  /** Estimated position now, metres east. */
  x: number;
  /** Estimated position now, metres north. */
  y: number;
  /**
   * Past estimated positions, for drawing your track on the chart and for
   * the Debrief replay: point i is where you thought you were at
   * i × TRACK_INTERVAL_SECONDS of mission time.
   */
  readonly track: FixPoint[] = [];
  /** Seconds since a point was last added to the track. */
  private sinceTrackPoint = 0;

  /** Size of the square chart, metres (the estimate is kept within 0..this). */
  private readonly mapSizeMetres: number;

  /** Start from a known position: the truth, at the start of the mission. */
  constructor(start: FixPoint, mapSizeMetres = Infinity) {
    this.mapSizeMetres = mapSizeMetres;
    this.x = start.x;
    this.y = start.y;
    this.track.push({ ...start });
  }

  /** Add `dt` seconds of travel using only what the ship's own instruments know. */
  update(dt: number, own: Vessel): void {
    const heading = degToRad(own.headingDeg);
    // Backing off a shore counts too: the log sees the water going the other way.
    const ahead = own.speedMps - own.asternMps;
    this.x += Math.sin(heading) * ahead * dt;
    this.y += Math.cos(heading) * ahead * dt;
    this.x = clamp(this.x, 0, this.mapSizeMetres);
    this.y = clamp(this.y, 0, this.mapSizeMetres);
    this.sinceTrackPoint += dt;
    // Small tolerance so 0.1 s steps that add up to 9.9999... still count as 10 s,
    // and the remainder is kept, so points stay exactly 10 s apart.
    if (this.sinceTrackPoint >= TRACK_INTERVAL_SECONDS - 1e-6) {
      this.sinceTrackPoint -= TRACK_INTERVAL_SECONDS;
      this.track.push({ x: this.x, y: this.y });
    }
  }
}
