/**
 * vessel.ts — a submarine in the hidden world: where it is, how it moves, and
 * how much noise it makes.
 *
 * Plain-language summary:
 *   Each sub has a true position, depth, heading and speed, plus "orders"
 *   (the speed, heading and depth it is trying to reach). Every simulation
 *   tick it turns, speeds up, slows down and changes depth toward its orders,
 *   limited by realistic rates. The current pushes it sideways. If it drives
 *   into the seafloor it runs aground and stops.
 *
 *   The rudder and diving planes are moved by hydraulic gear, so they don't
 *   jump to a new angle: each swings toward its ordered angle at a fixed rate
 *   (see `rudderRateDegPerSec` and `planesRateDegPerSec`). Turning and diving
 *   come from where the surfaces actually are, so the sub answers the helm
 *   a few seconds late, as real ships do. Both the "ordered" and the "actual"
 *   angle are kept so the helm can show them side by side.
 *
 *   It also works out its own noise, the thing other subs listen for:
 *     - broadband hiss from water flow and propeller, rising steeply with speed
 *     - "cavitation": above a certain speed the propeller makes bubbles that
 *       pop loudly. Deeper water squeezes the bubbles, so subs can go faster
 *       quietly when deep (real effect: onset speed grows with sqrt(pressure))
 *     - "tonals": steady hums at fixed pitches from machinery and propeller
 *       blades. A trained ear (or filter) can identify a sub by these.
 *
 *   Who gives the orders is up to a "controller" (see controllers.ts): the
 *   player's helm, or a simple autopilot for the enemy.
 */

import type { Terrain } from "./terrain.ts";
import type { WaterColumn } from "./water.ts";
import {
  clamp,
  degToRad,
  headingDifference,
  knotsToMps,
  mpsToKnots,
  normalizeHeading,
  type Position,
} from "./units.ts";

/** Physical performance limits of a submarine type. Numbers are scaled for pace. */
export interface HullPerformance {
  maxSpeedKnots: number;
  /** How quickly speed changes, metres per second, per second. */
  accelerationMps2: number;
  /** Fastest turn, degrees per second, reached at or above `fullRudderSpeedKnots`. */
  maxTurnRateDeg: number;
  fullRudderSpeedKnots: number;
  /** Fastest depth change, metres per second, when moving. */
  maxDiveRateMps: number;
  /** Depth change possible at a standstill using ballast tanks only. */
  ballastOnlyDiveRateMps: number;
  /**
   * How fast the steering gear swings the rudder, degrees per second. Real
   * reference: US and international (SOLAS) ship rules require the main
   * steering gear to move the rudder from 35° one side to 30° the other in
   * 28 seconds or less (46 CFR 58.25-10), so at least about 2.3°/s. Published
   * figures for military submarines are scarce, so we assume the same order.
   */
  rudderRateDegPerSec: number;
  /** How fast the diving planes swing, degrees per second (assumed like the rudder). */
  planesRateDegPerSec: number;
  /** Half the hull's height: the keel touches bottom when depth + this >= seafloor. */
  keelOffsetMetres: number;
  /** Deepest the hull is rated for. Not enforced yet; shown on the debug map. */
  testDepthMetres: number;
}

