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
 *   Sea life that makes sound (sea-life.ts), rain showers (rain.ts) and
 *   currents that differ by place and depth (currents.ts) are optional parts
 *   of a map; without them the sea is dry, silent and has one steady current.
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
import { currentAt, type CurrentVelocity } from "./currents.ts";
import { rainNoiseDb, rainRateAt } from "./rain.ts";
import type { Scenario, VesselSpec } from "./scenario.ts";
import { SeaLife } from "./sea-life.ts";
import { SeaSurface } from "./surface.ts";
import { Terrain, type TerrainLineCheck } from "./terrain.ts";
import { bearingTo, clamp, horizontalDistance, knotsToMps, slantDistance, type Position } from "./units.ts";
import { Vessel, type SoundSource } from "./vessel.ts";
import { buildShip, shipSeed } from "./vessel-classes.ts";
import { Wreck } from "./wreck.ts";
import { tideHeight } from "./tide.ts";
import { WaterColumn, WaterField, type WaterLayerName } from "./water.ts";
import { PropagationCache, type Propagation } from "./propagation.ts";

/** Length of one simulation tick, in seconds. */
export const TICK_SECONDS = 0.1;
/** How often (simulated seconds) a sub's position is added to its history. */
export const HISTORY_INTERVAL_SECONDS = 10;
/** How much history to keep per sub (2 hours at the interval above). */
const HISTORY_MAX_POINTS = 720;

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

/** Something worth noting that happened, such as running aground. For the debug log and later replays. */
export interface WorldEvent {
  timeSeconds: number;
  vesselId: string;
  message: string;
}

/**
 * Sound between two points, as sensors need it: the straight-line geometry
 * (distance, bearing) plus the traced, bent sound paths (`propagation`),
 * which say how much sound is lost on the way at any pitch.
 * (The rest of the sonar equation is in src/sensors/acoustics.ts.)
 */
export interface SoundPathInfo {
  horizontalRange: number;
  slantRange: number;
  /** Compass bearing from the listener toward the source. */
  bearingDeg: number;
  /** Seafloor in the way of the straight line? (Bent paths may still get round it.) */
  terrain: TerrainLineCheck;
  listenerLayer: WaterLayerName;
  sourceLayer: WaterLayerName;
  /**
   * One end above the sonic layer and the other below the thermocline. A
   * description only: the actual effect of the layer comes from `propagation`.
   */
  acrossLayer: boolean;
  /** Seconds for sound to arrive along the strongest bent path. */
  travelTimeSeconds: number;
  /** The traced sound paths from source to listener (see propagation.ts). */
  propagation: Propagation;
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
      return new TransitController(c.from, c.to, c.speedKnots, c.via, c.startLeg);
    case "wander":
      return new WanderController(c);
    case "hold":
      return new HoldController();
  }
}

/**
 * The whole hidden ocean for one mission. There is one World per game. It holds everything that exists and
 * moves it all forward together.
 */
export class World {
  /** The recipe this world was built from. */
  readonly scenario: Scenario;
  /** The real seafloor, with the tide included. */
  readonly terrain: Terrain;
  /**
   * The seafloor as the player's chart shows it: the same as `terrain` except
   * that uncharted features are missing and depths are at chart datum (no
   * tide). Only charts and navigation use this.
   */
  readonly chartTerrain: Terrain;
  /** Sunken ships on the seafloor. */
  readonly wrecks: Wreck[];
  /** Loud sounds made so far (pings etc.). */
  readonly transients: Transient[] = [];
  /** The water's average layers (used for pressure and other steady values). */
  readonly water: WaterColumn;
  /** The water as it really is at each place and time (layers vary; see water.ts). */
  readonly waterField: WaterField;
  /** Traced sound paths, kept and re-traced only when needed (see propagation.ts). */
  readonly propagation = new PropagationCache();
  /** Waves and wind. */
  readonly surface: SeaSurface;
  /** Every vessel, the player's included. */
  readonly vessels: Vessel[] = [];
  /** Animals that make sound (sea-life.ts). */
  readonly seaLife: SeaLife[];
  /** Everything the sonar can hear: every vessel, then the sea life. */
  readonly soundSources: readonly SoundSource[];
  /** Who is giving each vessel its orders, by vessel id. */
  readonly controllers = new Map<string, Controller>();
  /** Where each vessel and animal has been: one point every 10 seconds, by id. */
  readonly history = new Map<string, Position[]>();
  /** Things that happened, oldest first. */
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
  /** Mission time at which the next history point is due, seconds. */
  private nextHistoryTime = 0;

