/**
 * replay.ts — the arithmetic behind the Debrief's timeline replay.
 *
 * Plain-language summary:
 *   While a mission runs, the world writes down where every vessel is
 *   every 10 seconds (world.history), and the dead-reckoning navigator
 *   writes down where you THOUGHT you were, also every 10 seconds. After
 *   the mission, the Debrief plays those records back like a recording:
 *   drag the timeline, and every vessel is drawn where it really was at
 *   that moment, with its track so far.
 *
 *   This file also answers "what was that contact, really?": for each
 *   contact in your log, it compares the bearings your tracker recorded
 *   with the true bearing from your true position to every other vessel (and
 *   singing whale, fish school or shrimp bed)
 *   at the same moments, and picks the vessel that matches best. A match
 *   needs the typical (median) miss to be within MATCH_DEG; otherwise the
 *   contact is reported as not matching any vessel (noise, or a trace that
 *   wandered between ships).
 *
 *   Nothing here is shown during play: it only reads the records after
 *   the mission, for the Debrief. Everything stays in the tab's memory.
 */

import { HISTORY_INTERVAL_SECONDS, SeaLife, type World } from "../world/index.ts";
import type { Contact } from "./contacts.ts";

/** A contact matches a vessel when its bearings miss that vessel's true bearing by at most this, typically (median). */
export const MATCH_DEG = 3;

/** A point on a recorded track at some moment, with the heading worked out from the track. */
export interface ReplayPoint {
  x: number;
  y: number;
  depth: number;
  headingDeg: number;
}

/** A track recorded at a fixed interval, starting at `startSeconds`. */
export interface RecordedTrack {
  points: readonly { x: number; y: number; depth?: number }[];
  startSeconds: number;
  intervalSeconds: number;
}

/** The world's true track for one vessel or animal, as a RecordedTrack. */
export function trueTrack(world: World, vesselId: string): RecordedTrack {
  return {
    points: world.history.get(vesselId) ?? [],
    startSeconds: world.historyStartSeconds,
    intervalSeconds: HISTORY_INTERVAL_SECONDS,
  };
}

/**
 * Where a recorded track was at time t (straight-line between records), or
 * null if t is outside it. For up to one interval after the last record
 * (the moment the mission ended usually falls there) it gives the last
 * record, so nothing vanishes at the very end of the replay.
 */
export function positionAt(track: RecordedTrack, t: number): ReplayPoint | null {
  const { points, startSeconds, intervalSeconds } = track;
  if (points.length === 0) return null;
  const steps = (t - startSeconds) / intervalSeconds;
  // After 2 hours the start is a sum of many small steps and may miss t by a hair: count that as the very first record.
  const f = Math.max(0, Math.min(steps, points.length - 1));
  if (steps < -1e-9 || t - startSeconds > points.length * intervalSeconds) return null;
  const i = Math.min(Math.floor(f), points.length - 1);
  const a = points[i];
  const b = points[Math.min(i + 1, points.length - 1)];
  const k = f - i;
  // Heading from the nearest pair of distinct points around t.
  const from = i + 1 < points.length ? a : points[Math.max(0, i - 1)];
  const to = i + 1 < points.length ? b : a;
  const headingDeg = (Math.atan2(to.x - from.x, to.y - from.y) * 180) / Math.PI;
  return {
    x: a.x + (b.x - a.x) * k,
    y: a.y + (b.y - a.y) * k,
    depth: (a.depth ?? 0) + ((b.depth ?? 0) - (a.depth ?? 0)) * k,
    headingDeg: (headingDeg + 360) % 360,
  };
}

/** The part of a recorded track up to time t, ending exactly at the position at t. */
export function trackUpTo(track: RecordedTrack, t: number): { x: number; y: number }[] {
  const { points, startSeconds, intervalSeconds } = track;
  const out: { x: number; y: number }[] = [];
  for (let i = 0; i < points.length; i++) {
    if (startSeconds + i * intervalSeconds > t) break;
    out.push(points[i]);
  }
  const now = positionAt(track, t);
  if (now && out.length > 0) out.push(now);
  return out;
}

