/**
 * towed-array.test.ts — checks the towed array behaves like the published ones, and that Mission 3 teaches it.
 *
 * Plain-language summary:
 *   The array follows the sub's track, goes deaf while a turn bends it,
 *   shows every contact on both sides, hears farther than the hull array,
 *   and must be slow to be out. With it aboard nothing else changes. In
 *   Mission 3 it takes both the layer and the array to hear the submarine,
 *   and the whole mission can be won with only what the player sees.
 */

import assert from "node:assert/strict";
import { test } from "node:test";
import { ACOUSTICS, BAND_CENTRE_HZ } from "../src/sensors/acoustics.ts";
import { BEARING_BINS } from "../src/sensors/sonar-array.ts";
import {
  HULL_EQUIVALENT_METRES,
  TOWED_ARRAY,
  flowNoisePerHzDb,
  towedBeamWidthDeg,
} from "../src/sensors/towed-array.ts";
import { Game } from "../src/game/game.ts";
import { MISSIONS, type MissionDefinition } from "../src/game/missions.ts";
import { listenScene } from "../src/sensors/sonar-audio-model.ts";
import { SeaSurface, createRandom, degToRad, headingDifference } from "../src/world/index.ts";

/** Mission 3 without the civilian ships, sea life and rain. */
const QUIET: MissionDefinition = {
  ...MISSIONS.layer,
  scenario: {
    ...MISSIONS.layer.scenario,
    vessels: MISSIONS.layer.scenario.vessels.filter((v) => v.side !== "neutral"),
    seaLife: [],
    rain: [],
  },
};

/** A game with the towed array all the way out, listening with it. */
function streamed(definition: MissionDefinition = QUIET, depth = 230): Game {
  const game = new Game(definition, createRandom(7));
  game.own.orders.depth = depth;
  assert.ok(game.towed.stream());
  game.world.advance(600);
  assert.equal(game.towed.state, "out");
  assert.ok(game.listenWith("towed"));
  return game;
}

const near = (a: number, b: number, tolerance: number) => Math.abs(headingDifference(a, b)) <= tolerance;

/** Average several sweeps' power and return the loudest bearings more than 6° apart, away from your own sub ahead. */
function peaks(game: Game, seconds: number, count: number): number[] {
  const power = new Float64Array(BEARING_BINS);
  game.onSweep = (sweep) => sweep.levels.forEach((db, i) => (power[i] += 10 ** (db / 10)));
  game.world.advance(seconds);
  game.onSweep = () => {};
  const ahead = game.arrayPosition().headingDeg;
  const found: number[] = [];
  for (const i of [...power.keys()].sort((a, b) => power[b] - power[a])) {
    const bearing = i + 0.5;
    if (near(bearing, ahead, 12) || found.some((f) => near(f, bearing, 6))) continue;
    found.push(bearing);
    if (found.length === count) break;
  }
  return found;
}

test("streaming takes the cable's length over the winch speed, and reeling in puts it away", () => {
  const game = new Game(QUIET, createRandom(1));
  assert.equal(game.listenWith("towed"), false, "not before it is out");
  assert.ok(game.towed.stream());
  const seconds = game.towed.fullLength / TOWED_ARRAY.winchMps;
  game.world.advance(seconds - 5);
  assert.equal(game.towed.state, "streaming");
  game.world.advance(10);
  assert.equal(game.towed.state, "out");
  assert.ok(game.listenWith("towed"));
  const contact = game.contacts.create(20, game.world.timeSeconds, game.arrayPosition(), "towed");
  game.stowArray();
  assert.equal(game.listeningWith, "hull");
  assert.equal(contact.tracking, false, "its trackers stop");
  game.world.advance(seconds + 5);
  assert.equal(game.towed.state, "stowed");
});

test("the array can't be streamed too slow or too fast, and droops deaf when you stop", () => {
  const game = new Game(QUIET, createRandom(1));
  game.own.orders.speedKnots = 0;
  game.world.advance(300);
  assert.equal(game.towed.stream(), false);
  game.own.orders.speedKnots = 25;
  game.world.advance(600);
  assert.equal(game.towed.stream(), false);

  const out = streamed();
  const enemy = out.world.getVessel("enemy");
  const moving = out.towed.signalExcessDb(enemy);
  out.own.orders.speedKnots = 0;
  out.world.advance(300);
  assert.equal(out.towed.listening, false);
  assert.ok(out.towed.signalExcessDb(enemy) < moving - 20);
});

test("with the array aboard, everything you hear is exactly as without one", () => {
  // The same mission, once with a towed array nobody touches and once where it has no length at all.
  const levels = [undefined, { cableMetres: 1, arrayMetres: 1 }].map((towedArray) => {
    const game = new Game(
      { ...MISSIONS.circling, scenario: { ...MISSIONS.circling.scenario, towedArray } },
      createRandom(3),
    );
    game.trainNarrowband(20, ACOUSTICS.beamWidthDeg);
    game.world.advance(120);
    return [...game.sweeps[0].levels, ...game.narrowbandLines[0].lofar];
  });
  assert.deepEqual(levels[0], levels[1]);
});