/** How a sub sounds. Levels are "source levels": dB re 1 micropascal at 1 metre. */
export interface NoiseProfile {
  /** Broadband noise when gliding at 5 knots. */
  broadbandAt5KnotsDb: number;
  /** Machinery keeps running even when stopped, so noise never drops below this. */
  machineryFloorDb: number;
  /** Cavitation starts at this speed at the surface; deeper raises it. */
  cavitationOnsetSurfaceKnots: number;
  /** How much louder cavitation makes the sub. */
  cavitationExtraDb: number;
  /** Propeller blade count and shaft turns per minute per knot of speed. */
  propellerBlades: number;
  shaftRpmPerKnot: number;
  /**
   * Fixed-pitch machinery hums (pumps, generators). `securable` ones are
   * switched off when the vessel runs quiet (see Vessel.quiet).
   */
  machineryTonals: { hz: number; levelDb: number; label: string; securable?: boolean }[];
  /**
   * For a diesel engine bolted straight to the propeller shaft (as on most
   * big merchant ships), the engine's firing hum is locked to shaft speed:
   * firing rate = shaft turns per second x cylinders (two-stroke engine).
   * Leave out for engines that run at a fixed speed.
   */
  directDriveCylinders?: number;
  /**
   * One entry per propeller shaft: how fast each turns compared with the
   * first (twin-shaft ships: e.g. [1, 1.012]). Leave out for one shaft.
   */
  shaftRpmRatios?: number[];
  /**
   * Controllable-pitch propellers often turn at one constant shaft speed
   * whatever the ship's speed (the blades twist instead). If set, the shaft
   * turns at this many rpm whenever the vessel is moving, and
   * `shaftRpmPerKnot` is ignored.
   */
  constantShaftRpm?: number;
  /** How far the machinery floor drops when the vessel runs quiet, dB (0 or missing = cannot). */
  quietFloorReductionDb?: number;
}

/** One steady hum in a sub's noise. */
export interface Tonal {
  hz: number;
  levelDb: number;
  label: string;
}

/** A sound made of separate pops (fish, snapping shrimp), as the ear hears it. */
export interface PopSound {
  pulsesPerSecond: number;
  /** How fast a pop dies away: seconds to fall to 37%. */
  fadeSeconds: number;
  /** The pitch it rings at, hertz. Without it: a burst of noise with no pitch. */
  ringHz?: number;
}

/** Everything a listener could, in principle, hear from a sub right now. */
export interface NoiseSignature {
  broadbandDb: number;
  cavitating: boolean;
  cavitationOnsetKnots: number;
  tonals: Tonal[];
  /**
   * Hiss per hertz at LOFAR's low pitches, dB, when it isn't the same as in
   * the listening band (animals: none). Left out for vessels.
   */
  lowHissPerHzDb?: number;
  /** How it sounds to the ear, if not a steady hiss: separate pulses, or only notes. */
  texture?: PopSound | "tones only";
}

/** Anything the sonar can hear: a vessel or sea life (sea-life.ts). */
export interface SoundSource extends Position {
  readonly id: string;
  readonly name: string;
  readonly headingDeg: number;
  readonly speedMps: number;
  readonly speedKnots: number;
  readonly noise: { readonly propellerBlades: number };
  /** Turns per second of each propeller shaft (none for animals). */
  shaftRatesHz(): number[];
  /** The sound it makes now. `averageSeconds`: over how long the listener averages (matters for short calls). */
  noiseSignature(water: WaterColumn, averageSeconds?: number): NoiseSignature;
}

/**
 * How fast a vessel's broadband noise grows with speed: dB per tenfold rise
 * in speed (60 = sound power grows with the sixth power of speed).
 * Source: the JOMOPANS-ECHO ship source-level model, MacGillivray & de Jong
 * (2021), J. Mar. Sci. Eng. 9(4):369, whose speed term 60 log10(v / v_ref)
 * comes from Ross (1976), "Mechanics of Underwater Noise". The model is meant
 * for speeds above where the propeller starts to cavitate; field measurements
 * of single merchant ships often show a gentler rise (Veirs et al. 2016,
 * PeerJ 4:e1657). Design rule: physics from the standard model, not tuned.
 */
export const SPEED_NOISE_DB_PER_DECADE = 60;

/** Rudder angle (degrees) that gives the fastest turn. Real subs use about 30-35. */
export const FULL_RUDDER_DEG = 30;
/** Diving-plane angle (degrees) that gives the fastest depth change. */
export const FULL_PLANES_DEG = 20;

/**
 * Heading autopilot "counter rudder": how far ahead (seconds) it looks at the
 * current turn rate when deciding how much rudder to hold. Tuned so a 90° course
 * change finishes without overshooting despite the rudder's finite swing rate.
 */
const AUTOPILOT_COUNTER_RUDDER_SECONDS = 4;

