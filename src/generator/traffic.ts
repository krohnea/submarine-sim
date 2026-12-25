/**
 * traffic.ts — the ships, boats and animals of a random map.
 *
 * Plain-language summary:
 *   How much the seed changes a vessel depends on what it is. Big ships keep
 *   straight lanes at steady speeds: the seed only picks the lane and where
 *   on it they are. Fishing boats differ far more: where they work, how wide
 *   a patch, how fast, and how often they stop to work their gear (trawlers
 *   tow at about 2.5 to 5.5 knots and some boats lie stopped for long spells,
 *   de Souza et al. 2016). Animals are placed only where their kind lives.
 *   How many of each turn up is our own choice. A Large map has more ships
 *   and boats, so that its four times bigger sea doesn't feel empty. Where
 *   there are islands, lanes bend round them, and fishing boats and animals
 *   are placed clear of them.
 */

import {
  BULK_CARRIER_CLASS,
  CONTAINER_SHIP_CLASS,
  degToRad,
  FIN_WHALE,
  FISH_CHORUS,
  FISHING_BOAT_CLASS,
  islandReach,
  HUMPBACK,
  ROPAX_FERRY_CLASS,
  SNAPPING_SHRIMP,
  type SeaLifeSpec,
  type Terrain,
  type VesselClass,
  type VesselSpec,
} from "../world/index.ts";
import type { Conditions } from "./climate.ts";
import type { Dice } from "./dice.ts";
import type { Region } from "./region.ts";

/** A place on the map, metres east (x) and north (y) of its south-west corner. */
interface Point {
  x: number;
  y: number;
}

/** How far beyond the map a shipping lane starts and ends, metres. */
const LANE_BEYOND = 14_000;

/** A ship on a straight lane through a point near the middle of the map. */
function laneShip(dice: Dice, mapMetres: number, vesselClass: VesselClass, id: string, name: string): VesselSpec {
  const heading = dice.bearing();
  const [sin, cos] = [Math.sin(degToRad(heading)), Math.cos(degToRad(heading))];
  // The lane passes the middle of the map by up to three eighths of its width: 9 km, or 18 km on a Large map.
  const offset = dice.between(-0.375 * mapMetres, 0.375 * mapMetres);
  const through = { x: mapMetres / 2 + cos * offset, y: mapMetres / 2 - sin * offset };
  const half = mapMetres / 2 + LANE_BEYOND;
  const from = { x: through.x - sin * half, y: through.y - cos * half };
  const to = { x: through.x + sin * half, y: through.y + cos * half };
  const along = dice.between(0.1, 0.75);
  const speedKnots = Math.round(dice.between(vesselClass.typicalSpeedKnots.min, vesselClass.typicalSpeedKnots.max));
  return {
    id,
    name,
    side: "neutral",
    x: from.x + (to.x - from.x) * along,
    y: from.y + (to.y - from.y) * along,
    depth: 6, // propeller depth
    headingDeg: heading,
    speedKnots,
    vesselClass,
    controller: { kind: "transit", from, to, speedKnots },
  };
}

/** How far a place lies from the straight stretch between two others, metres. */
export function distanceToStretch(p: Point, from: Point, to: Point): number {
  const [dx, dy] = [to.x - from.x, to.y - from.y];
  const along = Math.max(0, Math.min(1, ((p.x - from.x) * dx + (p.y - from.y) * dy) / (dx * dx + dy * dy)));
  return Math.hypot(from.x + dx * along - p.x, from.y + dy * along - p.y);
}

/** A circle that ships and animals keep out of: an island and the shallows round it. */
interface KeepOut extends Point {
  radius: number;
}

/** The circles round a map's islands that hold all water shallower than `depth`, made wider by `margin` metres. */
const keepOuts = (region: Region, depth: number, margin: number): KeepOut[] =>
  (region.seafloor.islands ?? []).map((i) => ({ x: i.x, y: i.y, radius: islandReach(i, depth) + margin }));

/** Is a place clear of every circle by at least `room` metres? */
const isClear = (p: Point, circles: readonly KeepOut[], room = 0): boolean =>
  circles.every((c) => Math.hypot(p.x - c.x, p.y - c.y) > c.radius + room);

/**
 * Bends a ship's lane round the islands, as a real passage plan does: wherever
 * a stretch would cut through a circle, a turning point is put beside it, on
 * the side the ship was already passing. The ship then starts at the same
 * share of the way along as before. Null if eight turning points aren't
 * enough: that lane is rolled again.
 */
