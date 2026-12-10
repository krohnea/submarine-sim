/**
 * active-sonar.ts — pinging: send a pulse of sound and listen for echoes.
 *
 * Plain-language summary:
 *   A ping goes out, bounces off the seafloor, rocks, wrecks and other subs,
 *   and comes back. The time an echo takes gives its range (sound travels at
 *   about 1,500 m/s, out and back). How strong it is depends on:
 *     - how loud the ping was (power)
 *     - how much it faded on the way out AND back (spreading + absorption;
 *       high pitches fade much faster than low ones)
 *     - what it hit: metal echoes far more than rock, rock more than sand,
 *       sand more than soft mud ("backscatter strength")
 *     - the angle it hit at: slopes facing you echo strongly, slopes facing
 *       away barely at all, and a ship's flat side seen square-on gives a
 *       very bright flash ("glint")
 *     - shadows: anything behind a rock or a wreck gets no sound at all
 *   This is the "active sonar equation", the echo version of the passive
 *   one in acoustics.ts: echo = source level - 2 x transmission loss
 *   + target strength, compared against the noise.
 *
 *   The two pitches trade reach for detail, as on real sonars:
 *     low  (3.5 kHz): reaches far, but blurry: a wide beam and long pulse
 *     high (25 kHz):  fades within a couple of km, but sharp: shapes show
 *
 *   Every ping is also recorded in the world as a loud sound (a transient),
 *   because anyone listening can hear it.
 *
 *   Textbook pieces: spreading and Thorp absorption, Lambert's rule for
 *   seafloor backscatter, range resolution = speed x pulse length / 2.
 *   Tuned pieces: the single numbers in ACTIVE_SONAR (backscatter strengths
 *   are typical published values, rounded).
 */

import { addDecibels, ACOUSTICS, thorpAbsorptionDbPerKm } from "./acoustics.ts";
import {
  BOTTOM_TYPES,
  bearingTo,
  degToRad,
  headingDifference,
  type Vessel,
  type World,
  type Wreck,
} from "../world/index.ts";

export type PingBand = "low" | "high";
export type PingPower = "low" | "medium" | "high";
export type PingBeam = "wide" | "narrow";

export interface PingSettings {
  band: PingBand;
  power: PingPower;
  /** "wide" listens all round; "narrow" sends a stronger 30-degree beam one way. */
  beam: PingBeam;
  /** True bearing the narrow beam points at. */
  steerDeg: number;
  /** How far out to listen for echoes. Longer ranges mean waiting longer between pings. */
  rangeMetres: number;
}

export const ACTIVE_SONAR = {
  bands: {
    low: { frequencyHz: 3_500, pulseSeconds: 0.04, beamWidthDeg: 8, bearingBins: 360, arrayGainDb: 20 },
    high: { frequencyHz: 25_000, pulseSeconds: 0.005, beamWidthDeg: 2, bearingBins: 720, arrayGainDb: 28 },
  },
  /** Ping source levels, dB re 1 micropascal at 1 m. */
  powerDb: { low: 200, medium: 212, high: 224 },
  /** A narrow beam squeezes the same power into a smaller arc: this much louder. */
  narrowBeamBonusDb: 6,
  narrowBeamWidthDeg: 30,
  /** Lambert backscatter strength of each material, dB (bigger = brighter echo). */
  backscatterDb: { mud: -37, sand: -27, rock: -17, metal: -10 },
  /** Extra brightness when a flat metal side is seen square-on. */
  glintDb: 15,
  glintWidthDeg: 6,
  /** Speed of sound used to turn echo time into range. */
  soundSpeed: 1_500,
  /** Never more than this many range cells per ping (keeps pings quick). */
  maxRangeBins: 400,
} as const;

/** One ping's worth of echoes, laid out as bearing slices by range cells. */
export interface PingResult {
  timeSeconds: number;
  /** Where the ping was sent from (the truth; screens use dead reckoning instead). */
  origin: { x: number; y: number; depth: number };
  settings: PingSettings;
  bearingBins: number;
  rangeBins: number;
  cellMetres: number;
  /**
   * Echo level above the noise, dB, at [bearingBin * rangeBins + rangeBin].
   * NaN where this ping didn't look (outside a narrow beam).
   */
  levels: Float32Array;
}

const BACKSCATTER_BY_TYPE = BOTTOM_TYPES.map((b) => ACTIVE_SONAR.backscatterDb[b.name]);

/** Random fading of echoes ("speckle"): real echo strength flickers like this. */
const speckle = (random: () => number) => -Math.log(Math.max(1e-9, random()));

export class ActiveSonar {
  private readonly world: World;
  private readonly own: Vessel;
  private readonly random: () => number;

  constructor(world: World, ownVesselId: string, random: () => number = Math.random) {
    this.world = world;
    this.own = world.getVessel(ownVesselId);
    this.random = random;
  }

  /** Noise the echoes must beat, after the array's directional gain, dB. */
  effectiveNoiseDb(band: PingBand): number {
    const b = ACTIVE_SONAR.bands[band];
    const bandwidth = 1 / b.pulseSeconds;
    const ambient = this.world.surface.ambientNoiseDb(b.frequencyHz) + 10 * Math.log10(bandwidth);
    const self = this.own.noiseSignature(this.world.water).broadbandDb - ACOUSTICS.hullIsolationDb;
    return addDecibels(ambient, self) - b.arrayGainDb;
  }

