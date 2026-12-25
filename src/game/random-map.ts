/**
 * random-map.ts — turns a generated map into a mission the game can play,
 * and into the words the player reads about it.
 *
 * Plain-language summary:
 *   The generator (src/generator/) works in depths, temperatures and
 *   positions. This file is the go-between: it writes the mission's title and
 *   scoring rules, and describes the place, the weather and the chart in
 *   plain sentences for the New Map screen and the Briefing.
 *
 *   It tells the player only what a real crew would be told before sailing:
 *   the sort of seafloor, the season, the weather, and how the chart was
 *   surveyed. It never gives away where the target is, the layer's depth, or
 *   which ships and animals are about. Finding those out is the game.
 */

import { formatCode, type GeneratedMap, type Goal } from "../generator/index.ts";
import type { MissionDefinition, MissionTarget } from "./missions.ts";

/** What each goal is called on screen, what counts as finding it, and which sonar suits it. */
const GOAL_RULES: Record<
  Goal,
  Pick<MissionDefinition, "title" | "successRadiusMetres" | "startSonar" | "targetName"> & { orders: string }
> = {
  wreck: {
    title: "Find the Wreck",
    // The same allowance as Mission 1: your own position estimate drifts too.
    successRadiusMetres: 500,
    startSonar: "active",
    targetName: "the wreck",
    orders:
      "A cargo ship sank somewhere inside the dashed box. The chart doesn't show it, and may not show the rocks around it either. Find the wreck and report its position within 500 m.",
  },
  sub: {
    title: "Find the Submarine",
    // The same allowance as Missions 2 and 3: a moving target, found by crossing bearings.
    successRadiusMetres: 1_000,
    startSonar: "passive",
    targetName: "the submarine",
    orders:
      "A submarine is patrolling somewhere inside the dashed box. Find it by listening, and report its position within 1 km.",
  },
  contacts: {
    title: "Identify Every Contact",
    successRadiusMetres: 0, // no position is asked for
    startSonar: "passive",
    targetName: "the contacts",
    // The number is filled in from the map (countOrders below).
    orders: "",
  },
  free: {
    title: "Freeplay",
    successRadiusMetres: 0, // nothing to win; mission.ts says what a report confirms
    startSonar: "passive",
    targetName: "anything",
    orders:
      "No orders this time: explore, listen and practise for as long as you like. There may be a wreck or a submarine about, or neither. If you think you have found one, report it and you'll be told whether you're right. End the mission whenever you want to see what was really there.",
  },
};

/** The orders for "identify every contact", with the number of ships and animals on this map. */
const countOrders = (count: number): string =>
  `${count} ships, animals or submarines are making noise around you. Work out what every one of them is. ` +
  `Start a contact on each trace, choose what it is in the contact log, then press Report My Contacts. ` +
  `You'll be told how many you have right, but not which.`;

/** What the player must do on a map, in the form the scoring understands. */
function targetOf(map: GeneratedMap): MissionTarget {
  switch (map.goal) {
    case "wreck":
      return { kind: "wreck", id: map.targetIds[0] };
    case "sub":
      return { kind: "vessel", id: map.targetIds[0] };
    case "contacts":
      return { kind: "contacts", ids: map.targetIds };
    case "free":
      return { kind: "none" };
  }
}

/** The mission a generated map stands for. */
export function missionFor(map: GeneratedMap): MissionDefinition {
  const { orders: standing, ...rules } = GOAL_RULES[map.goal];
  const orders = map.goal === "contacts" ? countOrders(map.targetIds.length) : standing;
  return {
    ...rules,
    id: "random",
    number: 0, // random maps have a code instead of a number
    scenario: map.scenario,
    target: targetOf(map),
    searchArea: map.searchArea,
    randomMap: { code: formatCode(map), orders, facts: describeMap(map) },
  };
}

/** The sea, in the words sailors use for sea states 0 to 6 (World Meteorological Organization scale). */
const SEA_WORDS = ["glassy calm", "calm", "smooth", "slight", "moderate", "rough", "very rough"];

/** What the crew is told about a place before sailing, one fact per line. */
export function describeMap(map: GeneratedMap): { label: string; text: string }[] {
  const { region, conditions, scenario } = map;
  const survey = scenario.survey!;
  const islands = scenario.islands?.length ?? 0;
  const hour = Math.floor(conditions.startHour);
  const minutes = Math.floor((conditions.startHour - hour) * 60);
  const time = `${String(hour).padStart(2, "0")}:${String(minutes).padStart(2, "0")}`;
  const rain = conditions.rain.length > 0 ? ", with rain showers about" : ", dry";
  // Standard maps are the size every mission is, so only a Large one is worth a line.
  const size =
    map.size === "large"
      ? [
          {
            label: "Area",
            text: `A Large map, 48 km across.${map.searchArea ? " The search area is no bigger, but the way there is longer." : ""}`,
          },
        ]
      : [];
  return [
    ...size,
    { label: "Seafloor", text: `${region.name}. ${region.description}` },
    ...(islands > 0
      ? [
          {
            label: islands === 1 ? "Island" : "Islands",
            text:
              `The chart shows ${islands === 1 ? "an island" : `${islands} islands`}. Keep well clear of the shallows ` +
              `round ${islands === 1 ? "it" : "them"}, and remember that land blocks sound.`,
          },
        ]
      : []),
    { label: "Water", text: `${capital(conditions.climateName)}, about ${Math.round(conditions.latitudeDeg)}° north.` },
    {
      label: "Weather",
      text: `Sea state ${conditions.seaState} (${SEA_WORDS[conditions.seaState]})${rain}. You start at ${time} local time.`,
    },
    {
      label: "Chart",
      text:
        `Drawn from depths measured along lines ${kilometres(survey.lineSpacingMetres)} apart, ` +
        `one every ${kilometres(survey.soundingSpacingMetres)}. Anything between them was missed.`,
    },
  ];
}

/** "1.4 km", or "850 m" for short distances. */
const kilometres = (metres: number): string =>
  metres >= 1_000 ? `${(metres / 1_000).toFixed(1)} km` : `${Math.round(metres / 10) * 10} m`;

/** The same words with a capital first letter. */
const capital = (words: string): string => words[0].toUpperCase() + words.slice(1);
