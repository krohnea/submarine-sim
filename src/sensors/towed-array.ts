/**
 * towed-array.ts — the towed array: a long line of hydrophones trailed far
 * behind your sub on a cable.
 *
 * Plain-language summary:
 *   Streaming it takes a few minutes. Once it is out and straight it hears
 *   much better than the hull array, for reasons the simulation works out:
 *     - it is long. A longer line picks out one direction better: its gain
 *       grows as 10 log10(length), and its beams get narrower
 *     - it is far from your own machinery and propeller, so your own noise
 *       reaches it spread thin, and it has no blind zone behind you
 *   What it costs, also worked out here:
 *     - LEFT OR RIGHT? A straight line of hydrophones hears the same thing
 *       from both sides. Every contact shows twice: on its real bearing and
 *       on the mirror image across the array. Turn, and the real one stays
 *       where it was while the mirror image jumps.
 *     - TURNS. The array follows in your track like a train on rails, so for
 *       minutes after you turn it still points along the old course, then it
 *       is bent while it goes round the corner. Sound added up along a bent
 *       line no longer lines up, and the array goes deaf until it is straight.
 *     - SPEED. Water rushing past the hydrophones makes noise, about 2 dB
 *       more for every knot, worst at low pitches. Below 2 knots the array
 *       droops. Above 18 knots it must not be out at all.
 *     - Its bearings are blurred near its two ends (ahead and astern).
 *
 *   Everything is measured from the middle of the ARRAY, several hundred
 *   metres behind the sub, so bearing marks start there too.
 *
 *   Sources:
 *     - Barbagelata, Guerrini and Troiano 2008, "Thirty years of towed arrays
 *       at NURC", Oceanography 21(2):24-33: beam width = 51 x wavelength /
 *       length; useful only when straight; left/right ambiguity; a longer
 *       cable puts the array farther from the ship's own noise, by spherical
 *       spreading
 *     - Felisberto and Jesus 1996, "Beamforming of deformed towed array",
 *       IEE Proc. Radar Sonar Navig. 143(3):210-215: a real array 156 m long;
 *       compasses along it read delayed copies of the ship's course; output
 *       falls sharply in turns
 *     - Beerens and van IJsselmuide (TNO), "Nature and causes of flow-induced
 *       noise on a sonar with a towed triplet array receiver": flow noise
 *       about 2 dB per knot, a little above sea state 1 at 15 knots, falling
 *       30 dB per tenfold rise in pitch above 200-300 Hz
 *     - Orfanidis, "Electromagnetic Waves and Antennas", ch. 23: beam width
 *       when steered off the side of the line, and at its ends
 *     - General Dynamics towed array sheet: 18 knots operating limit
 *
 *   Simplified, with the reason:
 *     - Gain is given relative to the hull array's single number: the hull
 *       array's 5° beam is that of a line about 16 m long, so a 156 m line
 *       gains 10 log10(156 / 16) = 10 dB more. Both would lose gain at low
 *       pitches in the same proportion; the game leaves that out for both.
 *     - Hydrophones are taken to be close enough together at every pitch.
 *     - The listening beam (narrowband, sound) is 5° wide for either array.
 *     - The array rides at the depth you were at when you passed that spot.
 *       A real cable also hangs a little, more so when slow.
 *     - Reeling speed (2 m/s), cable length and the 2-knot limit are the
 *       game's own choices: no published figure was found.
 */

import {
  degToRad,
  headingDifference,
  normalizeHeading,
  SeaSurface,
  type Position,
  type SoundSource,
  type Vessel,
  type World,
} from "../world/index.ts";
import {
  ACOUSTICS,
  addDecibels,
  ambientBandLevelDb,
  BAND_CENTRE_HZ,
  rainRiseDb,
  transmissionLossDb,
} from "./acoustics.ts";
import {
  BEARING_BINS,
  budgetOf,
  gaussian,
  halfAngleOf,
  spreadLossDb,
  type NoiseBudget,
  type SonarArray,
  type SonarSweep,
} from "./sonar-array.ts";

