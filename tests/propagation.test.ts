/**
 * propagation.test.ts — checks that sound bends, bounces and fades the way real sound does.
 *
 * Plain-language summary:
 *   The sound tracer (src/world/rays.ts, propagation.ts) replaced straight
 *   lines with bent sound paths. These checks compare it with textbook
 *   results: plain spreading in uniform water, Snell's law, the surface
 *   duct, shadow zones and convergence zones in the standard deep-ocean
 *   test profile, seafloor and surface bounce losses, sound bending over a
 *   ridge, water layers that change by place and time, and reverberation on
 *   pings. Run with:  npm test
 */

import assert from "node:assert/strict";
import { test } from "node:test";
import { ActiveSonar, ACTIVE_SONAR } from "../src/sensors/active-sonar.ts";
import {
  CIRCLING_SUB_SCENARIO,
  SEABED_MATERIALS,
  TREASURE_HUNT_SCENARIO,
  World,
  beamEnergy,
  bottomLossDb,
  copyCrossing,
  deepOceanSlice,
  knifeEdgeLossDb,
  scatteringLayerDepth,
  surfaceLossDb,
  traceFan,
  tracePropagation,
  type RayCrossing,
  type SliceEnvironment,
} from "../src/world/index.ts";

const deg = (d: number) => (d * Math.PI) / 180;
const [MUD, SAND, ROCK] = SEABED_MATERIALS;

/** A flat-bottomed slice with the same sound speed everywhere (no bending). */
function uniformSlice(length: number, bottom: number, type = 0, waveHeightM = 0): SliceEnvironment {
  const speeds = new Float32Array(bottom + 60).fill(1500);
  const n = Math.ceil(length / 50) + 2;
  return {
    length: length + 50,
    bottomStep: 50,
    bottomDepths: new Float32Array(n).fill(bottom),
    bottomTypes: new Uint8Array(n).fill(type),
    profiles: [
      { range: 0, speeds },
      { range: length, speeds },
    ],
    waveHeightM,
  };
}

/** Transmission loss (dB) from a source to one listener in a slice, at a pitch, without absorption. */
function lossIn(
  env: SliceEnvironment,
  sourceDepth: number,
  range: number,
  depth: number,
  hz = 1_000,
  keep: (c: RayCrossing) => boolean = () => true,
): number {
  const crossings: RayCrossing[] = [];
  const fan = { maxAngleDeg: 80, rayCount: 321, stepMetres: 25 };
  traceFan(env, sourceDepth, { ...fan, recordRanges: [range], onCrossing: (_i, c) => crossings.push(copyCrossing(c)) });
  const spacing = (2 * deg(fan.maxAngleDeg)) / (fan.rayCount - 1);
  const c0 = env.profiles[0].speeds[Math.round(sourceDepth)];
  let e = 0;
  for (const c of crossings) if (keep(c)) e += beamEnergy(c, depth, range, spacing, c0, hz, 0);
  return e > 0 ? -10 * Math.log10(e) : Infinity;
}

test("in uniform deep water, sound spreads like the textbook: direct path plus its surface echo", () => {
  // Calm sea, so the surface is a perfect mirror. The expected answer adds the
  // direct path and the surface-reflected path (an "image" source above the surface).
  for (const range of [1_000, 3_000, 10_000]) {
    const got = lossIn(uniformSlice(range + 100, 4_900), 500, range, 1_000);
    const direct = Math.hypot(range, 500);
    const image = Math.hypot(range, 1_500);
    const expected = -10 * Math.log10(1 / direct ** 2 + 1 / image ** 2);
    assert.ok(Math.abs(got - expected) < 1, `at ${range} m: ${got.toFixed(1)} dB, textbook ${expected.toFixed(1)} dB`);
  }
});

test("Snell's law: along a bent path, cos(angle) / sound speed stays the same", () => {
  const env = deepOceanSlice(40_000);
  const seen: { angle: number; speed: number; bounces: number }[] = [];
  traceFan(env, 300, {
    maxAngleDeg: 8,
    rayCount: 3,
    stepMetres: 10,
    recordRanges: Array.from({ length: 30 }, (_, i) => (i + 1) * 1_000),
    onCrossing: (_i, c) => {
      if (c.ray === 2) seen.push({ angle: c.angle, speed: c.speed, bounces: c.bottomBounces + c.surfaceBounces });
    },
  });
  const unbounced = seen.filter((s) => s.bounces === 0);
  assert.ok(unbounced.length > 10);
  const first = Math.cos(unbounced[0].angle) / unbounced[0].speed;
  for (const s of unbounced) {
    const value = Math.cos(s.angle) / s.speed;
    assert.ok(
      Math.abs(value / first - 1) < 2e-4,
      `ray parameter drifted by ${((value / first - 1) * 1e6).toFixed(0)} ppm`,
    );
  }
});