/**
 * Heading autopilot "rudder deadband", degrees: rudder orders smaller than
 * this are treated as zero. Without it the autopilot "hunts": it flicks the
 * rudder a fraction of a degree left and right every tick while holding
 * course, which wiggles the rudder indicator. Real ship autopilots have the
 * same kind of setting (often called rudder or weather deadband) for the
 * same reason: to stop needless rudder movement on a steady course.
 */
const AUTOPILOT_RUDDER_DEADBAND_DEG = 0.5;

/** Move `value` toward `target` by at most `maxStep`. */
function moveToward(value: number, target: number, maxStep: number): number {
  return value + clamp(target - value, -maxStep, maxStep);
}

/** What a sub is currently trying to do. */
export interface VesselOrders {
  speedKnots: number;
  /** Course to steer to automatically. Used when `rudderDeg` is null. */
  headingDeg: number;
  /**
   * Fixed rudder angle (negative = left, positive = right), or null to let the
   * autopilot steer to `headingDeg`. A fixed rudder keeps turning in circles.
   */
  rudderDeg: number | null;
  /** Depth to reach and hold automatically. Used when `planesDeg` is null. */
  depth: number;
  /**
   * Fixed diving-plane angle, the submarine's "elevator" (positive = dive,
   * negative = rise), or null to let the autopilot hold `depth`. Like the
   * rudder, planes only work with water flowing past them.
   */
  planesDeg: number | null;
}

/** Whose vessel it is. "neutral" = civilian traffic (fishing boats, merchant ships). */
export type VesselSide = "player" | "enemy" | "neutral";

/**
 * Aground with less water than this above the keel, metres, a vessel is on a shore and backs off instead of rising. It
 * must stay well above 20 m: that is the shallowest depth the game's controls can order, so from there a player
 * couldn't rise any further.
 */
const SHORE_WATER_METRES = 30;
/** A vessel backing off a shore stops once it has this much water under the keel, metres. */
const CLEAR_WATER_METRES = 10;
/** How fast it backs off, knots. Our own choice: a careful crawl. */
const BACK_OFF_KNOTS = 3;
/** How far it backs off at least, metres: room enough to turn round without touching again. */
const BACK_OFF_METRES = 600;

/**
 * One vessel in the hidden world: your sub, another sub, a merchant ship, a ferry or a fishing boat. It holds
 * the truth about where it is, moves itself a little each tick, and works out the noise it makes.
 */
export class Vessel implements SoundSource {
  /** Short unique name used inside the code, such as "player". */
  readonly id: string;
  /** Name shown in the Debrief and the developer tools. */
  readonly name: string;
  /** Whose side it is on. */
  readonly side: VesselSide;
  /** What it can do: speeds, turn rate, dive rate and so on. */
  readonly performance: HullPerformance;
  /** How it sounds: hiss, machinery hums, propeller. */
  readonly noise: NoiseProfile;
  /** Vessel class id (see vessel-classes.ts), if it was built from one. */
  readonly classId: string | undefined;
  /**
   * Quiet state: nonessential machinery secured. Securable hums stop and the
   * machinery floor drops by `noise.quietFloorReductionDb`. Set by the
   * scenario or the vessel's controller.
   */
  quiet = false;

  // True state (the hidden truth; players only ever learn it through sensors).
  // x and y are metres east and north of the map's south-west corner.
  x: number;
  y: number;
  /**
   * Depth of the middle of the hull below the surface, metres. For a surface ship, the depth of its
   * propeller.
   */
  depth: number;
  /** The way the bow points, compass degrees. */
  headingDeg: number;
  /** Speed through the water, metres per second (the current adds to this over ground). */
  speedMps: number;
  /** Depth change rate, metres per second, positive = going deeper. */
  verticalSpeedMps = 0;
  /** Turn rate actually being made, degrees per second, positive = turning right. */
  turnRateDeg = 0;
  /** Rudder angle actually reached right now, degrees, positive = right. Lags the order. */
  rudderAngleDeg = 0;
  /** Rudder angle being asked for this tick (by the player or the autopilot), degrees. */
  orderedRudderDeg = 0;
  /** Diving-plane angle actually reached right now, degrees, positive = dive. Lags the order. */
  planesAngleDeg = 0;
  /** Diving-plane angle being asked for this tick (by the player or the autopilot), degrees. */
  orderedPlanesDeg = 0;
  /** True while it is stuck on the seafloor. */
  grounded = false;
  /** Speed backwards while getting off a shore, metres per second. Zero at all other times. */
  asternMps = 0;
  /** How far it has backed so far, metres. */
  private backedMetres = 0;
  /** True while the world is holding this vessel on the edge of the map (player only). */
  atMapEdge = false;

