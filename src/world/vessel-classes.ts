/**
 * vessel-classes.ts — the catalogue of vessel classes, each with RANGES
 * instead of single numbers, and the code that turns a class into one
 * particular ship.
 *
 * Plain-language summary:
 *   Real ships of the same class are never quite identical: engines are
 *   tuned differently, propellers wear, hulls foul. So a class here lists a
 *   range for each sound and handling value, and every ship in a mission
 *   picks its own exact values from inside those ranges. The picks come
 *   from the mission seed (see random.ts), so the same mission always gives
 *   the same ships: replays and bug reports match.
 *
 *   The in-game contact database shows these same ranges. A player
 *   identifies a contact the way real sonar crews do: by checking that what
 *   they measure (generator hum, blade count, shaft rate, engine firing
 *   rate) fits inside one class's ranges.
 *
 *   Some machinery can be switched off when quiet matters ("securable"
 *   tones). A vessel in its "quiet state" stops those tones and its
 *   machinery floor drops (see Vessel.quiet). Real submarines do this when
 *   they rig for quiet: nonessential machinery is shut down
 *   (https://en.wikipedia.org/wiki/Silent_running_(submarine)).
 *
 * Sources for each class are listed in the class itself (`sources`) and in
 * the Physics and sources doc. Class names are fictional on purpose; the
 * ship TYPES and their numbers are real.
 *
 * Sound levels: civilian levels are in our 300-3,000 Hz passive band and
 * start from the measured merchant figure in hulls.ts (161 dB at 12 kn).
 * Other types are placed relative to it using McKenna et al. (2012), "Underwater
 * radiated noise from modern commercial ships", J. Acoust. Soc. Am. 131:92,
 * Table I (https://www.cetus.ucsd.edu/docs/publications/McKennaJASA2012.pdf):
 *     container ships  ~185.5 dB at ~21 kn (184.2-188.1)
 *     bulk carriers    ~185.7 dB at ~14 kn (184.2-187.4)
 *     vehicle carriers ~180.3 dB at ~16.5 kn (178.1-182.2)
 * Each range below is about +/-2 dB, the spread McKenna measured within a type.
 * Levels are turned into a "level at 5 knots" with the same 60 dB per tenfold
 * speed rule the subs use (SPEED_NOISE_DB_PER_DECADE in vessel.ts), so each
 * class still makes its measured level at its measured speed.
 */

import {
  ATTACK_SUB_PERFORMANCE,
  ENEMY_SUB_NOISE,
  FISHING_BOAT_NOISE,
  FISHING_BOAT_PERFORMANCE,
  MERCHANT_NOISE,
  MERCHANT_PERFORMANCE,
  PLAYER_SUB_NOISE,
} from "./hulls.ts";
import { createRandom } from "./random.ts";
import type { HullPerformance, NoiseProfile } from "./vessel.ts";

/** An inclusive range. min === max means "always this value". */
export interface Range {
  min: number;
  max: number;
}

/** A steady machinery hum, as a range of pitches and levels. */
export interface TonalRange {
  hz: Range;
  levelDb: Range;
  label: string;
  /** True if the crew can switch this machine off when running quiet. */
  securable?: boolean;
}

export type VesselCategory = "submarine" | "merchant" | "ferry" | "fishing";

/** How the propeller shaft speed is set. */
export type ShaftSpeedRange =
  /** Fixed-pitch propeller: shaft turns faster the faster the ship goes. */
  | { kind: "per-knot"; rpmPerKnot: Range }
  /**
   * Controllable-pitch propeller run at a constant shaft speed: speed is
   * changed by twisting the blades, so the shaft rate stays put whatever
   * the ship's speed (usual on ferries with medium-speed engines).
   */
  | { kind: "constant"; rpm: Range };

