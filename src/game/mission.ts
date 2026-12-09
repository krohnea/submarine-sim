/**
 * mission.ts — the rules of the prototype mission: "find the circling sub".
 *
 * Plain-language summary:
 *   The player listens, marks bearings to the contact on the chart, works
 *   out where it is, and reports a position. A report counts as a find if it
 *   lands within SUCCESS_RADIUS_METRES of where the enemy really is at that
 *   moment. Misses only say "no contact confirmed there": a real crew
 *   wouldn't be told how far off they were.
 *
 *   This file only keeps score; it never draws anything.
 */

import type { World } from "../world/index.ts";

export const SUCCESS_RADIUS_METRES = 1_000;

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

export type MissionState = "briefing" | "running" | "found";

export class Mission {
  state: MissionState = "briefing";
  readonly marks: BearingMark[] = [];
  readonly reports: Report[] = [];
  private readonly world: World;
  private readonly targetId: string;

  constructor(world: World, targetId = "enemy") {
    this.world = world;
    this.targetId = targetId;
  }

  addMark(mark: BearingMark): void {
    this.marks.push(mark);
  }

  /** Remove the most recent bearing mark (undo). */
  undoMark(): void {
    this.marks.pop();
  }

  /** Check a reported position against the hidden truth. */
  report(x: number, y: number): Report {
    const target = this.world.getVessel(this.targetId);
    const errorMetres = Math.hypot(target.x - x, target.y - y);
    const result: Report = {
      timeSeconds: this.world.timeSeconds,
      x,
      y,
      found: errorMetres <= SUCCESS_RADIUS_METRES,
      errorMetres,
    };
    this.reports.push(result);
    if (result.found) this.state = "found";
    return result;
  }
}
