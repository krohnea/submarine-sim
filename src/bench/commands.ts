/**
 * commands.ts — the audio test bench's "change on command" buttons.
 *
 * Plain-language summary:
 *   Each command is something that can happen in the game: the contact
 *   speeds up, turns, goes to flank speed (its propeller starts to cavitate,
 *   which makes it much louder), crosses the water layer, and so on. Your
 *   own sub has its own set. A command gives the vessel new ORDERS, and the
 *   normal simulation then carries them out at the vessel's real turn,
 *   speed and dive rates, so the sound changes as gradually as it would in
 *   the game.
 *
 *   Two commands move the contact instantly instead (a set-up shortcut, not
 *   something that happens in the game):
 *     - "Drive past you": puts the contact on a straight track that will
 *       pass you at a chosen closest distance, so you can hear the Doppler
 *       drop in its hums as it goes by (the classic passing-ship sound).
 *     - "Hide behind terrain" / "Back into clear water": moves it to a spot
 *       where the seafloor blocks (or doesn't block) the straight sound
 *       path, at about the same distance, so you can hear the muffling.
 *
 *   The layer depths follow the bench's water (the same as the missions):
 *   the well-mixed top layer reaches 60 m and the thermocline ends at 180 m.
 *   "Cross the layer" sends a sub to 40 m (above) or 250 m (below).
 *
 *   Nothing here touches the page; main.ts builds the buttons from this list.
 */

import {
  bearingTo,
  clamp,
  degToRad,
  horizontalDistance,
  knotsToMps,
  normalizeHeading,
  type Vessel,
  type World,
} from "../world/index.ts";
import type { PingBand } from "../sensors/active-sonar.ts";

/** Depth above the layer that "come shallow" orders (metres). */
export const ABOVE_LAYER_DEPTH = 40;
/** Depth below the thermocline that "go deep" orders (metres). */
export const BELOW_LAYER_DEPTH = 250;
/** How far back along its track "Drive past you" starts the contact (metres). */
export const DRIVE_PAST_LEAD_METRES = 2_000;
/** Speed "Drive past you" uses if the contact is stopped (knots). */
const DRIVE_PAST_DEFAULT_KNOTS = 8;
/** Keep moved contacts this far inside the map edge (metres). */
const MAP_MARGIN = 500;
/** A moved sub keeps at least this much water under its keel (metres). */
const KEEL_CLEARANCE = 30;

/** What a command can act on. */
export interface BenchContext {
  world: World;
  own: Vessel;
  contact: Vessel;
  /** Ask your sub's active sonar for one ping in this band. */
  requestPing: (band: PingBand) => void;
}

/** One button on the Changes tab. */
export interface BenchCommand {
  id: string;
  /** Whose command it is (which group of buttons it sits in). */
  who: "contact" | "own";
  label: string;
  /** Tooltip: what you should hear. */
  hint: string;
  /** If set, the command takes a number typed next to its button. */
  value?: { label: string; unit: string; initial: number; min: number; max: number; step: number };
  /** False when the command makes no sense for this vessel (e.g. a surface ship can't dive). */
  available?: (ctx: BenchContext) => boolean;
  /** Carry it out. Returns a short line for the bench's event log. */
  run: (ctx: BenchContext, value: number) => string;
}

/** True for a vessel that can dive. */
const isSub = (v: Vessel) => v.performance.maxDiveRateMps > 0;
/** A bearing as three digits, such as 007. */
const pad3 = (deg: number) => String(Math.round(normalizeHeading(deg)) % 360).padStart(3, "0");

/** Order a speed (held to what the vessel can do) and say so for the log. */
function setSpeed(v: Vessel, knots: number): string {
  v.orders.speedKnots = clamp(knots, 0, v.performance.maxSpeedKnots);
  return `${v.name}: speed ${v.orders.speedKnots.toFixed(0)} kn ordered`;
}
/** Order a course, with the autopilot steering, and say so for the log. */
function setCourse(v: Vessel, deg: number): string {
  v.orders.headingDeg = normalizeHeading(deg);
  v.orders.rudderDeg = null;
  return `${v.name}: course ${pad3(deg)} ordered`;
}
/** Order a depth, with the autopilot on the planes, and say so for the log. */
function setDepth(v: Vessel, depth: number): string {
  v.orders.depth = Math.max(0, depth);
  v.orders.planesDeg = null;
  return `${v.name}: depth ${v.orders.depth.toFixed(0)} m ordered`;
}

