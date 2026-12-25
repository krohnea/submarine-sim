/**
 * wreck.ts — a sunken ship lying on the seafloor.
 *
 * Plain-language summary:
 *   A wreck is modelled as a long box (the hull) resting on the bottom: a
 *   length, a width (beam), a height, and the direction its bow points. It
 *   is made of metal, so it echoes sound far more sharply than rock or mud,
 *   and it casts an acoustic shadow behind it, just as a real wreck does on
 *   a sonar picture. This file answers geometry questions about it; how
 *   loudly it echoes is worked out in src/sensors/active-sonar.ts.
 */

import type { WreckSpec } from "./scenario.ts";
import type { Terrain } from "./terrain.ts";
import { degToRad } from "./units.ts";

/** One sunken ship. It never moves; only the water above it gets deeper and shallower with the tide. */
export class Wreck {
  /** The wreck as the map's recipe describes it: place, size and which way it points. */
  readonly spec: WreckSpec;
  /** Depth of the seafloor the wreck rests on, below chart datum. */
  private readonly bottomBelowDatum: number;
  /** The real seafloor, needed for the tide's present height. */
  private readonly terrain: Terrain;
  /** Unit vector along the hull (bow direction) in map x/y. */
  private readonly along: { x: number; y: number };

  /**
   * Lay the wreck on the seafloor: find the bottom's depth at its middle, and work out which way the hull
   * points.
   */
  constructor(spec: WreckSpec, terrain: Terrain) {
    this.spec = spec;
    this.terrain = terrain;
    this.bottomBelowDatum = terrain.depthAt(spec.x, spec.y) - terrain.tideMetres;
    const h = degToRad(spec.headingDeg);
    this.along = { x: Math.sin(h), y: Math.cos(h) };
  }

  /** Metres east of the map's south-west corner. */
  get x(): number {
    return this.spec.x;
  }
  /** Metres north of the map's south-west corner. */
  get y(): number {
    return this.spec.y;
  }
  /** Depth of the seafloor the wreck rests on (its keel), below the surface (includes the tide). */
  get bottomDepth(): number {
    return this.bottomBelowDatum + this.terrain.tideMetres;
  }
  /** Depth of the top of the hull. */
  get topDepth(): number {
    return this.bottomDepth - this.spec.heightMetres;
  }

  /** Position of a map point in the hull's own frame: metres along the hull and across it. */
  local(x: number, y: number): { along: number; across: number } {
    // Offset from the wreck's middle, then turned so that one direction runs along the hull. (A dot product with
    // the hull's direction gives the distance along it; with the direction at right angles, the distance across.)
    const dx = x - this.spec.x;
    const dy = y - this.spec.y;
    return { along: dx * this.along.x + dy * this.along.y, across: dx * this.along.y - dy * this.along.x };
  }

  /** True if the map point (x, y) lies over the hull. */
  contains(x: number, y: number): boolean {
    const p = this.local(x, y);
    return Math.abs(p.along) <= this.spec.lengthMetres / 2 && Math.abs(p.across) <= this.spec.beamMetres / 2;
  }

  /**
   * How squarely a horizontal sound ray travelling in direction (dx, dy) hits
   * the hull's long side: 1 = straight at the side (broadside), 0 = along the
   * hull (end-on).
   */
  broadsideFactor(dx: number, dy: number): number {
    const len = Math.hypot(dx, dy) || 1;
    return Math.abs((dx * this.along.y - dy * this.along.x) / len);
  }

  /** The four hull corners, for drawing. */
  corners(): { x: number; y: number }[] {
    const l = this.spec.lengthMetres / 2;
    const b = this.spec.beamMetres / 2;
    const a = this.along;
    const across = { x: a.y, y: -a.x };
    // Bow and stern, left and right: plus or minus half the length and half the width, turned to the hull's
    // direction.
    return [
      [l, b],
      [l, -b],
      [-l, -b],
      [-l, b],
    ].map(([u, v]) => ({ x: this.spec.x + a.x * u + across.x * v, y: this.spec.y + a.y * u + across.y * v }));
  }
}
