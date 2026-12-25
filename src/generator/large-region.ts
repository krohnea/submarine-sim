/**
 * large-region.ts — picks the seafloor of a Large (48 km) random map.
 *
 * Plain-language summary:
 *   A Standard map is 24 km across and has room for one kind of seafloor
 *   (region.ts). A Large map covers four times the area, so each one joins
 *   two kinds that are found side by side in real oceans:
 *     - Shelf to deep sea: the shelf, its edge, the long slope with canyons,
 *       and the deep seafloor at the slope's foot, sometimes with a seamount.
 *     - Banks and drop-off: a deep shelf with low banks that ends at a slope.
 *     - Seamount chain: a row of old volcanoes over rough, hilly seafloor.
 *     - Ridge and seamounts: a mountain chain, with volcanoes beside it.
 *   Every slope and height stays inside the same published limits as on the
 *   Standard maps (REGION_LIMITS in region.ts). Two things get closer to the
 *   real sea, because there is room for them: the slope can run deeper, and
 *   canyons can be longer (Mediterranean ones average 23 km, Harris and
 *   Macmillan-Lawler 2015). Which kinds are joined, and how often each turns
 *   up, are our own choices.
 */

import { degToRad, type SeamountSpec, type ValleySpec } from "../world/index.ts";
import type { Dice } from "./dice.ts";
import { bellWidth, compassAngle, flat, placeFrom, REGION_LIMITS, type Region } from "./region.ts";

/** The four joined seafloors a Large map can have. rollLargeRegion below says what each one looks like. */
export type LargeRegionKind = "shelf-to-deep" | "banks-and-drop" | "seamount-chain" | "ridge-and-seamounts";

/** How far the seafloor recipe reaches past the middle of the map, metres: beyond every corner of a 48 km square. */
const REACH = 40_000;

/** A place at a distance and compass bearing from the middle of a Large map. */
const fromMiddle = (metres: number, bearingDeg: number) => placeFrom(24_000, metres, bearingDeg);

/** A seamount, and the half-width of its bell shape, which decides how close the next one may stand. */
interface Mountain extends SeamountSpec {
  width: number;
}

/**
 * Tries to stand another volcano on seafloor of this depth. Returns null if it
 * would stand in the flank of one already there: two together would add up to
 * an unrealistic cliff.
 */
function anotherSeamount(
  dice: Dice,
  others: readonly Mountain[],
  at: { x: number; y: number },
  depth: number,
  height: number,
): Mountain | null {
  const width = bellWidth(height, dice.between(REGION_LIMITS.mountainSlope.min, REGION_LIMITS.mountainSlope.max));
  if (others.some((m) => Math.hypot(m.x - at.x, m.y - at.y) < 1.1 * (m.width + width))) return null;
  return { ...at, summitDepth: depth - height, radius: 1.5 * width, width };
}

/** The mountains as the seafloor recipe wants them, without the note of their width. */
const plain = (mountains: readonly Mountain[]): SeamountSpec[] =>
  mountains.map(({ x, y, summitDepth, radius }) => ({ x, y, summitDepth, radius }));

/** "an extinct volcano" or "3 extinct volcanoes". */
const volcanoes = (count: number): string => (count === 1 ? "an extinct volcano" : `${count} extinct volcanoes`);