test("the array lies along the track you made, behind you, at the depth you had there", () => {
  const game = streamed();
  const shape = game.towed.shape;
  assert.ok(near(shape.headingDeg, 0, 0.1));
  assert.ok(Math.abs(shape.x) < 1);
  assert.ok(Math.abs(shape.y + game.towed.cableMetres + game.towed.arrayMetres / 2) < 5);
  assert.ok(game.towed.bendLossDb(90) < 0.01, "straight");
  game.own.orders.depth = 330;
  game.world.advance(60);
  assert.ok(game.own.depth > 240 && game.towed.shape.depth < 235, "it follows you down later");
});

test("a turn reaches the array minutes later, bends it deaf, then leaves it straight on the new course", () => {
  const game = streamed();
  const start = game.world.timeSeconds;
  game.own.orders.headingDeg = 90;
  game.world.advance(180);
  assert.ok(near(game.own.headingDeg, 90, 1));
  assert.ok(near(game.towed.shape.headingDeg, 0, 1), "still on the old course");
  assert.equal(game.towed.bent, false);
  let worst = 0;
  let deafFrom = 0;
  while (!near(game.towed.shape.headingDeg, 90, 0.5) && game.world.timeSeconds - start < 900) {
    game.world.advance(5);
    worst = Math.max(worst, game.towed.bendLossDb(game.towed.shape.headingDeg + 90));
    if (game.towed.bent && !deafFrom) deafFrom = game.world.timeSeconds - start;
  }
  game.world.advance(30);
  const settled = game.world.timeSeconds - start;
  assert.ok(worst > 10, `worst loss ${worst.toFixed(1)} dB`);
  assert.ok(deafFrom > 200 && settled < 480, `deaf from ${deafFrom} s, settled by ${settled} s`);
  assert.equal(game.towed.bent, false);
  assert.equal(game.towed.secondsToStraighten(), 0);
});

test("every contact shows on both sides of the array, and only the real one stays put when you turn", () => {
  const game = streamed();
  const enemy = game.world.getVessel("enemy");
  const real = () => game.world.soundPath(game.towed.listener, enemy).bearingDeg;
  const before = peaks(game, 120, 2);
  assert.ok(
    before.some((b) => near(b, real(), 2)),
    `${before} should hold ${real()}`,
  );
  assert.ok(
    before.some((b) => near(b, -real(), 2)),
    `${before} should hold the mirror of ${real()}`,
  );
  game.own.orders.headingDeg = 90;
  game.world.advance(480);
  const after = peaks(game, 120, 2);
  assert.ok(after.some((b) => near(b, real(), 2)));
  assert.ok(
    after.some((b) => near(b, 180 - real(), 2)),
    "the mirror moved by twice the turn",
  );
});

test("the sound and narrowband hear a contact just as well on its mirror bearing", () => {
  const game = streamed();
  const real = game.world.soundPath(game.towed.listener, game.world.getVessel("enemy")).bearingDeg;
  const heard = (bearing: number) =>
    listenScene(game.world, game.own, game.array, bearing).contacts.find((c) => near(c.trueBearingDeg, real, 1))!
      .aboveNoiseDb;
  assert.ok(Math.abs(heard(real) - heard(-real)) < 0.1);
  assert.ok(heard(real) > heard(real + 40) + 10);
});

test("beam width and gain follow the published rules for a line of hydrophones", () => {
  const length = TOWED_ARRAY.arrayMetres;
  const wavelength = TOWED_ARRAY.soundSpeed / BAND_CENTRE_HZ;
  const side = towedBeamWidthDeg(length, BAND_CENTRE_HZ, 90);
  assert.ok(Math.abs(side - (51 * wavelength) / length) < 1e-9);
  assert.ok(Math.abs(towedBeamWidthDeg(length, BAND_CENTRE_HZ, 30) - 2 * side) < 1e-9, "twice as wide 30° off the end");
  const end = towedBeamWidthDeg(length, BAND_CENTRE_HZ, 0);
  assert.ok(end > 8 && end < 14, `${end.toFixed(1)}° wide at the ends`);
  const game = streamed();
  const gain = game.towed.arrayGainDb - game.sonar.arrayGainDb;
  assert.ok(Math.abs(gain - 10 * Math.log10(length / HULL_EQUIVALENT_METRES)) < 1e-9);
  assert.ok(gain > 9 && gain < 11);
});

