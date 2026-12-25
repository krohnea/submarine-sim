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
 *     - high ground: a slope that climbs above the sub echoes like a wall, all
 *       the way up to an island's shore. Behind the shore there is nothing:
 *       sound can't pass through land
 *     - the bent sound paths: the ping's sound bends through the water
 *       layers and bounces off the seafloor and surface, exactly as a
 *       contact's noise does (src/world/rays.ts). Each ping traces a fan of
 *       paths along 24 compass sectors (narrower ones toward an island), so
 *       shadow zones, the surface duct and ridges in the way all show on the
 *       scope.
 *   This is the "active sonar equation", the echo version of the passive
 *   one in acoustics.ts: echo = source level - 2 x transmission loss
 *   + target strength, compared against the noise.
 *
 *   Reverberation: a ping also comes back from everything that scatters
 *   sound, as a haze that fades with range and can hide a weak echo:
 *     - bottom reverberation: the seafloor echoes described above
 *     - surface reverberation: waves echo the ping, more in strong wind
 *       (Chapman-Harris formula, see boundaries.ts)
 *     - volume reverberation: sea life in the water, strongest in the deep
 *       scattering layer (see scattering.ts)
 *
 *   The two pitches trade reach for detail, as on real sonars:
 *     low  (3.5 kHz): reaches far, but blurry: a wide beam and long pulse
 *     high (25 kHz):  fades within a couple of km, but sharp: shapes show
 *
 *   Whales and fish schools (world/sea-life.ts) echo too. A whale is a single
 *   blip, much weaker than a sub's; a school is a wide patch.
 *
 *   Every ping is also recorded in the world as a loud sound (a transient),
 *   because anyone listening can hear it.
 *
 *   Textbook pieces: traced transmission loss (spreading, bending, bounces,
 *   Thorp absorption), Lambert's rule for seafloor backscatter, range
 *   resolution = speed x pulse length / 2.
 *   Simplified: nearby objects still cast straight-line shadows (the
 *   sectors are 15 degrees wide, too coarse for a single rock).
 *   Tuned pieces: the single numbers in ACTIVE_SONAR (backscatter strengths
 *   are typical published values, rounded).
 */

import { addDecibels, ACOUSTICS } from "./acoustics.ts";
import {
  BOTTOM_TYPES,
  bearingTo,
  buildSlice,
  degToRad,
  gridEnergyAt,
  headingDifference,
  islandReach,
  surfaceBackscatterDb,
  traceEnergyGrid,
  volumeScatteringDb,
  type EnergyGrid,
  type Vessel,
  type World,
  type Wreck,
} from "../world/index.ts";

/** The two pitches a ping can use: low reaches far, high shows detail. */
export type PingBand = "low" | "high";
/** How loud the ping is. Louder reaches further, and is heard further away by others. */
export type PingPower = "low" | "medium" | "high";
/** Ping all round, or in one direction. */
export type PingBeam = "wide" | "narrow";

/** What the player has chosen for the next ping. */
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

/** Fixed facts about the active sonar. */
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
  /** Each ping traces sound paths along this many compass sectors. */
  sectors: 24,
  /** A sector with an island in it is cut into this many narrower ones, or the island's shadow would look far too wide. */
  islandSectorSplit: 5,
  /** Paths per sector fan, steepest angle (deg), and the grid the energy is spread on (m). */
  sectorRays: 121,
  sectorMaxAngleDeg: 70,
  fieldRangeStep: 100,
  fieldDepthStep: 10,
  /** Show reverberation (bottom echoes are always on; this adds surface and sea-life haze). */
  reverberation: true,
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

/** Echo strength of each seafloor material, in BOTTOM_TYPES order, so it can be looked up quickly by number. */
const BACKSCATTER_BY_TYPE = BOTTOM_TYPES.map((b) => ACTIVE_SONAR.backscatterDb[b.name]);

/** Random fading of echoes ("speckle"): real echo strength flickers like this. */
const speckle = (random: () => number) => -Math.log(Math.max(1e-9, random()));

/**
 * The active sonar. Call ping() and it works out the whole picture of echoes at once. The scope then reveals
 * it at the speed sound really travels.
 */
export class ActiveSonar {
  /** The hidden world the ping goes into. */
  private readonly world: World;
  /** Your own sub, which sends it. */
  private readonly own: Vessel;
  /** Where random numbers come from (for the flicker of echoes). Tests use a fixed sequence. */
  private readonly random: () => number;