  /** What it has been told to do. The controls, or an autopilot, write here; step() tries to carry it out. */
  orders: VesselOrders;

  /**
   * Put a vessel in the water. Its first orders are simply to carry on with the course, speed and depth it
   * starts with.
   */
  constructor(options: {
    id: string;
    name: string;
    side: VesselSide;
    performance: HullPerformance;
    noise: NoiseProfile;
    classId?: string;
    start: Position & { headingDeg: number; speedKnots: number };
  }) {
    this.id = options.id;
    this.name = options.name;
    this.side = options.side;
    this.performance = options.performance;
    this.noise = options.noise;
    this.classId = options.classId;
    this.x = options.start.x;
    this.y = options.start.y;
    this.depth = options.start.depth;
    this.headingDeg = normalizeHeading(options.start.headingDeg);
    this.speedMps = knotsToMps(options.start.speedKnots);
    this.orders = {
      speedKnots: options.start.speedKnots,
      headingDeg: this.headingDeg,
      rudderDeg: null,
      depth: options.start.depth,
      planesDeg: null,
    };
  }

  /** Speed through the water, knots. */
  get speedKnots(): number {
    return mpsToKnots(this.speedMps);
  }

  /**
   * Advance this sub by `dt` seconds: steer, change speed and depth toward
   * orders, drift with the current, and check for running aground.
   */
  step(dt: number, terrain: Terrain, current: { east: number; north: number }): void {
    const p = this.performance;
    if (this.asternMps > 0) {
      this.backOff(dt, terrain, current);
      return;
    }
    if (this.grounded) {
      this.speedMps = 0;
      this.turnRateDeg = 0;
      this.verticalSpeedMps = 0;
      // Ordering a shallower depth, or rise on the planes, frees a grounded sub.
      const risingOnPlanes = this.orders.planesDeg !== null && this.orders.planesDeg < 0;
      const shallowerOrdered = this.orders.planesDeg === null && this.orders.depth < this.depth - 1;
      if (risingOnPlanes || shallowerOrdered) this.grounded = false;
      else return;
    }

    // Speed: accelerate or slow toward the ordered speed.
    const targetSpeed = knotsToMps(clamp(this.orders.speedKnots, 0, p.maxSpeedKnots));
    const speedChange = clamp(targetSpeed - this.speedMps, -p.accelerationMps2 * dt, p.accelerationMps2 * dt);
    this.speedMps += speedChange;

    // Steering: the rudder needs water flowing past it, so turning is weaker when slow.
    const rudderEffect = clamp(this.speedKnots / p.fullRudderSpeedKnots, 0, 1);
    const maxTurn = p.maxTurnRateDeg * rudderEffect;
    // Rudder order: set by the player, or by the autopilot. The autopilot aims
    // for a turn rate of half a degree per second per degree off course, and
    // "meets" the swing early (takes rudder off, even puts a little on the
    // other way, while still turning), as a helmsman does, because the rudder
    // takes time to come back to amidships.
    const headingError = headingDifference(this.headingDeg, this.orders.headingDeg);
    const wantedTurnRate = (headingError - this.turnRateDeg * AUTOPILOT_COUNTER_RUDDER_SECONDS) * 0.5;
    const rawAutopilotRudder = (wantedTurnRate / p.maxTurnRateDeg) * FULL_RUDDER_DEG;
    const autopilotRudder = Math.abs(rawAutopilotRudder) < AUTOPILOT_RUDDER_DEADBAND_DEG ? 0 : rawAutopilotRudder;
    this.orderedRudderDeg = clamp(this.orders.rudderDeg ?? autopilotRudder, -FULL_RUDDER_DEG, FULL_RUDDER_DEG);
    // The steering gear swings the rudder toward the order at a fixed rate.
    this.rudderAngleDeg = moveToward(this.rudderAngleDeg, this.orderedRudderDeg, p.rudderRateDegPerSec * dt);
    // Turn rate is proportional to the actual rudder angle (and to speed, via maxTurn).
    this.turnRateDeg = (this.rudderAngleDeg / FULL_RUDDER_DEG) * maxTurn;
    this.headingDeg = normalizeHeading(this.headingDeg + this.turnRateDeg * dt);

    // Depth: diving planes work with speed; ballast alone is slow.
    const planesEffect = clamp(this.speedKnots / 4, 0, 1);
    /** Depth change the planes give at full angle at this speed, metres per second. */
    const planesAuthority = p.maxDiveRateMps * planesEffect;
    let desiredRateMps = 0;
    if (this.orders.planesDeg === null) {
      // Depth autopilot: aim for a depth rate that eases off near the ordered depth.
      const maxDive = Math.max(p.ballastOnlyDiveRateMps, planesAuthority);
      desiredRateMps = clamp((this.orders.depth - this.depth) * 0.05, -maxDive, maxDive);
      // Order the plane angle that gives that rate (planes do nothing when stopped).
      this.orderedPlanesDeg =
        planesAuthority > 0.01
          ? clamp((desiredRateMps / planesAuthority) * FULL_PLANES_DEG, -FULL_PLANES_DEG, FULL_PLANES_DEG)
          : 0;
    } else {
      this.orderedPlanesDeg = clamp(this.orders.planesDeg, -FULL_PLANES_DEG, FULL_PLANES_DEG);
    }
    // The planes swing toward the order at a fixed rate, like the rudder.
    this.planesAngleDeg = moveToward(this.planesAngleDeg, this.orderedPlanesDeg, p.planesRateDegPerSec * dt);
    // Depth rate is proportional to the actual plane angle and to speed.
    const planesRateMps = (this.planesAngleDeg / FULL_PLANES_DEG) * planesAuthority;
    // On autopilot, ballast pumping covers what the planes can't (slow, so it
    // matters mostly when stopped). With manual planes, the planes alone act.
    const ballastRateMps =
      this.orders.planesDeg === null
        ? clamp(desiredRateMps - planesRateMps, -p.ballastOnlyDiveRateMps, p.ballastOnlyDiveRateMps)
        : 0;
    this.verticalSpeedMps = planesRateMps + ballastRateMps;
    this.depth = Math.max(0, this.depth + this.verticalSpeedMps * dt);

    // Horizontal movement: own speed along the heading, plus the current.
    const heading = degToRad(this.headingDeg);
    this.x += (Math.sin(heading) * this.speedMps + current.east) * dt;
    this.y += (Math.cos(heading) * this.speedMps + current.north) * dt;

    // Running aground: the keel has reached the seafloor.
    const floor = terrain.depthAt(this.x, this.y);
    if (this.depth + p.keelOffsetMetres >= floor) {
      this.depth = Math.max(0, floor - p.keelOffsetMetres);
      this.grounded = true;
      this.speedMps = 0;
      // Too shallow to rise clear: this is a shore, so back off the way it came.
      if (floor - p.keelOffsetMetres < SHORE_WATER_METRES) {
        this.asternMps = knotsToMps(BACK_OFF_KNOTS);
        this.backedMetres = 0;
      }
    }
  }

