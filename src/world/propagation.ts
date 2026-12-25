/**
 * propagation.ts — how much sound is lost between any two points in the
 * hidden world, using the bent sound paths from rays.ts.
 *
 * Plain-language summary:
 *   Sensors ask "how loud is that ship by the time its sound reaches me?".
 *   This file answers by cutting a vertical slice of the world between the
 *   two points (seafloor depth and material along the line, and the water's
 *   sound speed at several points along it, at the current time), tracing a
 *   fan of bent sound paths through it, and adding up the energy the paths
 *   deliver to the listener. The answer is the "transmission loss" in dB.
 *
 *   It also says which kind of path carried most of the sound, the words
 *   sonar crews use: direct, surface duct, surface bounce, bottom bounce,
 *   convergence zone, or diffracted (bent over the top of a ridge, or round the end of an
 *   island).
 *
 *   Diffraction: when the seafloor blocks the straight line, a little sound
 *   still bends over the crest. That is worked out with the standard
 *   single knife-edge diffraction formula (ITU-R P.526, the Fresnel-Kirchhoff
 *   result, which applies to any wave), and added to whatever the bent paths
 *   deliver.
 *
 *   Islands: land stops sound altogether, and the shallows round it wear it
 *   out. So when an island is in the way, more fans are sent round its easier
 *   end, close in and further out, and what arrives that way is made fainter
 *   by the same formula for the bend back in behind the island. The
 *   strongest way counts.
 *
 *   Speed: tracing a fan takes a few milliseconds, so results are kept and
 *   only re-traced when either end has moved noticeably or some time has
 *   passed (see PROPAGATION). Between re-traces the last answer is reused.
 */

import { islandDepth, islandReach } from "./islands.ts";
import { BOTTOM_TYPES, type Terrain } from "./terrain.ts";
import { beamEnergy, copyCrossing, surfaceLossAt, traceFan, type RayCrossing, type SliceEnvironment } from "./rays.ts";
import type { IslandSpec } from "./scenario.ts";
import type { WaterField } from "./water.ts";
import { horizontalDistance, slantDistance, type Position } from "./units.ts";

/** Settings for tracing. Finer steps and more paths would be a little more exact and much slower. */
export const PROPAGATION = {
  /** Paths in each fan, and the steepest starting angle either side of level (degrees). */
  rayCount: 241,
  maxAngleDeg: 80,
  /** Step length along each path (m). */
  stepMetres: 25,
  /** Seafloor sampled this often along a slice (m). */
  bottomStepMetres: 50,
  /** Water profile sampled this often along a slice (m). */
  profileStepMetres: 2_000,
  /** Closer than this (m), sound is treated as a straight line (paths can't resolve it). */
  straightLineRangeMetres: 150,
  /** Re-trace when an end moves this far across (m, at least) or this far up/down (m)... */
  retraceMinMoveMetres: 75,
  retraceMoveFraction: 0.02,
  retraceDepthMetres: 5,
  /** ...or after this many simulated seconds anyway (the water changes slowly). */
  retraceSeconds: 30,
  /** An island counts as in the way of sound where its slope is shallower than this (m). */
  islandClearDepth: 300,
  /**
   * Ways round an island are tried where its slope reaches each of these depths (m). Close in, the bend is gentle but
   * bouncing along the slope costs sound; further out it is the other way round. The best one counts.
   */
  detourDepths: [300, 550, 900],
  /** Paths in the fan for each way round: fewer, because what comes out is faint anyway. */
  detourRayCount: 121,
  /** Nothing quieter than this is worth reporting: "no sound arrives" (dB). */
  maxLossDb: 250,
  /** Convergence zones need at least this range (m) to count as one. */
  convergenceZoneMinRange: 25_000,
} as const;

/** The names sonar crews give the main kinds of sound path. */
export type PathKind =
  | "direct"
  | "surface duct"
  | "surface bounce"
  | "bottom bounce"
  | "convergence zone"
  | "diffracted"
  | "none";

/** Sea absorption, Thorp's formula (dB per km), f in kHz. Same formula as acoustics.ts. */
function thorp(frequencyKhz: number): number {
  const f2 = frequencyKhz * frequencyKhz;
  return (0.11 * f2) / (1 + f2) + (44 * f2) / (4100 + f2) + 2.75e-4 * f2 + 0.003;
}

