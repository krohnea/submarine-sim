/**
 * islands.ts — the shape of an island: land, coastline, and the seafloor
 * falling away around it.
 *
 * Plain-language summary:
 *   An island is described by a handful of numbers (IslandSpec) and this file
 *   turns them into a height or depth at any place. Seen from the side, going
 *   from the middle outward, an island has three parts:
 *     1. Land, which slopes gently down to the coast. The game counts depth
 *        downward, so land is simply a negative depth: -80 is 80 m above the
 *        sea.
 *     2. The island's shelf: shallow seafloor that waves have worn down,
 *        ending at the shelf's edge. Round Santa Maria in the Azores it is
 *        0.6 to 8.7 km wide and its edge lies 50 to 170 m deep (Ricchi et al.
 *        2020).
 *     3. The flank: a steeper slope from the edge of the shelf down to the
 *        seafloor around it. Over 47 volcanic islands the underwater slopes
 *        average 2.7 to 10.9 degrees, and the land 4.3 to 13.1 (Klein et al.
 *        2023).
 *   Seen from above, the coast is a circle pushed in and out by a few smooth
 *   waves, so no two islands look alike.
 *
 *   The sizes are rolled in src/generator/islands.ts. The hand-built missions
 *   have no islands.
 */

import type { IslandSpec } from "./scenario.ts";
import { lerp } from "./units.ts";

/** Distance from the middle of the island to its coast in one direction, metres. `angle` is in radians. */
export function coastDistance(island: IslandSpec, angle: number): number {
  let wobble = 0;
  // Each wave goes round the island a whole number of times, so the coast always joins up with itself.
  for (const wave of island.coastWaves) wobble += wave.size * Math.cos(wave.count * angle + wave.phase);
  return island.coastRadius * (1 + wobble);
}

/**
 * How far a place is outside the island's coast, metres, measured straight out
 * from the middle. Negative on land.
 */
export function metresOffshore(island: IslandSpec, x: number, y: number): number {
  const [dx, dy] = [x - island.x, y - island.y];
  return Math.hypot(dx, dy) - coastDistance(island, Math.atan2(dy, dx));
}

/**
 * Depth of the island's own surface at a place, metres: negative on land, 0 at
 * the coast, and ever deeper further out. The real seafloor there is this or
 * the surrounding seafloor, whichever is shallower (see terrain.ts).
 */
export function islandDepth(island: IslandSpec, x: number, y: number): number {
  const off = metresOffshore(island, x, y);
  if (off <= 0) {
    // On land the ground climbs from the coast to a rounded top in the middle.
    const inland = Math.min(1, -off / coastDistance(island, Math.atan2(y - island.y, x - island.x)));
    return -island.heightMetres * inland * (2 - inland);
  }
  if (off <= island.shelfWidth) return lerp(0, island.shelfEdgeDepth, off / island.shelfWidth);
  return island.shelfEdgeDepth + (off - island.shelfWidth) * island.flankSlope;
}

/**
 * Radius of a circle round the island that holds all water shallower than
 * `depth`, metres. Ships and animals are kept outside such a circle.
 */
export function islandReach(island: IslandSpec, depth: number): number {
  const farthest = island.coastRadius * (1 + island.coastWaves.reduce((sum, w) => sum + Math.abs(w.size), 0));
  return (
    farthest +
    (depth <= island.shelfEdgeDepth
      ? (island.shelfWidth * depth) / island.shelfEdgeDepth
      : island.shelfWidth + (depth - island.shelfEdgeDepth) / island.flankSlope)
  );
}
