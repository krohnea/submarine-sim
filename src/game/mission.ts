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
 *   This file only keeps score; it never draws anything.
 */

import type { ProbeReading } from "../sensors/water-probe.ts";
import type { World } from "../world/index.ts";
import type { MissionDefinition } from "./missions.ts";

/** A bearing line the player drew from their estimated position. */
export interface BearingMark {
  timeSeconds: number;
  /** Where the player THOUGHT they were (dead reckoning), not the truth. */
  fromX: number;
  fromY: number;
  bearingDeg: number;
}

export interface Report {
  timeSeconds: number;
  x: number;
  y: number;
  found: boolean;
  /** True distance from the enemy, revealed only in the debrief. */
  errorMetres: number;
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

export class Mission {
  state: MissionState = "briefing";
  readonly marks: BearingMark[] = [];
  readonly reports: Report[] = [];
  readonly layerReports: LayerReport[] = [];
  readonly definition: MissionDefinition;
  private readonly world: World;

  constructor(world: World, definition: MissionDefinition) {
    this.world = world;
    this.definition = definition;
  }

  /** Where the target truly is right now (hidden from the player's screens). */
  targetPosition(): { x: number; y: number } {
    const t = this.definition.target;
    return t.kind === "vessel" ? this.world.getVessel(t.id) : this.world.getWreck(t.id);
  }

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

  private finishIfDone(): void {
    if (this.targetFound && this.layerFound) this.state = "found";
  }

  /** Check a layer depth read off a probe's graph against the true layer where that probe fell. */
  reportLayer(reading: ProbeReading, depth: number): LayerReport {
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
    const target = this.targetPosition();
    const errorMetres = Math.hypot(target.x - x, target.y - y);
    const result: Report = {
      timeSeconds: this.world.timeSeconds,
      x,
      y,
      found: errorMetres <= this.definition.successRadiusMetres,
      errorMetres,
    };
    this.reports.push(result);
    this.finishIfDone();
    return result;
  }
}
