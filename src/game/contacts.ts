/**
 * contacts.ts — the contact log: trackers, Sierra numbers, classification,
 * and target motion analysis (fitting a track to bearings).
 *
 * Plain-language summary:
 *   Real sonar crews put a "tracker" on each sound they care about and give
 *   it a label: S-1, S-2... (S for Sierra, a sonar contact). The tracker
 *   follows the sound across the waterfall and writes down its bearing
 *   every sweep, so the team gets a bearing history without anyone
 *   watching it constantly.
 *
 *   Here a tracker does exactly that, using only what the waterfall shows:
 *   each new sweep (2 s), it averages the last few sweeps (as an operator's
 *   eye does on the waterfall, so a faint steady trace beats flickering
 *   noise), then looks within a few degrees of the contact's last bearing
 *   for the loudest bearing that stands at least TRACKER.detectDb above the
 *   background around it. If found, it records that
 *   bearing (refined between whole degrees) with the time and where you
 *   THOUGHT you were (dead reckoning). If nothing stands out for
 *   TRACKER.loseAfterSeconds, the tracker reports "lost" and stops; the
 *   player can put it back on the trace.
 *
 *   A tracker belongs to the array it was started on (hull or towed) and
 *   follows only that array's sweeps. Bearings from the towed array are kept
 *   with the array's estimated position, well behind the sub.
 *
 *   Target motion analysis (TMA): bearings alone don't give range. The
 *   player proposes a solution (range and bearing now, the target's course
 *   and speed); `predictBearing` works out what bearing that track would
 *   have shown at each recorded moment, and `fitScore` says how far, on
 *   average, the real bearings are from it. A good solution fits every
 *   bearing. With only one steady leg many solutions fit equally well:
 *   `legCount` counts your own course changes, because turning to a new
 *   leg is what makes range solvable (bearing-only tracking:
 *   https://arxiv.org/abs/2002.09183).
 *
 *   Nothing here is saved anywhere: the log lives only in the open tab.
 */

import type { ArrayName, SonarSweep } from "../sensors/sonar-array.ts";
import { normalizeHeading } from "../world/index.ts";

/** Tracker settings. */
export const TRACKER = {
  /** How far either side of the last bearing to look for the trace, degrees. */
  gateDeg: 4,
  /** How many recent sweeps are averaged before looking (5 sweeps = 10 s). */
  averageSweeps: 5,
  /**
   * How far the averaged trace must stand above the LOCAL background (the
   * middle value of the bearings around it, outside the gate), dB. Local,
   * so the noisier sectors (your baffles, a loud ship nearby) don't count.
   */
  detectDb: 3,
  /** How far either side of the gate the local background is read, degrees. */
  backgroundDeg: 15,
  /** Give up after this long without the trace, simulated seconds. */
  loseAfterSeconds: 60,
  /** Keep at most this many bearings per contact (the oldest are dropped). */
  maxBearings: 1_200,
};

/** A change of own course bigger than this (degrees) starts a new leg. */
export const NEW_LEG_DEG = 20;

/** What the player calls a contact. "Unknown" until they decide. */
export const CLASSIFICATIONS = [
  "Unknown",
  "Merchant",
  "Container ship",
  "Ferry",
  "Fishing",
  "Submarine",
  "Biologic",
  "False contact",
] as const;
/** Any one of the names above. */
export type Classification = (typeof CLASSIFICATIONS)[number];

/** One recorded bearing. */
export interface BearingRecord {
  timeSeconds: number;
  bearingDeg: number;
  /** Where you THOUGHT the listening array was (dead reckoning), and which way it pointed, at that moment. */
  ownX: number;
  ownY: number;
  ownHeadingDeg: number;
}

/**
 * A proposed track for the contact, all as seen at `timeSeconds`:
 * its bearing and range from your estimated position then, and its
 * course and speed (assumed steady).
 */
export interface Solution {
  timeSeconds: number;
  bearingDeg: number;
  rangeMetres: number;
  courseDeg: number;
  speedKnots: number;
}

/** One line of the contact log: a sound the player has put a tracker on, and all that is known about it. */
export interface Contact {
  /** "S-1", "S-2"... */
  label: string;
  /** The number in the label. */
  number: number;
  classification: Classification;
  /** Optional class picked from the contact database (vessel class id). */
  classId: string | null;
  /** When the player created it, simulated seconds. */
  createdSeconds: number;
  /** The array its tracker listens with. */
  array: ArrayName;
  /** True while the tracker is following the sound. */
  tracking: boolean;
  /** When the tracker last saw the trace. */
  lastSeenSeconds: number;
  /** Every bearing recorded so far, oldest first. */
  bearings: BearingRecord[];
  /** The player's worked-out track, or null if none has been stored. */
  solution: Solution | null;
}

/** The whole log for one mission. */
export class ContactLog {
  /** Every contact, in the order they were created. */
  readonly contacts: Contact[] = [];
  /** The number the next contact will get. */
  private nextNumber = 1;
  /** Each array's last few sweeps, newest last, for averaging. */
  private readonly recent: Record<ArrayName, Float32Array[]> = { hull: [], towed: [] };
  /** Called whenever something in the log changes (the screens listen). */
  onChange: () => void = () => {};

