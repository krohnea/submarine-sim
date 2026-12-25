/**
 * generate.ts — turns a map code such as SUB-482913 into a complete, playable map.
 *
 * Plain-language summary:
 *   A map code has two parts: the goal (WRECK, SUB, CONTACTS or FREE) and a number, the
 *   seed. An L between them, as in SUB-L-482913, asks for a Large map (48 km
 *   across instead of 24). Every choice about the map is made with random numbers that start
 *   from that code, so the same code gives exactly the same map on every
 *   computer that runs the same version of the game. Nothing is stored or
 *   downloaded: the code IS the map.
 *
 *   How one map is made:
 *     1. Roll the seafloor (region.ts), on some Large maps an island or two
 *        (islands.ts), the water and weather (climate.ts),
 *        the survey the chart is drawn from, and the ships (traffic.ts).
 *     2. Put in the goal: a wreck among uncharted rocks, a submarine on patrol,
 *        or a busy sea whose every ship and animal must be told apart. Freeplay
 *        maps have no goal; a wreck or a submarine may or may not be there.
 *     3. Place the player some kilometres away.
 *     4. Ask fairness.ts whether the map can be won.
 *     5. If not, throw it all away and roll again with the next attempt
 *        number. Attempts always come in the same order, so the code still
 *        leads everyone to the same finished map.
 *
 *   A later version of the game may turn the same code into another map,
 *   because the recipe here will have changed. That is why the screen shows
 *   the game's version next to the code.
 */

import {
  bearingTo,
  ENEMY_SUB_CLASS,
  OWN_SUB_CLASS,
  Terrain,
  World,
  type OutcropSpec,
  type Scenario,
  type VesselSpec,
  type WreckSpec,
} from "../world/index.ts";
import { rollConditions, type Conditions } from "./climate.ts";
import { Dice, mixSeed } from "./dice.ts";
import { audibleSources, checkSubmarine, checkWreck, Routes } from "./fairness.ts";
import { rollIslands } from "./islands.ts";
import { rollLargeRegion, type LargeRegionKind } from "./large-region.ts";
import { MAP_METRES, rollRegion, rollSurvey, type MapSize, type Region, type RegionKind } from "./region.ts";
import { distanceToStretch, rollSeaLife, rollTraffic } from "./traffic.ts";

/** What the player has to do on a random map. */
export type Goal = "wreck" | "sub" | "contacts" | "free";
/** All four goals, in the order the New Map screen lists them. */
export const GOALS: readonly Goal[] = ["wreck", "sub", "contacts", "free"];

/** Seeds are whole numbers from 1 to this: short enough to read out loud. */
export const LARGEST_SEED = 999_999;
/** Give up on a code after this many rejected maps (tests check that this never comes close). */
export const MOST_ATTEMPTS = 200;

/** A map code taken apart: SUB-L-482913 is the goal "sub", the size "large" and the seed 482913. */
export interface MapCode {
  goal: Goal;
  size: MapSize;
  seed: number;
}

/** Everything the game needs to know about one random map. */
export interface GeneratedMap extends MapCode {
  scenario: Scenario;
  region: Region;
  conditions: Conditions;
  /** The box on the chart that the target is somewhere inside (wreck and submarine maps only). */
  searchArea?: { x0: number; y0: number; x1: number; y1: number };
  /**
   * The ids of what the player must find or identify: one wreck, one
   * submarine, or every ship and animal. Empty in freeplay.
   */
  targetIds: string[];
  /** How many maps were rolled, counting this one, and why the earlier ones were rejected. */
  attempts: number;
  rejected: string[];
}

/** The code as the player sees and types it, for example "SUB-482913", or "SUB-L-482913" for a Large map. */
export const formatCode = (code: MapCode): string =>
  `${code.goal.toUpperCase()}-${code.size === "large" ? "L-" : ""}${code.seed}`;

/**
 * Reads what a player typed. Capitals, spaces and the dash don't matter, and
 * a number alone keeps the goal and size chosen on the screen. A code that
 * names its goal says its size too: without an L it is a Standard map. Null if
 * it makes no sense.
 */
