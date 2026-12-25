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
 *   and boats, so that its four times bigger sea doesn't feel empty.
 */

import {
  BULK_CARRIER_CLASS,
  CONTAINER_SHIP_CLASS,
  degToRad,
  FIN_WHALE,
  FISH_CHORUS,
  FISHING_BOAT_CLASS,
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
  // On a Large map, one or two more of each.
  const extra = mapMetres > 30_000 ? dice.whole(1, 2) : 0;
  const merchants = extra + (region.coastal || busy ? dice.whole(1, 2) : dice.whole(0, 2));
  for (let i = 1; i <= merchants; i++) {
    ships.push(
      dice.chance(0.6)
        ? laneShip(dice, mapMetres, BULK_CARRIER_CLASS, `merchant-${i}`, `Merchant ship ${i}`)
        : laneShip(dice, mapMetres, CONTAINER_SHIP_CLASS, `merchant-${i}`, `Container ship ${i}`),
    );
  }
  if (region.coastal && dice.chance(busy ? 0.5 : 0.3))
    ships.push(laneShip(dice, mapMetres, ROPAX_FERRY_CLASS, "ferry", "Ferry"));
  const boats = extra + (region.coastal || busy ? dice.whole(1, 3) : dice.whole(0, 1));
  for (let i = 1; i <= boats; i++) ships.push(fishingBoat(dice, mapMetres, `fishing-${i}`, `Fishing boat ${i}`));
  return ships;
}

/** Roll the animals that make sound. `terrain` is the real seafloor: shrimp need a warm, shallow bank. */
export function rollSeaLife(dice: Dice, region: Region, conditions: Conditions, terrain: Terrain): SeaLifeSpec[] {
  const life: SeaLifeSpec[] = [];
  const mapMetres = terrain.sizeMetres;
  /** A place `beyond` metres or less outside a random edge of the map, or up to 5 km inside it. */
  const nearEdge = (beyond: number): Point => {
    const across = dice.between(0, mapMetres);
    const out = dice.between(-5_000, beyond);
    return dice.pick([
      { x: across, y: -out },
      { x: across, y: mapMetres + out },
      { x: -out, y: across },
      { x: mapMetres + out, y: across },
    ]);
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
    if (terrain.depthAt(at.x, at.y) > 200) {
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

/** The shallowest grid point of the seafloor. */
function shallowest(terrain: Terrain): Point {
  let best = 0;
  for (let i = 1; i < terrain.depths.length; i++) if (terrain.depths[i] < terrain.depths[best]) best = i;
  return {
    x: (best % terrain.gridPoints) * terrain.cellMetres,
    y: Math.floor(best / terrain.gridPoints) * terrain.cellMetres,
  };
}
