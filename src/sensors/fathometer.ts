/**
 * fathometer.ts — the echo sounder: how much water is under the keel.
 *
 * Plain-language summary:
 *   A small ping pointed down from the keel. Like a real echo sounder, its
 *   sound spreads out in a cone (FATHOMETER.beamWidthDeg across), so it
 *   lights up a circle of seafloor that grows with depth: about 0.54 m wide
 *   for every metre of water under you. The first echo to come back is the
 *   NEAREST thing anywhere in that circle, and the sounder shows that
 *   distance as the depth. So:
 *     - over flat bottom it reads the depth straight down;
 *     - on a slope it reads the shallower, up-slope side;
 *     - a rock or the wreck a little off to the side shows up as "shallower
 *       than expected" before you are right over it.
 *   That is how real single-beam sounders behave (the "least depth in the
 *   footprint"), and why survey ships use them to find shoals.
 *
 *   It measures the REAL seafloor (rocks and wreck included), never the
 *   chart; the chart's own depth is a separate gauge.
 *
 *   It is quiet compared with the main sonar, but it is still a ping, so
 *   every sounding is recorded in the world as a (small) loud sound that
 *   others could hear.
 *
 * Sources for the beam width (see also docs/sources-and-proofs.md):
 *   - Navigation echo sounders use roughly 6 to 35 degrees: the Furuno
 *     FE-700 is 35 deg at 50 kHz and 6 deg at 200 kHz
 *     (https://www.instructionsmanuals.com/sites/default/files/2019-06/Furuno-FE700-en.pdf).
 *   - Beam width of a round transducer is about 60 x wavelength / diameter
 *     degrees, and the footprint diameter is 2 x depth x tan(half the beam)
 *     (IHO C-13 Manual on Hydrography, chapter 3, sections 4.2 and 4.5:
 *     https://iho.int/uploads/user/pubs/cb/c-13/english/C_13_Chapter_3_December2010.pdf).
 *     At our 12 kHz (wavelength 0.125 m) a 0.25 m transducer gives 30 deg.
 */

import type { Vessel, World } from "../world/index.ts";

/** Fathometer source level, pitch, sounding interval and beam width (full angle, degrees). */
export const FATHOMETER = { levelDb: 190, frequencyHz: 12_000, intervalSeconds: 2, beamWidthDeg: 30 } as const;

/** Rings and directions sampled across the footprint (plus the point straight down). */
const RINGS = 8;
/** Directions sampled around each ring. */
const DIRECTIONS = 24;

/** One measurement of the water under you. */
export interface Sounding {
  timeSeconds: number;
  /** Distance from the keel to the nearest echo in the beam, metres: what the sounder shows. */
  underKeelMetres: number;
  /** Depth the sounder implies for the bottom (keel depth + under keel), metres. */
  bottomDepthMetres: number;
  /** How far sideways (metres) the nearest echo was from straight below; 0 = right under you. */
  echoOffsetMetres: number;
  /** What gave the nearest echo. */
  echoFrom: "seafloor" | "wreck";
}

/** One point on the bottom (or a wreck) that the beam could hear. */
interface Echo {
  dx: number;
  dy: number;
  depth: number;
  from: Sounding["echoFrom"];
}

/** The echo sounder. Each call to sound() sends one small ping down. */
export class Fathometer {
  /** The hidden world, for the real seafloor and wrecks. */
  private readonly world: World;
  /** Your own sub. */
  private readonly own: Vessel;
  /** Recent soundings, oldest first (about 10 minutes at one per 2 s). */
  readonly history: Sounding[] = [];

  /** Fit an echo sounder to a vessel in the world. */
  constructor(world: World, ownVesselId: string) {
    this.world = world;
    this.own = world.getVessel(ownVesselId);
  }