export function parseCode(text: string, goalIfMissing: Goal, sizeIfMissing: MapSize = "standard"): MapCode | null {
  // Letters for the goal (as few as possible, so that a last L is left over), perhaps an L, then 1 to 6 digits.
  const match = /^([A-Z]*?)(L?)(\d{1,6})$/.exec(text.toUpperCase().replace(/[\s-]/g, ""));
  if (!match) return null;
  const goal = match[1] === "" ? goalIfMissing : GOALS.find((g) => g.toUpperCase() === match[1]);
  const size = match[2] === "L" ? "large" : match[1] === "" ? sizeIfMissing : "standard";
  const seed = Number(match[3]);
  return goal && seed >= 1 ? { goal, size, seed } : null;
}

/** A fresh seed for the New Map button. This is the one place real chance comes in. */
export const freshSeed = (random: () => number = Math.random): number => 1 + Math.floor(random() * LARGEST_SEED);

/** Which seafloors suit which goal. A wreck must lie shallow enough for a submarine's sonar to look down on it. */
const REGIONS_FOR: Record<Goal, readonly RegionKind[]> = {
  wreck: ["shelf-edge", "deep-shelf", "deep-shelf"],
  sub: ["shelf-edge", "deep-shelf", "seamounts", "ridge", "hills"],
  contacts: ["shelf-edge", "deep-shelf", "seamounts", "ridge", "hills"],
  free: ["shelf-edge", "deep-shelf", "seamounts", "ridge", "hills"],
};

/** The same for Large maps, whose seafloors are joined from two kinds each (large-region.ts). */
const LARGE_REGIONS_FOR: Record<Goal, readonly LargeRegionKind[]> = {
  wreck: ["shelf-to-deep", "banks-and-drop", "banks-and-drop"],
  sub: ["shelf-to-deep", "banks-and-drop", "seamount-chain", "ridge-and-seamounts"],
  contacts: ["shelf-to-deep", "banks-and-drop", "seamount-chain", "ridge-and-seamounts"],
  free: ["shelf-to-deep", "banks-and-drop", "seamount-chain", "ridge-and-seamounts"],
};

/** How many Large maps have islands: about half. Standard maps have none: at 24 km across there is too little room. */
const ISLAND_SHARE = 0.5;

/** "Identify every contact" maps have at least this many ships and animals to tell apart, and at most this many. */
export const CONTACTS_LIMITS = { fewest: 3, most: 7 } as const;

/** Make the map a code stands for. */
export function generateMap(code: MapCode): GeneratedMap {
  const rejected: string[] = [];
  for (let attempt = 1; attempt <= MOST_ATTEMPTS; attempt++) {
    const result = rollMap(code, attempt);
    if (typeof result !== "string") return { ...code, ...result, attempts: attempt, rejected };
    rejected.push(result);
  }
  throw new Error(`No fair map found for ${formatCode(code)} in ${MOST_ATTEMPTS} attempts`);
}

/** A map fresh from the dice, before the code and the count of attempts are written on it. */
type RolledMap = Omit<GeneratedMap, "goal" | "size" | "seed" | "attempts" | "rejected">;