/**
 * The result of tracing sound between a source and a listener. Ask it for
 * the loss at any pitch: absorption and surface scattering depend on pitch,
 * the bent geometry does not.
 */
export class Propagation {
  /** Horizontal and straight-line distances (m). */
  readonly range: number;
  /** Straight-line distance between the two ends, up-and-down included, metres. */
  readonly slantRange: number;
  /** How deep the listener is, metres. */
  readonly listenerDepth: number;
  /** Each traced path where it reached the listener's range. */
  readonly crossings: RayCrossing[];
  /** Spacing of the fan's starting angles (radians) and the sound speed at the source. */
  readonly launchSpacing: number;
  /** Speed of sound at the source, m/s. */
  readonly sourceSpeed: number;
  /** Diffraction "edge factor" (see knifeEdgeLossDb); 0 if the straight line is clear. */
  readonly edgeFactor: number;
  /** Ways round an island that is in the way; empty when none is. The strongest at each pitch counts. */
  readonly detours: readonly Detour[];
  /** Sonic layer depth at the source (m), used to name surface duct paths. */
  readonly layerDepth: number;
  /** Simulated time and end positions this was traced for. */
  readonly tracedAt: number;
  /** Where the source was when this was traced. */
  readonly sourceAt: Position;
  /** Where the listener was when this was traced. */
  readonly listenerAt: Position;
  /** Losses already worked out, by whole hertz, so each pitch is only added up once. */
  private readonly cache = new Map<number, number>();

  /** Store the results of a trace. tracePropagation below does the work and calls this. */
  constructor(init: {
    range: number;
    slantRange: number;
    listenerDepth: number;
    crossings: RayCrossing[];
    launchSpacing: number;
    sourceSpeed: number;
    edgeFactor: number;
    detours: readonly Detour[];
    layerDepth: number;
    tracedAt: number;
    sourceAt: Position;
    listenerAt: Position;
  }) {
    this.range = init.range;
    this.slantRange = init.slantRange;
    this.listenerDepth = init.listenerDepth;
    this.crossings = init.crossings;
    this.launchSpacing = init.launchSpacing;
    this.sourceSpeed = init.sourceSpeed;
    this.edgeFactor = init.edgeFactor;
    this.detours = init.detours;
    this.layerDepth = init.layerDepth;
    this.tracedAt = init.tracedAt;
    this.sourceAt = init.sourceAt;
    this.listenerAt = init.listenerAt;
  }

  /** Energy (relative to 1 m from the source) that one path delivers at a pitch. */
  private pathEnergy(c: RayCrossing, frequencyHz: number, absorption: number): number {
    return beamEnergy(c, this.listenerDepth, this.range, this.launchSpacing, this.sourceSpeed, frequencyHz, absorption);
  }

  /** Energy that bends over a blocking ridge, at a pitch. */
  private diffractedEnergy(frequencyHz: number, absorption: number): number {
    if (this.edgeFactor <= 0) return 0;
    const wavelength = this.sourceSpeed / frequencyHz;
    const lossDb = knifeEdgeLossDb(this.edgeFactor / Math.sqrt(wavelength)) + (absorption * this.slantRange) / 1000;
    return 10 ** (-lossDb / 10) / (this.slantRange * this.slantRange);
  }

  /** The way round an island that delivers most at a pitch: its energy, less the loss of bending in behind. */
  private bestDetour(frequencyHz: number, absorption: number): { energy: number; travelTime: number } {
    let best = { energy: 0, travelTime: 0 };
    const spacing = (this.launchSpacing * (PROPAGATION.rayCount - 1)) / (PROPAGATION.detourRayCount - 1);
    for (const { range, edgeFactor, crossings } of this.detours) {
      const bend = 10 ** (-knifeEdgeLossDb(edgeFactor / Math.sqrt(this.sourceSpeed / frequencyHz)) / 10);
      let energy = 0;
      for (const c of crossings)
        energy += bend * beamEnergy(c, this.listenerDepth, range, spacing, this.sourceSpeed, frequencyHz, absorption);
      if (energy > best.energy) best = { energy, travelTime: crossings[0].travelTime };
    }
    return best;
  }