  /** Take one sounding. */
  sound(): Sounding {
    const { world, own } = this;
    world.addTransient({
      sourceId: own.id,
      kind: "fathometer",
      levelDb: FATHOMETER.levelDb,
      frequencyHz: FATHOMETER.frequencyHz,
    });
    const keel = own.depth + own.performance.keelOffsetMetres;
    const best = nearestEcho(world, own.x, own.y, keel);
    const sounding: Sounding = {
      timeSeconds: world.timeSeconds,
      underKeelMetres: best.range,
      bottomDepthMetres: keel + best.range,
      echoOffsetMetres: Math.hypot(best.echo.dx, best.echo.dy),
      echoFrom: best.echo.from,
    };
    this.history.push(sounding);
    // Keep the newest 300.
    if (this.history.length > 300) this.history.shift();
    return sounding;
  }
}

/** Depth of whatever is at (x, y): the top of a wreck if one lies there, else the seafloor. */
function depthHere(world: World, x: number, y: number): { depth: number; from: Sounding["echoFrom"] } {
  const wreck = world.wrecks.find((w) => w.contains(x, y));
  return wreck ? { depth: wreck.topDepth, from: "wreck" } : { depth: world.terrain.depthAt(x, y), from: "seafloor" };
}

/**
 * The nearest echo inside the beam from a transducer at (x, y, keelDepth).
 * Exported for the tests and the proof suite.
 *
 * Only points within the cone count: a point h metres to the side must be at
 * least h / tan(half beam) below the keel. The point straight down is always
 * in the cone, so nothing farther than it can win; that bounds the search to
 * a circle of radius (straight-down range) x tan(half beam).
 */
export function nearestEcho(
  world: World,
  x: number,
  y: number,
  keelDepth: number,
): { range: number; echo: Echo; footprintRadius: number } {
  const tanHalf = Math.tan(((FATHOMETER.beamWidthDeg / 2) * Math.PI) / 180);
  // Start with the point straight down. Anything nearer inside the cone will replace it.
  const below = depthHere(world, x, y);
  let best: Echo = { dx: 0, dy: 0, depth: below.depth, from: below.from };
  let bestRange = Math.max(0, below.depth - keelDepth);
  const footprintRadius = bestRange * tanHalf;
  const candidates: Echo[] = [];
  for (let ring = 1; ring <= RINGS; ring++) {
    const r = (footprintRadius * ring) / RINGS;
    for (let k = 0; k < DIRECTIONS; k++) {
      // Every other ring is turned by half a step, so the points don't line up in spokes with gaps between.
      const a = (2 * Math.PI * (k + (ring % 2) * 0.5)) / DIRECTIONS;
      const dx = r * Math.sin(a);
      const dy = r * Math.cos(a);
      const here = depthHere(world, x + dx, y + dy);
      candidates.push({ dx, dy, depth: here.depth, from: here.from });
    }
  }
  // A wreck smaller than the sample spacing: also try its point nearest to straight below.
  for (const wreck of world.wrecks) {
    // Where we are in the hull's own frame, clamped onto the hull: its nearest point to us.
    const p = wreck.local(x, y);
    const along = Math.max(-wreck.spec.lengthMetres / 2, Math.min(wreck.spec.lengthMetres / 2, p.along));
    const across = Math.max(-wreck.spec.beamMetres / 2, Math.min(wreck.spec.beamMetres / 2, p.across));
    // Back to the map (the inverse of Wreck.local), then as an offset from us.
    const h = (wreck.spec.headingDeg * Math.PI) / 180;
    const ax = Math.sin(h);
    const ay = Math.cos(h);
    const dx = wreck.x + along * ax + across * ay - x;
    const dy = wreck.y + along * ay - across * ax - y;
    if (Math.hypot(dx, dy) <= footprintRadius) candidates.push({ dx, dy, depth: wreck.topDepth, from: "wreck" });
  }
  for (const c of candidates) {
    const down = c.depth - keelDepth;
    const side = Math.hypot(c.dx, c.dy);
    if (down <= 0 || side > down * tanHalf + 1e-9) continue; // outside the cone
    const range = Math.hypot(side, down);
    if (range < bestRange) {
      bestRange = range;
      best = c;
    }
  }
  return { range: bestRange, echo: best, footprintRadius };
}
