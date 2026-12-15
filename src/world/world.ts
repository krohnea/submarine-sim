/**
 * world.ts — the whole hidden ocean, ticking forward in time.
 *
 * Plain-language summary:
 *   The World owns everything that exists: the seafloor (Terrain), the water
 *   (WaterColumn), the surface (SeaSurface) and every vessel (Vessel), both
 *   submarines and civilian ships. It moves time forward in small fixed ticks
 *   of 0.1 seconds, so the result is the same no matter how fast or slow the
 *   computer is.
 *
 *   It is the single source of truth. Nothing here draws anything. Screens
 *   never read the world directly: the debug map does (it is a developer
 *   tool), while the player's instruments ask "sensor" code (src/sensors),
 *   which asks the world. Keeping the world separate from screens is what
 *   lets it move to a shared server later for multiplayer.
 *
 *   The tide (tide.ts) raises and lowers the sea surface over 12.42 hours;
 *   the world keeps the seafloor's depth below the surface up to date.
 *
 *   The map is a square "operating area". The player's sub can't leave it:
 *   at the edge it is held on the line (it can still turn and drive along
 *   or away from it). Real submarines are given an assigned patrol area
 *   ("water space management") to keep boats from running into each other.
 *   Other vessels may sail beyond the edge (a merchant ship's route runs
 *   in and out of the area); the world just keeps simulating them.
 *
 *   The world also keeps a light history of where each sub has been, for the
 *   debug map's trails and, later, the after-action replay.
 */

import {
  CircleController,
  HoldController,
  TransitController,
  WanderController,
  type Controller,
} from "./controllers.ts";
import type { Scenario, VesselSpec } from "./scenario.ts";
import { SeaSurface } from "./surface.ts";
import { Terrain, type TerrainLineCheck } from "./terrain.ts";
import { bearingTo, clamp, horizontalDistance, slantDistance, type Position } from "./units.ts";
import { Vessel } from "./vessel.ts";
import { Wreck } from "./wreck.ts";
import { tideHeight } from "./tide.ts";
import { WaterColumn, type WaterLayerName } from "./water.ts";

/** Length of one simulation tick, in seconds. */
export const TICK_SECONDS = 0.1;
/** How often (simulated seconds) a sub's position is added to its history. */
const HISTORY_INTERVAL_SECONDS = 10;
/** How much history to keep per sub (2 hours at the interval above). */
const HISTORY_MAX_POINTS = 720;

/** Something noteworthy that happened, for the debug log and later replays. */
/**
 * A loud, sudden sound put into the water (a sonar ping, later torpedo
 * launches and the like). Recorded so that, later, other subs can hear it.
 */
export interface Transient {
  timeSeconds: number;
  sourceId: string;
  kind: "ping" | "fathometer";
  /** Source level, dB re 1 micropascal at 1 m. */
  levelDb: number;
  frequencyHz: number;
}

export interface WorldEvent {
  timeSeconds: number;
  vesselId: string;
  message: string;
}

/**
 * Geometry of the straight path between two points, as sensors will need it.
 * (How loud a sound is at the far end is worked out in src/sensors/acoustics.ts.)
 */
export interface SoundPathInfo {
  horizontalRange: number;
  slantRange: number;
  /** Compass bearing from the listener toward the source. */
  bearingDeg: number;
  /** Seafloor in the way of the straight line? */
  terrain: TerrainLineCheck;
  listenerLayer: WaterLayerName;
  sourceLayer: WaterLayerName;
  /** One end above the sonic layer and the other below the thermocline. */
  acrossLayer: boolean;
  /** Seconds for sound to cross the path, using the average sound speed. */
  travelTimeSeconds: number;
}

/** Plain-data copy of the world's moving parts, safe to send over a network or save. */
export interface WorldSnapshot {
  timeSeconds: number;
  vessels: {
    id: string;
    x: number;
    y: number;
    depth: number;
    headingDeg: number;
    speedKnots: number;
    grounded: boolean;
  }[];
}

/** Build the controller a scenario asks for. */
function makeController(c: VesselSpec["controller"]): Controller {
  switch (c.kind) {
    case "circle":
      return new CircleController(c.centerX, c.centerY, c.radius, c.clockwise);
    case "transit":
      return new TransitController(c.from, c.to, c.speedKnots);
    case "wander":
      return new WanderController(c);
    case "hold":
      return new HoldController();
  }
}

export class World {
  readonly scenario: Scenario;
  readonly terrain: Terrain;
  /**
   * The seafloor as the player's chart shows it: the same as `terrain` except
   * that uncharted features are missing and depths are at chart datum (no
   * tide). Only charts and navigation use this.
   */
  readonly chartTerrain: Terrain;
  readonly wrecks: Wreck[];
  /** Loud sounds made so far (pings etc.). */
  readonly transients: Transient[] = [];
  readonly water: WaterColumn;
  readonly surface: SeaSurface;
  readonly vessels: Vessel[] = [];
  readonly controllers = new Map<string, Controller>();
  readonly history = new Map<string, Position[]>();
  readonly events: WorldEvent[] = [];
  /**
   * Functions called after every tick. Sensors use this to sample the world
   * at exact simulated times, however fast the game clock is running.
   */
  readonly tickListeners: ((world: World, dt: number) => void)[] = [];

  /** Simulated time since the scenario started, in seconds. */
  timeSeconds = 0;
  /** Leftover time smaller than one tick, carried to the next advance() call. */
  private pendingSeconds = 0;
  private nextHistoryTime = 0;