  /** Transmission loss (dB) at a pitch: spreading, bending, bounces and absorption together. */
  lossDb(frequencyHz: number): number {
    const key = Math.round(frequencyHz);
    const known = this.cache.get(key);
    if (known !== undefined) return known;
    // Add up the energy (not the decibels) every path delivers, then turn the total back into a loss.
    const absorption = thorp(frequencyHz / 1000);
    let energy: number;
    if (this.crossings.length === 0 && this.edgeFactor === 0 && this.range < PROPAGATION.straightLineRangeMetres) {
      // Very close: a straight line, spherical spreading plus absorption.
      const s = Math.max(1, this.slantRange);
      energy = 10 ** (-(absorption * s) / 10_000) / (s * s);
    } else {
      energy = this.diffractedEnergy(frequencyHz, absorption);
      for (const c of this.crossings) energy += this.pathEnergy(c, frequencyHz, absorption);
      energy += this.bestDetour(frequencyHz, absorption).energy;
    }
    const loss = energy > 0 ? Math.min(PROPAGATION.maxLossDb, -10 * Math.log10(energy)) : PROPAGATION.maxLossDb;
    this.cache.set(key, loss);
    return loss;
  }

  /** Which kind of path carries the most sound (at 1 kHz). */
  dominantPath(): PathKind {
    const absorption = thorp(1);
    let best: RayCrossing | null = null;
    let bestEnergy = 0;
    for (const c of this.crossings) {
      const e = this.pathEnergy(c, 1_000, absorption);
      if (e > bestEnergy) {
        bestEnergy = e;
        best = c;
      }
    }
    const diffracted = Math.max(this.diffractedEnergy(1_000, absorption), this.bestDetour(1_000, absorption).energy);
    // Whichever route delivers the most energy gives the path its name.
    if (diffracted > bestEnergy) return "diffracted";
    if (!best) return this.range < PROPAGATION.straightLineRangeMetres ? "direct" : "none";
    return classifyPath(best, this.range, this.layerDepth);
  }

  /** Travel time (s) of the strongest path (straight-line estimate if none). */
  travelTimeSeconds(): number {
    let best = this.slantRange / this.sourceSpeed;
    let bestEnergy = 0;
    const absorption = thorp(1);
    for (const c of this.crossings) {
      const e = this.pathEnergy(c, 1_000, absorption);
      if (e > bestEnergy) {
        bestEnergy = e;
        best = c.travelTime;
      }
    }
    const detour = this.bestDetour(1_000, absorption);
    return detour.energy > bestEnergy ? detour.travelTime : best;
  }
}

/** Sound that reaches the listener by passing an island's end: its paths there, and how hard the last bend is. */
export interface Detour {
  /** Length of the way round, metres. */
  range: number;
  crossings: RayCrossing[];
  /** The island's "edge factor" (see knifeEdgeLossDb). */
  edgeFactor: number;
}

/** Name a single traced path the way a sonar crew would. */
export function classifyPath(c: RayCrossing, range: number, layerDepth: number): PathKind {
  if (c.bottomBounces > 0) return "bottom bounce";
  if (range >= PROPAGATION.convergenceZoneMinRange && c.maxDepth > 1_000) return "convergence zone";
  if (c.surfaceBounces > 0) return c.maxDepth <= layerDepth + 10 ? "surface duct" : "surface bounce";
  return "direct";
}

/**
 * Loss (dB) over a single knife edge for the Fresnel-Kirchhoff parameter v
 * (ITU-R P.526 approximation; 6 dB when the edge just touches the line).
 */
export function knifeEdgeLossDb(v: number): number {
  if (v <= -0.78) return 0;
  return 6.9 + 20 * Math.log10(Math.sqrt((v - 0.1) ** 2 + 1) + v - 0.1);
}

/**
 * Cut the slice of the world from `source` toward `listener`: seafloor
 * depths and materials along the line, and the water at several points. With
 * a `corner` the line goes there first, and turns toward the listener.
 */