  /** Start a new contact with a tracker on `bearingDeg`, following one array. `own` is where that array is. */
  create(
    bearingDeg: number,
    now: number,
    own: { x: number; y: number; headingDeg: number },
    array: ArrayName = "hull",
  ): Contact {
    const n = this.nextNumber++;
    const contact: Contact = {
      label: `S-${n}`,
      number: n,
      classification: "Unknown",
      classId: null,
      createdSeconds: now,
      array,
      tracking: true,
      lastSeenSeconds: now,
      bearings: [],
      solution: null,
    };
    // The bearing the player clicked is the first one on record. The tracker looks near it from now on.
    this.record(contact, bearingDeg, now, own);
    this.contacts.push(contact);
    this.onChange();
    return contact;
  }

  /** Put an existing contact's tracker back on a trace (after it was lost, or onto a new bearing). */
  retrack(
    contact: Contact,
    bearingDeg: number,
    now: number,
    own: { x: number; y: number; headingDeg: number },
    array: ArrayName = "hull",
  ): void {
    contact.array = array;
    contact.tracking = true;
    contact.lastSeenSeconds = now;
    this.record(contact, bearingDeg, now, own);
    this.onChange();
  }

  /** Stop tracking a contact (it stays in the log). */
  stop(contact: Contact): void {
    contact.tracking = false;
    this.onChange();
  }

  /** Remove a contact from the log. Its number is not reused. */
  remove(contact: Contact): void {
    const i = this.contacts.indexOf(contact);
    if (i >= 0) this.contacts.splice(i, 1);
    this.onChange();
  }

  /** Find a contact by its label, such as "S-2". */
  byLabel(label: string): Contact | undefined {
    return this.contacts.find((c) => c.label === label);
  }

  /** The most recently created contact, if any. */
  newest(): Contact | undefined {
    return this.contacts.at(-1);
  }

  /**
   * Feed a new waterfall sweep to every running tracker on that array. `own`
   * is the array's dead reckoning position and heading at the sweep's time.
   */
  update(sweep: SonarSweep, own: { x: number; y: number; headingDeg: number }, array: ArrayName = "hull"): void {
    const recent = this.recent[array];
    recent.push(sweep.levels);
    if (recent.length > TRACKER.averageSweeps) recent.shift();
    // For each tracker on this array: look for the trace near where it last was, and note it down if found.
    const averaged = averageLevels(recent);
    let changed = false;
    for (const c of this.contacts) {
      if (!c.tracking || c.array !== array) continue;
      const last = c.bearings.at(-1);
      if (!last) continue;
      const found = findTrace(averaged, last.bearingDeg);
      // Found: write it down. Not found: keep looking, and give up only after a minute without it.
      if (found !== null) {
        this.record(c, found, sweep.timeSeconds, own);
        c.lastSeenSeconds = sweep.timeSeconds;
        changed = true;
      } else if (sweep.timeSeconds - c.lastSeenSeconds > TRACKER.loseAfterSeconds) {
        c.tracking = false;
        changed = true;
      }
    }
    if (changed) this.onChange();
  }

  /** Write one bearing into a contact's record, dropping the oldest when the record is full. */
  private record(c: Contact, bearingDeg: number, now: number, own: { x: number; y: number; headingDeg: number }): void {
    c.bearings.push({
      timeSeconds: now,
      bearingDeg: normalizeHeading(bearingDeg),
      ownX: own.x,
      ownY: own.y,
      ownHeadingDeg: own.headingDeg,
    });
    if (c.bearings.length > TRACKER.maxBearings) c.bearings.shift();
  }
}

/** Average several sweeps' levels, bearing by bearing (in dB, as the eye averages brightness). */
export function averageLevels(sweeps: Float32Array[]): Float32Array {
  const out = new Float32Array(sweeps[0].length);
  for (const s of sweeps) for (let i = 0; i < out.length; i++) out[i] += s[i] / sweeps.length;
  return out;
}

/**
 * The loudest bearing within the gate around `nearDeg` that stands at least
 * TRACKER.detectDb above the background, refined between whole degrees by
 * fitting a curve through the peak and its neighbours. Null if none.
 * `levels` has one value per whole degree of true bearing (0-359).
 */
export function findTrace(levels: Float32Array, nearDeg: number): number | null {
  const n = levels.length;
  const centre = Math.round(nearDeg);
  let best = -1;
  let bestDb = -Infinity;
  for (let d = -TRACKER.gateDeg; d <= TRACKER.gateDeg; d++) {
    const i = (((centre + d) % n) + n) % n;
    if (levels[i] > bestDb) {
      bestDb = levels[i];
      best = i;
    }
  }
  // Local background: the median of the bearings just outside the gate.
  const around: number[] = [];
  for (let d = TRACKER.gateDeg + 1; d <= TRACKER.gateDeg + TRACKER.backgroundDeg; d++) {
    around.push(levels[(((centre + d) % n) + n) % n], levels[(((centre - d) % n) + n) % n]);
  }
  around.sort((a, b) => a - b);
  const background = around[Math.floor(around.length / 2)];
  if (best < 0 || bestDb - background < TRACKER.detectDb) return null;
  const left = levels[(best - 1 + n) % n];
  const right = levels[(best + 1) % n];
  // Fit a parabola through the peak and its two neighbours. Its top is the best guess of where the sound
  // really is between whole degrees, never more than half a degree away.
  const denom = left - 2 * bestDb + right;
  const shift = denom < 0 ? Math.max(-0.5, Math.min(0.5, (0.5 * (left - right)) / denom)) : 0;
  // Slot i covers bearings i to i+1, so its centre is i + 0.5 (as on the waterfall).
  return normalizeHeading(best + 0.5 + shift);
}

