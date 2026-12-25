/**
 * bench-setup.ts — the starting picture for the audio test bench: your sub
 * and ONE contact in an otherwise empty ocean.
 *
 * Plain-language summary:
 *   A developer sets where your sub and the contact start (position, depth,
 *   course, speed) and what kind of vessel the contact is. This file turns
 *   that into a normal world recipe (a Scenario) on the same seafloor and
 *   water as the missions, but with no other traffic, so only one sound
 *   source is ever in the water. Nothing here draws anything; the page code
 *   is in main.ts.
 *
 *   Both vessels are driven by "hold" orders: they keep whatever course,
 *   speed and depth they were last given, and the bench's change buttons
 *   (commands.ts) give them new orders.
 */

import {
  ATTACK_SUB_PERFORMANCE,
  CIRCLING_SUB_SCENARIO,
  ENEMY_SUB_NOISE,
  FISHING_BOAT_NOISE,
  FISHING_BOAT_PERFORMANCE,
  MERCHANT_NOISE,
  MERCHANT_PERFORMANCE,
  PLAYER_SUB_NOISE,
  type HullPerformance,
  type NoiseProfile,
  type Scenario,
} from "../world/index.ts";
import type { MissionDefinition } from "../game/missions.ts";

/** The kinds of contact the bench can create (all from src/world/hulls.ts). */
export type ContactTypeId = "own-class-sub" | "enemy-sub" | "merchant" | "fishing";

/** One kind of contact: its name, how it moves and how it sounds. */
export interface ContactType {
  id: ContactTypeId;
  label: string;
  performance: HullPerformance;
  noise: NoiseProfile;
  /** True for submarines (can change depth); false for surface ships. */
  submerged: boolean;
  /** Surface ships: depth of the propeller, where the noise comes from (metres). */
  fixedDepth?: number;
}

/** The four kinds on offer. */
export const CONTACT_TYPES: Record<ContactTypeId, ContactType> = {
  "own-class-sub": {
    id: "own-class-sub",
    label: "Attack sub, your class (quiet, 50 Hz)",
    performance: ATTACK_SUB_PERFORMANCE,
    noise: PLAYER_SUB_NOISE,
    submerged: true,
  },
  "enemy-sub": {
    id: "enemy-sub",
    label: "Enemy sub (older, noisier, 60 Hz)",
    performance: ATTACK_SUB_PERFORMANCE,
    noise: ENEMY_SUB_NOISE,
    submerged: true,
  },
  merchant: {
    id: "merchant",
    label: "Merchant ship (about 100 m)",
    performance: MERCHANT_PERFORMANCE,
    noise: MERCHANT_NOISE,
    submerged: false,
    fixedDepth: 6,
  },
  fishing: {
    id: "fishing",
    label: "Fishing boat (about 25 m)",
    performance: FISHING_BOAT_PERFORMANCE,
    noise: FISHING_BOAT_NOISE,
    submerged: false,
    fixedDepth: 3,
  },
};

/** Where one vessel starts. Positions are map metres (x = east, y = north). */
export interface VesselStart {
  x: number;
  y: number;
  depth: number;
  courseDeg: number;
  speedKnots: number;
}

/** A whole starting picture: you, the contact, and what kind of vessel it is. */
export interface BenchSetup {
  own: VesselStart;
  contactType: ContactTypeId;
  contact: VesselStart;
}

/**
 * Default set-up: both in deep, open water east of the ridge (seafloor about
 * 600 m), contact 3 km due east of you, crossing from north to south.
 */
export const DEFAULT_SETUP: BenchSetup = {
  own: { x: 19_000, y: 9_000, depth: 50, courseDeg: 0, speedKnots: 4 },
  contactType: "enemy-sub",
  contact: { x: 22_000, y: 9_000, depth: 50, courseDeg: 180, speedKnots: 5 },
};

/** Id of the contact vessel in the bench world. */
export const CONTACT_ID = "contact";

/** A copy of a set-up (set-ups are plain data, so this is a deep copy). */
export const copySetup = (s: BenchSetup): BenchSetup => ({ ...s, own: { ...s.own }, contact: { ...s.contact } });

/** The world recipe for a set-up: mission seafloor and water, just two vessels. */
export function benchScenario(setup: BenchSetup): Scenario {
  const type = CONTACT_TYPES[setup.contactType];
  const base = CIRCLING_SUB_SCENARIO;
  const own = base.vessels.find((v) => v.id === "player")!;
  const contactDepth = type.fixedDepth ?? setup.contact.depth;
  return {
    ...base,
    name: "Audio test bench",
    vessels: [
      {
        // Your own sub as in the missions, moved and set going as asked.
        ...own,
        x: setup.own.x,
        y: setup.own.y,
        depth: setup.own.depth,
        headingDeg: setup.own.courseDeg,
        speedKnots: setup.own.speedKnots,
        controller: { kind: "hold" },
      },
      {
        id: CONTACT_ID,
        name: type.label.replace(/ \(.*\)$/, ""),
        // "enemy" so the debug map draws the sound line between the two.
        side: "enemy",
        x: setup.contact.x,
        y: setup.contact.y,
        depth: contactDepth,
        headingDeg: setup.contact.courseDeg,
        speedKnots: Math.min(setup.contact.speedKnots, type.performance.maxSpeedKnots),
        performance: type.performance,
        noise: type.noise,
        controller: { kind: "hold" },
      },
    ],
  };
}

/** A mission definition wrapping the bench world, so the game's sensors (Game) can run on it. */
export function benchMission(setup: BenchSetup): MissionDefinition {
  return {
    id: "bench",
    number: 0,
    title: "Audio test bench",
    scenario: benchScenario(setup),
    target: { kind: "vessel", id: CONTACT_ID },
    successRadiusMetres: 0,
    startSonar: "passive",
    targetName: "the contact",
  };
}