  /** Fit the sonar to a vessel in the world. */
  constructor(world: World, ownVesselId: string, random: () => number = Math.random) {
    this.world = world;
    this.own = world.getVessel(ownVesselId);
    this.random = random;
  }

  /** Noise the echoes must beat, after the array's directional gain, dB. */
  effectiveNoiseDb(band: PingBand): number {
    const b = ACTIVE_SONAR.bands[band];
    // A short pulse is spread over a wider range of pitches, so its receiver must let more noise in.
    const bandwidth = 1 / b.pulseSeconds;
    const ambient = this.world.seaNoiseDb(b.frequencyHz, this.own) + 10 * Math.log10(bandwidth);
    const self = this.own.noiseSignature(this.world.water).broadbandDb - ACOUSTICS.hullIsolationDb;
    return addDecibels(ambient, self) - b.arrayGainDb;
  }

  /**
   * Trace the ping's sound along one compass sector: a grid of how much
   * energy reaches each range and depth (relative to 1 m from the sonar).
   */
  private sectorField(bearingDeg: number, frequencyHz: number, maxRange: number): EnergyGrid {
    const world = this.world;
    const own = this.own;
    // The far end of the slice: straight out on this bearing, as far as the scope shows.
    const far = {
      x: own.x + Math.sin(degToRad(bearingDeg)) * maxRange,
      y: own.y + Math.cos(degToRad(bearingDeg)) * maxRange,
      depth: own.depth,
    };
    const env = buildSlice(world.terrain, world.waterField, world.surface.waveHeightM, world.timeSeconds, own, far);
    let deepest = 0;
    for (const d of env.bottomDepths) deepest = Math.max(deepest, d);
    return traceEnergyGrid(
      env,
      own.depth,
      frequencyHz,
      { rangeStep: ACTIVE_SONAR.fieldRangeStep, depthStep: ACTIVE_SONAR.fieldDepthStep, maxRange, maxDepth: deepest },
      { rayCount: ACTIVE_SONAR.sectorRays, maxAngleDeg: ACTIVE_SONAR.sectorMaxAngleDeg, stepMetres: 25 },
    );
  }

  /** Is any land within reach in this compass sector? Each island counts as a circle that holds its whole coast. */
  private islandInSector(centreDeg: number, widthDeg: number, maxRange: number): boolean {
    return this.world.terrain.islands.some((island) => {
      const radius = islandReach(island, 0);
      const distance = Math.hypot(island.x - this.own.x, island.y - this.own.y);
      if (distance - radius > maxRange) return false;
      if (distance <= radius) return true;
      const halfWidthDeg = (Math.asin(radius / distance) * 180) / Math.PI;
      const bearing = bearingTo(this.own, { x: island.x, y: island.y, depth: 0 });
      return Math.abs(headingDifference(centreDeg, bearing)) <= halfWidthDeg + widthDeg / 2;
    });
  }

  /** One-way loss (dB) to a point, read from a sector's traced field. */
  private static fieldLossDb(field: EnergyGrid, range: number, depth: number): number {
    // Read just above the seafloor: the grid's own bottom line may differ a little from this exact spot.
    const col = Math.min(field.rangeCells - 1, Math.max(0, Math.floor(range / field.rangeStep)));
    const z = Math.max(0, Math.min(depth, field.bottom[col]) - 2);
    const e = gridEnergyAt(field, range, z);
    return e > 1e-25 ? -10 * Math.log10(e) : 250;
  }

