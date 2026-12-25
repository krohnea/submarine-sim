/**
 * terrain.ts — the hidden seafloor: how deep the water is everywhere on the
 * map, and what the bottom is made of (rock, sand or mud).
 *
 * Plain-language summary:
 *   The seafloor is stored as a grid of depth measurements (one every 100 m
 *   by default), like a real survey chart but complete and exact. Between
 *   grid points, depths are blended smoothly. Sensors ask this
 *   file questions such as "how deep is it here?", "what is the bottom made
 *   of?" and "does the seafloor block a straight line between two points?".
 *
 *   The terrain is built once from the scenario recipe: a gentle slope,
 *   random bumps, plus named features (ridges, seamounts, canyons, islands).
 *   Land is stored as a negative depth: -80 is 80 m above the sea.
 *
 *   The player's chart is a second copy. In the hand-built missions it only
 *   leaves out uncharted features; random maps draw it from simulated survey
 *   soundings instead (survey.ts), so it misses whatever lies between them.
 */

import { islandDepth } from "./islands.ts";
import { ValueNoise } from "./random.ts";
import type {
  CanyonSpec,
  DepthProfileSpec,
  IslandSpec,
  RidgeSpec,
  Scenario,
  SeamountSpec,
  ValleySpec,
} from "./scenario.ts";
import { surveySoundings, type ChartSounding } from "./survey.ts";
import { clamp, degToRad, lerp, type Position } from "./units.ts";

/**
 * What the seafloor is made of. This decides how strongly it echoes sound.
 * `reflectionLossDb` is how much quieter an echo off this bottom is
 * (bigger = softer bottom, weaker echo). Values are typical textbook
 * figures for moderate grazing angles, rounded.
 */
export const BOTTOM_TYPES = [
  { id: 0, name: "mud", reflectionLossDb: 15 },
  { id: 1, name: "sand", reflectionLossDb: 8 },
  { id: 2, name: "rock", reflectionLossDb: 3 },
] as const;
/** The three materials, as the numbers stored in the grid (the "id" values in BOTTOM_TYPES). */
export type BottomTypeId = 0 | 1 | 2;
/** Soft mud: soaks up sound, so its echoes are weak. */
export const BOTTOM_MUD: BottomTypeId = 0;
/** Sand: a medium echo. */
export const BOTTOM_SAND: BottomTypeId = 1;
/** Bare rock: a strong echo. */
export const BOTTOM_ROCK: BottomTypeId = 2;

/** Result of checking a straight line through the water against the seafloor. */
export interface TerrainLineCheck {
  /** True if the seafloor rises above the line somewhere between the two points. */
  blocked: boolean;
  /** Where the line first hits the seafloor, if it does. */
  firstHit: Position | null;
  /** Smallest gap (metres) between the line and the seafloor beneath it. Negative = buried. */
  minimumClearance: number;
}

/**
 * A finished seafloor. Making one works out every depth once; after that it only answers questions. The game
 * makes
 * two: the real one, and the player's chart, which leaves things out.
 */
export class Terrain {
  /** The map is a square this many metres on each side. */
  readonly sizeMetres: number;
  /** Distance between neighbouring grid points, metres. */
  readonly cellMetres: number;
  /** Number of grid points along each side (cells + 1). */
  readonly gridPoints: number;
  /** Seafloor depth at each grid point, row by row from the south edge. */
  readonly depths: Float32Array;
  /** Bottom material at each grid point (see BOTTOM_TYPES). */
  readonly bottomTypes: Uint8Array;
  /** The islands standing on it (none on most maps). Sound has to go round them (propagation.ts). */
  readonly islands: readonly IslandSpec[];
  /** The survey soundings this chart was drawn from (empty for the real seafloor and hand-built charts). */
  readonly soundings: readonly ChartSounding[];
  /**
   * The shallowest and deepest points anywhere on the map, metres. Displays use them to choose their colours
   * and scales.
   */
  readonly minDepth: number;
  readonly maxDepth: number;
  /**
   * Height of the tide above chart datum right now, metres. The grid holds
   * depths below chart datum; depthAt adds the tide, because the sea surface
   * is that much higher. The world updates this every tick (see tide.ts).
   * The player's chart copy keeps it at 0: charts show depths at datum.
   */
  tideMetres = 0;

