/**
 * rays.ts — traces sound paths ("rays") through the water, bending them the
 * way real sound bends.
 *
 * Plain-language summary:
 *   Sound does not travel in straight lines underwater. Its speed changes
 *   with depth (temperature, saltiness and pressure), and sound always bends
 *   toward the slower water, exactly like light bending in a lens. This is
 *   Snell's law. This file sends out a fan of sound paths from a source, at
 *   many starting angles, and follows each one step by step as it bends,
 *   bounces off the seafloor and the surface, and fades.
 *
 *   It works on a vertical "slice" of the ocean: the line from a source to a
 *   listener, seen from the side (distance across, depth down). The slice
 *   knows the seafloor depth and material along the line, and the water's
 *   sound speed at several points along it (the water can change along the
 *   way).
 *
 *   From the traced fan we work out how loud the sound is anywhere in the
 *   slice. Each path carries a thin "beam" of sound energy; where beams
 *   spread apart the sound gets quieter, where they bunch up it gets louder.
 *   This is the "Gaussian beam" method used by the standard research model
 *   BELLHOP (Porter & Bucker 1987, "Gaussian beam tracing for computing ocean
 *   acoustic fields", JASA 82). Beams add up by energy ("incoherently"), so
 *   fine interference ripples are left out: a deliberate simplification.
 *
 *   Things that come out of the tracing by themselves, with no special rules:
 *     - the surface duct (sound trapped in the stirred top layer)
 *     - shadow zones (depths and ranges that the bent paths skip)
 *     - bottom bounce and surface bounce paths
 *     - terrain shadows along bent paths (a ridge only blocks paths that hit it)
 *     - convergence zones in deep water (deep paths curving back to the surface)
 *
 *   Equations (Jensen, Kuperman, Porter & Schmidt, "Computational Ocean
 *   Acoustics", ch. 3, ray equations and dynamic ray tracing):
 *     dr/ds = c xi,  dz/ds = c zeta,  dxi/ds = -c_r / c^2,  dzeta/ds = -c_z / c^2
 *     dq/ds = c p,   dp/ds = -(c_nn / c^2) q
 *   r = range, z = depth, s = distance along the path, c = sound speed,
 *   (xi, zeta) = direction divided by c. q measures how far neighbouring
 *   paths have spread apart, which sets how loud the beam is.
 */

import { SEABED_MATERIALS, bottomLossDb, surfaceLossDb } from "./boundaries.ts";

/** The pitches at which surface-bounce losses are tracked (Hz). Others are interpolated. */
export const TRACKED_FREQUENCIES_HZ = [100, 300, 1_000, 3_500, 25_000] as const;
/** How many pitches are tracked. Kept short because it appears in the busiest loop. */
const NF = TRACKED_FREQUENCIES_HZ.length;

/** A vertical slice of ocean between two points, as the tracer needs it. */
export interface SliceEnvironment {
  /** Horizontal length of the slice (m). */
  length: number;
  /** Seafloor depth (m) every `bottomStep` metres from the start. */
  bottomStep: number;
  bottomDepths: Float32Array;
  /** Seafloor material index (see BOTTOM_TYPES) at the same points. */
  bottomTypes: Uint8Array;
  /** Sound-speed tables (index = whole metres of depth) at increasing ranges along the slice. */
  profiles: { range: number; speeds: Float32Array }[];
  /** Significant wave height (m), for surface-bounce loss. */
  waveHeightM: number;
}

/** Everything known about one traced path where it crosses a given range. */
export interface RayCrossing {
  /** Which path of the fan (0..count-1) and its starting angle (radians, + = downward). */
  ray: number;
  launchAngle: number;
  /** Depth (m) and angle (radians, + = heading down) at the crossing. */
  depth: number;
  angle: number;
  /** Local sound speed (m/s). */
  speed: number;
  /** Spreading measure q from dynamic ray tracing (perpendicular beam width = |q| x launch spacing). */
  q: number;
  /** Distance travelled along the bent path (m) and travel time (s). */
  pathLength: number;
  travelTime: number;
  /** Total loss from seafloor bounces so far (dB). */
  bottomLossDb: number;
  /** Total loss from surface bounces at each of TRACKED_FREQUENCIES_HZ (dB). */
  surfaceLossDb: Float32Array;
  bottomBounces: number;
  surfaceBounces: number;
  /** Shallowest and deepest points reached so far (m). */
  minDepth: number;
  maxDepth: number;
}

