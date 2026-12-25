/**
 * play-random-maps.ts — makes a row of random maps, lets the scripted player
 * (tests/random-map-player.ts) try to win each, and prints how it went.
 * Used to measure whether the fairness checks are strict enough.
 *
 * Run from the project folder:  node scripts/play-random-maps.ts sub 1 50
 * (goal: wreck, sub or contacts; first seed; last seed). Add the word large at
 * the end for Large (48 km) maps. A wreck map takes about 10 seconds, a
 * submarine map 1 to 3.
 */

import { formatCode, generateMap, type Goal } from "../src/generator/index.ts";
import { playRandomMap } from "../tests/random-map-player.ts";

const goal = process.argv[2] as Goal;
const [first, last] = [Number(process.argv[3] ?? 1), Number(process.argv[4] ?? 10)];
const size = process.argv[5] === "large" ? "large" : "standard";
const minutes: number[] = [];
for (let seed = first; seed <= last; seed++) {
  const map = generateMap({ goal, size, seed });
  const game = playRandomMap(map, seed);
  if (game.won) minutes.push(game.minutes);
  console.log(
    `${formatCode(map)}  ${game.won ? "won " : "LOST"}  ${game.minutes.toFixed(0)} min, ${game.reports} report(s)` +
      `${game.ranAground ? ", ran aground" : ""}  [${map.region.name}, ${map.conditions.climateName}, sea state ${map.scenario.seaState}]`,
  );
}
minutes.sort((a, b) => a - b);
const share = (p: number) => minutes[Math.floor(p * (minutes.length - 1))]?.toFixed(0);
console.log(
  `Won ${minutes.length} of ${last - first + 1}. Mission minutes: half under ${share(0.5)}, 90% under ${share(0.9)}, longest ${share(1)}.`,
);