/** Fixed facts about the towed array and its winch. */
export const TOWED_ARRAY = {
  /** Cable between the sub and the first hydrophone, and the hydrophone section itself, metres. */
  cableMetres: 500,
  arrayMetres: 156,
  /** How fast the winch pays out and reels in, metres per second. */
  winchMps: 2,
  /** Slower than this the array droops: it can't be streamed, and hears nothing useful. */
  minKnots: 2,
  /** Faster than this the array must be aboard. */
  maxKnots: 18,
  /** Sound speed used for wavelengths, m/s. */
  soundSpeed: 1_500,
  /** Hydrophone positions used to work out how much a bend costs. */
  bendSamples: 40,
  /** A bend can't cost more than this, dB. */
  maxBendLossDb: 30,
  /** Bent enough to lose this much at mid-band: the panel says "bent", dB. */
  bentDb: 6,
  /** Flow noise: level compared with sea-state-1 noise at the reference pitch and speed, and its slopes. */
  flow: { aboveSeaState1Db: 1, atKnots: 15, atHz: 2_070, dbPerKnot: 2, dbPerDecade: 30, flatBelowHz: 250 },
} as const;

/** Length of a line whose beam is as wide as the hull array's (51 x wavelength / width in degrees), metres. */
export const HULL_EQUIVALENT_METRES = (51 * TOWED_ARRAY.soundSpeed) / BAND_CENTRE_HZ / ACOUSTICS.beamWidthDeg;

/** Sea-state-1 noise per hertz at the reference pitch, dB re 1 µPa²/Hz. */
const SEA_STATE_1_DB = new SeaSurface(1).ambientNoiseDb(TOWED_ARRAY.flow.atHz, 50);

/** Noise of water flowing past the hydrophones, in a 1 Hz slice at a pitch, dB re 1 µPa²/Hz. */
export function flowNoisePerHzDb(speedKnots: number, hz: number): number {
  const f = TOWED_ARRAY.flow;
  if (speedKnots <= 0) return -Infinity;
  const atReference = SEA_STATE_1_DB + f.aboveSeaState1Db + f.dbPerKnot * (speedKnots - f.atKnots);
  return atReference - f.dbPerDecade * Math.log10(Math.max(hz, f.flatBelowHz) / f.atHz);
}

/** The same noise added up over the whole listening band, dB. */
export function flowNoiseBandDb(speedKnots: number): number {
  if (speedKnots <= 0) return -Infinity;
  const { bandLowHz: low, bandHighHz: high } = ACOUSTICS;
  const steps = 40;
  let power = 0;
  for (let i = 0; i < steps; i++) {
    const f0 = low * (high / low) ** (i / steps);
    const f1 = low * (high / low) ** ((i + 1) / steps);
    power += 10 ** (flowNoisePerHzDb(speedKnots, Math.sqrt(f0 * f1)) / 10) * (f1 - f0);
  }
  return 10 * Math.log10(power);
}

/**
 * Width (degrees) of the array's beam pointed `offAxisDeg` from its line
 * (90 = straight out to the side): narrowest to the side, wide at the ends.
 */
export function towedBeamWidthDeg(lengthMetres: number, hz: number, offAxisDeg: number): number {
  const wavelength = TOWED_ARRAY.soundSpeed / hz;
  const broadside = (51 * wavelength) / lengthMetres;
  const endfire = 2 * Math.sqrt(degToRad(broadside)) * (180 / Math.PI);
  return Math.min(endfire, broadside / Math.max(1e-6, Math.abs(Math.sin(degToRad(offAxisDeg)))));
}

/** What the array is doing: aboard, being paid out, all out, or being reeled in. */
export type ArrayState = "stowed" | "streaming" | "out" | "recovering";

/** One point of the track the array follows, relative to where the sub started, through the water. */
interface TrackPoint {
  /** Distance travelled through the water, metres. */
  along: number;
  x: number;
  y: number;
  depth: number;
}

/** Spacing of the kept track points, metres. */
const TRACK_STEP = 4;

/**
 * The towed array: the winch, the shape the array takes in the water, and what it hears. It keeps a record of
 * the sub's path, because the array follows that path.
 */
