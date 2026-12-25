/**
 * fairness.ts — checks that a freshly rolled map can really be won, before
 * the player ever sees it.
 *
 * Plain-language summary:
 *   Random choices sometimes make a bad map: a submarine too far away to
 *   hear, a wreck hidden behind a peak, a start walled in by shallows. This
 *   file asks the same questions a mission designer would. A map that fails
 *   one is thrown away and the generator rolls again (generate.ts).
 *
 *   The checks look at the hidden truth, but they judge it with the player's
 *   own equipment: the same sonar and the same bent sound paths as in play.
 *   They never make the sonar stronger or the target louder. They only
 *   reject the map.
 *
 *   Every check:
 *     1. Room: a submarine can sail from the start to where it needs to be
 *        without touching the bottom.
 *     2. Time: that trip is short enough to sail in under an hour of mission
 *        time, or under two hours on a Large map.
 *     3. For a hidden submarine: there are at least two places to listen
 *        from where the hull sonar hears it, and the bearings from those two
 *        places cross at a good angle.
 *     4. For a wreck: from most directions, about 1 km off, nothing stands
 *        between the sonar and the wreck, and the wreck isn't lying on bare
 *        rock that echoes as brightly as it does.
 *     5. For "identify every contact": each ship and animal can be heard on
 *        the hull sonar from the start or a short trip away. Those that
 *        can't are taken off the map, so the number to find is exact.
 */

import { PassiveSonar } from "../sensors/passive-sonar.ts";
import {
  BOTTOM_ROCK,
  bearingTo,
  degToRad,
  headingDifference,
  normalizeHeading,
  type Scenario,
  type Terrain,
  type SoundSource,
  type World,
} from "../world/index.ts";

import { MAP_METRES } from "./region.ts";

/** A place on the map, metres east (x) and north (y) of its south-west corner. */
interface Point {
  x: number;
  y: number;
}

/** The limits a map must meet before a player ever sees it. Raising them makes maps easier and rejects more of them. */
export const FAIRNESS = {
  /** Water shallower than this is treated as a wall: too little room for a submarine to pass, metres. */
  passableDepth: 70,
  /** Size of the squares used to look for a way through, metres. */
  routeCell: 500,
  /**
   * Longest trip the player may need, metres, for each map size. At 8 knots
   * 14 km takes 57 minutes of mission time, about 7 minutes at 8 times speed.
   * 26 km takes 1 h 45 min, just under 7 minutes at 16 times speed.
   */
  longestRoute: { standard: 14_000, large: 26_000 },
  /**
   * The submarine must stand out this much in the sonar, dB (0 is only just
   * visible). Measured, not guessed: with 3 dB the scripted player of
   * tests/random-map-player.ts lost 2 of 62 maps and needed over 2 hours of
   * mission time on many more, nearly all of them maps where no place gave 6 dB.
   */
  listenDb: 6,
  /** Distances from the target at which listening places are tried, metres. */
  listenRanges: [3_500, 5_500],
  /** Bearings from two listening places should cross at least this squarely, degrees. */
  crossingDeg: 40,
  /** How far off the wreck the clear-view test stands, metres, and how many of its 8 directions must be clear. */
  wreckViewMetres: 1_000,
  wreckClearViews: 6,
} as const;

/** The result of one check: null when all is well, or a short reason for rejecting the map. */
export type Verdict = string | null;

/**
 * Which parts of the map can be reached from `start` without crossing
 * shallow water, and how far away they are by the shortest safe way.
 *
 * It works like water filling a maze: begin in the start's square, step to
 * every neighbouring square that is deep enough, then to their neighbours,
 * always carrying on from the square with the shortest trip so far.
 */
export class Routes {
  /** How many squares there are along each side of the map. */
  private readonly cells: number;
  /** Shortest safe trip from the start to each square, metres. Infinity = can't be reached. */
  private readonly distance: Float64Array;
  /** The longest trip the player may need on a map of this size, metres. */
  private readonly longest: number;