  /** Two-way loss can't be less than nothing: used for every echo path. */
  private oneWayLossDb(slant: number, targetDepth: number, absorption: number): number {
    const s = Math.max(1, slant);
    const layer = this.world.water.isAcrossLayer(this.own.depth, targetDepth) ? ACOUSTICS.acrossLayerLossDb : 0;
    return 20 * Math.log10(s) + (absorption * s) / 1000 + layer;
  }

  ping(settings: PingSettings): PingResult {
    const band = ACTIVE_SONAR.bands[settings.band];
    const world = this.world;
    const terrain = world.terrain;
    const own = this.own;
    const narrow = settings.beam === "narrow";
    const sourceDb = ACTIVE_SONAR.powerDb[settings.power] + (narrow ? ACTIVE_SONAR.narrowBeamBonusDb : 0);
    world.addTransient({ sourceId: own.id, kind: "ping", levelDb: sourceDb, frequencyHz: band.frequencyHz });

    const noiseDb = this.effectiveNoiseDb(settings.band);
    const absorption = thorpAbsorptionDbPerKm(band.frequencyHz / 1000);
    const resolution = (ACTIVE_SONAR.soundSpeed * band.pulseSeconds) / 2;
    const cell = Math.max(resolution, settings.rangeMetres / ACTIVE_SONAR.maxRangeBins);
    const rangeBins = Math.ceil(settings.rangeMetres / cell);
    const bins = band.bearingBins;
    const binWidthRad = degToRad(360 / bins);
    const power = new Float64Array(bins * rangeBins);
    const looked = new Uint8Array(bins);
    const gradStep = terrain.cellMetres / 2;

    /** Add an echo (dB above noise) to a cell, with random fading. */
    const addEcho = (bin: number, slant: number, echoDb: number) => {
      const r = Math.floor(slant / cell);
      if (r < 0 || r >= rangeBins) return;
      power[bin * rangeBins + r] += 10 ** ((echoDb - noiseDb) / 10) * speckle(this.random);
    };

    for (let bin = 0; bin < bins; bin++) {
      const bearing = ((bin + 0.5) * 360) / bins;
      if (narrow && Math.abs(headingDifference(settings.steerDeg, bearing)) > ACTIVE_SONAR.narrowBeamWidthDeg / 2) {
        continue;
      }
      looked[bin] = 1;
      const sx = Math.sin(degToRad(bearing));
      const sy = Math.cos(degToRad(bearing));
      // Wrecks are small next to a slice, so work out exactly which part of
      // each wreck this slice covers rather than hoping a sample lands on it.
      const crossings = world.wrecks
        .map((wreck) => ({ wreck, ...wreckCrossing(wreck, own, bearing, 360 / bins) }))
        .filter((c) => c.coverage > 0);
      // Walk outward along the seafloor. `steepest` remembers the shallowest
      // downward angle seen so far: anything below that line is in shadow.
      let steepest = Infinity;
      const wallDone = new Set<string>();
      for (let h = cell / 2; h < settings.rangeMetres; h += cell) {
        const x = own.x + sx * h;
        const y = own.y + sy * h;
        if (!terrain.contains(x, y)) break;
        const crossing = crossings.find((c) => h + cell / 2 >= c.near && h - cell / 2 <= c.far);
        const floor = crossing ? crossing.wreck.topDepth : terrain.depthAt(x, y);
        const dz = floor - own.depth;
        if (dz <= 0) {
          steepest = -Infinity; // seafloor above us: everything beyond is hidden
          continue;
        }
        const slant = Math.hypot(h, dz);
        const depression = Math.atan2(dz, h);
        const visible = depression <= steepest + 1e-6;
        steepest = Math.min(steepest, depression);
        const area = h * binWidthRad * cell;
        const twoWay = 2 * this.oneWayLossDb(slant, floor, absorption);

        if (crossing && !wallDone.has(crossing.wreck.spec.id) && visible) {
          wallDone.add(crossing.wreck.spec.id);
          // The hull's side wall: bright, and blinding when seen square-on.
          const square = crossing.wreck.broadsideFactor(sx, sy);
          const offSquareDeg = (Math.acos(Math.min(1, square)) * 180) / Math.PI;
          const glint = ACTIVE_SONAR.glintDb * Math.exp(-((offSquareDeg / ACTIVE_SONAR.glintWidthDeg) ** 2));
          const wallArea = crossing.wreck.spec.heightMetres * h * binWidthRad * crossing.coverage;
          const wallDb = ACTIVE_SONAR.backscatterDb.metal + 20 * Math.log10(Math.max(0.03, square)) + glint;
          addEcho(bin, slant, sourceDb - twoWay + wallDb + 10 * Math.log10(wallArea));
        }
        if (!visible) continue;

        // How squarely the sound meets the surface here (sine of grazing angle).
        let sinGrazing: number;
        let backscatter: number;
        if (crossing) {
          sinGrazing = dz / slant; // flat deck
          // The hull may fill only part of this slice's width.
          backscatter = ACTIVE_SONAR.backscatterDb.metal + 10 * Math.log10(crossing.coverage);
        } else {
          const gx = (terrain.depthAt(x + gradStep, y) - terrain.depthAt(x - gradStep, y)) / (2 * gradStep);
          const gy = (terrain.depthAt(x, y + gradStep) - terrain.depthAt(x, y - gradStep)) / (2 * gradStep);
          sinGrazing = (dz - h * (sx * gx + sy * gy)) / (slant * Math.hypot(gx, gy, 1));
          backscatter = BACKSCATTER_BY_TYPE[terrain.bottomTypeAt(x, y)];
        }
        if (sinGrazing <= 0) continue; // surface faces away: no echo
        // Lambert's rule: echo strength falls with the square of the grazing sine.
        const surfaceDb = backscatter + 20 * Math.log10(sinGrazing);
        addEcho(bin, slant, sourceDb - twoWay + surfaceDb + 10 * Math.log10(area));
      }
    }

    // Other subs in mid-water: a hull is a strong target, strongest broadside.
    for (const target of world.vessels) {
      if (target === own) continue;
      const path = world.soundPath(own, target);
      if (path.terrain.blocked) continue;
      const bin = Math.floor((path.bearingDeg / 360) * bins) % bins;
      if (!looked[bin]) continue;
      const square = Math.abs(Math.sin(degToRad(target.headingDeg - path.bearingDeg)));
      const targetStrength = 10 + 12 * square;
      addEcho(
        bin,
        path.slantRange,
        sourceDb - 2 * this.oneWayLossDb(path.slantRange, target.depth, absorption) + targetStrength,
      );
    }

    // Each listening beam is wider than one slice, so echoes smear sideways.
    const smeared = smearAcrossBearing(power, bins, rangeBins, band.beamWidthDeg / (360 / bins), narrow);

    const levels = new Float32Array(bins * rangeBins);
    for (let bin = 0; bin < bins; bin++) {
      for (let r = 0; r < rangeBins; r++) {
        const i = bin * rangeBins + r;
        levels[i] = looked[bin] ? 10 * Math.log10(smeared[i] + speckle(this.random)) : NaN;
      }
    }
    return {
      timeSeconds: world.timeSeconds,
      origin: { x: own.x, y: own.y, depth: own.depth },
      settings: { ...settings },
      bearingBins: bins,
      rangeBins,
      cellMetres: cell,
      levels,
    };
  }
}