/**
 * How to trace a fan: how many paths, how steep, how finely, and what to do as each one crosses a distance of
 * interest.
 */
export interface TraceOptions {
  /** Steepest starting angle either side of horizontal (degrees). */
  maxAngleDeg: number;
  /** Number of paths in the fan. */
  rayCount: number;
  /** Step length along each path (m). */
  stepMetres: number;
  /** Ranges (m, increasing) at which to report crossings. */
  recordRanges: ArrayLike<number>;
  /**
   * Called each time a path crosses one of `recordRanges`. The crossing
   * object is reused for speed: copy it (copyCrossing) to keep it.
   */
  onCrossing: (rangeIndex: number, crossing: RayCrossing) => void;
  /** Stop following a path once its bounce losses pass this (dB). */
  maxLossDb?: number;
  /** If given, each path's (range, depth) points are pushed here, for drawing. */
  paths?: { r: number; z: number }[][];
}

/** Bottom loss (dB) by material and whole half-degrees of grazing angle, built once. */
const BOTTOM_LOSS_TABLE: Float32Array[] = SEABED_MATERIALS.map((m) => {
  const t = new Float32Array(181);
  for (let i = 0; i <= 180; i++) t[i] = bottomLossDb(m, ((i / 2) * Math.PI) / 180);
  return t;
});

/**
 * Read the table above: loss for one bounce off a material at a grazing angle. The angle is rounded to a
 * whole degree.
 */
function bottomLossLookup(type: number, grazingRad: number): number {
  const i = Math.min(180, Math.max(0, Math.round((grazingRad * 180) / Math.PI) * 2));
  return BOTTOM_LOSS_TABLE[type][i];
}

/**
 * Sound speed and its depth/range slopes at (r, z) in a slice. Profiles are
 * blended linearly between the ranges where they were sampled.
 */
class SpeedField {
  /** The slice of ocean being traced. */
  private readonly env: SliceEnvironment;
  /** The last whole metre of depth in the sound-speed tables. */
  private readonly maxIndex: number;
  // Results of the last lookup (avoids creating objects in the inner loop).
  c = 1500;
  /** How fast the sound speed changes with depth (m/s per metre). This is what bends sound up or down. */
  cz = 0;
  /** How fast it changes along the slice (m/s per metre). Usually tiny. */
  cr = 0;
  /** How fast the depth slope itself changes. This spreads or gathers neighbouring paths, so it sets loudness. */
  czz = 0;

  /** Get ready to answer questions about one slice. */
  constructor(env: SliceEnvironment) {
    this.env = env;
    this.maxIndex = env.profiles[0].speeds.length - 1;
  }

  /** Sound speed at a depth in one table, blended between whole metres. */
  private tableAt(t: Float32Array, z: number): number {
    const d = Math.min(Math.max(z, 0), this.maxIndex - 1e-6);
    const i = Math.floor(d);
    return t[i] + (t[i + 1] - t[i]) * (d - i);
  }

  /** Look up c, dc/dz, dc/dr and d2c/dz2 at (r, z). */
  at(r: number, z: number): void {
    const profiles = this.env.profiles;
    // Find which two profiles this distance lies between.
    let k = 0;
    if (profiles.length > 2) while (k < profiles.length - 2 && profiles[k + 1].range < r) k++;
    if (profiles.length === 1 || profiles[k].speeds === profiles[k + 1].speeds) {
      // Same water all along this stretch: one table, no blending.
      // The slopes come from comparing the speed 5 m above and 5 m below.
      const t = profiles[k].speeds;
      const h = 5;
      const up = this.tableAt(t, z - h);
      const down = this.tableAt(t, z + h);
      this.c = this.tableAt(t, z);
      this.cz = (down - up) / (2 * h);
      this.czz = (down - 2 * this.c + up) / (h * h);
      this.cr = 0;
      return;
    }
    const a = profiles[k];
    const b = profiles[Math.min(k + 1, profiles.length - 1)];
    const span = b.range - a.range;
    const f = span > 0 ? Math.min(1, Math.max(0, (r - a.range) / span)) : 0;
    const h = 5; // metres, for the depth slopes
    const ca = this.tableAt(a.speeds, z);
    const cb = this.tableAt(b.speeds, z);
    const up = this.tableAt(a.speeds, z - h) * (1 - f) + this.tableAt(b.speeds, z - h) * f;
    const down = this.tableAt(a.speeds, z + h) * (1 - f) + this.tableAt(b.speeds, z + h) * f;
    this.c = ca * (1 - f) + cb * f;
    this.cz = (down - up) / (2 * h);
    this.czz = (down - 2 * this.c + up) / (h * h);
    this.cr = span > 0 ? (cb - ca) / span : 0;
  }
}