export function buildSlice(
  terrain: Terrain,
  water: WaterField,
  waveHeightM: number,
  timeSeconds: number,
  source: Position,
  listener: Position,
  length = horizontalDistance(source, listener),
  corner?: { x: number; y: number },
): SliceEnvironment {
  const range = horizontalDistance(source, listener);
  // (ux, uy) is a step of one metre from the source toward the listener.
  const ux = range > 0 ? (listener.x - source.x) / range : 1;
  const uy = range > 0 ? (listener.y - source.y) / range : 0;
  const firstLeg = corner ? Math.hypot(corner.x - source.x, corner.y - source.y) : Infinity;
  const secondLeg = corner ? Math.max(1, Math.hypot(listener.x - corner.x, listener.y - corner.y)) : 0;
  /** The map point `r` metres along the line. */
  const along = (r: number): { x: number; y: number } => {
    if (!corner) return { x: source.x + ux * r, y: source.y + uy * r };
    const [from, to, t] =
      r < firstLeg ? [source, corner, r / firstLeg] : [corner, listener, (r - firstLeg) / secondLeg];
    return { x: from.x + (to.x - from.x) * t, y: from.y + (to.y - from.y) * t };
  };
  // Read the seafloor's depth and material at even steps along the line.
  const step = PROPAGATION.bottomStepMetres;
  const n = Math.ceil(length / step) + 2;
  const bottomDepths = new Float32Array(n);
  const bottomTypes = new Uint8Array(n);
  for (let i = 0; i < n; i++) {
    const { x, y } = along(i * step);
    bottomDepths[i] = terrain.depthAt(x, y);
    bottomTypes[i] = terrain.bottomTypeAt(x, y);
  }
  // Read the water too, less often, because it changes slowly from place to place.
  const profileCount = Math.max(2, Math.ceil(length / PROPAGATION.profileStepMetres) + 1);
  const profiles = [];
  for (let i = 0; i < profileCount; i++) {
    const r = (length * i) / (profileCount - 1);
    const { x, y } = along(r);
    profiles.push({ range: r, speeds: water.columnAt(x, y, timeSeconds).speedTable });
  }
  return { length: length + step, bottomStep: step, bottomDepths, bottomTypes, profiles, waveHeightM };
}

/** A way for sound to pass beside an island instead of through it. */
interface WayRound {
  /** Where the sound turns the corner: just clear of the island, beside the place that sticks out furthest. */
  corner: { x: number; y: number };
  /** Diffraction "edge factor" of the island laid on its side (see knifeEdgeLossDb). */
  edgeFactor: number;
}

/**
 * How far sideways a place on an island lies from open water, metres, going to
 * one side at right angles to the line of sound. Open water is where the
 * island's own seafloor is deep, or has met the seafloor around it.
 */
function sidestep(
  terrain: Terrain,
  island: IslandSpec,
  clearDepth: number,
  x: number,
  y: number,
  right: { x: number; y: number },
): number {
  let side = 0;
  while (isIslandWater(terrain, island, clearDepth, x + right.x * side, y + right.y * side)) side += 50;
  return side;
}

/** Is this place on the island, or over the part of its slopes that is shallower than `clearDepth`? */
function isIslandWater(terrain: Terrain, island: IslandSpec, clearDepth: number, x: number, y: number): boolean {
  const depth = islandDepth(island, x, y);
  return depth < clearDepth && depth <= terrain.depthAt(x, y) - terrain.tideMetres + 1;
}

/**
 * Does the way from source to corner to listener keep off the island's
 * shallows? Only the part near the corner is asked about (the middle 60% of
 * each half): the ends themselves may lie close to the island.
 */
function wayIsClear(
  terrain: Terrain,
  island: IslandSpec,
  clearDepth: number,
  source: Position,
  corner: { x: number; y: number },
  listener: Position,
): boolean {
  for (const end of [source, listener])
    for (let t = 0; t <= 0.6; t += 0.05)
      if (
        isIslandWater(terrain, island, clearDepth, corner.x + (end.x - corner.x) * t, corner.y + (end.y - corner.y) * t)
      )
        return false;
  return true;
}

/**
 * If an island is in the way, find how sound gets round it. Nothing passes
 * through land, but some sound bends round an island's two ends into the
 * quiet water behind, as measured round a real island (Lin et al. 2022). It
 * is the same knife-edge rule as for a ridge, laid on its side: what counts
 * is how far the island, down to `clearDepth`, sticks out past the straight
 * line. Of the two ends, the one that is easier to pass is used. Null when no
 * island is in the way.
 */