/** One attempt: a finished map, or the reason it was rejected. */
function rollMap(code: MapCode, attempt: number): RolledMap | string {
  // Each part rolls its own dice, so changing how ships are picked can't reshuffle the seafloor.
  // A Large map's labels start with "large/", so SUB-7 and SUB-L-7 have nothing in common.
  const family = `${code.size === "large" ? "large/" : ""}${code.goal}`;
  const dice = (part: string) => new Dice(mixSeed(code.seed, `${family}/${part}`, attempt));
  const mapMetres = MAP_METRES[code.size];
  const place = dice("places");
  const region =
    code.size === "large"
      ? rollLargeRegion(place.pick(LARGE_REGIONS_FOR[code.goal]), dice("seafloor"))
      : rollRegion(place.pick(REGIONS_FOR[code.goal]), dice("seafloor"));
  // Whether a code has islands is settled once, not anew on every attempt. Otherwise the maps with islands, which are
  // rejected more often, would end up rarer than intended.
  if (code.size === "large" && new Dice(mixSeed(code.seed, `${family}/islands or not`, 0)).chance(ISLAND_SHARE))
    region.seafloor.islands = rollIslands(dice("islands"), region);
  const conditions = rollConditions(dice("water"), mapMetres, code.goal === "wreck");
  const bare: Scenario = {
    name: `Random map ${formatCode(code)}`,
    seed: mixSeed(code.seed, `${family}/bumps`, attempt),
    sizeMetres: mapMetres,
    // Rocks around a wreck are small, so wreck maps store the seafloor twice as finely.
    terrainCellMetres: code.goal === "wreck" || code.goal === "free" ? 50 : 100,
    ...region.seafloor,
    water: conditions.water,
    seaState: conditions.seaState,
    tide: conditions.tide,
    rain: conditions.rain,
    survey: rollSurvey(region, dice("survey")),
    vessels: [],
  };
  // The first look at the seafloor is coarse (200 m) because it is only used to choose places, and many are rejected.
  const outline = new Terrain({ ...bare, terrainCellMetres: 200 });
  const seaLife = rollSeaLife(dice("sea life"), region, conditions, outline);

  const placed = placeGoal(code, place, outline, conditions);
  if (typeof placed === "string") return placed;
  const player = placePlayer(place, outline, placed.aim, placed.startRange);
  if (!player) return "nowhere good to start from";
  const hidden = placed.target;
  if (hidden && Math.hypot(player.x - hidden.x, player.y - hidden.y) < 5_000)
    return "the start is right beside the target";
  // Ships that would drown out the target are rolled again, rather than wasting a good seafloor.
  const ships = dice("traffic");
  let traffic: VesselSpec[] = [];
  let crowded: string | null = null;
  for (let tries = 0; tries < 10; tries++) {
    traffic = rollTraffic(ships, mapMetres, region, code.goal === "contacts");
    crowded = hidden ? checkTraffic(traffic, seaLife, hidden, player) : null;
    if (!crowded) break;
  }
  if (crowded) return crowded;

  const scenario: Scenario = {
    ...bare,
    outcrops: placed.outcrops,
    wrecks: placed.wrecks,
    // Contact maps leave out what the player couldn't fairly be asked for: a fin whale calls too deep for the
    // waterfall, so no contact could be started on it, and an evening fish chorus is fading by 21:00.
    seaLife:
      code.goal === "contacts"
        ? seaLife.filter((a) => a.id !== "fin-whale" && !(a.id === "fish" && conditions.startHour > 21))
        : seaLife,
    vessels: [player, ...placed.vessels, ...traffic],
  };
  const finished = { scenario, region, conditions, searchArea: placed.searchArea };

  // Last, the fairness checks. Each uses a sea made only for checking: boats in it are moved about, then it is thrown away.
  switch (code.goal) {
    case "wreck": {
      const terrain = new Terrain(scenario);
      return (
        checkWreck(scenario, terrain, new Routes(terrain, player), "wreck") ?? { ...finished, targetIds: ["wreck"] }
      );
    }
    case "sub": {
      const world = new World({ ...scenario, survey: undefined, seaLife: [] });
      return checkSubmarine(world, new Routes(world.terrain, player), "enemy") ?? { ...finished, targetIds: ["enemy"] };
    }
    case "contacts": {
      const world = new World({ ...scenario, survey: undefined });
      const heard = audibleSources(world, new Routes(world.terrain, player), player);
      if (heard.length < CONTACTS_LIMITS.fewest) return "too few contacts to identify";
      if (heard.length > CONTACTS_LIMITS.most) return "too many contacts to identify";
      // Whatever can't be heard is taken away, so the number the player is given is exact.
      const audible = (v: { id: string }) => v.id === "player" || heard.includes(v.id);
      finished.scenario = {
        ...scenario,
        vessels: scenario.vessels.filter(audible),
        seaLife: scenario.seaLife!.filter(audible),
      };
      return { ...finished, targetIds: heard };
    }
    case "free":
      return { ...finished, targetIds: [] };
  }
}