/** Seafloor depth, slope and material along the slice, blended between samples. */
class BottomProfile {
  /** The slice of ocean being traced. */
  private readonly env: SliceEnvironment;
  /** Seafloor depth at the last distance asked about, metres. */
  depth = 0;
  /** Its slope there: metres deeper for each metre along the slice. */
  slope = 0;
  /** What it is made of: an index into SEABED_MATERIALS (mud, sand, rock). */
  type = 0;
  /** Get ready to answer questions about one slice. */
  constructor(env: SliceEnvironment) {
    this.env = env;
  }
  /** Look up the seafloor `r` metres along the slice. The answers are left in depth, slope and type. */
  at(r: number): void {
    const env = this.env;
    const n = env.bottomDepths.length;
    const g = Math.min(Math.max(r / env.bottomStep, 0), n - 1.000001);
    const i = Math.floor(g);
    const a = env.bottomDepths[i];
    const b = env.bottomDepths[i + 1];
    this.depth = a + (b - a) * (g - i);
    this.slope = (b - a) / env.bottomStep;
    this.type = env.bottomTypes[g - i < 0.5 ? i : i + 1];
  }
}

/**
 * Trace a fan of sound paths from a source at `sourceDepth` (m) at range 0,
 * reporting every crossing of `options.recordRanges`.
 */