function steerRound(ship: VesselSpec, circles: readonly KeepOut[]): VesselSpec | null {
  if (ship.controller.kind !== "transit") return ship;
  const { from, to } = ship.controller;
  const lane: Point[] = [from, to];
  /** The first stretch that cuts a circle, and that circle. */
  const firstHit = () => {
    for (let i = 0; i + 1 < lane.length; i++) {
      const circle = circles.find((c) => distanceToStretch(c, lane[i], lane[i + 1]) < c.radius);
      if (circle) return { i, circle };
    }
    return null;
  };
  for (let hit = firstHit(); hit; hit = firstHit()) {
    if (lane.length === 10 || !isClear(lane[hit.i], [hit.circle]) || !isClear(lane[hit.i + 1], [hit.circle]))
      return null;
    const { i, circle } = hit;
    const [dx, dy] = [lane[i + 1].x - lane[i].x, lane[i + 1].y - lane[i].y];
    const length = Math.hypot(dx, dy);
    // Positive when the island lies to the left of the ship's course, so the ship passes on its right.
    const side = (dx * (circle.y - lane[i].y) - dy * (circle.x - lane[i].x)) / length >= 0 ? 1 : -1;
    const out = 1.25 * circle.radius * side;
    lane.splice(i + 1, 0, { x: circle.x + (dy / length) * out, y: circle.y - (dx / length) * out });
  }
  if (lane.length === 2) return ship;
  // Where the ship starts: the same share of the way along the bent lane as it was along the straight one.
  const lengths = lane.slice(1).map((end, i) => Math.hypot(end.x - lane[i].x, end.y - lane[i].y));
  const share = Math.hypot(ship.x - from.x, ship.y - from.y) / Math.hypot(to.x - from.x, to.y - from.y);
  let left = share * lengths.reduce((sum, l) => sum + l, 0);
  let leg = 0;
  while (left > lengths[leg]) left -= lengths[leg++];
  const [start, end] = [lane[leg], lane[leg + 1]];
  const headingDeg = ((Math.atan2(end.x - start.x, end.y - start.y) * 180) / Math.PI + 360) % 360;
  return {
    ...ship,
    x: start.x + ((end.x - start.x) * left) / lengths[leg],
    y: start.y + ((end.y - start.y) * left) / lengths[leg],
    headingDeg,
    controller: { ...ship.controller, via: lane.slice(1, -1), startLeg: leg },
  };
}

/** Rolls something until it stays clear of the islands. After 30 tries, does without it. Open sea takes the first roll. */
function rollClear<T>(roll: () => T | null): T | null {
  for (let tries = 0; tries < 30; tries++) {
    const result = roll();
    if (result) return result;
  }
  return null;
}

/** A fishing boat with habits of its own. */
function fishingBoat(dice: Dice, mapMetres: number, id: string, name: string): VesselSpec {
  const x = dice.between(0.08, 0.92) * mapMetres;
  const y = dice.between(0.08, 0.92) * mapMetres;
  const minKnots = dice.between(2.5, 4);
  return {
    id,
    name,
    side: "neutral",
    x,
    y,
    depth: 3, // propeller depth
    headingDeg: dice.bearing(),
    speedKnots: minKnots,
    vesselClass: FISHING_BOAT_CLASS,
    controller: {
      kind: "wander",
      centerX: x,
      centerY: y,
      radius: dice.between(800, 3_500),
      minKnots,
      maxKnots: dice.between(5, 9),
      stopChance: dice.between(0, 0.5),
      seed: dice.seed(),
    },
  };
}

/**
 * Roll the civilian ships.
 * @param mapMetres how wide the map is
 * @param busy more of them, for maps where telling them apart is the whole job
 */