  /**
   * Send one ping and work out every echo.
   *
   * The steps: (1) trace the ping's sound out along 24 compass sectors (five times as many toward an island); (2) work out the haze that comes back
   * from waves and sea life; (3) for each bearing, walk outward along the seafloor adding its echo, and any
   * wreck's; (4) add other vessels, whales and fish; (5) blur sideways by the width of a real beam; (6) turn
   * power into decibels above the noise.
   */
  ping(settings: PingSettings): PingResult {
    const band = ACTIVE_SONAR.bands[settings.band];
    const world = this.world;
    const terrain = world.terrain;
    const own = this.own;
    const narrow = settings.beam === "narrow";
    const sourceDb = ACTIVE_SONAR.powerDb[settings.power] + (narrow ? ACTIVE_SONAR.narrowBeamBonusDb : 0);
    world.addTransient({ sourceId: own.id, kind: "ping", levelDb: sourceDb, frequencyHz: band.frequencyHz });

    const noiseDb = this.effectiveNoiseDb(settings.band);
    // Two things closer together than half the pulse's length in the water blur into one, so there is no
    // point in finer cells than that.
    const resolution = (ACTIVE_SONAR.soundSpeed * band.pulseSeconds) / 2;
    const cell = Math.max(resolution, settings.rangeMetres / ACTIVE_SONAR.maxRangeBins);
    const rangeBins = Math.ceil(settings.rangeMetres / cell);
    const bins = band.bearingBins;
    const binWidthRad = degToRad(360 / bins);
    // Everything is added up as power, one number for each bearing slice and range cell.
    const power = new Float64Array(bins * rangeBins);
    const looked = new Uint8Array(bins);
    const gradStep = terrain.cellMetres / 2;

    // Trace the ping's sound along each compass sector this ping looks into.
    const sectorCount = ACTIVE_SONAR.sectors;
    const sectorWidth = 360 / sectorCount;
    const split = ACTIVE_SONAR.islandSectorSplit;
    // For each sector: its trace, or several side by side where there is an island, or null outside a narrow beam.
    const sectors: (EnergyGrid[] | null)[] = [];
    for (let k = 0; k < sectorCount; k++) {
      const centre = (k + 0.5) * sectorWidth;
      const inBeam =
        !narrow ||
        Math.abs(headingDifference(settings.steerDeg, centre)) <= ACTIVE_SONAR.narrowBeamWidthDeg / 2 + sectorWidth / 2;
      if (!inBeam) {
        sectors.push(null);
        continue;
      }
      const parts = this.islandInSector(centre, sectorWidth, settings.rangeMetres) ? split : 1;
      sectors.push(
        Array.from({ length: parts }, (_, i) =>
          this.sectorField((k + (i + 0.5) / parts) * sectorWidth, band.frequencyHz, settings.rangeMetres),
        ),
      );
    }
    // The traced sector a bearing falls in. Near the edge of a narrow beam that may be a neighbour.
    const fieldFor = (bearing: number): EnergyGrid => {
      const place = (((bearing % 360) + 360) % 360) / sectorWidth;
      const parts = sectors[Math.floor(place) % sectorCount] ?? sectors.find((f) => f !== null)!;
      return parts[Math.floor((place % 1) * parts.length)];
    };

    // Surface and volume reverberation per sector and range cell (worked out
    // once per sector, then shared by every bearing slice in it), as power
    // above the noise.
    const reverbDb = new Map<EnergyGrid, Float32Array>();
    if (ACTIVE_SONAR.reverberation) {
      const hour = world.waterField.hourOfDay(world.timeSeconds);
      const wind = world.surface.windKnots;
      // Echo strengths that don't depend on the sector: the waves' (by range) and the water's (by depth).
      const surfaceStrength = new Float64Array(rangeBins);
      for (let r = 0; r < rangeBins; r++) {
        const grazingDeg = (Math.atan2(own.depth, (r + 0.5) * cell) * 180) / Math.PI;
        surfaceStrength[r] = 10 ** (surfaceBackscatterDb(wind, band.frequencyHz, grazingDeg) / 10);
      }
      const volumeStrength: number[] = [];
      for (const field of sectors.flatMap((parts) => parts ?? [])) {
        for (let j = volumeStrength.length; j < field.depthCells; j++) {
          volumeStrength.push(
            10 ** (volumeScatteringDb(j * field.depthStep, hour, band.frequencyHz, world.scenario.scattering) / 10),
          );
        }
        // Volume reverberation per grid column: add up every depth slice of water.
        const columnVolume = new Float64Array(field.rangeCells);
        for (let col = 0; col < field.rangeCells; col++) {
          let sum = 0;
          for (let j = 0; j * field.depthStep < field.bottom[col] && j < field.depthCells; j++) {
            const e = field.energy[col * field.depthCells + j];
            sum += e * e * volumeStrength[j];
          }
          columnVolume[col] = sum * field.depthStep;
        }
        const out = new Float32Array(rangeBins);
        for (let r = 0; r < rangeBins; r++) {
          const h = (r + 0.5) * cell;
          const area = h * binWidthRad * cell;
          // Surface: energy just below the surface, out and back, times the waves' echo strength.
          const eSurface = gridEnergyAt(field, h, 1);
          const col = Math.min(field.rangeCells - 1, Math.floor(h / field.rangeStep));
          const power = (eSurface * eSurface * surfaceStrength[r] + columnVolume[col]) * area;
          // Stored as power above the noise, ready to add to the picture.
          out[r] = power > 0 ? 10 ** ((sourceDb + 10 * Math.log10(power) - noiseDb) / 10) : 0;
        }
        reverbDb.set(field, out);
      }
    }

    /** Add an echo (dB above noise) to a cell, with random fading: many small echoes overlapping make real ones twinkle. */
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
      const field = fieldFor(bearing);
      const reverb = reverbDb.get(field);
      if (reverb) {
        // Reverberation flickers ("speckle") like any echo.
        const base = bin * rangeBins;
        for (let r = 0; r < rangeBins; r++) power[base + r] += reverb[r] * speckle(this.random);
      }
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
        if (floor <= 0) break; // dry land: the sound stops at the shore, and everything beyond is hidden
        // Negative where the seafloor there is higher than the sub: that slope faces us like a wall.
        const dz = floor - own.depth;
        const slant = Math.hypot(h, dz);
        const depression = Math.atan2(dz, h);
        const visible = depression <= steepest + 1e-6;
        steepest = Math.min(steepest, depression);
        const area = h * binWidthRad * cell;
        const twoWay = 2 * ActiveSonar.fieldLossDb(field, h, floor);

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
    // The sound reaches them along the same bent paths their own noise uses.
    for (const target of world.vessels) {
      if (target === own) continue;
      const path = world.soundPath(own, target);
      const bin = Math.floor((path.bearingDeg / 360) * bins) % bins;
      if (!looked[bin]) continue;
      // 0 when seen end-on, 1 when seen square from the side.
      const square = Math.abs(Math.sin(degToRad(target.headingDeg - path.bearingDeg)));
      const targetStrength = 10 + 12 * square;
      addEcho(bin, path.slantRange, sourceDb - 2 * path.propagation.lossDb(band.frequencyHz) + targetStrength);
    }

    // Animals. A whale is one target, like a sub but weaker. A school is a
    // patch of echoing water at one depth: every cell of it sends some back.
    for (const animal of world.seaLife) {
      const echo = animal.kind.echo;
      if (echo?.kind === "body") {
        const path = world.soundPath(own, animal);
        const bin = Math.floor((path.bearingDeg / 360) * bins) % bins;
        if (!looked[bin]) continue;
        const square = Math.abs(Math.sin(degToRad(animal.headingDeg - path.bearingDeg)));
        const targetStrength = echo.endOnDb + (echo.broadsideDb - echo.endOnDb) * square;
        addEcho(bin, path.slantRange, sourceDb - 2 * path.propagation.lossDb(band.frequencyHz) + targetStrength);
      } else if (echo?.kind === "school") {
        const east = animal.x - own.x;
        const north = animal.y - own.y;
        for (let bin = 0; bin < bins; bin++) {
          if (!looked[bin]) continue;
          const bearing = ((bin + 0.5) * 360) / bins;
          const sx = Math.sin(degToRad(bearing));
          const sy = Math.cos(degToRad(bearing));
          // Where this slice's middle line enters and leaves the school's circle.
          const along = east * sx + north * sy;
          const halfSquared = animal.radiusMetres ** 2 - (east * sy - north * sx) ** 2;
          if (halfSquared <= 0) continue;
          const half = Math.sqrt(halfSquared);
          const field = fieldFor(bearing);
          const end = Math.min(settings.rangeMetres, along + half);
          for (let r = Math.max(0, Math.floor((along - half) / cell)); (r + 0.5) * cell < end; r++) {
            const h = (r + 0.5) * cell;
            const strength = echo.perSquareMetreDb + 10 * Math.log10(h * binWidthRad * cell);
            const loss = 2 * ActiveSonar.fieldLossDb(field, h, animal.depth);
            addEcho(bin, Math.hypot(h, animal.depth - own.depth), sourceDb - loss + strength);
          }
        }
      }
    }

    // Each listening beam is wider than one slice, so echoes smear sideways.
    const smeared = smearAcrossBearing(power, bins, rangeBins, band.beamWidthDeg / (360 / bins), narrow);

    // Finally, power back to decibels above the noise. The noise itself flickers, which is the scope's speckle.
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
  // The bell shape, worked out once.
  const weights: number[] = [];
  for (let k = -reach; k <= reach; k++) weights.push(Math.exp(-0.5 * (k / sigma) ** 2));
  const out = new Float64Array(power.length);
  for (let bin = 0; bin < bins; bin++) {
    for (let k = -reach; k <= reach; k++) {
      // Slices next to 000 also collect from those next to 359: the compass has no edge. (A narrow beam does.)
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