  /**
   * @param options.chartedOnly build the seafloor as the player's CHART shows
   *   it, leaving out features marked `charted: false`. The real world uses
   *   the default (everything included).
   */
  constructor(scenario: Scenario, options: { chartedOnly?: boolean } = {}) {
    this.sizeMetres = scenario.sizeMetres;
    this.cellMetres = scenario.terrainCellMetres;
    this.islands = scenario.islands ?? [];
    this.gridPoints = Math.round(this.sizeMetres / this.cellMetres) + 1;
    const n = this.gridPoints;
    this.depths = new Float32Array(n * n);
    this.bottomTypes = new Uint8Array(n * n);

    const chartedOnly = options.chartedOnly ?? false;
    const noise = new ValueNoise(scenario.seed);
    const survey = chartedOnly ? scenario.survey : undefined;
    // A surveyed chart is drawn from soundings of the REAL seafloor, uncharted features included.
    const surveyed =
      survey &&
      surveySoundings(survey, this.sizeMetres, (x, y) =>
        generateDepth({ ...scenario, islands: [] }, noise, x, y, false),
      );
    // Coasts are surveyed far more closely than the open sea, so a chart shows islands as they are. The survey ship's
    // widely spaced lines draw everything else. No soundings are taken on land.
    this.soundings = surveyed
      ? surveyed.soundings
          .map((s) => ({ ...s, depth: withIslands(s.depth, scenario, s.x, s.y) }))
          .filter((s) => s.depth > 0)
      : [];
    // Walk over every grid point, row by row from the south edge, and store its depth.
    let min = Infinity;
    let max = -Infinity;
    for (let row = 0; row < n; row++) {
      for (let col = 0; col < n; col++) {
        const x = col * this.cellMetres;
        const y = row * this.cellMetres;
        const depth = surveyed
          ? withIslands(surveyed.depthAt(x, y), scenario, x, y)
          : generateDepth(scenario, noise, x, y, chartedOnly);
        this.depths[row * n + col] = depth;
        min = Math.min(min, depth);
        max = Math.max(max, depth);
      }
    }
    this.minDepth = min;
    this.maxDepth = max;
    this.classifyBottom(scenario.shallowRockDepth ?? 130);
    // Outcrops are bare rock right across, including their flat tops.
    for (const rock of scenario.outcrops ?? []) {
      if (chartedOnly && (survey || !rock.charted)) continue;
      for (let row = 0; row < n; row++) {
        for (let col = 0; col < n; col++) {
          if (Math.hypot(col * this.cellMetres - rock.x, row * this.cellMetres - rock.y) <= rock.radius) {
            this.bottomTypes[row * n + col] = BOTTOM_ROCK;
          }
        }
      }
    }
  }

  /** True if (x, y) lies on the map. */
  contains(x: number, y: number): boolean {
    return x >= 0 && y >= 0 && x <= this.sizeMetres && y <= this.sizeMetres;
  }

  /**
   * Seafloor depth below the sea surface (metres) at any map point, blended
   * smoothly between grid points: the depth below chart datum plus the tide.
   * Zero or less is dry land.
   */
  depthAt(x: number, y: number): number {
    const n = this.gridPoints;
    // Work out which grid square the point is in (col, row) and how far across it, 0 to 1 (fx, fy).
    const gx = clamp(x / this.cellMetres, 0, n - 1.000001);
    const gy = clamp(y / this.cellMetres, 0, n - 1.000001);
    const col = Math.floor(gx);
    const row = Math.floor(gy);
    const fx = gx - col;
    const fy = gy - row;
    const i = row * n + col;
    // Blend along the square's south and north sides, then between those two answers.
    const south = lerp(this.depths[i], this.depths[i + 1], fx);
    const north = lerp(this.depths[i + n], this.depths[i + n + 1], fx);
    return lerp(south, north, fy) + this.tideMetres;
  }

  /** Bottom material at the grid point nearest (x, y). */
  bottomTypeAt(x: number, y: number): BottomTypeId {
    const n = this.gridPoints;
    // Materials can't be blended like depths, so the nearest grid point decides.
    const col = clamp(Math.round(x / this.cellMetres), 0, n - 1);
    const row = clamp(Math.round(y / this.cellMetres), 0, n - 1);
    return this.bottomTypes[row * n + col] as BottomTypeId;
  }