export class TowedArray implements SonarArray {
  /** The hidden world it listens to. */
  private readonly world: World;
  /** Your own sub, which tows it. */
  private readonly own: Vessel;
  /** Where random numbers come from. Tests use a fixed sequence. */
  private readonly random: () => number;
  /** Length of cable between the sub and the hydrophones, metres. */
  readonly cableMetres: number;
  /** Length of the hydrophone section, metres. */
  readonly arrayMetres: number;
  /** What the winch has done with it so far. */
  state: ArrayState = "stowed";
  /** How much cable and array is in the water, metres. */
  paidOutMetres = 0;
  /** Oldest first. Positions are through the water, so the current (which carries everything along) drops out. */
  private readonly track: TrackPoint[] = [];
  /** The sub's own place on the track: the newest point. */
  private head: TrackPoint;
  /** The array's shape at the last moment it was asked for, so it is worked out once per moment. */
  private shapeCache: { at: number; shape: ArrayShape } | null = null;
  /** Sea noise across the band, by whole metres of depth, so each depth is only worked out once. */
  private readonly ambientByDepth = new Map<number, number>();

  /**
   * Fit the array to a sub. It starts wound in. A straight track is laid out behind the sub so there is
   * something for the array to follow if it is streamed at once.
   */
  constructor(world: World, own: Vessel, random: () => number = Math.random) {
    this.world = world;
    this.own = own;
    this.random = random;
    const spec = world.scenario.towedArray ?? TOWED_ARRAY;
    this.cableMetres = spec.cableMetres;
    this.arrayMetres = spec.arrayMetres;
    // The sub came straight here on its starting heading.
    const h = degToRad(own.headingDeg);
    this.head = { along: 0, x: 0, y: 0, depth: own.depth };
    for (let back = this.fullLength + TRACK_STEP; back > 0; back -= TRACK_STEP)
      this.track.push({ along: -back, x: -Math.sin(h) * back, y: -Math.cos(h) * back, depth: own.depth });
    this.track.push({ ...this.head });
  }

  /** Cable and array together, metres. */
  get fullLength(): number {
    return this.cableMetres + this.arrayMetres;
  }

  /** Can it be paid out right now? (It needs the sub moving, but not too fast.) */
  get canStream(): boolean {
    return this.own.speedKnots >= TOWED_ARRAY.minKnots && this.own.speedKnots <= TOWED_ARRAY.maxKnots;
  }

  /** Is any of it outside the hull? */
  get inWater(): boolean {
    return this.state !== "stowed";
  }

  /** All out, and moving fast enough to stay straight behind you. */
  get listening(): boolean {
    return this.state === "out" && this.own.speedKnots >= TOWED_ARRAY.minKnots;
  }

  /** Pay the array out, or go on paying out one being reeled in. False if the sub's speed is wrong for it. */
  stream(): boolean {
    if (!this.canStream) return false;
    if (this.state === "stowed" || this.state === "recovering") this.state = "streaming";
    return true;
  }

  /** Reel the array in. */
  recover(): void {
    if (this.inWater) this.state = "recovering";
  }

  /** Move on by `dt` seconds: follow the sub's track and run the winch. */
  update(dt: number): void {
    const { own, head } = this;
    // Move the head of the track with the sub. (Through the water: the current carries sub and array alike.)
    const h = degToRad(own.headingDeg);
    const moved = own.speedMps * dt;
    head.along += moved;
    head.x += Math.sin(h) * moved;
    head.y += Math.cos(h) * moved;
    head.depth = own.depth;
    // Drop a point every few metres, and forget those already behind the end of the array.
    if (head.along - this.track[this.track.length - 1].along >= TRACK_STEP) {
      this.track.push({ ...head });
      while (this.track.length > 2 && this.track[1].along < head.along - this.fullLength) this.track.shift();
    }
    // The winch: paying out only within its safe speeds, winding in at any speed.
    if (this.state === "streaming" && this.canStream) {
      this.paidOutMetres = Math.min(this.fullLength, this.paidOutMetres + TOWED_ARRAY.winchMps * dt);
      if (this.paidOutMetres >= this.fullLength) this.state = "out";
    } else if (this.state === "recovering") {
      this.paidOutMetres = Math.max(0, this.paidOutMetres - TOWED_ARRAY.winchMps * dt);
      if (this.paidOutMetres <= 0) this.state = "stowed";
    }
  }