/** Roll the seafloor of one Large map. */
export function rollLargeRegion(kind: LargeRegionKind, dice: Dice): Region {
  const limits = REGION_LIMITS;
  const roll = (r: { min: number; max: number }) => dice.between(r.min, r.max);
  switch (kind) {
    case "shelf-to-deep": {
      const towardDeg = dice.bearing();
      // The shelf edge lies on the shallow side of the middle, which leaves room for the slope and the deep.
      const breakAt = dice.between(-13_000, -3_000);
      const breakDepth = roll(limits.shelfBreakDepth);
      const shelfSlope = roll(limits.shelfSlope);
      const slope = roll(limits.continentalSlope);
      const footDepth = dice.between(1_200, 2_400);
      const footAt = breakAt + (footDepth - breakDepth) / slope;
      const valleys: ValleySpec[] = [];
      for (let i = dice.whole(1, 4); i > 0; i--) {
        // Heads near the shelf break, runs down the slope give or take 25 degrees.
        const side = dice.between(-18_000, 18_000);
        const ahead = breakAt - 1_500;
        const head = fromMiddle(Math.hypot(ahead, side), towardDeg + compassAngle(side, ahead));
        const down = degToRad(towardDeg + dice.between(-25, 25));
        const length = dice.between(12_000, 26_000);
        valleys.push({
          head,
          mouth: { x: head.x + Math.sin(down) * length, y: head.y + Math.cos(down) * length },
          meander: dice.between(200, 900),
          extraDepth: roll(limits.canyonExtraDepth),
          halfWidth: roll(limits.canyonHalfWidth),
        });
      }
      // A volcano on the deep side, if its foot fits between the slope and the map's edge.
      const mountains: Mountain[] = [];
      for (let tries = 0; tries < 6 && mountains.length < 2; tries++) {
        const height = dice.between(420, Math.min(1_500, footDepth - 150));
        const ahead = dice.between(6_000, 24_000);
        const side = dice.between(-18_000, 18_000);
        const at = fromMiddle(Math.hypot(ahead, side), towardDeg + compassAngle(side, ahead));
        const mountain = anotherSeamount(dice, mountains, at, footDepth, height);
        if (mountain && ahead - 1.5 * mountain.width > footAt) mountains.push(mountain);
      }
      return {
        kind,
        name: "From the shelf to the deep sea",
        description:
          "A flat, shallow shelf, a long slope with canyons cut into it, and deep seafloor beyond" +
          (mountains.length > 0 ? `, with ${volcanoes(mountains.length)} standing on it.` : "."),
        coastal: true,
        // The survey was planned for the slope: closer lines than the deep needs, wider than the shelf would like.
        surveyDepth: (breakDepth + footDepth) / 2,
        seafloor: {
          ...flat(breakDepth),
          roughnessFeatureSize: dice.between(2_000, 5_000),
          roughnessAmplitude: dice.between(10, 25),
          seamounts: plain(mountains),
          valleys,
          depthProfile: {
            towardDeg,
            points: [
              { metres: breakAt - REACH, depth: Math.max(60, breakDepth - REACH * shelfSlope) },
              { metres: breakAt, depth: breakDepth },
              { metres: footAt, depth: footDepth },
              // Below the slope the seafloor flattens out.
              { metres: footAt + REACH, depth: footDepth + REACH * 0.008 },
            ],
          },
        },
      };
    }
    case "banks-and-drop": {
      const towardDeg = dice.bearing();
      const depth = dice.between(220, 340);
      const edgeAt = dice.between(2_000, 12_000);
      const footDepth = dice.between(900, 1_800);
      const slope = roll(limits.continentalSlope);
      const banks: SeamountSpec[] = [];
      for (let i = dice.whole(3, 6); i > 0; i--) {
        const height = dice.between(60, 140);
        const radius = 1.5 * bellWidth(height, dice.between(0.03, 0.08));
        // Banks belong on the shelf, not on the slope beyond its edge.
        const ahead = dice.between(-24_000, edgeAt - radius);
        const side = dice.between(-22_000, 22_000);
        const at = fromMiddle(Math.hypot(ahead, side), towardDeg + compassAngle(side, ahead));
        banks.push({ ...at, summitDepth: depth - height, radius });
      }
      return {
        kind,
        name: "Banks and a drop-off",
        description:
          "A wide, uneven shelf a few hundred metres deep, with low banks. On one side it drops away into deep water.",
        coastal: true,
        surveyDepth: depth,
        seafloor: {
          ...flat(depth),
          roughnessFeatureSize: dice.between(3_000, 7_000),
          roughnessAmplitude: dice.between(30, 70),
          seamounts: banks,
          depthProfile: {
            towardDeg,
            points: [
              { metres: edgeAt - REACH, depth: depth - dice.between(0, 50) },
              { metres: edgeAt, depth },
              { metres: edgeAt + (footDepth - depth) / slope, depth: footDepth },
              { metres: edgeAt + 2 * REACH, depth: footDepth + REACH * 0.008 },
            ],
          },
        },
      };
    }
    case "seamount-chain": {
      const depth = dice.between(2_000, 3_200);
      const heading = dice.bearing();
      // Volcanic chains form in rows, so the peaks scatter along a line rather than all over the map.
      const offset = dice.between(-8_000, 8_000);
      const mountains: Mountain[] = [];
      const wanted = dice.whole(3, 6);
      for (let tries = 0; tries < 60 && mountains.length < wanted; tries++) {
        // The first is the biggest and may nearly reach the surface.
        const height =
          mountains.length === 0 ? dice.between(1_200, Math.min(2_500, depth - 60)) : dice.between(420, 1_500);
        const along = dice.between(-22_000, 22_000);
        const side = offset + dice.between(-4_000, 4_000);
        const at = fromMiddle(Math.hypot(along, side), heading + compassAngle(side, along));
        const mountain = anotherSeamount(dice, mountains, at, depth, height);
        if (mountain) mountains.push(mountain);
      }
      return {
        kind,
        name: "A chain of seamounts",
        description: `Deep, open ocean: ${volcanoes(mountains.length)} in a row, over rough, hilly seafloor.`,
        coastal: false,
        surveyDepth: depth,
        seafloor: {
          ...flat(depth),
          roughnessFeatureSize: dice.between(5_000, 9_000),
          // Hills on the low side of the 300 to 1,000 m that abyssal hills measure from foot to top.
          roughnessAmplitude: dice.between(150, 250),
          seamounts: plain(mountains),
        },
      };
    }
    case "ridge-and-seamounts": {
      const depth = dice.between(1_600, 2_600);
      const height = dice.between(1_000, Math.min(1_900, depth - 200));
      const heading = dice.bearing();
      const offset = dice.between(-9_000, 9_000);
      const centre = fromMiddle(offset, heading + 90);
      const [dx, dy] = [Math.sin(degToRad(heading)) * REACH, Math.cos(degToRad(heading)) * REACH];
      const crestDepth = depth - height;
      const halfWidth = bellWidth(height, roll(limits.mountainSlope));
      const gapWidth = dice.between(4_000, 9_000);
      const mountains: Mountain[] = [];
      const wanted = dice.whole(1, 4);
      for (let tries = 0; tries < 60 && mountains.length < wanted; tries++) {
        const side = dice.between(-22_000, 22_000);
        const along = dice.between(-22_000, 22_000);
        const at = fromMiddle(Math.hypot(along, side), heading + compassAngle(side, along));
        const mountain = anotherSeamount(dice, mountains, at, depth, dice.between(420, 1_200));
        // Clear of the ridge's own side, for the same reason as clear of each other.
        if (mountain && Math.abs(side - offset) > 1.1 * halfWidth + 1.1 * mountain.width) mountains.push(mountain);
      }
      return {
        kind,
        name: "A ridge and seamounts",
        description:
          "A long undersea mountain chain crosses the area" +
          (mountains.length > 0
            ? `, with ${volcanoes(mountains.length)} beside it.`
            : ", with deep water on both sides."),
        coastal: false,
        surveyDepth: depth,
        seafloor: {
          ...flat(depth),
          roughnessFeatureSize: dice.between(3_000, 7_000),
          roughnessAmplitude: dice.between(50, 160),
          seamounts: plain(mountains),
          ridges: [
            {
              start: { x: centre.x - dx, y: centre.y - dy },
              end: { x: centre.x + dx, y: centre.y + dy },
              crestDepth,
              halfWidth,
              gap: {
                alongFraction: dice.between(0.4, 0.6),
                width: gapWidth,
                // The pass drops away no steeper than 0.12, as on the Standard maps (region.ts).
                depth: crestDepth + (dice.between(0.5, 1) * 0.12 * (gapWidth / 2)) / 0.858,
              },
            },
          ],
        },
      };
    }
  }
}
