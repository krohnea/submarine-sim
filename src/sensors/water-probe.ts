/**
 * water-probe.ts — throwaway probes that measure the water from the surface down.
 *
 * Plain-language summary:
 *   Sound bends with the water's layers, so a crew needs to know where the
 *   layer is TODAY, HERE. They launch a small probe from the sub. A float
 *   carries it up to the surface, lets it go, and the probe sinks, sending
 *   what it measures back up a hair-thin wire until the wire runs out or it
 *   hits the seafloor. Two kinds, as on real boats:
 *     - TEMPERATURE probe (an "expendable bathythermograph", XBT): measures
 *       temperature to 760 m. Sound speed is then worked out from it by
 *       assuming ordinary saltiness, so it is a close estimate.
 *     - SOUND-SPEED probe (XSV): measures the speed of sound itself, to
 *       850 m. More direct, and the boat carries fewer.
 *   A probe has no depth sensor. Depth is worked out from how long it has
 *   been falling, with a published formula, so it can be a few metres out.
 *
 *   What is real, and what is a game choice:
 *     - depths reached, the fall formula and the measuring errors come from
 *       the makers' sheets and published tests (ids in sources.ts:
 *       lockheed-ssxbt-2013, lockheed-xbt-xsv-2013, hanawa-1994, kizu-2011)
 *     - how fast the float rises is NOT published: RISE_MPS is our choice
 *     - the sound-speed probe is taken to fall like the temperature probe
 *
 *   The probe reads the hidden world's true water (World.waterField) at the
 *   place and time of launch, then adds its own small errors. The screens
 *   only ever see the result (ProbeReading). Where the water comes from does
 *   not matter to this file: hand-built and generated maps work the same.
 */

import { mackenzieSoundSpeed, type Vessel, type WaterColumn, type World } from "../world/index.ts";

/** The two kinds of probe: one measures temperature, the other measures the speed of sound directly. */
export type ProbeKind = "temperature" | "soundSpeed";

/** Fixed facts about the probes. */
export const PROBES = {
  /** Depth each kind can report to (m). */
  maxDepthMetres: { temperature: 760, soundSpeed: 850 } as Record<ProbeKind, number>,
  /** Fall formula: depth = a·t − b·t² (t in seconds since leaving the surface). Hanawa et al. */
  fallA: 6.691,
  fallB: 0.00225,
  /** How fast the float carries the probe up (m/s). No published figure found: a game choice. */
  riseMps: 3,
  /** Largest errors of any one probe (each probe gets its own fixed error within these). */
  temperatureErrorC: 0.1,
  soundSpeedErrorMps: 0.25,
  /** Depth error as a fraction of depth. */
  depthErrorFraction: 0.02,
  /** Saltiness assumed when turning temperature into sound speed (parts per thousand). */
  assumedSalinity: 35,
  /** Probes carried when a map does not say. */
  defaultStock: { temperature: 4, soundSpeed: 2 } as Record<ProbeKind, number>,
} as const;

/** One measured point. */
export interface ProbeSample {
  /** Depth worked out from the fall time (m). */
  depth: number;
  /** Measured temperature (deg C); null for a sound-speed probe. */
  temperature: number | null;
  /** Speed of sound (m/s): measured, or worked out from the temperature. */
  soundSpeed: number;
}

/** What the crew has from one probe. Grows while the probe falls. */
export interface ProbeReading {
  /** "P1", "P2"... in launch order. */
  label: string;
  kind: ProbeKind;
  /** Mission time of launch. */
  launchedSeconds: number;
  /** Where you THOUGHT you were at launch (dead reckoning): what the chart shows. */
  estimatedX: number;
  estimatedY: number;
  /** Where the probe really was. For scoring and the Debrief only, never for the screens. */
  trueX: number;
  trueY: number;
  phase: "rising" | "falling" | "done";
  /** Why it stopped, once done. */
  endedBy: "wire" | "seafloor" | null;
  /** One point per metre, from the surface down. */
  samples: ProbeSample[];
}

/** Depth (m) a probe has reached `t` seconds after leaving the surface. */
export function probeDepthAt(t: number): number {
  // Friction slows it a little as it unwinds its wire, which is what the second, subtracted part does.
  return PROBES.fallA * t - PROBES.fallB * t * t;
}

/** Seconds a probe takes to sink from the surface to `depth` metres. */
export function probeFallSeconds(depth: number): number {
  const { fallA: a, fallB: b } = PROBES;
  // The fall formula turned round (it is a quadratic equation) to give time from depth.
  return (a - Math.sqrt(a * a - 4 * b * depth)) / (2 * b);
}