  /** The point `back` metres behind the sub along its track, relative to the sub (metres east, north) and its depth. */
  private behind(back: number): { x: number; y: number; depth: number } {
    // Halving search: look at the middle of the list, keep the half that holds the distance, repeat.
    const along = this.head.along - back;
    let lo = 0;
    let hi = this.track.length - 1;
    while (hi - lo > 1) {
      const mid = (lo + hi) >> 1;
      if (this.track[mid].along <= along) lo = mid;
      else hi = mid;
    }
    const a = this.track[lo];
    // Past the newest stored point, the track runs on to the sub itself.
    const b = along > this.track[hi].along ? this.head : this.track[hi];
    const from = along > this.track[hi].along ? this.track[hi] : a;
    const t = b.along > from.along ? Math.min(1, Math.max(0, (along - from.along) / (b.along - from.along))) : 0;
    return {
      x: from.x + (b.x - from.x) * t - this.head.x,
      y: from.y + (b.y - from.y) * t - this.head.y,
      depth: from.depth + (b.depth - from.depth) * t,
    };
  }

  /** Points along the cable and array in the water, sub first, relative to the sub (for drawing it). */
  line(points = 30): { x: number; y: number; depth: number; hydrophones: boolean }[] {
    return Array.from({ length: points }, (_, i) => {
      const back = (this.paidOutMetres * i) / (points - 1);
      return { ...this.behind(back), hydrophones: back >= this.paidOutMetres - this.arrayMetres };
    });
  }

  /** Where the array is, which way it points and how bent it is (worked out once per moment). */
  get shape(): ArrayShape {
    const now = this.world.timeSeconds;
    if (this.shapeCache?.at === now) return this.shapeCache.shape;
    const n = TOWED_ARRAY.bendSamples;
    const pts = Array.from({ length: n }, (_, i) => this.behind(this.cableMetres + (this.arrayMetres * i) / (n - 1)));
    const cx = pts.reduce((s, p) => s + p.x, 0) / n;
    const cy = pts.reduce((s, p) => s + p.y, 0) / n;
    // The straight line that fits the hydrophones best (its direction is where they spread most).
    let xx = 0;
    let yy = 0;
    let xy = 0;
    for (const p of pts) {
      xx += (p.x - cx) ** 2;
      yy += (p.y - cy) ** 2;
      xy += (p.x - cx) * (p.y - cy);
    }
    const lean = 0.5 * Math.atan2(2 * xy, yy - xx); // angle from north toward east
    let headingDeg = normalizeHeading((lean * 180) / Math.PI);
    // Point it from tail to head.
    const headward = (pts[0].x - pts[n - 1].x) * Math.sin(lean) + (pts[0].y - pts[n - 1].y) * Math.cos(lean);
    if (headward < 0) headingDeg = normalizeHeading(headingDeg + 180);
    const a = degToRad(headingDeg);
    // Each hydrophone's place along that line, and how far it sits off it (to the right).
    const offsets = pts.map((p) => ({
      along: (p.x - cx) * Math.sin(a) + (p.y - cy) * Math.cos(a),
      right: (p.x - cx) * Math.cos(a) - (p.y - cy) * Math.sin(a),
    }));
    const ideal = offsets.map((_, i) => this.arrayMetres * (0.5 - i / (n - 1)));
    const shape = {
      x: cx,
      y: cy,
      depth: pts.reduce((s, p) => s + p.depth, 0) / n,
      headingDeg,
      errors: offsets.map((o, i) => ({ along: o.along - ideal[i], right: o.right })),
    };
    this.shapeCache = { at: now, shape };
    return shape;
  }

  /** Where the middle of the array truly is. */
  get listener(): Position & { id: string } {
    const s = this.shape;
    const x = this.own.x + s.x;
    const y = this.own.y + s.y;
    // The name lets the sound-path tracer keep its work from one moment to the next.
    return { id: "towed-array", x, y, depth: Math.max(0, Math.min(s.depth, this.world.terrain.depthAt(x, y) - 2)) };
  }

