/**
 * region.ts — picks what kind of seafloor a random map has, and how well it
 * was surveyed for the chart.
 *
 * Plain-language summary:
 *   Two sizes of map: Standard (24 km across) and Large (48 km). This file
 *   makes the seafloor of Standard maps; large-region.ts joins the same
 *   features into bigger ones.
 *   Five kinds of real seafloor, each rolled with different sizes every time.
 *   The sizes stay inside what surveys of the real oceans have found:
 *     - Shelf edge: a nearly flat shelf (average slope 0.1 degrees) that
 *       breaks at about 135 m into a slope of about 4 degrees, usually cut by
 *       submarine canyons.
 *     - Deep shelf: a wide, uneven shelf a few hundred metres deep.
 *     - Seamounts: old volcanoes standing on a deep plain.
 *     - Ridge: a long undersea mountain chain.
 *     - Abyssal hills: rough, deep seafloor with hills 300 to 1,000 m high.
 *   Mountains are bell-shaped with their steepest part no steeper than 0.25
 *   (14 degrees), which is what measured seamounts average.
 *
 *   Sources: Webb (shelf break 135 m, slope 4 degrees), Miracosta (shelf
 *   slope 0.1 degrees), Gevorgian et al. 2023 (seamount shape), Harris and
 *   Macmillan-Lawler 2015 (canyon width), Chamberlin et al. (hills, plains,
 *   ridges), IHO S-44 1998 (survey spacing). See src/sources/sources.ts. The
 *   depths of the deep shelf, and how often each kind turns up, are our own
 *   choices.
 */

import { degToRad, type Scenario, type SurveySpec } from "../world/index.ts";
import type { Dice } from "./dice.ts";
import type { LargeRegionKind } from "./large-region.ts";

/** The two sizes a random map comes in. The player picks one on the New Map screen. */
export type MapSize = "standard" | "large";

/** How long each side of the square map is, metres. Standard is the same as the hand-built missions. */
export const MAP_METRES: Record<MapSize, number> = { standard: 24_000, large: 48_000 };

/** The five kinds of seafloor a Standard random map can have. rollRegion below says what each one looks like. */
export type RegionKind = "shelf-edge" | "deep-shelf" | "seamounts" | "ridge" | "hills";

/** The parts of a scenario that describe its seafloor. */
export type Seafloor = Pick<
  Scenario,
  | "baseDepthWest"
  | "baseDepthEast"
  | "roughnessFeatureSize"
  | "roughnessAmplitude"
  | "minimumDepth"
  | "ridges"
  | "seamounts"
  | "canyons"
  | "depthProfile"
  | "valleys"
  | "shallowRockDepth"
  | "islands"
>;

/** One rolled seafloor, with the words the briefing uses for it. */
export interface Region {
  kind: RegionKind | LargeRegionKind;
  /** Name and one-line description for the briefing. */
  name: string;
  description: string;
  seafloor: Seafloor;
  /** Typical depth, which sets how far apart the survey lines were. */
  surveyDepth: number;
  /** Is this near a coast (more fishing boats, perhaps a ferry)? */
  coastal: boolean;
}

/**
 * The published sizes and slopes every seafloor must stay inside (sources in
 * the header above). The generator rolls between min and max; the tests check
 * the finished maps against the same numbers.
 */
export const REGION_LIMITS = {
  /** Gradients: metres of depth per metre across. tan(0.1 deg) = 0.0017, tan(4 deg) = 0.07. */
  shelfSlope: { min: 0.001, max: 0.004 },
  shelfBreakDepth: { min: 125, max: 175 },
  continentalSlope: { min: 0.045, max: 0.1 },
  /** Steepest part of a seamount or ridge side. */
  mountainSlope: { min: 0.15, max: 0.25 },
  canyonHalfWidth: { min: 700, max: 2_200 },
  canyonExtraDepth: { min: 120, max: 450 },
} as const;

/**
 * Half-width of a bell-shaped mountain of this height whose steepest part has
 * this slope. A bell exp(-(d/w)^2) is steepest at 0.858 x height / w.
 */
export const bellWidth = (height: number, slope: number): number => (0.858 * height) / slope;

/** A map point at a distance and compass bearing from the middle of a map, whose middle is `middle` metres from each edge. */
export const placeFrom = (middle: number, metres: number, bearingDeg: number) => ({
  x: middle + Math.sin(degToRad(bearingDeg)) * metres,
  y: middle + Math.cos(degToRad(bearingDeg)) * metres,
});