  /** Works out the shortest safe trip from `start` to every square of the map, once, so that `to` can answer at once. */
  constructor(terrain: Terrain, start: Point) {
    this.longest = FAIRNESS.longestRoute[terrain.sizeMetres > MAP_METRES.standard ? "large" : "standard"];
    const size = FAIRNESS.routeCell;
    const n = (this.cells = Math.ceil(terrain.sizeMetres / size));
    this.distance = new Float64Array(n * n).fill(Infinity);
    // The shallowest of a square's middle and corners decides whether it can be crossed.
    const deepEnough = (col: number, row: number) =>
      [0.5, 0, 1].every((fx) =>
        [0.5, 0, 1].every((fy) => terrain.depthAt((col + fx) * size, (row + fy) * size) >= FAIRNESS.passableDepth),
      );
    const first = this.index(start);
    this.distance[first] = 0;
    // Squares whose neighbours are still to be looked at. The list stays short, so a plain search for the nearest is fast.
    const open = [first];
    while (open.length > 0) {
      let nearest = 0;
      for (let i = 1; i < open.length; i++) if (this.distance[open[i]] < this.distance[open[nearest]]) nearest = i;
      const cell = open.splice(nearest, 1)[0];
      const [col, row] = [cell % n, Math.floor(cell / n)];
      for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          const [c, r] = [col + dx, row + dy];
          if ((dx === 0 && dy === 0) || c < 0 || r < 0 || c >= n || r >= n) continue;
          const next = r * n + c;
          const trip = this.distance[cell] + Math.hypot(dx, dy) * size;
          if (trip >= this.distance[next] || !deepEnough(c, r)) continue;
          if (this.distance[next] === Infinity) open.push(next);
          this.distance[next] = trip;
        }
      }
    }
  }

  /** The number of the square a place lies in: squares are counted west to east, row by row from the south. */
  private index(p: Point): number {
    const at = (v: number) => Math.max(0, Math.min(this.cells - 1, Math.floor(v / FAIRNESS.routeCell)));
    return at(p.y) * this.cells + at(p.x);
  }

  /** Shortest safe trip from the start to a place, metres (Infinity: no way there). */
  to(p: Point): number {
    return this.distance[this.index(p)];
  }

  /** Can the player get there, by a trip that isn't too long for this size of map? */
  inReach(p: Point): boolean {
    return this.to(p) <= this.longest;
  }
}

/** One place the player could listen from, and how well the target is heard there. */
export interface ListeningPlace extends Point {
  depth: number;
  /** Bearing from here to the target. */
  bearingDeg: number;
  /** How far the target stands out above the noise, dB. */
  excessDb: number;
  routeMetres: number;
}

/**
 * Tries places around a submarine and measures how well the player's hull
 * sonar would hear it from each. The player's boat in `world` is moved about
 * to do this, so use a world made only for checking.
 */
export function listeningPlaces(world: World, routes: Routes, targetId: string): ListeningPlace[] {
  const target = world.getVessel(targetId);
  const own = world.getVessel("player");
  const sonar = new PassiveSonar(world, "player");
  const found: ListeningPlace[] = [];
  for (const range of FAIRNESS.listenRanges) {
    for (let i = 0; i < 8; i++) {
      // 8 directions round the target. The farther ring is turned half a step, so its places fall between the nearer
      // ones.
      const direction = i * 45 + (range === FAIRNESS.listenRanges[0] ? 0 : 22.5);
      const x = target.x + Math.sin(degToRad(direction)) * range;
      const y = target.y + Math.cos(degToRad(direction)) * range;
      if (!world.terrain.contains(x, y)) continue;
      const routeMetres = routes.to({ x, y });
      if (!routes.inReach({ x, y })) continue;
      const floor = world.terrain.depthAt(x, y);
      const layer = world.waterAt(x, y).sonicLayerDepth;
      // A crew that has measured the layer tries above it and below it, so the check does too.
      let best: ListeningPlace | null = null;
      for (const wanted of [Math.max(40, layer - 30), Math.max(120, layer + 70)]) {
        const depth = Math.min(wanted, floor - 40, 350);
        if (depth < 30) continue;
        Object.assign(own, { x, y, depth, speedMps: 4 * 0.5144 });
        const bearingDeg = bearingTo(own, target);
        // Side-on to the target, so it isn't in the blind zone behind the propeller.
        own.headingDeg = normalizeHeading(bearingDeg + 90);
        const excessDb = sonar.signalExcessDb(target);
        if (!best || excessDb > best.excessDb) best = { x, y, depth, bearingDeg, excessDb, routeMetres };
      }
      if (best) found.push(best);
    }
  }
  return found;
}