  /**
   * Build the world from its recipe: seafloor, tide, wrecks, water, surface, then each vessel with its
   * autopilot, then the animals. The same recipe always builds the same world.
   */
  constructor(scenario: Scenario) {
    this.scenario = scenario;
    this.terrain = new Terrain(scenario);
    // Always a separate copy: the chart shows depths at chart datum (no tide).
    this.chartTerrain = new Terrain(scenario, { chartedOnly: true });
    this.terrain.tideMetres = tideHeight(scenario.tide, 0);
    this.wrecks = (scenario.wrecks ?? []).map((spec) => new Wreck(spec, this.terrain));
    this.water = new WaterColumn(scenario.water, this.terrain.maxDepth);
    this.waterField = new WaterField(scenario.water, scenario.sizeMetres, this.terrain.maxDepth);
    this.surface = new SeaSurface(scenario.seaState);

    for (const spec of scenario.vessels) {
      // A vessel is either built from a class (values picked from the class's ranges) or given exact numbers.
      const built = spec.vesselClass ? buildShip(spec.vesselClass, shipSeed(scenario.seed, spec.id)) : undefined;
      const performance = built?.performance ?? spec.performance;
      const noise = built?.noise ?? spec.noise;
      if (!performance || !noise) throw new Error(`Vessel "${spec.id}" needs a vesselClass or a performance and noise`);
      const vessel = new Vessel({
        id: spec.id,
        name: spec.name,
        side: spec.side,
        performance,
        noise,
        classId: spec.vesselClass?.id,
        start: { x: spec.x, y: spec.y, depth: spec.depth, headingDeg: spec.headingDeg, speedKnots: spec.speedKnots },
      });
      // Keep the vessel, an empty record of its track, and the autopilot that will steer it.
      vessel.quiet = spec.quiet ?? false;
      this.vessels.push(vessel);
      this.history.set(vessel.id, []);
      this.controllers.set(vessel.id, makeController(spec.controller));
    }
    this.seaLife = (scenario.seaLife ?? []).map((spec) => new SeaLife(spec, shipSeed(scenario.seed, spec.id)));
    for (const animal of this.seaLife) this.history.set(animal.id, []);
    this.soundSources = [...this.vessels, ...this.seaLife];
    this.moveSeaLife();
    this.recordHistory();
  }

  /**
   * Find a vessel by its id. Asking for one that doesn't exist is a mistake in the code, so it stops with an
   * error.
   */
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
    // The screen redraws at uneven moments, but the world only moves in exact 0.1-second ticks. Leftover time is
    // saved for next time. This is why the result doesn't depend on how fast the computer is.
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
    // For each vessel: ask its autopilot for orders, move it, then hold the player's sub inside the map.
    for (const vessel of this.vessels) {
      const wasGrounded = vessel.grounded;
      this.controllers.get(vessel.id)?.update(vessel, dt);
      vessel.step(dt, this.terrain, this.currentAt(vessel));
      if (vessel.side === "player") this.keepInsideMap(vessel);
      if (vessel.grounded && !wasGrounded) {
        this.logEvent(vessel.id, `${vessel.name} ran aground at ${vessel.depth.toFixed(0)} m`);
      } else if (!vessel.grounded && wasGrounded) {
        this.logEvent(vessel.id, `${vessel.name} came off the bottom`);
      }
    }
    this.timeSeconds += dt;
    this.moveSeaLife();
    if (this.timeSeconds >= this.nextHistoryTime) this.recordHistory();
    // Tell the sensors a tick has passed, so they can listen at the right simulated moments.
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