test("deep ocean (Munk profile): a shadow zone, then a convergence zone about 55-70 km out", () => {
  // Counting only paths that never touch the seafloor (bottom bounce partly fills a real shadow zone too).
  const env = deepOceanSlice(100_000);
  const near = 100;
  const refracted = (c: RayCrossing) => c.bottomBounces === 0;
  const shadow = lossIn(env, near, 12_000, near, 300, refracted);
  const between = lossIn(env, near, 40_000, near, 300, refracted);
  let bestRange = 0;
  let best = Infinity;
  for (let r = 50_000; r <= 75_000; r += 2_500) {
    const loss = lossIn(env, near, r, near, 300, refracted);
    if (loss < best) {
      best = loss;
      bestRange = r;
    }
  }
  assert.ok(shadow > 110, `shadow zone at 12 km: ${shadow.toFixed(0)} dB`);
  assert.ok(bestRange >= 55_000 && bestRange <= 70_000, `loudest at ${bestRange / 1000} km`);
  assert.ok(between - best > 10, `zone ${best.toFixed(0)} dB vs ${between.toFixed(0)} dB at 40 km`);
});

test("the surface duct: a shallow source is louder to a shallow listener than to a deep one", () => {
  const world = new World(CIRCLING_SUB_SCENARIO);
  const source = { x: 19_000, y: 4_000, depth: 30 };
  const loss = (depth: number) =>
    tracePropagation(world.terrain, world.waterField, 0.9, 0, source, { x: 19_000, y: 12_000, depth }).lossDb(950);
  assert.ok(loss(250) - loss(30) > 6, `in duct ${loss(30).toFixed(1)} dB, below ${loss(250).toFixed(1)} dB`);
});

test("seafloor bounce loss follows the material: sand keeps sound below its critical angle, mud loses more", () => {
  // Sand's critical grazing angle: arccos(1500 / 1725) = 29.6 degrees.
  assert.ok(bottomLossDb(SAND, deg(15)) < 1);
  assert.ok(bottomLossDb(SAND, deg(60)) > 5);
  assert.ok(bottomLossDb(MUD, deg(20)) > bottomLossDb(SAND, deg(20)) + 5);
  // Rock: hard, with almost no loss at very shallow angles, but shear waves steal energy at moderate ones.
  assert.ok(bottomLossDb(ROCK, deg(2)) < 2);
  assert.ok(bottomLossDb(ROCK, deg(20)) > 5);
});

test("bottom bounce carries sound in shallow water, and a hard bottom carries more than mud", () => {
  const mud = lossIn(uniformSlice(10_100, 300, 0), 150, 10_000, 150);
  const sand = lossIn(uniformSlice(10_100, 300, 1), 150, 10_000, 150);
  const spherical = 20 * Math.log10(10_000);
  assert.ok(sand < mud - 3, `sand ${sand.toFixed(1)} dB, mud ${mud.toFixed(1)} dB`);
  assert.ok(sand < spherical, `bounces make shallow water louder than open-water spreading (${sand.toFixed(1)} dB)`);
});

test("surface bounce loss grows with sea state and pitch, and calm water loses nothing", () => {
  assert.equal(surfaceLossDb(0, 3_500, deg(10)), 0);
  assert.ok(surfaceLossDb(1.9, 3_500, deg(10)) > surfaceLossDb(0.4, 3_500, deg(10)));
  assert.ok(surfaceLossDb(0.9, 25_000, deg(10)) > surfaceLossDb(0.9, 1_000, deg(10)));
});