/** The probe now in the water, with its private errors. */
interface ProbeInWater {
  reading: ProbeReading;
  column: WaterColumn;
  seafloorDepth: number;
  riseSeconds: number;
  ageSeconds: number;
  /** This probe's own fixed errors. */
  depthError: number;
  valueError: number;
}

/** The sub's stock of probes, the one in the water now, and everything measured so far. */
export class WaterProbes {
  /** Probes left aboard. */
  readonly stock: Record<ProbeKind, number>;
  /** Every probe launched, oldest first. */
  readonly readings: ProbeReading[] = [];
  /** The probe in the water now, or null. */
  private active: ProbeInWater | null = null;
  /** The hidden world, for the true water. */
  private readonly world: World;
  /** Your own sub, which launches them. */
  private readonly own: Vessel;
  /** Where random numbers come from (for each probe's own error). Tests use a fixed sequence. */
  private readonly random: () => number;

  /** Load the probes this map gives you, or the usual stock if it doesn't say. */
  constructor(world: World, own: Vessel, random: () => number = Math.random) {
    this.world = world;
    this.own = own;
    this.random = random;
    this.stock = { ...(world.scenario.probes ?? PROBES.defaultStock) };
  }

  /** The probe rising or falling now, or null. */
  get inWater(): ProbeReading | null {
    return this.active?.reading ?? null;
  }

  /** Can this kind be launched now? One probe at a time, while the stock lasts. */
  canLaunch(kind: ProbeKind): boolean {
    return this.active === null && this.stock[kind] > 0;
  }

  /** Launch a probe from the sub. `estimate` is where the crew thinks the sub is. Null if it can't be launched. */
  launch(kind: ProbeKind, estimate: { x: number; y: number }): ProbeReading | null {
    if (!this.canLaunch(kind)) return null;
    this.stock[kind]--;
    const { x, y, depth } = this.own;
    /** A random error between -limit and +limit. */
    const error = (limit: number) => (this.random() * 2 - 1) * limit;
    const reading: ProbeReading = {
      label: `P${this.readings.length + 1}`,
      kind,
      launchedSeconds: this.world.timeSeconds,
      estimatedX: estimate.x,
      estimatedY: estimate.y,
      trueX: x,
      trueY: y,
      phase: "rising",
      endedBy: null,
      samples: [],
    };
    // The water is measured where the sub truly is. The label on the chart goes where the crew thinks it is.
    this.readings.push(reading);
    this.active = {
      reading,
      column: this.world.waterAt(x, y),
      seafloorDepth: this.world.terrain.depthAt(x, y),
      riseSeconds: depth / PROBES.riseMps,
      ageSeconds: 0,
      depthError: error(PROBES.depthErrorFraction),
      valueError: error(kind === "temperature" ? PROBES.temperatureErrorC : PROBES.soundSpeedErrorMps),
    };
    return reading;
  }

  /** Move the probe in the water on by `dt` simulated seconds. */
  update(dt: number): void {
    const p = this.active;
    if (!p) return;
    p.ageSeconds += dt;
    const fallen = p.ageSeconds - p.riseSeconds;
    if (fallen < 0) return;
    const r = p.reading;
    r.phase = "falling";
    const reached = probeDepthAt(fallen);
    // One point for each whole metre passed since last time.
    for (let depth = r.samples.length; depth <= reached; depth++) {
      if (depth > PROBES.maxDepthMetres[r.kind]) return this.finish(p, "wire");
      // The formula says `depth`; this probe really falls a touch faster or slower.
      const trueDepth = depth * (1 + p.depthError);
      if (trueDepth >= p.seafloorDepth) return this.finish(p, "seafloor");
      r.samples.push(this.measure(p, depth, trueDepth));
    }
  }

  /**
   * What the probe reports at one depth. It reads the water where it really is, adds its own fixed error, and
   * (for a temperature probe) works out the speed of sound from the temperature.
   */
  private measure(p: ProbeInWater, depth: number, trueDepth: number): ProbeSample {
    if (p.reading.kind === "soundSpeed")
      return { depth, temperature: null, soundSpeed: p.column.soundSpeedAt(trueDepth) + p.valueError };
    const temperature = p.column.temperatureAt(trueDepth) + p.valueError;
    return { depth, temperature, soundSpeed: mackenzieSoundSpeed(temperature, PROBES.assumedSalinity, depth) };
  }

  /** Stop the probe: its wire ran out or it hit the bottom. The next one can now be launched. */
  private finish(p: ProbeInWater, why: "wire" | "seafloor"): void {
    p.reading.phase = "done";
    p.reading.endedBy = why;
    this.active = null;
  }
}