  /** Move every animal to where it should be now, and tell it the time of day. */
  private moveSeaLife(): void {
    if (this.seaLife.length === 0) return;
    const hour = this.waterField.hourOfDay(this.timeSeconds);
    for (const animal of this.seaLife) animal.update(this.timeSeconds, hour);
  }

  /** The current at a map point and depth (see currents.ts). */
  currentAt(p: Position): CurrentVelocity {
    return currentAt(this.scenario.water, this.water.currentVelocity, knotsToMps(this.surface.windKnots), p);
  }

  /** How hard it is raining on the surface above a map point right now, mm per hour. */
  rainAt(x: number, y: number): number {
    return rainRateAt(this.scenario.rain, x, y, this.timeSeconds);
  }

  /** Sea noise where a listener is: wind and waves, plus any rain overhead, dB re 1 µPa²/Hz. */
  seaNoiseDb(frequencyHz: number, at: Position): number {
    const wind = this.surface.ambientNoiseDb(frequencyHz, at.depth);
    const rain = this.rainAt(at.x, at.y);
    // Decibels can't simply be added. Turn both into power, add those, and turn the sum back.
    return rain > 0 ? 10 * Math.log10(10 ** (wind / 10) + 10 ** (rainNoiseDb(frequencyHz, rain) / 10)) : wind;
  }

  /** The water column at a map point right now. */
  waterAt(x: number, y: number): WaterColumn {
    return this.waterField.columnAt(x, y, this.timeSeconds);
  }

  /**
   * Describe the sound reaching a listener from a source: straight-line
   * geometry plus the traced, bent paths (cached; see propagation.ts).
   */
  soundPath(listener: Position, from: Position): SoundPathInfo {
    // A school of fish is heard from its nearer part when you are in or beside it.
    const source = from instanceof SeaLife ? from.heardAt(listener) : from;
    const slantRange = slantDistance(listener, source);
    const local = this.waterAt(listener.x, listener.y);
    const propagation = this.propagation.get(
      this.terrain,
      this.waterField,
      this.surface.waveHeightM,
      this.timeSeconds,
      source,
      listener,
    );
    // Straight-line facts first, then the water layers at each end, then what the bent paths deliver.
    return {
      horizontalRange: horizontalDistance(listener, source),
      slantRange,
      bearingDeg: bearingTo(listener, source),
      terrain: this.terrain.checkLine(listener, source),
      listenerLayer: local.layerAt(listener.depth),
      sourceLayer: local.layerAt(source.depth),
      acrossLayer: local.isAcrossLayer(listener.depth, source.depth),
      travelTimeSeconds: propagation.travelTimeSeconds(),
      propagation,
    };
  }

  /** Record a loud sound (see Transient). */
  addTransient(t: Omit<Transient, "timeSeconds">): void {
    this.transients.push({ ...t, timeSeconds: this.timeSeconds });
  }

  /** Find a wreck by its id. */
  getWreck(id: string): Wreck {
    const wreck = this.wrecks.find((w) => w.spec.id === id);
    if (!wreck) throw new Error(`No wreck with id "${id}"`);
    return wreck;
  }

  /** A plain copy of the time and every vessel's position. */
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

  /** Write down something that happened, with the time. */
  private logEvent(vesselId: string, message: string): void {
    this.events.push({ timeSeconds: this.timeSeconds, vesselId, message });
  }

  /**
   * Mission time (seconds) of the oldest point in every vessel's and animal's history.
   * Point i was recorded at historyStartSeconds + i × HISTORY_INTERVAL_SECONDS.
   * It is 0 until a mission runs past the 2-hour limit and old points drop off.
   */
  get historyStartSeconds(): number {
    const first = this.history.values().next().value;
    const count = first?.length ?? 0;
    return Math.max(0, this.nextHistoryTime - count * HISTORY_INTERVAL_SECONDS);
  }

  /** Add everybody's present position to their history, and drop points more than 2 hours old. */
  private recordHistory(): void {
    for (const source of this.soundSources) {
      const track = this.history.get(source.id)!;
      track.push({ x: source.x, y: source.y, depth: source.depth });
      if (track.length > HISTORY_MAX_POINTS) track.shift();
    }
    this.nextHistoryTime += HISTORY_INTERVAL_SECONDS;
  }
}