export function traceFan(env: SliceEnvironment, sourceDepth: number, options: TraceOptions): void {
  const field = new SpeedField(env);
  const bottom = new BottomProfile(env);
  const ranges = options.recordRanges;
  const maxRange = Math.min(env.length, ranges.length ? ranges[ranges.length - 1] : env.length);
  const maxLoss = options.maxLossDb ?? 80;
  const maxAngle = (options.maxAngleDeg * Math.PI) / 180;
  const count = options.rayCount;
  // Surface losses so far, one per tracked pitch.
  const surface = new Float32Array(NF);
  // One crossing record, refilled for every report.
  const x: RayCrossing = {
    ray: 0,
    launchAngle: 0,
    depth: 0,
    angle: 0,
    speed: 0,
    q: 0,
    pathLength: 0,
    travelTime: 0,
    bottomLossDb: 0,
    surfaceLossDb: new Float32Array(NF),
    bottomBounces: 0,
    surfaceBounces: 0,
    minDepth: 0,
    maxDepth: 0,
  };

  field.at(0, sourceDepth);
  const c0 = field.c;

  for (let ray = 0; ray < count; ray++) {
    // Starting angles are spread evenly from steepest up to steepest down.
    const theta0 = count === 1 ? 0 : -maxAngle + (2 * maxAngle * ray) / (count - 1);
    // Steep paths take longer steps (about the same distance across per step):
    // they bend little, and this keeps the cost of a fan down.
    const ds = options.stepMetres / Math.max(0.25, Math.cos(theta0));
    let r = 0;
    let z = sourceDepth;
    // The path's state. Direction (xi, zeta) and spreading (q, p) are explained at the top of the file;
    // s is distance travelled so far and t is time taken so far.
    let xi = Math.cos(theta0) / c0;
    let zeta = Math.sin(theta0) / c0;
    let q = 0;
    let p = 1 / c0;
    let s = 0;
    let t = 0;
    let bottomLoss = 0;
    surface.fill(0);
    let bottomBounces = 0;
    let surfaceBounces = 0;
    let minDepth = z;
    let maxDepth = z;
    let next = 0; // next record range to cross
    while (next < ranges.length && ranges[next] <= 0) next++;
    const path = options.paths ? [{ r, z }] : null;
    let stepsSincePoint = 0;

    for (let guard = 0; guard < 200_000 && r < maxRange; guard++) {
      // ---- one step along the path (midpoint method) ----
      // A "midpoint" step: look half a step ahead, then use the conditions found there for the whole step.
      // That follows a curve much better than using only the conditions at the start.
      field.at(r, z);
      const c1 = field.c;
      const c1sq = c1 * c1;
      const cos1 = c1 * xi;
      const cnn1 = field.czz * cos1 * cos1;
      const rm = r + 0.5 * ds * c1 * xi;
      const zm = z + 0.5 * ds * c1 * zeta;
      const xim = xi - (0.5 * ds * field.cr) / c1sq;
      const zetam = zeta - (0.5 * ds * field.cz) / c1sq;
      const qm = q + 0.5 * ds * c1 * p;
      const pm = p - (0.5 * ds * cnn1 * q) / c1sq;
      field.at(rm, zm);
      const c2 = field.c;
      const c2sq = c2 * c2;
      const cos2 = c2 * xim;
      const cnn2 = field.czz * cos2 * cos2;
      const prevR = r;
      const prevZ = z;
      const prevXi = xi;
      const prevZeta = zeta;
      const prevQ = q;
      const prevS = s;
      const prevT = t;
      r += ds * c2 * xim;
      z += ds * c2 * zetam;
      xi -= (ds * field.cr) / c2sq;
      zeta -= (ds * field.cz) / c2sq;
      q += ds * c2 * pm;
      p -= (ds * cnn2 * qm) / c2sq;
      s += ds;
      t += ds / c2;

      // ---- bounce off the surface ----
      if (z < 0) {
        // Fold the part above the surface back into the water, and turn the path downward.
        z = -z;
        zeta = -zeta;
        const sinGrazing = Math.min(1, Math.abs(c2 * zeta));
        const grazing = Math.asin(sinGrazing);
        for (let k = 0; k < NF; k++) surface[k] += surfaceLossDb(env.waveHeightM, TRACKED_FREQUENCIES_HZ[k], grazing);
        surfaceBounces++;
      }
      // ---- bounce off the seafloor (tilted by its local slope) ----
      bottom.at(r);
      if (bottom.depth <= 0) break; // the path has reached a coast: land lets no sound through
      if (z > bottom.depth) {
        // The seafloor's "normal": the direction straight out of the bottom, tilted by its slope. A bounce reverses
        // the part of the path's direction that points into the bottom and keeps the rest, like a ball off a ramp.
        const norm = Math.hypot(bottom.slope, 1);
        const nr = -bottom.slope / norm;
        const nz = 1 / norm;
        const dr = c2 * xi;
        const dz = c2 * zeta;
        const into = dr * nr + dz * nz;
        if (into > 0) {
          const newDr = dr - 2 * into * nr;
          const newDz = dz - 2 * into * nz;
          bottomLoss += bottomLossLookup(bottom.type, Math.asin(Math.min(1, into)));
          bottomBounces++;
          if (newDr <= 0.02) break; // bounced back toward the source: it no longer heads this way
          xi = newDr / c2;
          zeta = newDz / c2;
        }
        z = Math.max(0, bottom.depth - (z - bottom.depth));
      }
      minDepth = Math.min(minDepth, z);
      maxDepth = Math.max(maxDepth, z);

      // ---- report crossings of the record ranges ----
      while (next < ranges.length && r >= ranges[next]) {
        const R = ranges[next];
        // The step jumped over the range we want, so take the point part-way along it. f says how far (0 to 1).
        const f = (R - prevR) / Math.max(1e-9, r - prevR);
        const zx = prevZ + (z - prevZ) * f;
        field.at(R, zx);
        const cx = field.c;
        const dirR = cx * (prevXi + (xi - prevXi) * f);
        const dirZ = cx * (prevZeta + (zeta - prevZeta) * f);
        x.ray = ray;
        x.launchAngle = theta0;
        x.depth = zx;
        x.angle = Math.atan2(dirZ, dirR);
        x.speed = cx;
        x.q = prevQ + (q - prevQ) * f;
        x.pathLength = prevS + (s - prevS) * f;
        x.travelTime = prevT + (t - prevT) * f;
        x.bottomLossDb = bottomLoss;
        x.surfaceLossDb.set(surface);
        x.bottomBounces = bottomBounces;
        x.surfaceBounces = surfaceBounces;
        x.minDepth = minDepth;
        x.maxDepth = maxDepth;
        options.onCrossing(next, x);
        next++;
      }

      // For drawings, every fourth step is plenty.
      if (path && (++stepsSincePoint >= 4 || z === 0)) {
        path.push({ r, z });
        stepsSincePoint = 0;
      }
      // Too faint to matter at 1 kHz: stop following this path.
      if (bottomLoss + surface[2] > maxLoss) break;
    }
    if (path) {
      path.push({ r, z });
      options.paths!.push(path);
    }
  }
}