/** One vessel class: everything the database shows and the world needs. */
export interface VesselClass {
  id: string;
  /** Fictional class name shown in the contact database. */
  name: string;
  category: VesselCategory;
  /** One or two sentences for the database. */
  description: string;
  /** Usual operating speeds, for the database (knots). */
  typicalSpeedKnots: Range;
  shafts: 1 | 2;
  /** Blades per propeller (fixed for a class: it is how blade counting identifies one). */
  propellerBlades: number;
  shaftSpeed: ShaftSpeedRange;
  /**
   * Two-shaft ships: the second shaft turns at (1 + this) times the first,
   * with this picked from the range. Small real differences in load and
   * engine setting make two lines on DEMON instead of one. The size of the
   * difference (1-2 %) is our assumption: no published figure was found.
   */
  secondShaftOffset?: Range;
  /** Diesel bolted straight to the shaft (two-stroke): its cylinder count, if any. */
  directDriveCylinders?: number;
  broadbandAt5KnotsDb: Range;
  /** Machinery floor, dB below `broadbandAt5KnotsDb` of the same ship. */
  machineryFloorBelowBroadbandDb: number;
  cavitationOnsetSurfaceKnots: Range;
  cavitationExtraDb: number;
  machineryTonals: TonalRange[];
  /** How far the machinery floor drops in the quiet state, dB (0 = no quiet state). */
  quietFloorReductionDb: number;
  performance: HullPerformance;
  /** Where the numbers come from. */
  sources: { label: string; url: string }[];
}

/** A fixed range (one value). */
const fixed = (v: number): Range => ({ min: v, max: v });
/** A range of v +/- d. */
const around = (v: number, d: number): Range => ({ min: v - d, max: v + d });

const MCKENNA_2012 = {
  label: "McKenna et al. 2012, JASA 131:92 (ship noise by type)",
  url: "https://www.cetus.ucsd.edu/docs/publications/McKennaJASA2012.pdf",
};
const NRC_2003 = {
  label: "US National Research Council 2003, Ocean Noise and Marine Mammals, Table 2-3",
  url: "https://nap.nationalacademies.org/catalog/10564/ocean-noise-and-marine-mammals",
};
const MAN_ENGINES = {
  label: "MAN Energy Solutions, Marine Engine Programme (two-stroke speeds and cylinders)",
  url: "https://man-es.com/docs/default-source/document-sync-archive/marine-engine-programme-eng.pdf",
};
const MAN_CONTAINER = {
  label: "MAN Energy Solutions, Propulsion of 2,200-3,000 TEU container vessels",
  url: "https://man-es.com/docs/default-source/document-sync/propulsion-of-2-200---3-000-teu-container-vessels-eng.pdf",
};
const FERRY_STUDY = {
  label: "Propulsion options for the ro-pax ferry Finnstar (twin CPP, 4 blades, 115 rpm, Wärtsilä 8L46F)",
  url: "https://hrcak.srce.hr/file/381875",
};
const SILENT_RUNNING = {
  label: "Silent running (shutting down nonessential machinery)",
  url: "https://en.wikipedia.org/wiki/Silent_running_(submarine)",
};

/**
 * Your own boat. No variation (you know your own ship exactly); listed so
 * the database can show your own tones, which real operators learn to ignore.
 */
export const OWN_SUB_CLASS: VesselClass = {
  id: "own-sub",
  name: "Your boat (attack submarine)",
  category: "submarine",
  description: "Your own submarine. Its 50 Hz generator and 150 Hz pump do not show on your own displays.",
  typicalSpeedKnots: { min: 3, max: 25 },
  shafts: 1,
  propellerBlades: PLAYER_SUB_NOISE.propellerBlades,
  shaftSpeed: { kind: "per-knot", rpmPerKnot: fixed(PLAYER_SUB_NOISE.shaftRpmPerKnot) },
  broadbandAt5KnotsDb: fixed(PLAYER_SUB_NOISE.broadbandAt5KnotsDb),
  machineryFloorBelowBroadbandDb: PLAYER_SUB_NOISE.broadbandAt5KnotsDb - PLAYER_SUB_NOISE.machineryFloorDb,
  cavitationOnsetSurfaceKnots: fixed(PLAYER_SUB_NOISE.cavitationOnsetSurfaceKnots),
  cavitationExtraDb: PLAYER_SUB_NOISE.cavitationExtraDb,
  machineryTonals: PLAYER_SUB_NOISE.machineryTonals.map((t) => ({
    hz: fixed(t.hz),
    levelDb: fixed(t.levelDb),
    label: t.label,
  })),
  quietFloorReductionDb: 0,
  performance: ATTACK_SUB_PERFORMANCE,
  sources: [SILENT_RUNNING],
};