/**
 * Where to put a contact so that, keeping its course and speed, it passes
 * `cpaMetres` from your sub's position. Works in relative motion (the
 * contact's velocity minus yours), so it stays right while you are moving
 * on a steady course. It starts `leadMetres` back along that relative track.
 * The pass is down your sub's right-hand side as seen along the relative track.
 */
export function drivePastPlacement(
  own: { x: number; y: number; headingDeg: number; speedMps: number },
  contactCourseDeg: number,
  contactSpeedMps: number,
  cpaMetres: number,
  leadMetres: number = DRIVE_PAST_LEAD_METRES,
): { x: number; y: number; secondsToClosest: number } {
  // Speeds split into east (x) and north (y), then yours taken away from the contact's: the contact's
  // movement as seen from your deck.
  const c = degToRad(contactCourseDeg);
  const o = degToRad(own.headingDeg);
  let rx = Math.sin(c) * contactSpeedMps - Math.sin(o) * own.speedMps;
  let ry = Math.cos(c) * contactSpeedMps - Math.cos(o) * own.speedMps;
  let rel = Math.hypot(rx, ry);
  if (rel < 0.3) {
    // Almost no relative motion: it would never pass. Use its own course.
    rx = Math.sin(c);
    ry = Math.cos(c);
    rel = 0;
  }
  const len = Math.hypot(rx, ry);
  const ux = rx / len;
  const uy = ry / len;
  // Right-hand perpendicular of the relative track (compass: +90 degrees).
  const px = uy;
  const py = -ux;
  return {
    x: own.x + px * cpaMetres - ux * leadMetres,
    y: own.y + py * cpaMetres - uy * leadMetres,
    secondsToClosest: rel > 0 ? leadMetres / rel : Infinity,
  };
}

/**
 * Find a spot for the contact where the seafloor does (wantBlocked = true)
 * or doesn't block the straight sound path from your sub. Searches at about
 * the present distance (at least 2 km), turning out from the present
 * bearing in 2 degree steps. A sub may be moved shallower to fit the water
 * there. Returns null if nothing fits.
 */
export function findTerrainSpot(
  world: World,
  own: Vessel,
  contact: Vessel,
  wantBlocked: boolean,
): { x: number; y: number; depth: number } | null {
  const range = clamp(horizontalDistance(own, contact), 2_000, 8_000);
  const startBearing = bearingTo(own, contact);
  const size = world.terrain.sizeMetres;
  const submerged = isSub(contact);
  // Try directions either side of the present one, further round each time, at five distances in each.
  for (let step = 0; step <= 180; step += 2) {
    for (const sign of step === 0 ? [1] : [1, -1]) {
      for (const scale of [1, 1.25, 0.8, 1.5, 2]) {
        const bearing = degToRad(startBearing + sign * step);
        const x = own.x + Math.sin(bearing) * range * scale;
        const y = own.y + Math.cos(bearing) * range * scale;
        if (x < MAP_MARGIN || y < MAP_MARGIN || x > size - MAP_MARGIN || y > size - MAP_MARGIN) continue;
        // Is there enough water for this vessel here? Then is the straight line blocked, or clear, as wanted?
        const floor = world.terrain.depthAt(x, y);
        const room = floor - contact.performance.keelOffsetMetres - KEEL_CLEARANCE;
        const depth = submerged ? Math.min(contact.depth, room) : contact.depth;
        if (depth < (submerged ? 20 : 0) || depth > room) continue;
        if (world.terrain.checkLine(own, { x, y, depth }).blocked === wantBlocked) return { x, y, depth };
      }
    }
  }
  return null;
}

/** Move the contact (an instant set-up jump) and keep its orders in step. */
function moveContact(ctx: BenchContext, spot: { x: number; y: number; depth: number }): void {
  const c = ctx.contact;
  c.x = spot.x;
  c.y = spot.y;
  c.depth = spot.depth;
  c.orders.depth = spot.depth;
  c.grounded = false;
}