/** Smallest signed difference a - b between two bearings, degrees (-180..180). */
export function bearingDiff(a: number, b: number): number {
  return ((((a - b) % 360) + 540) % 360) - 180;
}

/** Where a solution puts the target at time `t`, in map metres. */
export function solutionPosition(s: Solution, ownAtSolution: { x: number; y: number }, t: number) {
  // Start at the contact's place when the solution was made, then move it along its course at its speed.
  const b = (s.bearingDeg * Math.PI) / 180;
  const x0 = ownAtSolution.x + Math.sin(b) * s.rangeMetres;
  const y0 = ownAtSolution.y + Math.cos(b) * s.rangeMetres;
  const c = (s.courseDeg * Math.PI) / 180;
  const v = (s.speedKnots * 1852) / 3600;
  const dt = t - s.timeSeconds;
  return { x: x0 + Math.sin(c) * v * dt, y: y0 + Math.cos(c) * v * dt };
}

/**
 * Your estimated position at time `t`, read from the contact's own bearing
 * records (the nearest record in time). Used to anchor a solution.
 */
export function ownAt(contact: Contact, t: number): { x: number; y: number } {
  let best = contact.bearings[0];
  for (const b of contact.bearings) if (Math.abs(b.timeSeconds - t) < Math.abs(best.timeSeconds - t)) best = b;
  return { x: best.ownX, y: best.ownY };
}

/** The bearing a solution predicts for one record (from where you thought you were then). */
export function predictBearing(s: Solution, anchor: { x: number; y: number }, rec: BearingRecord): number {
  const p = solutionPosition(s, anchor, rec.timeSeconds);
  return normalizeHeading((Math.atan2(p.x - rec.ownX, p.y - rec.ownY) * 180) / Math.PI);
}

/**
 * How well a solution fits the contact's bearings: the root-mean-square
 * difference between recorded and predicted bearings, degrees. Smaller is
 * better; about 1° or less is as good as the sonar's own scatter allows.
 */
export function fitScore(contact: Contact, s: Solution): number {
  if (contact.bearings.length === 0) return NaN;
  const anchor = ownAt(contact, s.timeSeconds);
  let sum = 0;
  for (const rec of contact.bearings) sum += bearingDiff(rec.bearingDeg, predictBearing(s, anchor, rec)) ** 2;
  return Math.sqrt(sum / contact.bearings.length);
}

/** A leg must hold its heading within this many degrees... */
const LEG_STEADY_DEG = 5;
/** ...for at least this long (seconds) to count. */
const LEG_MIN_SECONDS = 60;

/**
 * How many steady legs your own boat ran while this contact was tracked. A
 * leg is a stretch of at least LEG_MIN_SECONDS holding one heading (within
 * LEG_STEADY_DEG); it counts as new when its heading differs from the
 * previous leg's by more than NEW_LEG_DEG. Time spent turning belongs to no
 * leg. One leg = range cannot be solved yet.
 */
export function legCount(contact: Contact): number {
  const headings: number[] = [];
  let start = 0;
  const recs = contact.bearings;
  // Called when a run of steady heading ends: counts it if it lasted long enough and is a new direction.
  const closeRun = (end: number) => {
    if (end <= start) return;
    if (recs[end - 1].timeSeconds - recs[start].timeSeconds < LEG_MIN_SECONDS) return;
    const h = recs[start].ownHeadingDeg;
    const prev = headings.at(-1);
    if (prev === undefined || Math.abs(bearingDiff(h, prev)) > NEW_LEG_DEG) headings.push(h);
  };
  for (let i = 1; i <= recs.length; i++) {
    if (i === recs.length || Math.abs(bearingDiff(recs[i].ownHeadingDeg, recs[start].ownHeadingDeg)) > LEG_STEADY_DEG) {
      closeRun(i);
      start = i;
    }
  }
  return headings.length;
}

/** Bearing trend: degrees per minute over the last two minutes (positive = drawing right). */
export function bearingRate(contact: Contact): number | null {
  const last = contact.bearings.at(-1);
  if (!last) return null;
  const old = contact.bearings.find((b) => b.timeSeconds >= last.timeSeconds - 120);
  if (!old || last.timeSeconds - old.timeSeconds < 30) return null;
  return (bearingDiff(last.bearingDeg, old.bearingDeg) / (last.timeSeconds - old.timeSeconds)) * 60;
}
