/**
 * mission.ts — keeps score during a mission.
 *
 * Plain-language summary:
 *   The player marks bearings on the chart, works out where the target is
 *   (a sub or a wreck, see missions.ts), and reports a position. A report
 *   counts as a find if it lands within the mission's success radius of
 *   where the target really is at that moment. Misses only say "nothing
 *   confirmed there": a real crew wouldn't be told how far off they were.
 *
 *   Some missions (missions.ts, layerGoal) also ask for the depth of the
 *   water's layer, read off a water probe's graph. It is checked against the
 *   true layer at the place and time that probe was launched. The mission is
 *   over when everything asked for has been found, in either order.
 *
 *   Random maps add two kinds of mission. In "identify every contact" the
 *   player classifies the contacts in their log and hands the whole list in;
 *   the answer says how many of the ships and animals they have right, but
 *   not which. In freeplay there is nothing to win: a report says whether a
 *   wreck or a submarine is really there, and the mission carries on.
 *
 *   This file only keeps score; it never draws anything.
 */

import type { ProbeReading } from "../sensors/water-probe.ts";
import { SeaLife, Vessel, type SoundSource, type World } from "../world/index.ts";
import type { Classification, Contact } from "./contacts.ts";
import type { MissionDefinition } from "./missions.ts";
import { identifyContacts } from "./replay.ts";

/** What the player should call each vessel class in the contact log. */
const RIGHT_NAME: Record<string, Classification> = {
  "bulk-carrier": "Merchant",
  "container-ship": "Container ship",
  "ropax-ferry": "Ferry",
  "fishing-boat": "Fishing",
  "enemy-sub-a": "Submarine",
};

/** The right classification for a ship or animal ("Biologic" is the sonar crews' word for sea life). */
export function rightClassification(source: SoundSource): Classification {
  if (source instanceof SeaLife) return "Biologic";
  return (source instanceof Vessel && RIGHT_NAME[source.classId ?? ""]) || "Unknown";
}

/** In freeplay, a report this close to a wreck or a submarine counts, metres: the same as in the missions. */
const FREEPLAY_RADIUS = { wreck: 500, vessel: 1_000 } as const;

/** A bearing line the player drew from their estimated position. */
export interface BearingMark {
  timeSeconds: number;
  /** Where the player THOUGHT they were (dead reckoning), not the truth. */
  fromX: number;
  fromY: number;
  bearingDeg: number;
}

/** One position the player reported, and how it turned out. */
export interface Report {
  timeSeconds: number;
  x: number;
  y: number;
  found: boolean;
  /** True distance from the target, revealed only in the debrief (Infinity in freeplay when there is nothing to find). */
  errorMetres: number;
}

/** One hand-in of the contact log, in "identify every contact". */
export interface ContactsReport {
  timeSeconds: number;
  /** How many of the ships and animals were classified correctly, out of how many. */
  right: number;
  total: number;
}

/** One report of the layer's depth, read off a probe's graph. */
export interface LayerReport {
  timeSeconds: number;
  /** Which probe it was read from ("P1"). */
  probe: string;
  depth: number;
  confirmed: boolean;
  /** The true layer depth where that probe fell, revealed only in the debrief. */
  trueDepth: number;
}

/** "gaveUp": the player ended the mission from the briefing to see the Debrief. */
export type MissionState = "briefing" | "running" | "found" | "gaveUp";

/** The scorekeeper for one mission. */
export class Mission {
  /** Where the mission has got to: being briefed, under way, won, or given up. */
  state: MissionState = "briefing";
  /** The bearing lines marked so far, oldest first. */
  readonly marks: BearingMark[] = [];
  /** Every position reported so far, oldest first. */
  readonly reports: Report[] = [];
  /** Every layer depth reported so far (missions that ask for one). */
  readonly layerReports: LayerReport[] = [];
  /** Every hand-in of the contact log so far ("identify every contact"). */
  readonly contactsReports: ContactsReport[] = [];
  /** The rules of this mission: what to find and how close counts. */
  readonly definition: MissionDefinition;
  /** The hidden world, used only to check answers against the truth. */
  private readonly world: World;

  /** Start a clean score sheet. */
  constructor(world: World, definition: MissionDefinition) {
    this.world = world;
    this.definition = definition;
  }