function wayRoundIslands(
  terrain: Terrain,
  clearDepth: number,
  source: Position,
  listener: Position,
  range: number,
): WayRound | null {
  const [ux, uy] = [(listener.x - source.x) / range, (listener.y - source.y) / range];
  let hardest: WayRound | null = null;
  for (const island of terrain.islands) {
    const reach = islandReach(island, clearDepth);
    // Where along the line the island's middle lies, and how far to the side. Most islands are nowhere near.
    const abreast = (island.x - source.x) * ux + (island.y - source.y) * uy;
    const aside = Math.abs((island.x - source.x) * uy - (island.y - source.y) * ux);
    if (aside > reach || abreast < -reach || abreast > range + reach) continue;
    // The worst place on each side: to the right of the line, then to the left.
    const worst = [1, -1].map((sign) => {
      const right = { x: uy * sign, y: -ux * sign };
      let way: WayRound | null = null;
      for (let d1 = 100; d1 < range - 50; d1 += 100) {
        const [x, y] = [source.x + ux * d1, source.y + uy * d1];
        const side = sidestep(terrain, island, clearDepth, x, y, right);
        if (side === 0) continue;
        const edgeFactor = side * Math.sqrt((2 * range) / (d1 * (range - d1)));
        if (!way || edgeFactor > way.edgeFactor)
          way = { edgeFactor, corner: { x: x + right.x * side, y: y + right.y * side } };
      }
      // Move the corner outward until the whole way there and on to the listener keeps off the shallows.
      const step = { x: right.x * 200, y: right.y * 200 };
      for (let i = 0; way && i < 100 && !wayIsClear(terrain, island, clearDepth, source, way.corner, listener); i++)
        way.corner = { x: way.corner.x + step.x, y: way.corner.y + step.y };
      return way;
    });
    if (!worst[0] || !worst[1]) continue;
    const easier = worst[0].edgeFactor < worst[1].edgeFactor ? worst[0] : worst[1];
    if (!hardest || easier.edgeFactor > hardest.edgeFactor) hardest = easier;
  }
  return hardest;
}

/** The strongest knife edge on the straight line through the slice (0 = line is clear). */
function edgeFactorOf(env: SliceEnvironment, sourceDepth: number, listenerDepth: number, range: number): number {
  let best = 0;
  for (let i = 1; i * env.bottomStep < range; i++) {
    const d1 = i * env.bottomStep;
    const d2 = range - d1;
    const lineDepth = sourceDepth + ((listenerDepth - sourceDepth) * d1) / range;
    // How far the ridge sticks up through the straight line decides how much sound is cut off.
    const height = lineDepth - env.bottomDepths[i]; // > 0 where the seafloor rises above the line
    if (height <= 0) continue;
    best = Math.max(best, height * Math.sqrt((2 * (d1 + d2)) / (d1 * d2)));
  }
  return best;
}

/** Trace sound from `source` to `listener` right now (no caching). */
export function tracePropagation(
  terrain: Terrain,
  water: WaterField,
  waveHeightM: number,
  timeSeconds: number,
  source: Position,
  listener: Position,
): Propagation {
  const range = horizontalDistance(source, listener);
  const slantRange = slantDistance(source, listener);
  const column = water.columnAt(source.x, source.y, timeSeconds);
  const base = {
    range,
    slantRange,
    listenerDepth: listener.depth,
    sourceSpeed: column.soundSpeedAt(source.depth),
    layerDepth: column.sonicLayerDepth,
    tracedAt: timeSeconds,
    sourceAt: { x: source.x, y: source.y, depth: source.depth },
    listenerAt: { x: listener.x, y: listener.y, depth: listener.depth },
  };
  // Very close, paths can't tell the difference from a straight line, so the tracing is skipped.
  if (range < PROPAGATION.straightLineRangeMetres) {
    return new Propagation({ ...base, crossings: [], launchSpacing: 0, edgeFactor: 0, detours: [] });
  }
  // Otherwise send a fan of paths through the slice and note where each one passes the listener's range.
  /** Send a fan along one slice and keep each path where it passes the listener. */
  const fan = (env: SliceEnvironment, length: number, rayCount: number): RayCrossing[] => {
    const found: RayCrossing[] = [];
    traceFan(env, source.depth, {
      maxAngleDeg: PROPAGATION.maxAngleDeg,
      rayCount,
      stepMetres: PROPAGATION.stepMetres,
      recordRanges: [length],
      onCrossing: (_i, c) => found.push(copyCrossing(c)),
    });
    return found;
  };
  const env = buildSlice(terrain, water, waveHeightM, timeSeconds, source, listener);
  const crossings = fan(env, range, PROPAGATION.rayCount);
  const maxAngle = (PROPAGATION.maxAngleDeg * Math.PI) / 180;
  // With an island in the way, send more fans round its easier end: close in, and further out.
  const detours: Detour[] = [];
  if (wayRoundIslands(terrain, PROPAGATION.islandClearDepth, source, listener, range)) {
    for (const clearDepth of PROPAGATION.detourDepths) {
      const { corner, edgeFactor } = wayRoundIslands(terrain, clearDepth, source, listener, range)!;
      const length =
        Math.hypot(corner.x - source.x, corner.y - source.y) + Math.hypot(listener.x - corner.x, listener.y - corner.y);
      // Beyond the foot of the island's slope the way no longer changes, so there is nothing new to try.
      if (detours.at(-1)?.edgeFactor === edgeFactor) break;
      const round = buildSlice(terrain, water, waveHeightM, timeSeconds, source, listener, length, corner);
      detours.push({ range: length, crossings: fan(round, length, PROPAGATION.detourRayCount), edgeFactor });
    }
  }
  return new Propagation({
    ...base,
    crossings,
    launchSpacing: (2 * maxAngle) / (PROPAGATION.rayCount - 1),
    // Over an island the knife-edge rule for ridges doesn't hold: it is far too broad, and may be dry land.
    edgeFactor: detours.length > 0 ? 0 : edgeFactorOf(env, source.depth, listener.depth, range),
    detours,
  });
}

