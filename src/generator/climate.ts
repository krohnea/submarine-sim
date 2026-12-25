/**
 * climate.ts — picks a place on Earth, a season and a time of day for a
 * random map, and works out its water, weather and tide.
 *
 * Plain-language summary:
 *   Warm tropical water, a mid-latitude summer and a cold winter sea carry
 *   sound very differently. Each climate below lists realistic ranges, and
 *   one map rolls its numbers inside them. The season sets how deep the wind
 *   has stirred the top of the sea: about 20 m in a mid-latitude summer and
 *   150 m in winter (de Boyer Montegut et al. 2004), and 10 to 200 m over
 *   most of the oceans (Stewart). Surface temperatures stay between -2 and
 *   30 degrees C, with 8 to 15 degrees between summer and winter at
 *   mid-latitudes (Webb).
 *
 *   The depth and temperature at the bottom of the thermocline, the
 *   salinities and the weather odds are our own estimates inside those rules;
 *   we found no single open table for them.
 */

import type { ShowerSpec, TideSpec, WaterSpec } from "../world/index.ts";
import type { Dice } from "./dice.ts";

/** The lowest and highest value something may take. */
interface Range {
  min: number;
  max: number;
}

/** One kind of sea: a place and season, with the range each of its numbers is rolled from. Temperatures in °C, depths in metres. */
interface Climate {
  /** For the briefing: "a mid-latitude summer". */
  name: string;
  latitude: Range;
  surfaceTemperature: Range;
  surfaceSalinity: Range;
  mixedLayerDepth: Range;
  /** How far below the mixed layer the thermocline ends, and how cold it is there. */
  thermoclineThickness: Range;
  thermoclineBottomTemperature: Range;
  seaState: Range;
  rainChance: number;
}

/** Short way to write a Range. */
const range = (min: number, max: number): Range => ({ min, max });

/** The seas a random map can be set in. Each is equally likely. */
export const CLIMATES: readonly Climate[] = [
  {
    name: "the tropics",
    latitude: range(10, 22),
    surfaceTemperature: range(25, 29),
    surfaceSalinity: range(34.5, 36.5),
    mixedLayerDepth: range(30, 80),
    thermoclineThickness: range(120, 200),
    thermoclineBottomTemperature: range(12, 15),
    seaState: range(1, 3),
    rainChance: 0.5,
  },
  {
    name: "a mid-latitude summer",
    latitude: range(30, 48),
    surfaceTemperature: range(17, 24),
    surfaceSalinity: range(34.5, 36.3),
    mixedLayerDepth: range(20, 45),
    thermoclineThickness: range(70, 130),
    thermoclineBottomTemperature: range(9, 13),
    seaState: range(1, 3),
    rainChance: 0.2,
  },
  {
    name: "a mid-latitude autumn",
    latitude: range(30, 48),
    surfaceTemperature: range(13, 18),
    surfaceSalinity: range(34.5, 36),
    mixedLayerDepth: range(50, 100),
    thermoclineThickness: range(80, 140),
    thermoclineBottomTemperature: range(8, 11),
    seaState: range(2, 4),
    rainChance: 0.4,
  },
  {
    name: "a mid-latitude winter",
    latitude: range(35, 48),
    surfaceTemperature: range(9, 13),
    surfaceSalinity: range(34.8, 36),
    mixedLayerDepth: range(100, 150),
    thermoclineThickness: range(100, 180),
    thermoclineBottomTemperature: range(5.5, 8),
    seaState: range(3, 5),
    rainChance: 0.5,
  },
  {
    name: "a northern summer",
    latitude: range(52, 64),
    surfaceTemperature: range(8, 13),
    surfaceSalinity: range(33.5, 35),
    mixedLayerDepth: range(20, 50),
    thermoclineThickness: range(60, 120),
    thermoclineBottomTemperature: range(4.5, 6.5),
    seaState: range(1, 4),
    rainChance: 0.4,
  },
];

