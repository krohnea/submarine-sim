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
 *   This file only keeps score; it never draws anything.
 */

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

/** "gaveUp": the player ended the mission from the briefing to see the Debrief. */
export type MissionState = "briefing" | "running" | "found" | "gaveUp";

export class Mission {
  state: MissionState = "briefing";
  readonly marks: BearingMark[] = [];
  readonly reports: Report[] = [];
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
    if (result.found) this.state = "found";
    return result;
  }
}