test("flow noise rises 2 dB per knot and sits just above sea state 1 at 15 knots", () => {
  const { atHz } = TOWED_ARRAY.flow;
  const seaState1 = new SeaSurface(1).ambientNoiseDb(atHz, 50);
  assert.ok(Math.abs(flowNoisePerHzDb(15, atHz) - seaState1 - 1) < 1e-9);
  assert.ok(Math.abs(flowNoisePerHzDb(12, atHz) - flowNoisePerHzDb(9, atHz) - 6) < 1e-9);
  assert.ok(Math.abs(flowNoisePerHzDb(12, 300) - flowNoisePerHzDb(12, 3_000) - 30) < 1e-9);
});

test("the array hears past your own noise: at 12 knots it gains far more over the hull array than at 4", () => {
  const advantage = (knots: number) => {
    const game = streamed();
    game.own.orders.speedKnots = knots;
    game.world.advance(120);
    const { sonar, towed } = game;
    return towed.arrayGainDb - towed.noiseBudget().totalDb - (sonar.arrayGainDb - sonar.noiseBudget().totalDb);
  };
  assert.ok(Math.abs(advantage(4) - 9.8) < 0.5);
  assert.ok(advantage(12) > 14);
});

test("bearings from the towed array are kept from where the array is, not the sub", () => {
  const game = streamed();
  const bearing = game.world.soundPath(game.towed.listener, game.world.getVessel("enemy")).bearingDeg;
  const contact = game.contacts.create(bearing, game.world.timeSeconds, game.arrayPosition(), "towed");
  game.world.advance(60);
  assert.ok(contact.bearings.length > 20, "it follows the trace");
  const last = contact.bearings.at(-1)!;
  assert.ok(game.navigation.y - last.ownY > 500);
  assert.ok(near(last.bearingDeg, bearing, 2));
});

test("Mission 3: hearing the submarine clearly takes both the layer and the towed array", () => {
  const average = (depth: number) => {
    const game = streamed(MISSIONS.layer, depth);
    const enemy = game.world.getVessel("enemy");
    let hull = 0;
    let towed = 0;
    const n = 20;
    for (let i = 0; i < n; i++) {
      game.world.advance(30);
      hull += game.sonar.signalExcessDb(enemy) / n;
      towed += game.towed.signalExcessDb(enemy) / n;
    }
    return { hull, towed };
  };
  const above = average(50);
  const below = average(230);
  assert.ok(above.hull < -8, `hull above the layer ${above.hull.toFixed(1)} dB`);
  assert.ok(above.towed < -2, `towed above the layer ${above.towed.toFixed(1)} dB`);
  assert.ok(below.hull < 0, `hull below the layer ${below.hull.toFixed(1)} dB`);
  assert.ok(below.towed > 5, `towed below the layer ${below.towed.toFixed(1)} dB`);
});

test("a player using only the probe, the towed array and the chart can win Mission 3", () => {
  // Without the civilian ships, because this simple player follows the loudest sound.
  const game = new Game(QUIET, createRandom(42));
  game.mission.state = "running";
  const orders = game.own.orders;

  // The layer: where the probe's sound-speed line first turns back.
  const probe = game.launchProbe("temperature")!;
  game.towed.stream();
  game.world.advance(200);
  const top = probe.samples.slice(0, 250);
  const layer = top.reduce((best, s) => (s.soundSpeed > best.soundSpeed ? s : best)).depth;
  assert.ok(game.mission.reportLayer(probe, layer).confirmed, `read ${layer} m`);

  // Below it, with the array out: two streaks. After a turn, the one that stayed is real.
  orders.depth = layer + 130;
  game.world.advance(420);
  assert.ok(game.listenWith("towed"));
  const both = peaks(game, 120, 2);
  orders.headingDeg = 90;
  game.world.advance(480);
  const again = peaks(game, 120, 2);
  const real = again.find((b) => both.some((a) => near(a, b, 8)))!;
  assert.ok(real !== undefined, `${both} then ${again}`);
  const first = { ...game.arrayPosition(), bearing: real };

  // A few kilometres along, mark again and cross the two lines.
  orders.speedKnots = 8;
  game.world.advance(1_200);
  orders.speedKnots = 4;
  game.world.advance(120);
  const later = peaks(game, 120, 2).find((b) => near(b, real, 40))!;
  const second = { ...game.arrayPosition(), bearing: later };
  const a = [Math.sin(degToRad(first.bearing)), Math.cos(degToRad(first.bearing))];
  const b = [Math.sin(degToRad(second.bearing)), Math.cos(degToRad(second.bearing))];
  const det = -a[0] * b[1] + a[1] * b[0];
  const t = (-(second.x - first.x) * b[1] + (second.y - first.y) * b[0]) / det;
  const report = game.mission.report(first.x + a[0] * t, first.y + a[1] * t);
  assert.ok(report.found, `estimate was ${report.errorMetres.toFixed(0)} m from the submarine`);
  assert.equal(game.mission.state, "found");
  assert.ok(game.world.timeSeconds < 60 * 60, "within an hour of mission time");
});