/** The climate, water and weather rolled for one map. */
export interface Conditions {
  climateName: string;
  latitudeDeg: number;
  startHour: number;
  water: WaterSpec;
  seaState: number;
  tide: TideSpec;
  rain: ShowerSpec[];
}

/** @param steadyWater keep currents gentle, for maps where the player must report a position within 500 m. */
export function rollConditions(dice: Dice, sizeMetres: number, steadyWater: boolean): Conditions {
  const climate = dice.pick(CLIMATES);
  const roll = (r: Range) => dice.between(r.min, r.max);
  const latitudeDeg = roll(climate.latitude);
  const startHour = dice.between(0, 24);
  const seaState = dice.whole(climate.seaState.min, climate.seaState.max);
  const mixedLayerDepth = roll(climate.mixedLayerDepth);
  const bottomSalinity = dice.between(34.6, 35.1);
  const windTowardDeg = dice.bearing();
  // A Large map (4 times the area) has room for twice as many eddies and showers.
  const roomFor = sizeMetres > 30_000 ? 2 : 1;
  const eddies = [];
  for (let i = 0; i < roomFor; i++) {
    if (steadyWater || !dice.chance(0.5)) continue;
    eddies.push({
      x: dice.between(0.2, 0.8) * sizeMetres,
      y: dice.between(0.2, 0.8) * sizeMetres,
      radiusMetres: dice.between(2_500, 5_000),
      peakKnots: dice.between(0.1, 0.3),
      clockwise: dice.chance(0.5),
    });
  }
  const water: WaterSpec = {
    surfaceTemperature: roll(climate.surfaceTemperature),
    surfaceSalinity: roll(climate.surfaceSalinity),
    mixedLayerDepth,
    thermoclineBottomDepth: mixedLayerDepth + roll(climate.thermoclineThickness),
    thermoclineBottomTemperature: roll(climate.thermoclineBottomTemperature),
    thermoclineBottomSalinity: bottomSalinity,
    deepTemperature: dice.between(2, 3.5),
    deepSalinity: dice.between(34.7, 34.95),
    currentTowardDeg: dice.bearing(),
    // Kept gentle on purpose: your position estimate drifts with the current, and there is no way yet to fix it
    // at sea. At 0.2 knots it is about 550 m off after an hour and a half; at 0.4 knots, too far to report within 1 km.
    currentKnots: steadyWater ? dice.between(0.05, 0.15) : dice.between(0.05, 0.2),
    currentDetail: { fadeDepthMetres: dice.between(150, 400), eddies, windTowardDeg, latitudeDeg },
    variation: {
      mixedLayerChangeWestToEastM: dice.between(-0.25, 0.25) * mixedLayerDepth,
      mixedLayerChangeSouthToNorthM: dice.between(-0.15, 0.15) * mixedLayerDepth,
      mixedLayerDeepeningMPerHour: seaState >= 3 ? dice.between(1, 5) : 0,
      startHourLocal: startHour,
      // Calm seas warm most at the top; wind stirs the warmth away.
      afternoonWarmingC: dice.between(0.3, 1) * Math.max(0, 1 - seaState / 5),
      afternoonWarmingDepthM: 15,
    },
  };
  const rain: ShowerSpec[] = [];
  if (dice.chance(climate.rainChance)) {
    for (let i = dice.whole(1, 2 * roomFor); i > 0; i--) {
      rain.push({
        x: dice.between(0, sizeMetres),
        y: dice.between(0, sizeMetres),
        towardDeg: windTowardDeg + dice.between(-20, 20),
        knots: dice.between(8, 18),
        radiusMetres: dice.between(2_000, 4_000),
        peakMmPerHour: dice.between(5, 40),
      });
    }
  }
  return {
    climateName: climate.name,
    latitudeDeg,
    startHour,
    water,
    seaState,
    // Rounded, because the fathometer page prints it.
    tide: { rangeMetres: Math.round(dice.between(0.5, 3) * 10) / 10, startHoursAfterHighWater: dice.between(0, 12) },
    rain,
  };
}