/** Places whatever a goal needs, or says why this seafloor won't do. */
function placeGoal(code: MapCode, dice: Dice, terrain: Terrain, conditions: Conditions): Placed | string {
  const start = START_RANGES[code.size];
  switch (code.goal) {
    case "wreck":
      return placeWreck(dice, terrain, start.wreck);
    case "sub":
      return placeSubmarine(dice, terrain, conditions, start.sub);
    case "contacts": {
      // Half the time one of the contacts is a submarine. The player isn't told.
      const submarine = dice.chance(0.5) ? placeSubmarine(dice, terrain, conditions, start.sub) : null;
      const vessels = submarine && typeof submarine !== "string" ? submarine.vessels : [];
      return { ...anywhere(terrain, start.open), vessels };
    }
    case "free": {
      // Either may be missing, by chance or because this seafloor has no room for it.
      const submarine = dice.chance(0.5) ? placeSubmarine(dice, terrain, conditions, start.sub) : "none this time";
      const wreck = dice.chance(0.6) ? placeWreck(dice, terrain, start.wreck) : "none this time";
      return {
        ...anywhere(terrain, start.open),
        vessels: typeof submarine === "string" ? [] : submarine.vessels,
        ...(typeof wreck === "string" ? {} : { outcrops: wreck.outcrops, wrecks: wreck.wrecks }),
      };
    }
  }
}

/** The goal of a map, ready to add to the scenario. */
interface Placed {
  /** Where the one hidden target really is (for a submarine, the middle of its patrol). Left out when there isn't one. */
  target?: { x: number; y: number };
  /** What the player is steered toward: the middle of the search box, never the target itself. */
  aim: { x: number; y: number };
  /** How far from there the player starts, metres. */
  startRange: { min: number; max: number };
  vessels: VesselSpec[];
  outcrops?: OutcropSpec[];
  wrecks?: WreckSpec[];
  searchArea?: GeneratedMap["searchArea"];
}

/** The nearest and farthest something may be, metres. */
interface Span {
  min: number;
  max: number;
}

/**
 * How far from the middle of the search box the player starts, metres. The
 * box is the same size on a Large map: what grows is the approach, not the
 * search. "open" is for goals with no box, measured from the middle of the map.
 */
const START_RANGES: Record<MapSize, { wreck: Span; sub: Span; open: Span }> = {
  standard: { wreck: { min: 6_000, max: 9_000 }, sub: { min: 7_000, max: 11_000 }, open: { min: 0, max: 7_000 } },
  large: { wreck: { min: 10_000, max: 20_000 }, sub: { min: 12_000, max: 20_000 }, open: { min: 0, max: 14_000 } },
};

/** With no single target, the player starts somewhere round the middle of the map. */
const anywhere = (terrain: Terrain, startRange: Span): Placed => ({
  aim: { x: terrain.sizeMetres / 2, y: terrain.sizeMetres / 2 },
  startRange,
  vessels: [],
});

/** Side of the box to search for a wreck: the same as in Mission 1. */
const SEARCH_BOX_METRES = 7_000;
/** Side of the box a submarine is reported to be patrolling in. Wider, because listening reaches further than pinging. */
const PATROL_BOX_METRES = 10_000;

/**
 * Finds the south-west corner of a search box whose whole seafloor is
 * workable: deep enough to sail over, and shallow enough for the sonar to see
 * the bottom well. Tries 60 places, then gives up (null).
 */
function findSearchBox(dice: Dice, terrain: Terrain): { x: number; y: number } | null {
  const steps = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((i) => (i / 10) * SEARCH_BOX_METRES);
  for (let tries = 0; tries < 60; tries++) {
    const x = Math.round(dice.between(1_000, terrain.sizeMetres - SEARCH_BOX_METRES - 1_000));
    const y = Math.round(dice.between(1_000, terrain.sizeMetres - SEARCH_BOX_METRES - 1_000));
    const good = steps.every((dx) =>
      steps.every((dy) => {
        const depth = terrain.depthAt(x + dx, y + dy);
        return depth >= 105 && depth <= 480;
      }),
    );
    if (good) return { x, y };
  }
  return null;
}

/**
 * Puts a wreck somewhere in a 7 km search box, with a handful of uncharted
 * rocks so that "an echo where the chart shows nothing" isn't proof by itself.
 */