/** Keeps traced results between two moving things and re-traces only when needed. */
export class PropagationCache {
  /** Results kept so far, by the pair of names "source>listener". */
  private readonly entries = new Map<string, Propagation>();
  /** Number of fans traced so far (for performance checks). */
  traces = 0;

  /** A stable name for a point: vessels by id, anything else by rounded position. */
  private static keyOf(p: Position): string {
    const id = (p as { id?: unknown }).id;
    if (typeof id === "string") return id;
    return `${Math.round(p.x / 25)},${Math.round(p.y / 25)},${Math.round(p.depth / 5)}`;
  }

  /** The sound path between two points: the kept result if it is still good, otherwise a fresh trace. */
  get(
    terrain: Terrain,
    water: WaterField,
    waveHeightM: number,
    timeSeconds: number,
    source: Position,
    listener: Position,
  ): Propagation {
    const key = `${PropagationCache.keyOf(source)}>${PropagationCache.keyOf(listener)}`;
    const old = this.entries.get(key);
    if (old && !this.stale(old, source, listener, timeSeconds)) return old;
    const fresh = tracePropagation(terrain, water, waveHeightM, timeSeconds, source, listener);
    this.traces++;
    // A simple guard so a very long mission can't fill the memory.
    if (this.entries.size > 500) this.entries.clear();
    this.entries.set(key, fresh);
    return fresh;
  }

  /**
   * Is a kept result out of date? Yes if it is old, or if either end has moved too far across or up and down.
   * Far-off things may move further before it matters, because the picture changes less.
   */
  private stale(p: Propagation, source: Position, listener: Position, now: number): boolean {
    const allowed = Math.max(PROPAGATION.retraceMinMoveMetres, PROPAGATION.retraceMoveFraction * p.range);
    return (
      Math.abs(now - p.tracedAt) > PROPAGATION.retraceSeconds ||
      horizontalDistance(p.sourceAt, source) > allowed ||
      horizontalDistance(p.listenerAt, listener) > allowed ||
      Math.abs(p.sourceAt.depth - source.depth) > PROPAGATION.retraceDepthMetres ||
      Math.abs(p.listenerAt.depth - listener.depth) > PROPAGATION.retraceDepthMetres
    );
  }
}

/** Name of a bottom material index, for read-outs. */
export const bottomName = (type: number): string => BOTTOM_TYPES[type]?.name ?? "?";

/**
 * A grid of how much sound energy reaches every point of a slice (range
 * across, depth down) from one source: used for pictures of the sound field
 * and for working out echoes and reverberation from a ping.
 * energy[col * depthCells + row] is relative to 1 m from the source.
 */
export interface EnergyGrid {
  rangeStep: number;
  depthStep: number;
  rangeCells: number;
  depthCells: number;
  energy: Float32Array;
  /** Seafloor depth at each column (m). */
  bottom: Float32Array;
}