/**
 * The opposing attack submarine: an older, noisier design (see hulls.ts).
 * Ranges are narrow (+/-1 dB, a few per cent in pitch) so missions keep the
 * difficulty they were balanced for. Its coolant pump is securable: in the
 * quiet state the 210 Hz line disappears and the machinery floor drops 6 dB
 * (an assumed figure).
 */
export const ENEMY_SUB_CLASS: VesselClass = {
  id: "enemy-sub-a",
  name: "Type A attack submarine (older)",
  category: "submarine",
  description:
    "An older, noisier nuclear attack submarine. 60 Hz electrical plant, 5-bladed propeller. Can run quiet: its coolant pump is secured and the 210 Hz line vanishes.",
  typicalSpeedKnots: { min: 3, max: 20 },
  shafts: 1,
  propellerBlades: ENEMY_SUB_NOISE.propellerBlades,
  shaftSpeed: { kind: "per-knot", rpmPerKnot: around(ENEMY_SUB_NOISE.shaftRpmPerKnot, 0.4) },
  broadbandAt5KnotsDb: around(ENEMY_SUB_NOISE.broadbandAt5KnotsDb, 1),
  machineryFloorBelowBroadbandDb: ENEMY_SUB_NOISE.broadbandAt5KnotsDb - ENEMY_SUB_NOISE.machineryFloorDb,
  cavitationOnsetSurfaceKnots: around(ENEMY_SUB_NOISE.cavitationOnsetSurfaceKnots, 0.3),
  cavitationExtraDb: ENEMY_SUB_NOISE.cavitationExtraDb,
  machineryTonals: [
    { hz: fixed(60), levelDb: around(130, 1), label: "generator (60 Hz)" },
    { hz: around(210, 6), levelDb: around(122, 1), label: "coolant pump", securable: true },
  ],
  quietFloorReductionDb: 6,
  performance: ATTACK_SUB_PERFORMANCE,
  sources: [SILENT_RUNNING],
};

/**
 * Bulk carrier (the existing "merchant ship"): slow, single shaft, low-speed
 * two-stroke diesel bolted to the propeller. MAN two-stroke engines run
 * about 56-195 rpm with 5-12 cylinders; bulk carriers use the slow end.
 */
export const BULK_CARRIER_CLASS: VesselClass = {
  id: "bulk-carrier",
  name: "Bulk carrier (about 190 m)",
  category: "merchant",
  description:
    "Slow cargo ship. One shaft, driven directly by a 6-cylinder two-stroke diesel, so the engine firing line moves with the shaft rate. 60 Hz generators.",
  typicalSpeedKnots: { min: 11, max: 14 },
  shafts: 1,
  propellerBlades: MERCHANT_NOISE.propellerBlades,
  // 12 kn at 80-100 rpm.
  shaftSpeed: { kind: "per-knot", rpmPerKnot: { min: 6.7, max: 8.3 } },
  directDriveCylinders: MERCHANT_NOISE.directDriveCylinders,
  broadbandAt5KnotsDb: around(MERCHANT_NOISE.broadbandAt5KnotsDb, 2),
  machineryFloorBelowBroadbandDb: MERCHANT_NOISE.broadbandAt5KnotsDb - MERCHANT_NOISE.machineryFloorDb,
  cavitationOnsetSurfaceKnots: fixed(MERCHANT_NOISE.cavitationOnsetSurfaceKnots),
  cavitationExtraDb: 0,
  machineryTonals: [{ hz: fixed(60), levelDb: around(140, 2), label: "ship's generators (60 Hz)" }],
  quietFloorReductionDb: 0,
  performance: MERCHANT_PERFORMANCE,
  sources: [NRC_2003, MCKENNA_2012, MAN_ENGINES],
};

/**
 * Container ship: faster, single shaft, longer two-stroke engine (7-8
 * cylinders, 85-108 rpm at service speed in MAN's 2,200-3,000 TEU study,
 * 5-bladed propeller at 21 kn). McKenna: about as loud at 21 kn as a bulk
 * carrier at 14 kn, so in our band ~161 dB at 21 kn -> 161 - 60 log10(21/5)
 * = ~123.6 dB at 5 kn. Machinery floor 123 dB (unchanged when the speed rule
 * went from 50 to 60 dB per tenfold speed).
 */