  /** Steepness of the seafloor at (x, y), as metres of depth change per metre across. */
  slopeAt(x: number, y: number): number {
    const d = this.cellMetres;
    // Compare the depth one grid step either side, east to west and then north to south.
    const dx = (this.depthAt(x + d, y) - this.depthAt(x - d, y)) / (2 * d);
    const dy = (this.depthAt(x, y + d) - this.depthAt(x, y - d)) / (2 * d);
    return Math.hypot(dx, dy);
  }

  /**
   * Walks a straight line between two points in the water and checks whether
   * the seafloor gets in the way. This is the basis for "terrain shadowing"
   * (a sub behind a ridge goes quiet). Real sound bends with the water layers;
   * that bending will be layered on top of this check when sonar is built.
   */
  checkLine(from: Position, to: Position, stepMetres = 25): TerrainLineCheck {
    const length = Math.hypot(to.x - from.x, to.y - from.y);
    const steps = Math.max(1, Math.ceil(length / stepMetres));
    let minimumClearance = Infinity;
    let firstHit: Position | null = null;
    for (let s = 0; s <= steps; s++) {
      // How far along the line this step is: 0 at the start, 1 at the end.
      const t = s / steps;
      const x = lerp(from.x, to.x, t);
      const y = lerp(from.y, to.y, t);
      const depth = lerp(from.depth, to.depth, t);
      // Water left between the line and the seafloor here. Below zero, the line is inside the ground.
      const clearance = this.depthAt(x, y) - depth;
      if (clearance < minimumClearance) minimumClearance = clearance;
      if (clearance < 0 && !firstHit) firstHit = { x, y, depth };
    }
    return { blocked: firstHit !== null, firstHit, minimumClearance };
  }

  /**
   * Decide each grid point's bottom material from its shape, following how
   * real seafloors tend to look: steep slopes and peaks are bare rock, shallow
   * areas collect sand, and deep flat basins collect soft mud.
   */
  private classifyBottom(shallowRockDepth: number): void {
    const n = this.gridPoints;
    for (let row = 0; row < n; row++) {
      for (let col = 0; col < n; col++) {
        const x = col * this.cellMetres;
        const y = row * this.cellMetres;
        const depth = this.depths[row * n + col];
        const slope = this.slopeAt(x, y);
        let type: BottomTypeId;
        if (slope > 0.12 || depth < shallowRockDepth) type = BOTTOM_ROCK;
        else if (depth < 320 || slope > 0.05) type = BOTTOM_SAND;
        else type = BOTTOM_MUD;
        this.bottomTypes[row * n + col] = type;
      }
    }
  }
}

/** The seafloor depth recipe: general slope + random bumps + each named feature. */
function generateDepth(scenario: Scenario, noise: ValueNoise, x: number, y: number, chartedOnly: boolean): number {
  let depth = scenario.depthProfile
    ? profileDepth(scenario.depthProfile, scenario.sizeMetres, x, y)
    : lerp(scenario.baseDepthWest, scenario.baseDepthEast, x / scenario.sizeMetres);
  depth += noise.fractal(x, y, scenario.roughnessFeatureSize, 4) * scenario.roughnessAmplitude;
  for (const canyon of scenario.canyons) depth = applyCanyon(depth, canyon, scenario, x, y);
  for (const valley of scenario.valleys ?? []) depth = applyValley(depth, valley, x, y);
  for (const ridge of scenario.ridges) depth = applyRidge(depth, ridge, x, y);
  for (const mount of scenario.seamounts) depth = applySeamount(depth, mount, x, y);
  for (const rock of scenario.outcrops ?? []) {
    if (rock.charted || !chartedOnly)
      depth -= rock.height * bell(Math.hypot(x - rock.x, y - rock.y), rock.radius / 1.5);
  }
  return withIslands(Math.max(scenario.minimumDepth, depth), scenario, x, y);
}

/** Lifts the seafloor where an island stands: the shallower of the two surfaces is the one you would touch. */
function withIslands(depth: number, scenario: Scenario, x: number, y: number): number {
  for (const island of scenario.islands ?? []) depth = Math.min(depth, islandDepth(island, x, y));
  return depth;
}

/** Smooth bell-shaped bump: 1 at distance 0, fading to ~0 at about 1.7 x halfWidth. */
const bell = (distance: number, halfWidth: number) => Math.exp(-((distance / halfWidth) ** 2));