/** Checks 2 and 3: can the hidden submarine be heard from two places with crossing bearings? */
export function checkSubmarine(world: World, routes: Routes, targetId: string): Verdict {
  const heard = listeningPlaces(world, routes, targetId).filter((p) => p.excessDb >= FAIRNESS.listenDb);
  if (heard.length < 2) return "the submarine can't be heard from enough places";
  for (const a of heard) {
    for (const b of heard) {
      const angle = Math.abs(headingDifference(a.bearingDeg, b.bearingDeg));
      // Lines that meet almost head-on (near 180 degrees) are as useless as lines that run side by side.
      if (angle >= FAIRNESS.crossingDeg && angle <= 180 - FAIRNESS.crossingDeg) return null;
    }
  }
  return "bearings to the submarine never cross at a good angle";
}

/**
 * Check 5: the ids of the ships and animals the player's hull sonar can hear
 * from the start, or from one of 8 places 5 km around it. Like
 * listeningPlaces, this moves the player's boat, so give it a spare world.
 */
export function audibleSources(world: World, routes: Routes, start: Point): string[] {
  const own = world.getVessel("player");
  const sonar = new PassiveSonar(world, "player");
  const places: Point[] = [{ x: start.x, y: start.y }];
  for (let i = 0; i < 8; i++) {
    const a = degToRad(i * 45);
    places.push({ x: start.x + Math.sin(a) * 5_000, y: start.y + Math.cos(a) * 5_000 });
  }
  // Leave out places off the map or too far to sail to.
  const reachable = places.filter((p) => world.terrain.contains(p.x, p.y) && routes.inReach(p));
  const heard = (source: SoundSource) =>
    reachable.some(({ x, y }) => {
      const layer = world.waterAt(x, y).sonicLayerDepth;
      return [Math.max(40, layer - 30), Math.max(120, layer + 70)].some((wanted) => {
        const depth = Math.min(wanted, world.terrain.depthAt(x, y) - 40, 350);
        if (depth < 30) return false;
        Object.assign(own, { x, y, depth, speedMps: 4 * 0.5144 });
        own.headingDeg = normalizeHeading(bearingTo(own, source) + 90);
        return sonar.signalExcessDb(source) >= FAIRNESS.listenDb;
      });
    });
  return world.soundSources.filter((s) => s !== own && heard(s)).map((s) => s.id);
}

/** Checks 2 and 4: can the wreck be reached, and does it show up on active sonar? */
export function checkWreck(scenario: Scenario, terrain: Terrain, routes: Routes, wreckId: string): Verdict {
  const wreck = scenario.wrecks!.find((w) => w.id === wreckId)!;
  if (!routes.inReach(wreck)) return "the wreck is too far away or walled in by shallows";
  if (terrain.bottomTypeAt(wreck.x, wreck.y) === BOTTOM_ROCK) return "the wreck lies on bare rock";
  // Look at the wreck's highest point from 8 sides and count the clear views.
  const top = terrain.depthAt(wreck.x, wreck.y) - wreck.heightMetres;
  let clear = 0;
  for (let i = 0; i < 8; i++) {
    const x = wreck.x + Math.sin((i * Math.PI) / 4) * FAIRNESS.wreckViewMetres;
    const y = wreck.y + Math.cos((i * Math.PI) / 4) * FAIRNESS.wreckViewMetres;
    const floor = terrain.depthAt(x, y);
    // Hold about 60 m off the bottom, but never above 40 m deep.
    const depth = Math.max(40, Math.min(floor, top) - 60);
    if (floor < FAIRNESS.passableDepth) continue;
    if (!terrain.checkLine({ x, y, depth }, { x: wreck.x, y: wreck.y, depth: top }).blocked) clear++;
  }
  return clear >= FAIRNESS.wreckClearViews ? null : "the wreck is hidden behind high ground";
}