export const CONTAINER_SHIP_CLASS: VesselClass = {
  id: "container-ship",
  name: "Container ship (about 250 m)",
  category: "merchant",
  description:
    "Fast cargo ship. One shaft, 5-bladed propeller, driven directly by a 7- or 8-cylinder two-stroke diesel. 60 Hz generators. Usually 18-22 knots.",
  typicalSpeedKnots: { min: 18, max: 22 },
  shafts: 1,
  propellerBlades: 5,
  // 21 kn at 85-108 rpm.
  shaftSpeed: { kind: "per-knot", rpmPerKnot: { min: 4.0, max: 5.1 } },
  directDriveCylinders: 7,
  broadbandAt5KnotsDb: around(123.6, 2),
  machineryFloorBelowBroadbandDb: 0.6,
  cavitationOnsetSurfaceKnots: fixed(8),
  cavitationExtraDb: 0,
  machineryTonals: [{ hz: fixed(60), levelDb: around(141, 2), label: "ship's generators (60 Hz)" }],
  quietFloorReductionDb: 0,
  performance: { ...MERCHANT_PERFORMANCE, maxSpeedKnots: 24, keelOffsetMetres: 6 },
  sources: [MCKENNA_2012, MAN_CONTAINER, MAN_ENGINES],
};

/**
 * Ro-pax ferry: TWO shafts, each a 4-bladed controllable-pitch propeller
 * turning a constant ~115 rpm, driven through gearboxes by medium-speed
 * four-stroke diesels (8 cylinders at ~576-600 rpm: firing rate = 576/60 x
 * 8/2 = 38.4 Hz). Generators at 750 rpm give 50 Hz. Level placed like
 * McKenna's vehicle carriers (similar hull and speed): ~5 dB below the bulk
 * carriers, so ~156 dB in our band at 17 kn -> 156 - 60 log10(17/5) = ~124.1 dB at 5 kn.
 * Machinery floor 122 dB.
 */
export const ROPAX_FERRY_CLASS: VesselClass = {
  id: "ropax-ferry",
  name: "Ro-pax ferry (about 200 m, twin screw)",
  category: "ferry",
  description:
    "Passenger and vehicle ferry. TWO shafts with 4-bladed variable-pitch propellers at a constant shaft rate, so DEMON shows two close shaft lines that do not change with speed. Geared medium-speed diesels (firing line near 38 Hz). 50 Hz generators.",
  typicalSpeedKnots: { min: 16, max: 22 },
  shafts: 2,
  propellerBlades: 4,
  shaftSpeed: { kind: "constant", rpm: { min: 110, max: 120 } },
  secondShaftOffset: { min: 0.01, max: 0.02 },
  broadbandAt5KnotsDb: around(124.1, 2),
  machineryFloorBelowBroadbandDb: 2.1,
  cavitationOnsetSurfaceKnots: fixed(9),
  cavitationExtraDb: 0,
  machineryTonals: [
    { hz: around(38.4, 1.2), levelDb: around(134, 2), label: "medium-speed diesel firing rate" },
    { hz: fixed(50), levelDb: around(132, 2), label: "ship's generators (50 Hz)" },
  ],
  quietFloorReductionDb: 0,
  performance: { ...MERCHANT_PERFORMANCE, maxSpeedKnots: 22, maxTurnRateDeg: 1.5, keelOffsetMetres: 5 },
  sources: [FERRY_STUDY, MCKENNA_2012],
};

/** Fishing boat (stern trawler, about 25 m): see FISHING_BOAT_NOISE in hulls.ts for the reasoning. */
export const FISHING_BOAT_CLASS: VesselClass = {
  id: "fishing-boat",
  name: "Fishing boat (about 25 m)",
  category: "fishing",
  description:
    "Small diesel boat working a patch of sea at 3-8 knots. 4-bladed propeller through a gearbox; the engine runs at a steady speed, so its firing line near 75 Hz stays put. 50 Hz generator.",
  typicalSpeedKnots: { min: 3, max: 10 },
  shafts: 1,
  propellerBlades: FISHING_BOAT_NOISE.propellerBlades,
  shaftSpeed: { kind: "per-knot", rpmPerKnot: around(FISHING_BOAT_NOISE.shaftRpmPerKnot, 3) },
  broadbandAt5KnotsDb: around(FISHING_BOAT_NOISE.broadbandAt5KnotsDb, 2),
  machineryFloorBelowBroadbandDb: FISHING_BOAT_NOISE.broadbandAt5KnotsDb - FISHING_BOAT_NOISE.machineryFloorDb,
  cavitationOnsetSurfaceKnots: fixed(FISHING_BOAT_NOISE.cavitationOnsetSurfaceKnots),
  cavitationExtraDb: 0,
  machineryTonals: [
    // 1,400-1,600 rpm six-cylinder four-stroke: 70-80 Hz firing rate.
    { hz: around(75, 5), levelDb: around(128, 2), label: "diesel engine firing rate" },
    { hz: fixed(50), levelDb: around(118, 2), label: "generator (50 Hz)" },
  ],
  quietFloorReductionDb: 0,
  performance: FISHING_BOAT_PERFORMANCE,
  sources: [NRC_2003],
};

