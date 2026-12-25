/**
 * map-edge.ts — warns the player before their sub reaches the edge of the
 * operating area.
 *
 * Plain-language summary:
 *   The map is a square "operating area", like the patrol area a real
 *   submarine is assigned so friendly boats don't get in each other's way
 *   (navies call this water space management). The world holds the sub on
 *   the edge if it tries to cross (see world.ts). This file decides what the
 *   instrument panel says as the sub gets close, using the navigator's
 *   ESTIMATED position, because that is all the crew knows. Because the
 *   estimate drifts with the current, the real edge can come a little sooner
 *   or later than the warning suggests.
 */

/** Distance from the edge (metres) at which the first, gentle warning appears. */
export const EDGE_CAUTION_METRES = 2_000;
/** Distance from the edge (metres) at which the warning becomes urgent. */
export const EDGE_WARNING_METRES = 1_000;

/** What the panel should say about the edge. */
export interface EdgeWarning {
  level: "none" | "caution" | "warning" | "at-edge";
  /** Distance from the estimated position to the nearest edge, metres. */
  distanceMetres: number;
  /** Which edge is nearest: "north", "south", "east" or "west". */
  edge: "north" | "south" | "east" | "west";
  /** A course (compass degrees) that points straight back toward the middle of the area. */
  awayCourseDeg: number;
  /** The sentence to show on the panel ("" when there is nothing to say). */
  text: string;
}

/**
 * Work out the edge warning for an estimated position on a square map.
 * @param heldOnEdge true while the world is actually holding the sub on the edge.
 */
export function edgeWarning(x: number, y: number, sizeMetres: number, heldOnEdge = false): EdgeWarning {
  const distances = [
    { edge: "west" as const, d: x, away: 90 },
    { edge: "east" as const, d: sizeMetres - x, away: 270 },
    { edge: "south" as const, d: y, away: 0 },
    { edge: "north" as const, d: sizeMetres - y, away: 180 },
  ];
  // Pick whichever edge is closest.
  const nearest = distances.reduce((a, b) => (b.d < a.d ? b : a));
  const distanceMetres = Math.max(0, nearest.d);
  const km = (distanceMetres / 1000).toFixed(1);
  const away = String(nearest.away).padStart(3, "0");
  // The most serious case comes first.
  let level: EdgeWarning["level"] = "none";
  let text = "";
  if (heldOnEdge) {
    level = "at-edge";
    text = `EDGE OF OPERATING AREA (${nearest.edge}). You can't go further. Turn back, for example course ${away}°.`;
  } else if (distanceMetres <= EDGE_WARNING_METRES) {
    level = "warning";
    text = `Operating area edge ${km} km to the ${nearest.edge} (estimated). Turn back, for example course ${away}°.`;
  } else if (distanceMetres <= EDGE_CAUTION_METRES) {
    level = "caution";
    text = `Operating area edge ${km} km to the ${nearest.edge} (estimated).`;
  }
  return { level, distanceMetres, edge: nearest.edge, awayCourseDeg: nearest.away, text };
}
