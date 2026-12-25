/**
 * units.ts — shared units, conversions and small geometry helpers.
 *
 * Plain-language summary:
 *   Inside the simulation everything uses metric "SI" units so the physics
 *   formulas stay simple: metres, seconds, metres per second, degrees Celsius.
 *   Sailors use knots and compass degrees, so these helpers convert for display.
 *
 * Coordinate system used everywhere in the world code:
 *   x     = metres east of the map's south-west corner
 *   y     = metres north of the map's south-west corner
 *   depth = metres below the sea surface (positive numbers go down)
 *   heading / bearing = compass degrees, 0 = north, 90 = east, clockwise
 */

/** One knot (nautical mile per hour) expressed in metres per second. */
export const METRES_PER_SECOND_PER_KNOT = 1852 / 3600;

/** Knots to metres per second. The physics works in metres per second; sailors speak in knots. */
export const knotsToMps = (knots: number): number => knots * METRES_PER_SECOND_PER_KNOT;
/** Metres per second back to knots, for showing on screen. */
export const mpsToKnots = (mps: number): number => mps / METRES_PER_SECOND_PER_KNOT;

/**
 * Degrees to radians. JavaScript's sine and cosine expect radians (a full circle is 2 x pi radians, about
 * 6.28).
 */
export const degToRad = (deg: number): number => (deg * Math.PI) / 180;
/** Radians back to degrees. */
export const radToDeg = (rad: number): number => (rad * 180) / Math.PI;

/** Wrap any angle into the compass range 0 (inclusive) to 360 (exclusive). */
export function normalizeHeading(deg: number): number {
  // "%" is the remainder after dividing: 370 % 360 is 10. For negative angles the remainder is negative too,
  // so a full turn is added: -10 becomes 350.
  const wrapped = deg % 360;
  return wrapped < 0 ? wrapped + 360 : wrapped;
}

/** Smallest signed turn from heading `from` to heading `to`, in -180..180 degrees. */
export function headingDifference(from: number, to: number): number {
  // Adding 540 (a turn and a half) before taking the remainder, then subtracting 180, makes the answer the
  // short way round: from 350 to 10 gives +20 (right), not -340.
  return ((to - from + 540) % 360) - 180;
}

/** A point in the hidden world. */
export interface Position {
  x: number;
  y: number;
  depth: number;
}

/** Horizontal (map) distance between two points, ignoring depth. */
export function horizontalDistance(a: Position, b: Position): number {
  return Math.hypot(b.x - a.x, b.y - a.y);
}

/** Straight-line 3D distance between two points, including depth difference. */
export function slantDistance(a: Position, b: Position): number {
  return Math.hypot(b.x - a.x, b.y - a.y, b.depth - a.depth);
}

/** Compass bearing from `a` to `b` (0 = north, 90 = east). */
export function bearingTo(a: Position, b: Position): number {
  return normalizeHeading(radToDeg(Math.atan2(b.x - a.x, b.y - a.y)));
}

/** Keep a value between a lowest and a highest limit: clamp(12, 0, 10) gives 10. */
export const clamp = (value: number, min: number, max: number): number => Math.min(max, Math.max(min, value));

/** Linear interpolation: t = 0 gives a, t = 1 gives b. */
export const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;
