/**
 * missions.ts — the list of missions the player can choose from.
 *
 * Plain-language summary:
 *   Each mission says which map to load (a scenario), what the player is
 *   looking for (a vessel or a wreck), how close a report must be to count,
 *   whether the player must also measure the water's layer first, and a few
 *   presentation details. Adding a mission means adding an entry
 *   here and its briefing text in index.html. Random maps make their own
 *   definition when they are generated (random-map.ts).
 */

import {
  CIRCLING_SUB_SCENARIO,
  LAYER_TRAINING_SCENARIO,
  TREASURE_HUNT_SCENARIO,
  type Scenario,
} from "../world/index.ts";

/** The missions on the menu. */
export type MissionId = "treasure" | "circling" | "layer";

/**
 * What a mission asks for:
 * - "vessel" or "wreck": find that one thing, by its id in the scenario.
 * - "contacts": work out what every one of these ships and animals is (random maps).
 * - "none": nothing at all; the player explores as long as they like (random maps, freeplay).
 */
export type MissionTarget =
  | { kind: "vessel" | "wreck"; id: string }
  | { kind: "contacts"; ids: string[] }
  | { kind: "none" };

/** Everything that makes one mission: its map, its goal, how it is scored and how it is presented. */
export interface MissionDefinition {
  /** A menu mission's id, "random" for a generated map, or "bench" for the developer audio test bench (src/bench/). */
  id: MissionId | "random" | "bench";
  /** Its number on the menu (0 when it isn't on it). */
  number: number;
  title: string;
  scenario: Scenario;
  /** What the player must do (see MissionTarget). */
  target: MissionTarget;
  /** A report within this distance of the target counts as found. */
  successRadiusMetres: number;
  /**
   * Set for missions where the player must also report the depth of the
   * layer (from a water probe): how close counts, in metres. The mission
   * ends when both the layer and the target are found, in either order.
   */
  layerGoal?: { toleranceMetres: number };
  /** Area marked on the chart as "search here" (map metres), if any. */
  searchArea?: { x0: number; y0: number; x1: number; y1: number };
  /** Which sonar screen is shown first. */
  startSonar: "passive" | "active";
  /** What the target is called in messages. */
  targetName: string;
  /** Random maps only (random-map.ts): the code that recreates the map, the orders, and what the crew knows. */
  randomMap?: { code: string; orders: string; facts: { label: string; text: string }[] };
}

/** The three hand-built missions. The menu's buttons, and each mission's briefing text, are in index.html. */
export const MISSIONS: Record<MissionId, MissionDefinition> = {
  treasure: {
    id: "treasure",
    number: 1,
    title: "Sunken Ship Treasure Hunt",
    scenario: TREASURE_HUNT_SCENARIO,
    target: { kind: "wreck", id: "wreck" },
    // Generous next to a 110 m ship, because your own position estimate drifts too.
    successRadiusMetres: 500,
    searchArea: { x0: 3_000, y0: 12_000, x1: 10_000, y1: 19_000 },
    startSonar: "active",
    targetName: "the wreck",
  },
  circling: {
    id: "circling",
    number: 2,
    title: "Find the Circling Sub",
    scenario: CIRCLING_SUB_SCENARIO,
    target: { kind: "vessel", id: "enemy" },
    successRadiusMetres: 1_000,
    startSonar: "passive",
    targetName: "the enemy",
  },
  layer: {
    id: "layer",
    number: 3,
    title: "Below the Layer",
    scenario: LAYER_TRAINING_SCENARIO,
    target: { kind: "vessel", id: "enemy" },
    successRadiusMetres: 1_000,
    // A probe's own depth error is up to 2% (2 m here); the rest is for reading the graph.
    layerGoal: { toleranceMetres: 15 },
    startSonar: "passive",
    targetName: "the submarine",
  },
};
