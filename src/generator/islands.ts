/**
 * islands.ts — picks the islands of a Large random map.
 *
 * Plain-language summary:
 *   About half of all Large maps have islands (generate.ts decides which).
 *   There are two sorts, and the seafloor decides which one fits:
 *     - Shelf islands: one to three low islands standing on a shallow shelf,
 *       on the land side of its edge.
 *     - A volcanic island: one of the old volcanoes in a chain, or beside a
 *       ridge, that grew all the way out of deep water. It is higher, and its
 *       flanks run down into the deep.
 *   The sizes and slopes stay inside what surveys of real islands found
 *   (ISLAND_LIMITS below; Klein et al. 2023 and Ricchi et al. 2020). Real
 *   small islands far outnumber big ones (Weigelt et al. 2013), so small ones
 *   turn up more often here too, though none smaller than 800 m across: that
 *   would be a rock. How many there are, how low shelf islands lie, and how
 *   wavy a coast is are our own choices.
 *
 *   Islands are always on the chart. Real ones have been for centuries.
 */

import { islandReach, type IslandSpec } from "../world/index.ts";
import type { Dice } from "./dice.ts";
import { compassAngle, placeFrom, type Region } from "./region.ts";

/**
 * The limits every island stays inside. The generator rolls between them and
 * the tests check the finished islands against them.
 */
export const ISLAND_LIMITS = {
  /** Average distance from the middle to the coast, metres. */
  shelfIslandRadius: { min: 400, max: 2_500 },
  volcanicIslandRadius: { min: 700, max: 3_000 },
  /**
   * Average climb from the coast to the top, metres up per metre across. The
   * land of 47 volcanic islands averages 4.3 to 13.1 degrees: 0.075 to 0.233.
   */
  volcanicLandSlope: { min: 0.075, max: 0.233 },
  shelfLandSlope: { min: 0.02, max: 0.075 },
  /** The shelf round Santa Maria is 0.6 to 8.7 km wide; ours stay on the narrow side to leave room to sail. */
  shelfWidth: { min: 600, max: 3_500 },
  shelfEdgeDepth: { min: 50, max: 170 },
  /** Steepest the shelf gets: its narrowest with its shallowest edge, 50 m down in 600 m. */
  shelfSlope: 0.083,
  /** Average underwater slopes run from 2.7 to 10.9 degrees; ours use the steeper half: 5.7 to 10.9 degrees. */
  flankSlope: { min: 0.1, max: 0.19 },
  /** Most the coast may bulge out or in, as a share of the radius. */
  coastWobble: 0.3,
} as const;

/** How far islands stay from the edge of the map, and the narrowest strait between two of them, metres. */
const FROM_EDGE = 3_000;
const STRAIT = 3_000;

/** Rolls a size with small ones more likely: halving the size is as likely as doubling it. */
const mostlySmall = (dice: Dice, range: { min: number; max: number }): number =>
  range.min * (range.max / range.min) ** dice.between(0, 1);

/** One island of a random shape, standing at `at`. */
function rollIsland(dice: Dice, at: { x: number; y: number }, volcanic: boolean): IslandSpec {
  const limits = ISLAND_LIMITS;
  const coastRadius = mostlySmall(dice, volcanic ? limits.volcanicIslandRadius : limits.shelfIslandRadius);
  const landSlope = volcanic ? limits.volcanicLandSlope : limits.shelfLandSlope;
  const shelfWidth = dice.between(limits.shelfWidth.min, limits.shelfWidth.max);
  const deepestEdge = Math.min(limits.shelfEdgeDepth.max, shelfWidth * limits.shelfSlope);
  return {
    ...at,
    coastRadius,
    // One slow wave makes the island longer than it is wide; quicker, smaller ones make bays and points.
    coastWaves: [
      { count: 2, size: dice.between(0.04, 0.16), phase: dice.between(0, 2 * Math.PI) },
      { count: 3, size: dice.between(0.02, 0.07), phase: dice.between(0, 2 * Math.PI) },
      { count: 5, size: dice.between(0.01, 0.04), phase: dice.between(0, 2 * Math.PI) },
      { count: 8, size: dice.between(0, 0.02), phase: dice.between(0, 2 * Math.PI) },
    ],
    heightMetres: coastRadius * dice.between(landSlope.min, landSlope.max),
    shelfWidth,
    // Never less than 50 m: at the narrowest shelf the two limits meet, and rounding must not push one past the other.
    shelfEdgeDepth: dice.between(limits.shelfEdgeDepth.min, Math.max(limits.shelfEdgeDepth.min, deepestEdge)),
    flankSlope: dice.between(limits.flankSlope.min, limits.flankSlope.max),
  };
}

/** Roll the islands of one Large map whose seafloor has been chosen. */
export function rollIslands(dice: Dice, region: Region): IslandSpec[] {
  const mapMetres = 48_000;
  const profile = region.seafloor.depthProfile;
  const volcanic = !profile;
  const wanted = volcanic ? 1 : dice.pick([1, 1, 2, 3]);
  const islands: IslandSpec[] = [];
  for (let tries = 0; tries < 60 && islands.length < wanted; tries++) {
    // Shelf islands stand on the shallow side: the second point of the depth profile is where the shelf ends.
    const ahead = profile ? dice.between(-20_000, profile.points[1].metres - 1_000) : dice.between(-16_000, 16_000);
    const side = dice.between(-18_000, 18_000);
    const at = placeFrom(mapMetres / 2, Math.hypot(ahead, side), (profile?.towardDeg ?? 0) + compassAngle(side, ahead));
    if ([at.x, at.y].some((v) => v < FROM_EDGE || v > mapMetres - FROM_EDGE)) continue;
    const island = rollIsland(dice, at, volcanic);
    const reach = islandReach(island, 0);
    if (islands.some((i) => Math.hypot(i.x - at.x, i.y - at.y) < reach + islandReach(i, 0) + STRAIT)) continue;
    islands.push(island);
  }
  return islands;
}