  /**
   * How much a bend costs (dB) for sound from a true bearing: the signals of
   * all the hydrophones are added up as if the line were straight, and those
   * from hydrophones out of place no longer line up.
   */
  bendLossDb(trueBearingDeg: number, hz: number = BAND_CENTRE_HZ): number {
    const s = this.shape;
    const off = degToRad(headingDifference(s.headingDeg, trueBearingDeg));
    const pitches = [0.8, 0.9, 1, 1.1, 1.2]; // a little either side, so one pitch's fluke doesn't show
    let power = 0;
    for (const p of pitches) {
      // k says how many radians a wave turns through per metre. Each hydrophone out of place is out of step by its
      // distance times k. Adding up arrows pointing every which way gives a short arrow: that is the loss.
      const k = (2 * Math.PI * hz * p) / TOWED_ARRAY.soundSpeed;
      let re = 0;
      let im = 0;
      for (const e of s.errors) {
        const phase = k * (e.along * Math.cos(off) + e.right * Math.sin(off));
        re += Math.cos(phase);
        im += Math.sin(phase);
      }
      power += (re * re + im * im) / s.errors.length ** 2 / pitches.length;
    }
    return Math.min(TOWED_ARRAY.maxBendLossDb, -10 * Math.log10(Math.max(1e-9, power)));
  }

  /** Too bent to use? (Judged straight out to the side, where a bend hurts most.) */
  get bent(): boolean {
    return this.bendLossDb(this.shape.headingDeg + 90) > TOWED_ARRAY.bentDb;
  }

  /**
   * How much it favours one direction, dB: the hull array's figure plus 10 log10 of how many times longer
   * this line is.
   */
  get arrayGainDb(): number {
    return ACOUSTICS.arrayGainDb + 10 * Math.log10(this.arrayMetres / HULL_EQUIVALENT_METRES);
  }

  /** How much your own noise fades on its way to the array: spherical spreading, dB. */
  private get ownNoiseLossDb(): number {
    return 20 * Math.log10(this.cableMetres + this.arrayMetres / 2);
  }

  /**
   * The noise it hears through: the sea at its own depth, rain above it, your sub's noise from a cable's
   * length away, and water rushing past.
   */
  noiseBudget(): NoiseBudget {
    const ship = this.own.noiseSignature(this.world.water).broadbandDb - this.ownNoiseLossDb;
    const ambient = this.ambientDb();
    const rain = rainRiseDb(this.world, this.listener, ambient);
    return budgetOf(ambient, rain, addDecibels(ship, flowNoiseBandDb(this.own.speedKnots)));
  }

  /** Sea noise across the band at the array's depth. */
  private ambientDb(): number {
    const key = Math.round(this.shape.depth);
    let level = this.ambientByDepth.get(key);
    if (level === undefined) this.ambientByDepth.set(key, (level = ambientBandLevelDb(this.world, key)));
    return level;
  }

  /** Your own noise in one 1 Hz slice at a pitch: machinery from ahead, plus the flow of water. */
  ownNoisePerHzDb(hz: number): number {
    const band = 10 * Math.log10(ACOUSTICS.bandHighHz - ACOUSTICS.bandLowHz);
    const ship = this.own.noiseSignature(this.world.water).broadbandDb - this.ownNoiseLossDb - band;
    return addDecibels(ship, flowNoisePerHzDb(this.own.speedKnots, hz));
  }

  /** Loss from being bent. While drooping or not fully out it is the largest loss allowed. */
  directionLossDb(trueBearingDeg: number, hz?: number): number {
    // Drooping, it hears next to nothing.
    return this.listening ? this.bendLossDb(trueBearingDeg, hz) : TOWED_ARRAY.maxBendLossDb;
  }

  /**
   * A straight line can't tell left from right, so a sound seems to come from its real bearing and from the
   * mirror image on the other side of the line.
   */
  bearingsHeard(trueBearingDeg: number): number[] {
    return [trueBearingDeg, normalizeHeading(2 * this.shape.headingDeg - trueBearingDeg)];
  }