/**
 * Trace a fan through a slice and spread each beam's energy over the grid
 * cells it covers (same beam rules as beamEnergy in rays.ts, done once per
 * beam and column for speed).
 */
export function traceEnergyGrid(
  env: SliceEnvironment,
  sourceDepth: number,
  frequencyHz: number,
  grid: { rangeStep: number; depthStep: number; maxRange: number; maxDepth: number },
  fan: { rayCount: number; maxAngleDeg: number; stepMetres: number } = PROPAGATION,
  paths?: { r: number; z: number }[][],
): EnergyGrid {
  const rangeCells = Math.max(1, Math.ceil(grid.maxRange / grid.rangeStep));
  const depthCells = Math.max(1, Math.ceil(grid.maxDepth / grid.depthStep) + 1);
  const energy = new Float32Array(rangeCells * depthCells);
  // Trace once, and let every beam add its energy to the cells it covers in each column.
  const ranges = Array.from({ length: rangeCells }, (_, i) => (i + 0.5) * grid.rangeStep);
  // The seafloor's depth under each column of the grid.
  const bottom = new Float32Array(rangeCells);
  for (let i = 0; i < rangeCells; i++) {
    const g = Math.min(ranges[i] / env.bottomStep, env.bottomDepths.length - 1.001);
    const k = Math.floor(g);
    bottom[i] = env.bottomDepths[k] + (env.bottomDepths[k + 1] - env.bottomDepths[k]) * (g - k);
  }
  const absorption = thorp(frequencyHz / 1000);
  const spacing = (2 * fan.maxAngleDeg * Math.PI) / 180 / Math.max(1, fan.rayCount - 1);
  let sourceSpeed = 0;
  const top = env.profiles[0].speeds;
  sourceSpeed = top[Math.min(top.length - 1, Math.round(sourceDepth))];
  traceFan(env, sourceDepth, {
    maxAngleDeg: fan.maxAngleDeg,
    rayCount: fan.rayCount,
    stepMetres: fan.stepMetres,
    recordRanges: ranges,
    paths,
    onCrossing: (col, c) => {
      // How wide this beam is here, what it has lost on the way, and so how strong it is at its centre.
      const range = ranges[col];
      const wavelength = c.speed / frequencyHz;
      const width = Math.max(Math.abs(c.q) * spacing, Math.sqrt(wavelength * c.pathLength));
      const sigma = width / Math.sqrt(2 * Math.PI);
      const lossDb = c.bottomLossDb + surfaceLossAt(c.surfaceLossDb, frequencyHz) + (absorption * c.pathLength) / 1000;
      const amplitude =
        (((Math.cos(c.launchAngle) * spacing) / Math.max(1, range)) * (c.speed / sourceSpeed) * 10 ** (-lossDb / 10)) /
        (sigma * Math.sqrt(2 * Math.PI));
      if (!(amplitude > 1e-30)) return;
      // Rows the beam covers (3 bell widths); very steep beams are cut short
      // to keep pings quick (they carry little energy that far out anyway).
      const cosA = Math.max(0.3, Math.cos(c.angle));
      const reach = (3 * sigma) / cosA;
      const j0 = Math.max(0, Math.floor((c.depth - reach) / grid.depthStep));
      const j1 = Math.min(depthCells - 1, Math.ceil((c.depth + reach) / grid.depthStep));
      const base = col * depthCells;
      const inv = 1 / (2 * sigma * sigma);
      for (let j = j0; j <= j1; j++) {
        const across = (j * grid.depthStep - c.depth) * cosA;
        energy[base + j] += amplitude * Math.exp(-across * across * inv);
      }
    },
  });
  return { rangeStep: grid.rangeStep, depthStep: grid.depthStep, rangeCells, depthCells, energy, bottom };
}

/** Energy at a point of an EnergyGrid (nearest column, blended between depth rows). */
export function gridEnergyAt(grid: EnergyGrid, range: number, depth: number): number {
  const col = Math.min(grid.rangeCells - 1, Math.max(0, Math.floor(range / grid.rangeStep)));
  const d = Math.min(Math.max(depth / grid.depthStep, 0), grid.depthCells - 1.001);
  const j = Math.floor(d);
  const i = col * grid.depthCells + j;
  return grid.energy[i] + (grid.energy[i + 1] - grid.energy[i]) * (d - j);
}