function placeWreck(dice: Dice, terrain: Terrain, startRange: Span): Placed | string {
  const corner = findSearchBox(dice, terrain);
  if (!corner) return "nowhere for a search box: too shallow or too deep";
  const { x: x0, y: y0 } = corner;
  const searchArea = { x0, y0, x1: x0 + SEARCH_BOX_METRES, y1: y0 + SEARCH_BOX_METRES };
  /** A place in the box at least 700 m from its sides. */
  const inside = () => ({
    x: Math.round(dice.between(x0 + 700, searchArea.x1 - 700)),
    y: Math.round(dice.between(y0 + 700, searchArea.y1 - 700)),
  });
  const lengthMetres = Math.round(dice.between(90, 180));
  const wreck: WreckSpec = {
    id: "wreck",
    name: "Sunken cargo ship",
    ...inside(),
    headingDeg: Math.round(dice.bearing()),
    lengthMetres,
    // Cargo ships are roughly 6 to 7 times as long as they are wide. Mission 1's wreck is 110 by 15 by 12 m.
    beamMetres: Math.round(lengthMetres / dice.between(6, 7.5)),
    heightMetres: Math.round(lengthMetres / dice.between(8.5, 10)),
    charted: false,
  };
  const outcrops: OutcropSpec[] = [];
  const wanted = dice.whole(3, 6);
  // Rocks keep 900 m from the wreck and from each other. Up to 40 tries, then make do with fewer.
  for (let tries = 0; tries < 40 && outcrops.length < wanted; tries++) {
    const at = inside();
    if ([wreck, ...outcrops].some((o) => Math.hypot(o.x - at.x, o.y - at.y) < 900)) continue;
    outcrops.push({ ...at, radius: dice.between(170, 270), height: dice.between(22, 42), charted: false });
  }
  return {
    target: wreck,
    aim: { x: x0 + SEARCH_BOX_METRES / 2, y: y0 + SEARCH_BOX_METRES / 2 },
    startRange,
    vessels: [],
    outcrops,
    wrecks: [wreck],
    searchArea,
  };
}

/**
 * Puts a submarine on patrol: driving a circle, or sailing to and fro along
 * a line. Most hide below the layer, where sound from above has trouble
 * reaching; some stay above it.
 */
function placeSubmarine(dice: Dice, terrain: Terrain, conditions: Conditions, startRange: Span): Placed | string {
  const mapMetres = terrain.sizeMetres;
  const middle = { x: dice.between(0.2, 0.8) * mapMetres, y: dice.between(0.2, 0.8) * mapMetres };
  const layer = conditions.water.mixedLayerDepth;
  const depth = Math.round(dice.chance(0.75) ? layer + dice.between(50, 170) : Math.max(40, layer * 0.6));
  const speedKnots = Math.round(dice.between(4, 6.5) * 2) / 2;
  const heading = dice.bearing();
  const a = (heading * Math.PI) / 180;
  let track: { x: number; y: number }[];
  let patrol: Pick<VesselSpec, "x" | "y" | "headingDeg" | "controller">;
  if (dice.chance(0.6)) {
    const radius = Math.round(dice.between(300, 1_200));
    const clockwise = dice.chance(0.5);
    track = Array.from({ length: 12 }, (_, i) => ({
      x: middle.x + Math.sin((i * Math.PI) / 6) * radius,
      y: middle.y + Math.cos((i * Math.PI) / 6) * radius,
    }));
    patrol = {
      x: middle.x + Math.sin(a) * radius,
      y: middle.y + Math.cos(a) * radius,
      headingDeg: (heading + (clockwise ? 90 : 270)) % 360,
      controller: { kind: "circle", centerX: middle.x, centerY: middle.y, radius, clockwise },
    };
  } else {
    const half = dice.between(1_200, 2_500);
    const end = (sign: number) => ({
      x: middle.x + sign * Math.sin(a) * half,
      y: middle.y + sign * Math.cos(a) * half,
    });
    const [from, to] = [end(-1), end(1)];
    track = Array.from({ length: 13 }, (_, i) => ({
      x: from.x + ((to.x - from.x) * i) / 12,
      y: from.y + ((to.y - from.y) * i) / 12,
    }));
    patrol = { ...middle, headingDeg: heading, controller: { kind: "transit", from, to, speedKnots } };
  }
  // 60 m of water under the keel all the way round, with room to swing wide on the turns.
  for (const p of track) {
    for (const [dx, dy] of [
      [0, 0],
      [300, 0],
      [-300, 0],
      [0, 300],
      [0, -300],
    ]) {
      if (terrain.depthAt(p.x + dx, p.y + dy) < depth + 60) return "the submarine would hit the bottom";
    }
  }
  // The patrol lies anywhere in the box except close to its sides, so its middle gives nothing away.
  const corner = (centre: number) => {
    const wanted = centre - dice.between(0.2, 0.8) * PATROL_BOX_METRES;
    return Math.round(Math.max(0, Math.min(mapMetres - PATROL_BOX_METRES, wanted)));
  };
  const [x0, y0] = [corner(middle.x), corner(middle.y)];
  return {
    target: middle,
    aim: { x: x0 + PATROL_BOX_METRES / 2, y: y0 + PATROL_BOX_METRES / 2 },
    searchArea: { x0, y0, x1: x0 + PATROL_BOX_METRES, y1: y0 + PATROL_BOX_METRES },
    startRange,
    vessels: [
      {
        id: "enemy",
        name: "Hidden submarine",
        side: "enemy",
        depth,
        speedKnots,
        vesselClass: ENEMY_SUB_CLASS,
        ...patrol,
      },
    ],
  };
}