  /**
   * How far a source stands above the noise on the beam pointed at it, dB. The same sonar equation as the
   * hull array, with this array's own numbers.
   */
  signalExcessDb(source: SoundSource): number {
    const path = this.world.soundPath(this.listener, source);
    return (
      source.noiseSignature(this.world.water).broadbandDb -
      transmissionLossDb(path) -
      this.noiseBudget().totalDb +
      this.arrayGainDb +
      ACOUSTICS.processingGainDb -
      this.directionLossDb(path.bearingDeg) -
      spreadLossDb(halfAngleOf(source, this.listener), this.drawnWidthDeg(path.bearingDeg))
    );
  }

  /** Width of one beam as the waterfall draws it: it shows whole degrees, so a finer beam than 1.5° can't be drawn. */
  private drawnWidthDeg(trueBearingDeg: number): number {
    const off = headingDifference(this.shape.headingDeg, trueBearingDeg);
    return Math.max(1.5, towedBeamWidthDeg(this.arrayMetres, BAND_CENTRE_HZ, off));
  }

  /** One waterfall line. Each contact appears on both sides of the array, and your own sub ahead of it. */
  sweep(): SonarSweep {
    const levels = new Float32Array(BEARING_BINS);
    const { listener, own, world, shape } = this;
    const streaks: { bearing: number; excess: number; width: number; half: number }[] = [];
    const add = (bearingDeg: number, excess: number, half = 0) => {
      const width = this.drawnWidthDeg(bearingDeg);
      for (const bearing of this.bearingsHeard(bearingDeg)) streaks.push({ bearing, excess, width, half });
    };
    for (const v of world.soundSources)
      if (v !== own) add(world.soundPath(listener, v).bearingDeg, this.signalExcessDb(v), halfAngleOf(v, listener));
    // Your own sub, heard like any other ship, at the forward end.
    const toOwn = normalizeHeading((Math.atan2(-shape.x, -shape.y) * 180) / Math.PI);
    add(
      toOwn,
      own.noiseSignature(world.water).broadbandDb -
        this.ownNoiseLossDb -
        this.noiseBudget().totalDb +
        this.arrayGainDb +
        ACOUSTICS.processingGainDb -
        this.directionLossDb(toOwn),
    );
    // Go round the compass. Each direction gets flickering background, plus every streak near enough to reach it.
    for (let bin = 0; bin < BEARING_BINS; bin++) {
      const bearing = bin + 0.5;
      const parts = [gaussian(this.random) * 1.5];
      for (const s of streaks) {
        const off = Math.max(0, Math.abs(headingDifference(s.bearing, bearing)) - s.half);
        if (off > s.width * 3) continue;
        parts.push(s.excess - 12 * (off / s.width) ** 2 + gaussian(this.random) * 1.5);
      }
      levels[bin] = addDecibels(...parts);
    }
    return { timeSeconds: world.timeSeconds, levels, ownHeadingDeg: own.headingDeg };
  }

  /** How long until the hydrophones are all on the sub's present course, if it holds it and its speed, seconds. */
  secondsToStraighten(): number {
    // Look back from the sub for the last place it was more than 2° off its present heading.
    const back = (() => {
      const { track, head } = this;
      for (let i = track.length - 1; i > 0; i--) {
        const dx = track[i].x - track[i - 1].x;
        const dy = track[i].y - track[i - 1].y;
        const heading = normalizeHeading((Math.atan2(dx, dy) * 180) / Math.PI);
        if (Math.abs(headingDifference(heading, this.own.headingDeg)) > 2) return head.along - track[i].along;
      }
      return this.fullLength;
    })();
    const left = this.fullLength - back;
    return left <= 0 ? 0 : left / Math.max(0.1, this.own.speedMps);
  }
}

/** The hydrophone section as a whole, placed relative to the sub. */
export interface ArrayShape {
  /** Its middle: metres east and north of the sub, and its depth. */
  x: number;
  y: number;
  depth: number;
  /** The way its line points (tail to head), true degrees. */
  headingDeg: number;
  /** How far each hydrophone is from where a straight array would have it, metres along the line and to its right. */
  errors: { along: number; right: number }[];
}