/**
 * Which part of a wreck one bearing slice covers, seen from `from`.
 * Returns `coverage` (0..1, how much of the slice's width the hull fills) and
 * the near and far horizontal distances of the hull along the slice.
 */
function wreckCrossing(
  wreck: Wreck,
  from: { x: number; y: number },
  bearingDeg: number,
  sliceWidthDeg: number,
): { coverage: number; near: number; far: number } {
  const corners = wreck.corners();
  const bearings = corners.map((c) =>
    headingDifference(bearingDeg, bearingTo({ ...from, depth: 0 }, { ...c, depth: 0 })),
  );
  // Corners spread over more than half the compass means the hull is behind
  // the slice (or right underneath): this slice doesn't see it. Without this
  // check a wreck dead astern would also show up dead ahead.
  if (Math.max(...bearings) - Math.min(...bearings) > 180) return { coverage: 0, near: 0, far: 0 };
  const lo = Math.max(Math.min(...bearings), -sliceWidthDeg / 2);
  const hi = Math.min(Math.max(...bearings), sliceWidthDeg / 2);
  if (hi <= lo) return { coverage: 0, near: 0, far: 0 };
  const distances = corners.map((c) => Math.hypot(c.x - from.x, c.y - from.y));
  return { coverage: (hi - lo) / sliceWidthDeg, near: Math.min(...distances), far: Math.max(...distances) };
}

/**
 * Spread echo power sideways with a bell-shaped beam pattern `beamBins` wide.
 * Each listening beam ADDS UP everything inside its width (peak weight 1),
 * which is why wide, blurry beams also collect more seafloor clutter.
 */
function smearAcrossBearing(
  power: Float64Array,
  bins: number,
  rangeBins: number,
  beamBins: number,
  narrow: boolean,
): Float64Array {
  const sigma = beamBins / 2.355; // a beam's width is measured at half power
  const reach = Math.ceil(sigma * 3);
  const weights: number[] = [];
  for (let k = -reach; k <= reach; k++) weights.push(Math.exp(-0.5 * (k / sigma) ** 2));
  const out = new Float64Array(power.length);
  for (let bin = 0; bin < bins; bin++) {
    for (let k = -reach; k <= reach; k++) {
      let src = bin + k;
      if (narrow && (src < 0 || src >= bins)) continue;
      src = ((src % bins) + bins) % bins;
      const w = weights[k + reach];
      const from = src * rangeBins;
      const to = bin * rangeBins;
      for (let r = 0; r < rangeBins; r++) out[to + r] += power[from + r] * w;
    }
  }
  return out;
}