export function rollTraffic(dice: Dice, mapMetres: number, region: Region, busy = false): VesselSpec[] {
  const ships: VesselSpec[] = [];
  // Merchant ships keep a kilometre outside the 30 m line round an island. Fishing boats work closer in.
  const [offshore, inshore] = [keepOuts(region, 30, 1_000), keepOuts(region, 20, 500)];
  /** Adds a lane ship, bent round the islands. */
  const addLane = (vesselClass: VesselClass, id: string, name: string) => {
    const ship = rollClear(() => steerRound(laneShip(dice, mapMetres, vesselClass, id, name), offshore));
    if (ship) ships.push(ship);
  };
  // On a Large map, one or two more of each.
  const extra = mapMetres > 30_000 ? dice.whole(1, 2) : 0;
  const merchants = extra + (region.coastal || busy ? dice.whole(1, 2) : dice.whole(0, 2));
  for (let i = 1; i <= merchants; i++) {
    if (dice.chance(0.6)) addLane(BULK_CARRIER_CLASS, `merchant-${i}`, `Merchant ship ${i}`);
    else addLane(CONTAINER_SHIP_CLASS, `merchant-${i}`, `Container ship ${i}`);
  }
  if (region.coastal && dice.chance(busy ? 0.5 : 0.3)) addLane(ROPAX_FERRY_CLASS, "ferry", "Ferry");
  const boats = extra + (region.coastal || busy ? dice.whole(1, 3) : dice.whole(0, 1));
  for (let i = 1; i <= boats; i++) {
    const boat = rollClear(() => {
      const rolled = fishingBoat(dice, mapMetres, `fishing-${i}`, `Fishing boat ${i}`);
      const patch = rolled.controller.kind === "wander" ? rolled.controller.radius : 0;
      return isClear(rolled, inshore, patch) ? rolled : null;
    });
    if (boat) ships.push(boat);
  }
  return ships;
}

/** Roll the animals that make sound. `terrain` is the real seafloor: shrimp need a warm, shallow bank. */
export function rollSeaLife(dice: Dice, region: Region, conditions: Conditions, terrain: Terrain): SeaLifeSpec[] {
  const life: SeaLifeSpec[] = [];
  const mapMetres = terrain.sizeMetres;
  /** The islands with their shallows, where no whale or fish school belongs. */
  const shallows = keepOuts(region, 60, 0);
  /** A place `beyond` metres or less outside a random edge of the map, or up to 5 km inside it. */
  const nearEdge = (beyond: number, tries = 0): Point => {
    const across = dice.between(0, mapMetres);
    const out = dice.between(-5_000, beyond);
    const place = dice.pick([
      { x: across, y: -out },
      { x: across, y: mapMetres + out },
      { x: -out, y: across },
      { x: mapMetres + out, y: across },
    ]);
    // Whales swim circles of up to 3 km: roll again if one would reach an island's shallows.
    return isClear(place, shallows, 3_000) || tries === 30 ? place : nearEdge(beyond, tries + 1);
  };
  if (dice.chance(0.35)) {
    life.push({
      id: "humpback",
      name: "Humpback whale",
      kind: HUMPBACK,
      ...nearEdge(5_000),
      depth: dice.between(15, 25),
      swimKnots: dice.between(1.5, 2.5),
      swimRadiusMetres: dice.between(400, 1_200),
    });
  }
  if (dice.chance(region.coastal ? 0.2 : 0.5)) {
    life.push({
      id: "fin-whale",
      name: "Fin whale",
      kind: FIN_WHALE,
      ...nearEdge(14_000),
      depth: dice.between(12, 18),
      swimKnots: dice.between(2, 4),
      swimRadiusMetres: dice.between(1_000, 3_000),
    });
  }
  const evening = conditions.startHour > 16 && conditions.startHour < 23;
  if (evening && dice.chance(0.6)) {
    const at = { x: dice.between(0, mapMetres), y: dice.between(0, mapMetres) };
    if (terrain.depthAt(at.x, at.y) > 200 && isClear(at, shallows, 2_000)) {
      const [depth, radiusMetres] = [dice.between(80, 150), dice.between(800, 1_600)];
      life.push({ id: "fish", name: "Fish chorus", kind: FISH_CHORUS, ...at, depth, radiusMetres });
    }
  }
  if (conditions.water.surfaceTemperature >= 18 && terrain.minDepth < 55) {
    const at = shallowest(terrain);
    life.push({
      id: "shrimp",
      name: "Snapping shrimp",
      kind: SNAPPING_SHRIMP,
      ...at,
      depth: terrain.depthAt(at.x, at.y),
      radiusMetres: dice.between(300, 700),
    });
  }
  return life;
}

/** The shallowest grid point of the seafloor that is well under water: not land, nor the surf round it. */
function shallowest(terrain: Terrain): Point {
  const depth = (i: number) => (terrain.depths[i] < 10 ? Infinity : terrain.depths[i]);
  let best = 0;
  for (let i = 1; i < terrain.depths.length; i++) if (depth(i) < depth(best)) best = i;
  return {
    x: (best % terrain.gridPoints) * terrain.cellMetres,
    y: Math.floor(best / terrain.gridPoints) * terrain.cellMetres,
  };
}
