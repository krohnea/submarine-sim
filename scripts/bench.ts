/**
 * bench.ts — measures how much computer time the hidden world needs.
 *
 * Plain-language summary:
 *   The design doc promised to measure, not assume, that the simulation is
 *   light enough for a browser. This script times the main jobs and prints
 *   plain numbers. Run it with:  npm run bench
 */

import { PassiveSonar } from "../src/sensors/passive-sonar.ts";
import { ActiveSonar, type PingSettings } from "../src/sensors/active-sonar.ts";
import { CIRCLING_SUB_SCENARIO, TREASURE_HUNT_SCENARIO, World } from "../src/world/index.ts";

const time = (fn: () => void): number => {
  const start = performance.now();
  fn();
  return performance.now() - start;
};

let world!: World;
const buildMs = time(() => (world = new World(CIRCLING_SUB_SCENARIO)));
world.advance(60); // warm up

const simulatedSeconds = 3600;
const stepMs = time(() => world.advance(simulatedSeconds));
const player = world.getVessel("player");
const enemy = world.getVessel("enemy");
const queries = 10_000;
const pathMs = time(() => {
  for (let i = 0; i < queries; i++) world.soundPath(player, enemy);
});

const perRealSecondMs = stepMs / simulatedSeconds;
console.log(`World build (terrain, water tables):  ${buildMs.toFixed(1)} ms, once at load`);
console.log(`One simulated hour (36,000 ticks):     ${stepMs.toFixed(1)} ms`);
console.log(
  `Cost per second of play at 1x speed:   ${perRealSecondMs.toFixed(3)} ms  (= ${(perRealSecondMs / 10).toFixed(4)}% of one CPU core)`,
);
const rangeKm = world.soundPath(player, enemy).horizontalRange / 1000;
console.log(
  `Sound-path check (${rangeKm.toFixed(1)} km, incl. terrain walk): ${((pathMs / queries) * 1000).toFixed(1)} microseconds each`,
);

const sonar = new PassiveSonar(world, "player");
const sweeps = 1_000;
const sweepMs = time(() => {
  for (let i = 0; i < sweeps; i++) sonar.sweep();
});
console.log(`One passive sonar sweep (360 bearings):  ${((sweepMs / sweeps) * 1000).toFixed(0)} microseconds`);

// Active sonar: one ping on the Mission 1 map, from the middle of the search box.
const treasure = new World(TREASURE_HUNT_SCENARIO);
Object.assign(treasure.getVessel("player"), { x: 6_500, y: 14_000, depth: 250 });
const active = new ActiveSonar(treasure, "player");
const settings: [string, PingSettings][] = [
  ["low pitch, 4 km", { band: "low", power: "medium", beam: "wide", steerDeg: 0, rangeMetres: 4_000 }],
  ["low pitch, 8 km", { band: "low", power: "medium", beam: "wide", steerDeg: 0, rangeMetres: 8_000 }],
  ["high pitch, 2 km", { band: "high", power: "medium", beam: "wide", steerDeg: 0, rangeMetres: 2_000 }],
  ["high pitch, 4 km", { band: "high", power: "medium", beam: "wide", steerDeg: 0, rangeMetres: 4_000 }],
];
for (const [label, s] of settings) {
  active.ping(s); // warm up
  const ms = time(() => {
    for (let i = 0; i < 5; i++) active.ping(s);
  });
  console.log(`One active ping (${label}): ${(ms / 5).toFixed(0)} ms`);
}