test("a ridge in the way: the straight line is blocked but some sound bends over the crest", () => {
  assert.ok(Math.abs(knifeEdgeLossDb(0) - 6) < 0.1, "an edge just touching the line costs 6 dB");
  const world = new World(CIRCLING_SUB_SCENARIO);
  const mount = CIRCLING_SUB_SCENARIO.seamounts[0];
  const a = { x: mount.x - 3_000, y: mount.y, depth: 150 };
  const b = { x: mount.x + 3_000, y: mount.y, depth: 150 };
  const blocked = tracePropagation(world.terrain, world.waterField, 0.9, 0, a, b);
  assert.ok(world.terrain.checkLine(a, b).blocked);
  assert.ok(blocked.lossDb(950) < 200, "some sound still arrives");
  const clear = tracePropagation(
    world.terrain,
    world.waterField,
    0.9,
    0,
    { ...a, y: a.y + 6_000 },
    { ...b, y: b.y + 6_000 },
  );
  assert.ok(blocked.lossDb(950) - clear.lossDb(950) > 10, "the seamount costs more than 10 dB");
});

test("water layers vary by place and time: deeper mixed layer offshore, deepening with wind, afternoon warming", () => {
  const field = new World(CIRCLING_SUB_SCENARIO).waterField;
  assert.ok(field.mixedLayerDepthAt(23_000, 12_000, 0) > field.mixedLayerDepthAt(1_000, 12_000, 0) + 15);
  assert.ok(field.mixedLayerDepthAt(12_000, 12_000, 3 * 3600) > field.mixedLayerDepthAt(12_000, 12_000, 0) + 10);
  // The mission starts at 19:00; 19 hours later it's 14:00: the sun has warmed the top.
  const evening = field.columnAt(12_000, 12_000, 0);
  const afternoon = field.columnAt(12_000, 12_000, 19 * 3600);
  assert.equal(evening.warming.celsius, 0);
  assert.ok(afternoon.warming.celsius > 0.5);
  assert.ok(afternoon.soundSpeedAt(0) > afternoon.soundSpeedAt(10), "warm top: sound now bends down, not trapped");
});

test("traced paths are kept, and re-traced only when an end moves or time passes", () => {
  const world = new World(CIRCLING_SUB_SCENARIO);
  const player = world.getVessel("player");
  const enemy = world.getVessel("enemy");
  world.soundPath(player, enemy);
  const before = world.propagation.traces;
  world.soundPath(player, enemy);
  assert.equal(world.propagation.traces, before, "same positions: reused");
  player.depth += 20;
  world.soundPath(player, enemy);
  assert.equal(world.propagation.traces, before + 1, "listener moved: re-traced");
});

test("reverberation: pings come back from sea life and waves, strongest close in", () => {
  // The deep scattering layer: deep by day, near the surface at night.
  assert.ok(scatteringLayerDepth(12) > 300 && scatteringLayerDepth(0) < 150);
  // Measured layers move 5-12 cm a second (DOSITS); halfway up at 18:30 and halfway down at 05:30.
  const middle = (scatteringLayerDepth(12) + scatteringLayerDepth(0)) / 2;
  assert.ok(
    Math.abs(scatteringLayerDepth(18.5) - middle) < 1e-6 && Math.abs(scatteringLayerDepth(5.5) - middle) < 1e-6,
  );
  const metresPerSecond = (scatteringLayerDepth(18.4) - scatteringLayerDepth(18.6)) / (0.2 * 3600);
  assert.ok(metresPerSecond >= 0.05 - 1e-9 && metresPerSecond <= 0.12, `${metresPerSecond} m/s`);
  const world = new World(TREASURE_HUNT_SCENARIO);
  Object.assign(world.getVessel("player"), { x: 6_500, y: 14_000, depth: 100 });
  const settings = { band: "low", power: "high", beam: "wide", steerDeg: 0, rangeMetres: 4_000 } as const;
  const mean = (levels: Float32Array, bins: number, from: number, to: number) => {
    let sum = 0;
    for (let b = 0; b < 360; b++) for (let r = from; r < to; r++) sum += 10 ** (levels[b * bins + r] / 10);
    return 10 * Math.log10(sum / (360 * (to - from)));
  };
  const withReverb = new ActiveSonar(world, "player", () => 0.5).ping(settings);
  const mutable = ACTIVE_SONAR as { reverberation: boolean };
  mutable.reverberation = false;
  try {
    const without = new ActiveSonar(world, "player", () => 0.5).ping(settings);
    // Water-column cells close in (before the first seafloor echoes at ~150 m below): reverberation only.
    const n = withReverb.rangeBins;
    assert.ok(mean(withReverb.levels, n, 2, 10) - mean(without.levels, n, 2, 10) > 3);
    // Far out the haze fades below the noise.
    assert.ok(mean(withReverb.levels, n, 2, 10) > mean(withReverb.levels, n, n - 20, n));
  } finally {
    mutable.reverberation = true;
  }
});