  /**
   * Getting off a shore. In deeper water a grounded sub frees itself by
   * rising, but beside an island there is no water to rise into. The crew
   * stops the engines, backs straight out the way they came, and stops again
   * once there is room under the keel.
   */
  private backOff(dt: number, terrain: Terrain, current: { east: number; north: number }): void {
    this.speedMps = 0;
    this.turnRateDeg = 0;
    this.verticalSpeedMps = 0;
    this.orders.speedKnots = 0;
    const heading = degToRad(this.headingDeg);
    this.x += (-Math.sin(heading) * this.asternMps + current.east) * dt;
    this.y += (-Math.cos(heading) * this.asternMps + current.north) * dt;
    const room = terrain.depthAt(this.x, this.y) - this.performance.keelOffsetMetres;
    this.depth = clamp(this.depth, 0, Math.max(0, room));
    this.backedMetres += this.asternMps * dt;
    if (this.backedMetres < BACK_OFF_METRES || room < CLEAR_WATER_METRES + this.depth) return;
    this.asternMps = 0;
    this.grounded = false;
    this.orders.depth = this.depth;
    this.orders.planesDeg = null;
  }

  /** Speed at which this sub's propeller starts to cavitate at its current depth. */
  cavitationOnsetKnots(water: WaterColumn): number {
    const surfacePressure = water.pressureAt(0);
    return this.noise.cavitationOnsetSurfaceKnots * Math.sqrt(water.pressureAt(this.depth) / surfacePressure);
  }