/** A lasting copy of a crossing record (traceFan reuses its own). */
export function copyCrossing(c: RayCrossing): RayCrossing {
  return { ...c, surfaceLossDb: Float32Array.from(c.surfaceLossDb) };
}

/** Interpolate a tracked surface loss at any pitch (log-frequency blend). */
export function surfaceLossAt(lossesDb: ArrayLike<number>, frequencyHz: number): number {
  const lf = Math.log(frequencyHz);
  // Below the lowest tracked pitch the loss falls with the square of the pitch, as the wave-scattering rule
  // does.
  if (frequencyHz <= TRACKED_FREQUENCIES_HZ[0]) return lossesDb[0] * (frequencyHz / TRACKED_FREQUENCIES_HZ[0]) ** 2;
  for (let k = 0; k < NF - 1; k++) {
    const a = TRACKED_FREQUENCIES_HZ[k];
    const b = TRACKED_FREQUENCIES_HZ[k + 1];
    if (frequencyHz <= b) {
      const f = (lf - Math.log(a)) / (Math.log(b) - Math.log(a));
      return lossesDb[k] + (lossesDb[k + 1] - lossesDb[k]) * f;
    }
  }
  return lossesDb[NF - 1];
}

/**
 * Sound energy one traced beam delivers to a listener at `depth`, relative
 * to the energy 1 m from the source (1 = no loss). Includes spreading
 * (from the beam's width), bounce losses and sea absorption at `frequencyHz`.
 *
 * Energy bookkeeping: a beam launched at angle a0 with angular width da
 * carries a share cos(a0) da of the source's energy, spread round a ring of
 * radius `range`. Its width across the path is |q| da (BELLHOP's geometric
 * beam), but never narrower than the "Fresnel zone" sqrt(wavelength x path
 * length), the narrowest a real sound beam can be; this also keeps focus
 * points (caustics) finite. The beam's energy is spread across that width
 * in a bell curve.
 */
export function beamEnergy(
  crossing: RayCrossing,
  depth: number,
  range: number,
  launchSpacing: number,
  sourceSpeed: number,
  frequencyHz: number,
  absorptionDbPerKm: number,
): number {
  const wavelength = crossing.speed / frequencyHz;
  const width = Math.max(Math.abs(crossing.q) * launchSpacing, Math.sqrt(wavelength * crossing.pathLength));
  const sigma = width / Math.sqrt(2 * Math.PI);
  const across = (depth - crossing.depth) * Math.cos(crossing.angle);
  // More than four bell-widths away the beam delivers nothing worth adding.
  if (Math.abs(across) > 4 * sigma) return 0;
  const bell = Math.exp(-(across * across) / (2 * sigma * sigma)) / (sigma * Math.sqrt(2 * Math.PI));
  const lossDb =
    crossing.bottomLossDb +
    surfaceLossAt(crossing.surfaceLossDb, frequencyHz) +
    (absorptionDbPerKm * crossing.pathLength) / 1000;
  return (
    ((Math.cos(crossing.launchAngle) * launchSpacing) / Math.max(1, range)) *
    (crossing.speed / sourceSpeed) *
    bell *
    10 ** (-lossDb / 10)
  );
}