/** The buttons that change the contact. */
const contactCommands: BenchCommand[] = [
  {
    id: "contact-speed",
    who: "contact",
    label: "Set speed",
    hint: "Louder and faster blade beat as it speeds up; quieter as it slows.",
    value: { label: "Speed", unit: "kn", initial: 10, min: 0, max: 25, step: 1 },
    run: (ctx, v) => setSpeed(ctx.contact, v),
  },
  {
    id: "contact-flank",
    who: "contact",
    label: "Flank speed",
    hint: "Full speed. A sub's propeller starts to cavitate (bubbles): a big jump in loudness and a harsh, strong beat.",
    run: (ctx) => setSpeed(ctx.contact, ctx.contact.performance.maxSpeedKnots) + " (flank)",
  },
  {
    id: "contact-stop",
    who: "contact",
    label: "All stop",
    hint: "The propeller beat slows and stops; machinery hums carry on.",
    run: (ctx) => setSpeed(ctx.contact, 0),
  },
  {
    id: "contact-course",
    who: "contact",
    label: "Turn to course",
    hint: "Hums shift in pitch as it turns toward (higher) or away (lower).",
    value: { label: "Course", unit: "°", initial: 270, min: 0, max: 359, step: 1 },
    run: (ctx, v) => setCourse(ctx.contact, v),
  },
  {
    id: "contact-toward",
    who: "contact",
    label: "Head straight at you",
    hint: "Closing: hums rise in pitch and it gets steadily louder.",
    run: (ctx) => setCourse(ctx.contact, bearingTo(ctx.contact, ctx.own)) + " (toward you)",
  },
  {
    id: "contact-away",
    who: "contact",
    label: "Head straight away",
    hint: "Opening: hums drop in pitch and it fades.",
    run: (ctx) => setCourse(ctx.contact, bearingTo(ctx.own, ctx.contact)) + " (away from you)",
  },
  {
    id: "contact-deep",
    who: "contact",
    label: `Go deep (${BELOW_LAYER_DEPTH} m)`,
    hint: "Crossing the layer: if you're above it and a few km away, the contact fades as it goes below (bent sound paths leave a shadow under the layer). Up close the layer hides little.",
    available: (ctx) => isSub(ctx.contact),
    run: (ctx) => setDepth(ctx.contact, BELOW_LAYER_DEPTH) + " (below the layer)",
  },
  {
    id: "contact-shallow",
    who: "contact",
    label: `Come shallow (${ABOVE_LAYER_DEPTH} m)`,
    hint: "Crossing the layer the other way. Shallow, its propeller also cavitates at a lower speed.",
    available: (ctx) => isSub(ctx.contact),
    run: (ctx) => setDepth(ctx.contact, ABOVE_LAYER_DEPTH) + " (above the layer)",
  },
  {
    id: "contact-depth",
    who: "contact",
    label: "Set depth",
    hint: "Any depth (subs only).",
    value: { label: "Depth", unit: "m", initial: 120, min: 20, max: 450, step: 5 },
    available: (ctx) => isSub(ctx.contact),
    run: (ctx, v) => setDepth(ctx.contact, v),
  },
  {
    id: "contact-drive-past",
    who: "contact",
    label: "Drive past you",
    hint:
      "Jumps the contact 2 km back along a track that passes you at this distance. " +
      "Hums drop sharply in pitch as it passes closest; it moves across your ears.",
    value: { label: "Closest", unit: "m", initial: 500, min: 100, max: 5_000, step: 100 },
    run: (ctx, cpa) => {
      const c = ctx.contact;
      if (c.orders.speedKnots < 1) setSpeed(c, DRIVE_PAST_DEFAULT_KNOTS);
      const spot = drivePastPlacement(ctx.own, c.orders.headingDeg, knotsToMps(c.orders.speedKnots), cpa);
      c.headingDeg = c.orders.headingDeg;
      c.speedMps = knotsToMps(c.orders.speedKnots);
      moveContact(ctx, { x: spot.x, y: spot.y, depth: c.depth });
      const when = Number.isFinite(spot.secondsToClosest)
        ? `closest in about ${Math.round(spot.secondsToClosest / 60)} min of game time`
        : "it is keeping pace with you, so it won't pass";
      return `${c.name}: moved to drive past at ${cpa.toFixed(0)} m, course ${pad3(c.headingDeg)}; ${when}`;
    },
  },
  {
    id: "contact-hide",
    who: "contact",
    label: "Hide behind terrain",
    hint: "Jumps it to a spot where the seafloor blocks the sound path: muffled, the high hiss goes, hums are weaker.",
    run: (ctx) => {
      const spot = findTerrainSpot(ctx.world, ctx.own, ctx.contact, true);
      if (!spot)
        return (
          "No spot found where the seafloor blocks the path. Move your sub within a few km of the ridge " +
          "(about 9-13 km east) and put both vessels deeper than its crest (110 m)."
        );
      moveContact(ctx, spot);
      return `${ctx.contact.name}: moved behind terrain, bearing ${pad3(bearingTo(ctx.own, spot))}, ${(horizontalDistance(ctx.own, spot) / 1000).toFixed(1)} km, ${spot.depth.toFixed(0)} m`;
    },
  },
  {
    id: "contact-clear",
    who: "contact",
    label: "Back into clear water",
    hint: "Jumps it to a spot with a clear sound path at about the same distance.",
    run: (ctx) => {
      const spot = findTerrainSpot(ctx.world, ctx.own, ctx.contact, false);
      if (!spot) return "No clear spot found nearby.";
      moveContact(ctx, spot);
      return `${ctx.contact.name}: moved into clear water, bearing ${pad3(bearingTo(ctx.own, spot))}, ${(horizontalDistance(ctx.own, spot) / 1000).toFixed(1)} km`;
    },
  },
];