/** The same, on a Standard map. */
const fromMiddle = (metres: number, bearingDeg: number) => placeFrom(12_000, metres, bearingDeg);

/** Seafloor of one even depth with nothing on it: the starting point the other features are added to. */
export const flat = (depth: number) => ({
  baseDepthWest: depth,
  baseDepthEast: depth,
  minimumDepth: 30,
  ridges: [],
  seamounts: [],
  canyons: [],
  // Hand-built maps treat every shallow bottom as rock; an open shelf is mostly sand.
  shallowRockDepth: 60,
});

/** Roll the seafloor of one Standard map. */
export function rollRegion(kind: RegionKind, dice: Dice): Region {
  const limits = REGION_LIMITS;
  const roll = (r: { min: number; max: number }) => dice.between(r.min, r.max);
  switch (kind) {
    case "shelf-edge": {
      const towardDeg = dice.bearing();
      const breakAt = dice.between(-5_000, 3_000);
      const breakDepth = roll(limits.shelfBreakDepth);
      const shelfSlope = roll(limits.shelfSlope);
      const slope = roll(limits.continentalSlope);
      const footDepth = dice.between(700, 1_500);
      const footAt = breakAt + (footDepth - breakDepth) / slope;
      const valleys = [];
      for (let i = dice.whole(0, 2); i > 0; i--) {
        const halfWidth = roll(limits.canyonHalfWidth);
        // Heads near the shelf break, runs down the slope give or take 25 degrees.
        const side = dice.between(-8_000, 8_000);
        const head = fromMiddle(Math.hypot(breakAt - 1_500, side), towardDeg + compassAngle(side, breakAt - 1_500));
        const down = degToRad(towardDeg + dice.between(-25, 25));
        const length = dice.between(9_000, 16_000);
        valleys.push({
          head,
          mouth: { x: head.x + Math.sin(down) * length, y: head.y + Math.cos(down) * length },
          meander: dice.between(200, 700),
          extraDepth: roll(limits.canyonExtraDepth),
          halfWidth,
        });
      }
      return {
        kind,
        name: "The edge of the shelf",
        description:
          valleys.length > 0
            ? "A flat, shallow shelf that drops away into deep water, with canyons cut into the drop."
            : "A flat, shallow shelf that drops away into deep water.",
        coastal: true,
        surveyDepth: (breakDepth + footDepth) / 2,
        seafloor: {
          ...flat(breakDepth),
          roughnessFeatureSize: dice.between(2_000, 5_000),
          roughnessAmplitude: dice.between(10, 25),
          valleys,
          depthProfile: {
            towardDeg,
            points: [
              { metres: breakAt - 24_000, depth: breakDepth - 24_000 * shelfSlope },
              { metres: breakAt, depth: breakDepth },
              { metres: footAt, depth: footDepth },
              // Below the slope the seafloor flattens out.
              { metres: footAt + 24_000, depth: footDepth + 24_000 * 0.008 },
            ],
          },
        },
      };
    }
    case "deep-shelf": {
      const depth = dice.between(220, 360);
      const banks = [];
      for (let i = dice.whole(1, 3); i > 0; i--) {
        const height = dice.between(60, 140);
        banks.push({
          ...fromMiddle(dice.between(2_000, 13_000), dice.bearing()),
          summitDepth: depth - height,
          radius: 1.5 * bellWidth(height, dice.between(0.03, 0.08)),
        });
      }
      return {
        kind,
        name: "A deep shelf",
        description: "A wide, uneven shelf a few hundred metres deep, with low banks.",
        coastal: true,
        surveyDepth: depth,
        seafloor: {
          ...flat(depth),
          baseDepthEast: depth + dice.between(-50, 50),
          roughnessFeatureSize: dice.between(3_000, 7_000),
          roughnessAmplitude: dice.between(30, 70),
          seamounts: banks,
        },
      };
    }
    case "seamounts": {
      const depth = dice.between(2_000, 3_200);
      const seamounts: (Seafloor["seamounts"][number] & { width: number })[] = [];
      const wanted = dice.whole(1, 3);
      // Two mountains standing in each other's flanks would add up to an unrealistic cliff,
      // so each new one must keep its distance. After 30 tries, make do with fewer.
      for (let tries = 0; tries < 30 && seamounts.length < wanted; tries++) {
        // Small seamounts (400 to 2,500 m high); the first is the biggest and may nearly reach the surface.
        const height =
          seamounts.length === 0 ? dice.between(1_200, Math.min(2_500, depth - 60)) : dice.between(420, 1_000);
        const width = bellWidth(height, roll(limits.mountainSlope));
        const at = fromMiddle(dice.between(3_000, 13_000), dice.bearing());
        if (seamounts.some((m) => Math.hypot(m.x - at.x, m.y - at.y) < 1.1 * (m.width + width))) continue;
        seamounts.push({ ...at, summitDepth: depth - height, radius: 1.5 * width, width });
      }
      const count = seamounts.length;
      return {
        kind,
        name: "Seamounts",
        description: `Deep, open ocean with ${count === 1 ? "an extinct volcano" : `${count} extinct volcanoes`} standing on the seafloor.`,
        coastal: false,
        surveyDepth: depth,
        seafloor: {
          ...flat(depth),
          roughnessFeatureSize: dice.between(4_000, 8_000),
          roughnessAmplitude: dice.between(40, 140),
          seamounts: seamounts.map(({ x, y, summitDepth, radius }) => ({ x, y, summitDepth, radius })),
        },
      };
    }
    case "ridge": {
      const depth = dice.between(1_600, 2_600);
      const height = dice.between(1_000, Math.min(1_900, depth - 200));
      const heading = dice.bearing();
      const centre = fromMiddle(dice.between(0, 6_000), dice.bearing());
      const reach = 24_000;
      const [dx, dy] = [Math.sin(degToRad(heading)) * reach, Math.cos(degToRad(heading)) * reach];
      const crestDepth = depth - height;
      const gapWidth = dice.between(3_000, 7_000);
      return {
        kind,
        name: "An undersea ridge",
        description: "A long undersea mountain chain crosses the area, with deep water on both sides.",
        coastal: false,
        surveyDepth: depth,
        seafloor: {
          ...flat(depth),
          roughnessFeatureSize: dice.between(3_000, 7_000),
          roughnessAmplitude: dice.between(50, 160),
          ridges: [
            {
              start: { x: centre.x - dx, y: centre.y - dy },
              end: { x: centre.x + dx, y: centre.y + dy },
              crestDepth,
              halfWidth: bellWidth(height, roll(limits.mountainSlope)),
              gap: {
                alongFraction: dice.between(0.4, 0.6),
                width: gapWidth,
                // The pass drops away along the crest no steeper than 0.12, so that together
                // with the ridge's own side it never makes a cliff.
                depth: crestDepth + (dice.between(0.5, 1) * 0.12 * (gapWidth / 2)) / 0.858,
              },
            },
          ],
        },
      };
    }
    case "hills": {
      const depth = dice.between(2_000, 3_200);
      return {
        kind,
        name: "Abyssal hills",
        description: "Rough, deep seafloor far from land, covered in hills.",
        coastal: false,
        surveyDepth: depth,
        seafloor: {
          ...flat(depth),
          roughnessFeatureSize: dice.between(5_000, 9_000),
          // The hills stand 300 to 1,000 m from foot to top: half that up, half down.
          roughnessAmplitude: dice.between(200, 500),
        },
      };
    }
  }
}

/** Compass angle of a point `side` metres to the right of a line and `ahead` metres along it. */
export const compassAngle = (side: number, ahead: number) => (Math.atan2(side, ahead) * 180) / Math.PI;

/** How the area was surveyed: line spacing 2 to 4 times the depth, as IHO S-44 allows offshore. */
export function rollSurvey(region: Region, dice: Dice): SurveySpec {
  const depth = region.surveyDepth;
  // Deep areas would come out at one or two lines per map, so cap the gap: this patch was worth a closer look.
  const lineSpacingMetres = Math.min(2_500, Math.max(600, depth * dice.between(2, 4)));
  return {
    lineHeadingDeg: dice.bearing(),
    lineSpacingMetres,
    soundingSpacingMetres: lineSpacingMetres / dice.between(2, 4),
    positionErrorMetres: Math.min(300, 150 + 0.05 * depth),
    depthErrorFraction: 0.023,
    seed: dice.seed(),
  };
}