/**
 * Raise a long underwater mountain chain. The seafloor is only ever lifted toward the crest, never pushed
 * down.
 */
function applyRidge(depth: number, ridge: RidgeSpec, x: number, y: number): number {
  // Distance from (x, y) to the ridge's centre line, and how far along the line we are.
  const dx = ridge.end.x - ridge.start.x;
  const dy = ridge.end.y - ridge.start.y;
  const lengthSq = dx * dx + dy * dy;
  const along = clamp(((x - ridge.start.x) * dx + (y - ridge.start.y) * dy) / lengthSq, 0, 1);
  const nearestX = ridge.start.x + dx * along;
  const nearestY = ridge.start.y + dy * along;
  const across = Math.hypot(x - nearestX, y - nearestY);

  let crest = ridge.crestDepth;
  if (ridge.gap) {
    // Lower the crest smoothly inside the saddle.
    const alongMetres = Math.abs(along - ridge.gap.alongFraction) * Math.sqrt(lengthSq);
    crest = lerp(crest, Math.max(crest, ridge.gap.depth), bell(alongMetres, ridge.gap.width / 2));
  }
  // Blend from the surrounding depth up to the crest depth.
  return Math.min(depth, lerp(depth, crest, bell(across, ridge.halfWidth)));
}

/** Raise a single round underwater mountain, highest in the middle. */
function applySeamount(depth: number, mount: SeamountSpec, x: number, y: number): number {
  // Blend from the surrounding depth at the edge to the summit depth in the middle.
  const distance = Math.hypot(x - mount.x, y - mount.y);
  return Math.min(depth, lerp(depth, mount.summitDepth, bell(distance, mount.radius / 1.5)));
}

/** Cut a winding valley running west to east. The sine wave makes it snake from side to side. */
function applyCanyon(depth: number, canyon: CanyonSpec, scenario: Scenario, x: number, y: number): number {
  // How far across the map this point is (0 = west edge, 1 = east edge), and where the canyon runs there.
  const t = x / scenario.sizeMetres;
  const centreY = lerp(canyon.westY, canyon.eastY, t) + Math.sin(t * Math.PI * 3) * canyon.meander;
  return depth + canyon.extraDepth * bell(Math.abs(y - centreY), canyon.halfWidth);
}

/** Depth of the general seafloor from a profile: straight lines between its points, level beyond its ends. */
function profileDepth(profile: DepthProfileSpec, sizeMetres: number, x: number, y: number): number {
  const a = degToRad(profile.towardDeg);
  // How far this point lies from the middle of the map, measured along the profile's direction.
  const metres = (x - sizeMetres / 2) * Math.sin(a) + (y - sizeMetres / 2) * Math.cos(a);
  const points = profile.points;
  if (metres <= points[0].metres) return points[0].depth;
  // Find the two profile points it lies between, and blend their depths.
  for (let i = 1; i < points.length; i++) {
    const [from, to] = [points[i - 1], points[i]];
    if (metres <= to.metres) return lerp(from.depth, to.depth, (metres - from.metres) / (to.metres - from.metres));
  }
  return points[points.length - 1].depth;
}

/** Cut a submarine canyon that starts gently at its head and fades out past its mouth. */
function applyValley(depth: number, valley: ValleySpec, x: number, y: number): number {
  const dx = valley.mouth.x - valley.head.x;
  const dy = valley.mouth.y - valley.head.y;
  const length = Math.hypot(dx, dy);
  // Metres down the valley from its head, and to the left or right of its straight line.
  const along = ((x - valley.head.x) * dx + (y - valley.head.y) * dy) / length;
  const side = ((x - valley.head.x) * dy - (y - valley.head.y) * dx) / length;
  // It cuts in smoothly over the first third and fades past the mouth as it began.
  const t = along / length;
  const cut = smoothstep(t * 3) * (1 - smoothstep((t - 1) * 3));
  const centre = Math.sin(t * Math.PI * 3) * valley.meander;
  return depth + valley.extraDepth * cut * bell(Math.abs(side - centre), valley.halfWidth);
}

/** Eases from 0 to 1 as t goes from 0 to 1, with no sudden start or stop. */
const smoothstep = (t: number) => {
  const c = clamp(t, 0, 1);
  return c * c * (3 - 2 * c);
};