/** The buttons that change your own sub. */
const ownCommands: BenchCommand[] = [
  {
    id: "own-speed",
    who: "own",
    label: "Set speed",
    hint: "The background hiss rises as you go faster: you deafen yourself.",
    value: { label: "Speed", unit: "kn", initial: 8, min: 0, max: 25, step: 1 },
    run: (ctx, v) => setSpeed(ctx.own, v),
  },
  {
    id: "own-flank",
    who: "own",
    label: "Flank speed",
    hint: "Loud self-noise: the hiss swamps quiet contacts.",
    run: (ctx) => setSpeed(ctx.own, ctx.own.performance.maxSpeedKnots) + " (flank)",
  },
  {
    id: "own-stop",
    who: "own",
    label: "All stop",
    hint: "Your quietest: only machinery noise is left, so faint contacts come up.",
    run: (ctx) => setSpeed(ctx.own, 0),
  },
  {
    id: "own-course",
    who: "own",
    label: "Turn to course",
    hint: "The contact moves between your ears; turning it into your baffles (astern) deafens you to it.",
    value: { label: "Course", unit: "°", initial: 90, min: 0, max: 359, step: 1 },
    run: (ctx, v) => setCourse(ctx.own, v),
  },
  {
    id: "own-deep",
    who: "own",
    label: `Go deep (${BELOW_LAYER_DEPTH} m)`,
    hint: "Crossing the layer from your side.",
    run: (ctx) => setDepth(ctx.own, BELOW_LAYER_DEPTH) + " (below the layer)",
  },
  {
    id: "own-shallow",
    who: "own",
    label: `Come shallow (${ABOVE_LAYER_DEPTH} m)`,
    hint: "Back above the layer.",
    run: (ctx) => setDepth(ctx.own, ABOVE_LAYER_DEPTH) + " (above the layer)",
  },
  {
    id: "own-depth",
    who: "own",
    label: "Set depth",
    hint: "Any depth.",
    value: { label: "Depth", unit: "m", initial: 120, min: 20, max: 450, step: 5 },
    run: (ctx, v) => setDepth(ctx.own, v),
  },
  {
    id: "own-ping-low",
    who: "own",
    label: "Ping (low band)",
    hint: "Your 3.5 kHz ping, then its echoes: the gap before an echo is the range.",
    run: (ctx) => {
      ctx.requestPing("low");
      return "Your sub: ping (low band) requested";
    },
  },
  {
    id: "own-ping-high",
    who: "own",
    label: "Ping (high band)",
    hint: "The 25 kHz ping, mixed down to a higher whistle. Shorter reach.",
    run: (ctx) => {
      ctx.requestPing("high");
      return "Your sub: ping (high band) requested";
    },
  },
];

/** Every button. */
export const BENCH_COMMANDS: BenchCommand[] = [...contactCommands, ...ownCommands];

/** Run a command by id (used by the guided listening tests). */
export function runCommand(ctx: BenchContext, id: string, value?: number): string {
  const command = BENCH_COMMANDS.find((c) => c.id === id);
  if (!command) throw new Error(`No bench command "${id}"`);
  if (command.available && !command.available(ctx)) return `${command.label}: not possible for ${ctx.contact.name}`;
  return command.run(ctx, value ?? command.value?.initial ?? 0);
}