  constructor(scenario: Scenario) {
    this.scenario = scenario;
    this.terrain = new Terrain(scenario);
    // Always a separate copy: the chart shows depths at chart datum (no tide).
    this.chartTerrain = new Terrain(scenario, { chartedOnly: true });
    this.terrain.tideMetres = tideHeight(scenario.tide, 0);
    this.wrecks = (scenario.wrecks ?? []).map((spec) => new Wreck(spec, this.terrain));
    this.water = new WaterColumn(scenario.water, this.terrain.maxDepth);
    this.surface = new SeaSurface(scenario.seaState);

    for (const spec of scenario.vessels) {
      const vessel = new Vessel({
        id: spec.id,
        name: spec.name,
        side: spec.side,
        performance: spec.performance,
        noise: spec.noise,
        start: { x: spec.x, y: spec.y, depth: spec.depth, headingDeg: spec.headingDeg, speedKnots: spec.speedKnots },
      });
      this.vessels.push(vessel);
      this.history.set(vessel.id, []);
      this.controllers.set(vessel.id, makeController(spec.controller));
    }
    this.recordHistory();
  }

  getVessel(id: string): Vessel {
    const vessel = this.vessels.find((v) => v.id === id);
    if (!vessel) throw new Error(`No vessel with id "${id}"`);
    return vessel;
  }

  /**
   * Move simulated time forward by `seconds`, in fixed ticks.
   * Returns the number of ticks run (useful for measuring performance).
   */
  advance(seconds: number): number {
    this.pendingSeconds += seconds;
    let ticks = 0;
    while (this.pendingSeconds >= TICK_SECONDS) {
      this.tick();
      this.pendingSeconds -= TICK_SECONDS;
      ticks++;
    }
    return ticks;
  }

  /** One fixed step of the whole world. */
  private tick(): void {
    const dt = TICK_SECONDS;
    this.terrain.tideMetres = tideHeight(this.scenario.tide, this.timeSeconds);
    for (const vessel of this.vessels) {
      const wasGrounded = vessel.grounded;
      this.controllers.get(vessel.id)?.update(vessel, dt);
      vessel.step(dt, this.terrain, this.water);
      if (vessel.side === "player") this.keepInsideMap(vessel);
      if (vessel.grounded && !wasGrounded) {
        this.logEvent(vessel.id, `${vessel.name} ran aground at ${vessel.depth.toFixed(0)} m`);
      } else if (!vessel.grounded && wasGrounded) {
        this.logEvent(vessel.id, `${vessel.name} came off the bottom`);
      }
    }
    this.timeSeconds += dt;
    if (this.timeSeconds >= this.nextHistoryTime) this.recordHistory();
    for (const listener of this.tickListeners) listener(this, dt);
  }

  /**
   * Hold a vessel on the map edge if it tried to cross it. Only the part of
   * its movement that points outward is stopped, so it can slide along the
   * edge or turn away.
   */
  private keepInsideMap(vessel: Vessel): void {
    const size = this.terrain.sizeMetres;
    const x = clamp(vessel.x, 0, size);
    const y = clamp(vessel.y, 0, size);
    const hit = x !== vessel.x || y !== vessel.y;
    vessel.x = x;
    vessel.y = y;
    if (hit && !vessel.atMapEdge) this.logEvent(vessel.id, `${vessel.name} reached the edge of the operating area`);
    vessel.atMapEdge = hit;
  }

  /** Describe the straight sound path from a source point to a listener point. */
  soundPath(listener: Position, source: Position): SoundPathInfo {
    const slantRange = slantDistance(listener, source);
    const averageSpeed = (this.water.soundSpeedAt(listener.depth) + this.water.soundSpeedAt(source.depth)) / 2;
    return {
      horizontalRange: horizontalDistance(listener, source),
      slantRange,
      bearingDeg: bearingTo(listener, source),
      terrain: this.terrain.checkLine(listener, source),
      listenerLayer: this.water.layerAt(listener.depth),
      sourceLayer: this.water.layerAt(source.depth),
      acrossLayer: this.water.isAcrossLayer(listener.depth, source.depth),
      travelTimeSeconds: slantRange / averageSpeed,
    };
  }

  /** Record a loud sound (see Transient). */
  addTransient(t: Omit<Transient, "timeSeconds">): void {
    this.transients.push({ ...t, timeSeconds: this.timeSeconds });
  }

  getWreck(id: string): Wreck {
    const wreck = this.wrecks.find((w) => w.spec.id === id);
    if (!wreck) throw new Error(`No wreck with id "${id}"`);
    return wreck;
  }

  snapshot(): WorldSnapshot {
    return {
      timeSeconds: this.timeSeconds,
      vessels: this.vessels.map((v) => ({
        id: v.id,
        x: v.x,
        y: v.y,
        depth: v.depth,
        headingDeg: v.headingDeg,
        speedKnots: v.speedKnots,
        grounded: v.grounded,
      })),
    };
  }

  private logEvent(vesselId: string, message: string): void {
    this.events.push({ timeSeconds: this.timeSeconds, vesselId, message });
  }

  private recordHistory(): void {
    for (const vessel of this.vessels) {
      const track = this.history.get(vessel.id)!;
      track.push({ x: vessel.x, y: vessel.y, depth: vessel.depth });
      if (track.length > HISTORY_MAX_POINTS) track.shift();
    }
    this.nextHistoryTime += HISTORY_INTERVAL_SECONDS;
  }
}