  /**
   * How fast each propeller shaft is turning, turns per second (one entry
   * per shaft). All zero when stopped.
   */
  shaftRatesHz(): number[] {
    const n = this.noise;
    // A vessel can have one shaft or two; each entry is that shaft's speed compared with the first.
    const knots = this.speedKnots;
    const ratios = n.shaftRpmRatios ?? [1];
    if (knots <= 0.5) return ratios.map(() => 0);
    const rpm = n.constantShaftRpm ?? knots * n.shaftRpmPerKnot;
    return ratios.map((r) => (rpm * r) / 60);
  }

  /** The sound this vessel is putting into the water right now. */
  noiseSignature(water: WaterColumn): NoiseSignature {
    const n = this.noise;
    const knots = this.speedKnots;
    // Flow and propeller noise rise 60 dB for every tenfold speed increase
    // (sound power grows with the sixth power of speed); see SPEED_NOISE_DB_PER_DECADE.
    const flowDb = knots > 0.1 ? n.broadbandAt5KnotsDb + SPEED_NOISE_DB_PER_DECADE * Math.log10(knots / 5) : -Infinity;
    // Past the onset speed, bubbles form and collapse at the propeller and add their own noise.
    const onset = this.cavitationOnsetKnots(water);
    const cavitating = knots > onset;
    const floorDb = n.machineryFloorDb - (this.quiet ? (n.quietFloorReductionDb ?? 0) : 0);
    const broadbandDb = Math.max(floorDb, flowDb) + (cavitating ? n.cavitationExtraDb : 0);

    const running =
      this.quiet && (n.quietFloorReductionDb ?? 0) > 0
        ? n.machineryTonals.filter((t) => !t.securable)
        : n.machineryTonals;
    // The list of steady hums: first the machines that are running, then the propeller and engine below.
    const tonals: Tonal[] = running.map((t) => ({ hz: t.hz, levelDb: t.levelDb, label: t.label }));
    const shafts = this.shaftRatesHz();
    shafts.forEach((shaftHz, i) => {
      if (shaftHz <= 0) return;
      const which = shafts.length > 1 ? (i === 0 ? ", shaft 1" : ", shaft 2") : "";
      // Blade rate: how many times per second a propeller blade passes a point.
      // Two shafts share the flow noise, so each blade line is 3 dB weaker.
      tonals.push({
        hz: shaftHz * n.propellerBlades,
        levelDb: flowDb - 6 - 10 * Math.log10(shafts.length),
        label: `blade rate (${n.propellerBlades} blades${which})`,
      });
      if (n.directDriveCylinders) {
        tonals.push({
          hz: shaftHz * n.directDriveCylinders,
          levelDb: flowDb - 10,
          label: `engine firing rate (${n.directDriveCylinders} cylinders${which})`,
        });
      }
    });
    return { broadbandDb, cavitating, cavitationOnsetKnots: onset, tonals };
  }
}