/** Every class, in the order the contact database lists them. */
export const VESSEL_CLASSES: readonly VesselClass[] = [
  ENEMY_SUB_CLASS,
  BULK_CARRIER_CLASS,
  CONTAINER_SHIP_CLASS,
  ROPAX_FERRY_CLASS,
  FISHING_BOAT_CLASS,
  OWN_SUB_CLASS,
];

/** Look up a class by id. */
export function vesselClassById(id: string): VesselClass {
  const found = VESSEL_CLASSES.find((c) => c.id === id);
  if (!found) throw new Error(`No vessel class "${id}"`);
  return found;
}

/**
 * A repeatable seed for one ship: the mission seed mixed with the vessel's
 * id, so two ships of one class in one mission still differ.
 */
export function shipSeed(missionSeed: number, vesselId: string): number {
  let h = missionSeed >>> 0;
  for (let i = 0; i < vesselId.length; i++) h = Math.imul(h ^ vesselId.charCodeAt(i), 0x01000193) >>> 0;
  return h;
}

/**
 * Build one particular ship of a class: pick every value from its range
 * using the seed. Same class + same seed = the same ship, every time.
 */
export function buildShip(cls: VesselClass, seed: number): { performance: HullPerformance; noise: NoiseProfile } {
  const random = createRandom(seed);
  const pick = (r: Range): number => r.min + (r.max - r.min) * random();
  // Always draw in the same order so adding a class never shifts another's picks.
  const broadband = pick(cls.broadbandAt5KnotsDb);
  const shaftValue = cls.shaftSpeed.kind === "per-knot" ? pick(cls.shaftSpeed.rpmPerKnot) : pick(cls.shaftSpeed.rpm);
  const onset = pick(cls.cavitationOnsetSurfaceKnots);
  const tonals = cls.machineryTonals.map((t) => ({
    hz: round(pick(t.hz), 0.1),
    levelDb: round(pick(t.levelDb), 0.1),
    label: t.label,
    ...(t.securable ? { securable: true } : {}),
  }));
  const shaftRatios = [1];
  if (cls.shafts === 2) shaftRatios.push(1 + pick(cls.secondShaftOffset ?? fixed(0)));

  const noise: NoiseProfile = {
    broadbandAt5KnotsDb: round(broadband, 0.1),
    machineryFloorDb: round(broadband - cls.machineryFloorBelowBroadbandDb, 0.1),
    cavitationOnsetSurfaceKnots: round(onset, 0.1),
    cavitationExtraDb: cls.cavitationExtraDb,
    propellerBlades: cls.propellerBlades,
    shaftRpmPerKnot: cls.shaftSpeed.kind === "per-knot" ? round(shaftValue, 0.01) : 0,
    machineryTonals: tonals,
    shaftRpmRatios: shaftRatios.map((r) => round(r, 0.0001)),
    quietFloorReductionDb: cls.quietFloorReductionDb,
  };
  if (cls.shaftSpeed.kind === "constant") noise.constantShaftRpm = round(shaftValue, 0.1);
  if (cls.directDriveCylinders) noise.directDriveCylinders = cls.directDriveCylinders;
  return { performance: cls.performance, noise };
}

/** Round to the nearest step (keeps database and debug readouts tidy). */
function round(value: number, step: number): number {
  // toFixed trims floating-point leftovers such as 140.20000000000002.
  return Number((Math.round(value / step) * step).toFixed(4));
}