/** Finds a start inside the map with deep water around it, pointing toward the work. Null after 30 tries. */
function placePlayer(
  dice: Dice,
  terrain: Terrain,
  aim: { x: number; y: number },
  range: { min: number; max: number },
): VesselSpec | null {
  for (let tries = 0; tries < 30; tries++) {
    const [metres, bearing] = [dice.between(range.min, range.max), (dice.bearing() * Math.PI) / 180];
    const x = Math.round(aim.x + Math.sin(bearing) * metres);
    const y = Math.round(aim.y + Math.cos(bearing) * metres);
    if (x < 1_000 || y < 1_000 || x > terrain.sizeMetres - 1_000 || y > terrain.sizeMetres - 1_000) continue;
    const floor = Math.min(
      ...[
        [0, 0],
        [600, 0],
        [-600, 0],
        [0, 600],
        [0, -600],
      ].map(([dx, dy]) => terrain.depthAt(x + dx, y + dy)),
    );
    if (floor < 100) continue;
    return {
      id: "player",
      name: "Your sub",
      side: "player",
      x,
      y,
      depth: 50,
      headingDeg: Math.round(bearingTo({ x, y, depth: 0 }, { ...aim, depth: 0 })) % 360,
      speedKnots: 4,
      vesselClass: OWN_SUB_CLASS,
      controller: { kind: "hold" },
    };
  }
  return null;
}

/**
 * Keeps loud neighbours off the target: a cargo ship is hundreds of times
 * louder than a submarine and would hide it whenever the two lie in the same
 * direction. Lanes stay 3 km clear, fishing patches and singing whales 4 km.
 */
function checkTraffic(
  ships: readonly VesselSpec[],
  life: NonNullable<Scenario["seaLife"]>,
  aim: { x: number; y: number },
  player: { x: number; y: number },
): string | null {
  for (const { controller: c } of ships) {
    if (c.kind === "transit") {
      if (c.via) {
        // A lane that bends round an island: measure to each of its stretches.
        const lane = [c.from, ...c.via, c.to];
        const gap = (p: { x: number; y: number }) =>
          Math.min(...lane.slice(1).map((end, i) => distanceToStretch(p, lane[i], end)));
        if (gap(aim) < 3_000 || gap(player) < 1_500) return "a shipping lane runs right over the target or the start";
        continue;
      }
      const length = Math.hypot(c.to.x - c.from.x, c.to.y - c.from.y);
      // How far a point lies to the side of the lane.
      const off = (p: { x: number; y: number }) =>
        Math.abs((p.x - c.from.x) * (c.to.y - c.from.y) - (p.y - c.from.y) * (c.to.x - c.from.x)) / length;
      if (off(aim) < 3_000 || off(player) < 1_500) return "a shipping lane runs right over the target or the start";
    }
    if (c.kind === "wander" && Math.hypot(c.centerX - aim.x, c.centerY - aim.y) < c.radius + 2_500) {
      return "a fishing boat works right over the target";
    }
  }
  const near = life.some((a) => Math.hypot(a.x - aim.x, a.y - aim.y) < 4_000 + (a.radiusMetres ?? 0));
  return near ? "loud sea life is right beside the target" : null;
}