/** True compass bearing from a to b, 0-360°. */
function bearing(a: { x: number; y: number }, b: { x: number; y: number }): number {
  return ((Math.atan2(b.x - a.x, b.y - a.y) * 180) / Math.PI + 360) % 360;
}

/** The middle value of a list. Unlike an average, a few wild values hardly move it. */
function median(values: number[]): number {
  const s = [...values].sort((p, q) => p - q);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}

/** Half the angle a round patch fills as seen from a place, degrees (180 from inside it: it is all around you). */
function halfWidthDeg(radiusMetres: number, from: { x: number; y: number }, middle: { x: number; y: number }): number {
  const distance = Math.hypot(middle.x - from.x, middle.y - from.y);
  return distance <= radiusMetres ? 180 : (Math.asin(radiusMetres / distance) * 180) / Math.PI;
}

/** What the Debrief says a contact really was. */
export interface ContactTruth {
  label: string;
  /** The vessel or animal it matched, or null when nothing matched within MATCH_DEG. */
  vesselId: string | null;
  vesselName: string | null;
  /** Typical (median) miss against the best vessel, degrees; null if there were no bearings to check. */
  medianMissDeg: number | null;
}

/**
 * For each contact, the vessel whose true bearings best match the bearings
 * the tracker recorded. Uses your TRUE position at each moment (not where
 * you thought you were), because the question is what was really there.
 *
 * A school of fish or a shrimp bed is wide: a tracker may follow any part of
 * it, far from its middle. So when nothing matches by its middle, bearings
 * that fall anywhere across a wide source count as following it.
 */
export function identifyContacts(contacts: readonly Contact[], world: World): ContactTruth[] {
  const player = world.vessels.find((v) => v.side === "player");
  const ownTrack = player ? trueTrack(world, player.id) : null;
  const others = world.soundSources.filter((v) => v !== player);
  return contacts.map((c) => {
    let best: { id: string; name: string; miss: number } | null = null;
    /** The best match when a wide source's whole width counts, not just its middle. */
    let bestWide: { id: string; name: string; miss: number } | null = null;
    for (const v of others) {
      const track = trueTrack(world, v.id);
      const misses: number[] = [];
      const wideMisses: number[] = [];
      for (const r of c.bearings) {
        const own = ownTrack ? positionAt(ownTrack, r.timeSeconds) : null;
        const them = positionAt(track, r.timeSeconds);
        if (!own || !them) continue;
        // The miss, always the short way round the compass, so 359° and 001° are 2° apart.
        const d = Math.abs(((bearing(own, them) - r.bearingDeg + 540) % 360) - 180);
        misses.push(d);
        if (v instanceof SeaLife && v.radiusMetres > 0)
          wideMisses.push(Math.max(0, d - halfWidthDeg(v.radiusMetres, own, them)));
      }
      if (misses.length === 0) continue;
      const miss = median(misses);
      // Keep the vessel with the smallest typical miss so far.
      if (!best || miss < best.miss) best = { id: v.id, name: v.name, miss };
      if (wideMisses.length > 0) {
        const wideMiss = median(wideMisses);
        if (!bestWide || wideMiss < bestWide.miss) bestWide = { id: v.id, name: v.name, miss: wideMiss };
      }
    }
    if (best && best.miss > MATCH_DEG && bestWide && bestWide.miss <= MATCH_DEG) best = bestWide;
    if (!best) return { label: c.label, vesselId: null, vesselName: null, medianMissDeg: null };
    // Even the best one may be too far off to call it a match.
    const matched = best.miss <= MATCH_DEG;
    return {
      label: c.label,
      vesselId: matched ? best.id : null,
      vesselName: matched ? best.name : null,
      medianMissDeg: best.miss,
    };
  });
}