  /** Where the target truly is right now (hidden from the player's screens). Null when the mission has no single target. */
  targetPosition(): { x: number; y: number } | null {
    const t = this.definition.target;
    if (t.kind === "vessel") return this.world.getVessel(t.id);
    if (t.kind === "wreck") return this.world.getWreck(t.id);
    return null;
  }

  /**
   * Check the whole contact log ("identify every contact"). A ship or animal
   * counts when at least one contact followed it and every contact that did
   * carries the right name. Contacts still marked Unknown are ignored.
   */
  reportContacts(contacts: readonly Contact[]): ContactsReport {
    const target = this.definition.target;
    const ids = target.kind === "contacts" ? target.ids : [];
    // What each logged contact was really following, worked out from its bearings.
    const truths = identifyContacts(contacts, this.world);
    let right = 0;
    for (const id of ids) {
      const source = this.world.soundSources.find((s) => s.id === id)!;
      // Every name the player gave to contacts that followed this ship or animal.
      const names = contacts
        .filter((c, i) => truths[i].vesselId === id && c.classification !== "Unknown")
        .map((c) => c.classification);
      if (names.length > 0 && names.every((n) => n === rightClassification(source))) right++;
    }
    const result = { timeSeconds: this.world.timeSeconds, right, total: ids.length };
    this.contactsReports.push(result);
    if (ids.length > 0 && right === ids.length) this.state = "found";
    return result;
  }

  /** Remember a bearing line, so the chart can draw it. */
  addMark(mark: BearingMark): void {
    this.marks.push(mark);
  }

  /** Remove the most recent bearing mark (undo). */
  undoMark(): void {
    this.marks.pop();
  }

  /** Has the target been found? */
  get targetFound(): boolean {
    return this.reports.some((r) => r.found);
  }

  /** Has the layer been reported correctly (true at once in missions that don't ask for it)? */
  get layerFound(): boolean {
    return !this.definition.layerGoal || this.layerReports.some((r) => r.confirmed);
  }

  /** The mission is won once everything it asks for has been found. */
  private finishIfDone(): void {
    if (this.targetFound && this.layerFound) this.state = "found";
  }

  /** Check a layer depth read off a probe's graph against the true layer where that probe fell. */
  reportLayer(reading: ProbeReading, depth: number): LayerReport {
    // The water exactly where and when the probe fell, not where the boat is now.
    const water = this.world.waterField.columnAt(reading.trueX, reading.trueY, reading.launchedSeconds);
    const trueDepth = water.sonicLayerDepth;
    const tolerance = this.definition.layerGoal?.toleranceMetres ?? 0;
    const result: LayerReport = {
      timeSeconds: this.world.timeSeconds,
      probe: reading.label,
      depth,
      confirmed: Math.abs(depth - trueDepth) <= tolerance,
      trueDepth,
    };
    this.layerReports.push(result);
    this.finishIfDone();
    return result;
  }

  /** End the mission without finding the target (the Debrief then shows what was really there). */
  giveUp(): void {
    if (this.state === "running") this.state = "gaveUp";
  }

  /** Check a reported position against the hidden truth. */
  report(x: number, y: number): Report {
    // Distance from the reported place to anything else on the map.
    const away = (p: { x: number; y: number }) => Math.hypot(p.x - x, p.y - y);
    const target = this.targetPosition();
    let errorMetres: number;
    let found: boolean;
    if (target) {
      errorMetres = away(target);
      found = errorMetres <= this.definition.successRadiusMetres;
    } else {
      // Freeplay: is there any wreck or submarine near here?
      const wrecks = this.world.wrecks.map(away);
      const subs = this.world.vessels.filter((v) => v.side === "enemy").map(away);
      errorMetres = Math.min(...wrecks, ...subs);
      found = wrecks.some((d) => d <= FREEPLAY_RADIUS.wreck) || subs.some((d) => d <= FREEPLAY_RADIUS.vessel);
    }
    const result: Report = {
      timeSeconds: this.world.timeSeconds,
      x,
      y,
      found,
      errorMetres,
    };
    this.reports.push(result);
    if (target) this.finishIfDone();
    return result;
  }
}
