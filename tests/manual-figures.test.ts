/**
 * manual-figures.test.ts — checks that the Manual's live pictures show what
 * their captions say.
 *
 * Plain-language summary:
 *   The Manual's pictures are drawn at play time from small made-up seas
 *   (src/manual/figure-scenes.ts) run through the real simulation. The
 *   captions in src/manual/manual.md describe what each picture shows. These
 *   tests run the same seas here (without drawing) and check the facts the
 *   captions state, so a later physics change can't quietly make a caption
 *   wrong. If one fails, look at the picture again and fix the caption or
 *   the scene.
 *   Run with:  npm test
 */

import assert from "node:assert/strict";
import { test } from "node:test";
import { Game } from "../src/game/game.ts";
import { ACOUSTICS, transmissionLossDb } from "../src/sensors/acoustics.ts";
import { NARROWBAND } from "../src/sensors/narrowband.ts";
import { createRandom, gridEnergyAt, headingDifference, metresOffshore } from "../src/world/index.ts";
import {
  FISHING_BOAT_SECTOR,
  PICTURE_ISLAND,
  SCENE_SECONDS,
  bouncePicture,
  deepPicture,
  echoesMission,
  fishingBoatMission,
  islandMission,
  layerPicture,
  passingShipMission,
  ridgeMission,
} from "../src/manual/figure-scenes.ts";

/** Strongest bearing (degrees) in a sweep. */
const peakBearing = (levels: ArrayLike<number>): number => {
  let best = 0;
  for (let i = 1; i < levels.length; i++) if (levels[i] > levels[best]) best = i;
  return best;
};

test("waterfall picture: the carrier's bearing swings through 090 while the boat's stays near 315", () => {
  const game = new Game(passingShipMission(), createRandom(11));
  const carrier = game.world.getVessel("carrier");
  const boat = game.world.getVessel("boat");
  const bearing = (v: typeof carrier) => game.world.soundPath(game.own, v).bearingDeg;
  const startCarrier = bearing(carrier);
  const startBoat = bearing(boat);
  game.world.advance(SCENE_SECONDS.passingShip);
  const endCarrier = bearing(carrier);
  assert.ok(startCarrier > 30 && startCarrier < 50, `carrier starts near 040, was ${startCarrier}`);
  assert.ok(endCarrier > 120 && endCarrier < 145, `carrier ends near 130, was ${endCarrier}`);
  assert.ok(Math.abs(headingDifference(startBoat, 315)) < 2, `boat near 315, was ${startBoat}`);
  assert.ok(Math.abs(headingDifference(bearing(boat), startBoat)) < 1, "boat's bearing doesn't move");
  // The display shows the carrier as the loudest thing, outside the baffles.
  assert.ok(Math.abs(headingDifference(peakBearing(game.sweeps[60].levels), 90)) < 25);
});

test("LOFAR and DEMON pictures: the fishing boat's lines are where the captions say", () => {
  const game = new Game(fishingBoatMission(), createRandom(11));
  game.trainNarrowband(FISHING_BOAT_SECTOR.centreDeg, FISHING_BOAT_SECTOR.widthDeg);
  game.world.advance(SCENE_SECONDS.passingShip);
  const line = game.narrowbandLines[0];
  const strongest = (levels: ArrayLike<number>, binHz: number, count: number) =>
    [...Array.from(levels).keys()]
      .sort((a, b) => levels[b] - levels[a])
      .slice(0, count)
      .map((i) => i * binHz);
  const near = (list: number[], hz: number, within: number) => list.some((f) => Math.abs(f - hz) <= within);
  const lofar = strongest(line.lofar, NARROWBAND.lofarBinHz, 8);
  for (const hz of [16, 50, 76]) assert.ok(near(lofar, hz, 1), `LOFAR line near ${hz} Hz: ${lofar}`);
  // Each line must be plain to see in the picture as drawn (Evened), from top to bottom:
  // colour starts at 1 dB and is half bright at 7 dB.
  for (const hz of [16, 50, 76]) {
    const heights = game.narrowbandLines.map((l) =>
      Math.max(...l.lofarEvened.slice(Math.round((hz - 1) * 2), Math.round((hz + 1) * 2) + 1)),
    );
    const average = heights.reduce((a, b) => a + b, 0) / heights.length;
    assert.ok(average > 5, `LOFAR line near ${hz} Hz averages ${average.toFixed(1)} dB in the picture`);
  }
  const demon = strongest(line.demon, NARROWBAND.demonBinHz, 4);
  assert.ok(near(demon, 3.9, 0.15), `DEMON shaft line near 3.9 Hz: ${demon}`);
  assert.ok(near(demon, 15.6, 0.2), `DEMON blade line near 15.6 Hz: ${demon}`);
  // The broadband background stays dark enough for the lines to stand out.
  const sorted = Array.from(line.lofar).sort((a, b) => a - b);
  assert.ok(sorted[sorted.length >> 1] < 4, "LOFAR background not swamped");
});

test("scope picture: one ping, all its echoes back within the scene time", () => {
  const game = new Game(echoesMission(), createRandom(11));
  game.pingSettings = { band: "low", power: "medium", beam: "wide", steerDeg: 0, rangeMetres: 4_000 };
  game.requestPing();
  game.world.advance(SCENE_SECONDS.echoes);
  assert.equal(game.pings.length, 1);
  assert.ok(SCENE_SECONDS.echoes >= Game.listenSeconds(game.pings[0].settings));
});

test("island picture: the echoes stop close to the near shore, and it stays black behind", () => {
  const game = new Game(islandMission(), createRandom(11));
  game.pingSettings = { band: "low", power: "medium", beam: "wide", steerDeg: 0, rangeMetres: 4_000 };
  game.requestPing();
  game.world.advance(SCENE_SECONDS.echoes);
  const [ping] = game.pings;
  const { own } = game;
  /** Average echo over 100 m of range on one bearing, dB above noise. */
  const echo = (bearing: number, range: number): number => {
    const row = Math.floor((bearing / 360) * ping.bearingBins) * ping.rangeBins;
    const first = Math.round((range - 50) / ping.cellMetres);
    const cells = ping.levels.slice(row + first, row + first + Math.round(100 / ping.cellMetres));
    return cells.reduce((a, b) => a + b, 0) / cells.length;
  };
  for (let bearing = 36; bearing <= 54; bearing += 3) {
    const [east, north] = [Math.sin((bearing * Math.PI) / 180), Math.cos((bearing * Math.PI) / 180)];
    let shore = 0;
    while (metresOffshore(PICTURE_ISLAND, own.x + east * shore, own.y + north * shore) > 0) shore += 10;
    assert.ok(echo(bearing, shore - 200) > 15, `bearing ${bearing}: dark 200 m before the shore`);
    assert.ok(echo(bearing, shore + 300) < 10, `bearing ${bearing}: still echoing 300 m past the shore`);
    assert.ok(echo(bearing, 3_800) < 10, `bearing ${bearing}: not black behind the island`);
  }
});

test("fathometer picture: the seafloor rises from about 400 m to about 150 m and falls again", () => {
  const game = new Game(ridgeMission(), createRandom(11));
  game.fathometerOn = true;
  game.world.advance(SCENE_SECONDS.ridge);
  const depths = game.fathometer.history.map((s) => s.bottomDepthMetres);
  assert.ok(depths[0] > 330 && depths.at(-1)! > 330, `ends deep: ${depths[0]}, ${depths.at(-1)}`);
  assert.ok(Math.min(...depths) < 170, `crest near 150 m: ${Math.min(...depths)}`);
});

test("layer picture: below the layer, a few km out, the sound is 10-15 dB or more quieter", () => {
  const picture = layerPicture();
  const loss = (r: number, z: number) => -10 * Math.log10(gridEnergyAt(picture.grid, r, z));
  const shadow = loss(6_000, 200) - loss(6_000, 30);
  assert.ok(shadow >= 10, `shadow ${shadow.toFixed(1)} dB at 6 km`);
});

test("deep picture: a convergence zone comes back near the surface 55-60 km out", () => {
  const picture = deepPicture();
  const loss = (r: number) => -10 * Math.log10(gridEnergyAt(picture.grid, r, 100));
  let best = 40_000;
  for (let r = 40_000; r <= 75_000; r += 500) if (loss(r) < loss(best)) best = r;
  assert.ok(best >= 53_000 && best <= 62_000, `loudest near-surface point at ${best} m`);
  assert.ok(loss(best) < loss(30_000) - 10, "the zone is much louder than the gap before it");
});

test("bounce picture: the same sea over mud is about 9 dB quieter 4 km out than over sand; its labelled dot follows the palette", () => {
  const sand = bouncePicture("sand");
  const mud = bouncePicture("mud");
  // Average over the water column at 4 km, as the eye reads the picture.
  const loss = (p: typeof sand) => {
    let sum = 0;
    for (const z of [20, 40, 60, 80, 100]) sum += gridEnergyAt(p.grid, 4_000, z);
    return -10 * Math.log10(sum / 5);
  };
  const quieter = loss(mud) - loss(sand);
  assert.ok(quieter >= 7 && quieter <= 11, `mud ${quieter.toFixed(1)} dB quieter at 4 km`);
  // Only the seafloor differs between the two.
  assert.deepEqual([...sand.env.bottomDepths], [...mud.env.bottomDepths]);
  assert.ok(sand.env.bottomTypes.every((t) => t === 1) && mud.env.bottomTypes.every((t) => t === 0));
  // No fixed colour on the dot: the drawing code then uses the palette's coral
  // (src/ui/sound-field.ts), so it changes with the look picked.
  assert.deepEqual(
    [...sand.marks, ...mud.marks].map((m) => [m.color, m.label]),
    [
      [undefined, "Over sand"],
      [undefined, "Over mud"],
    ],
  );
});

test("sonar budget picture: the fishing boat 4 km away shows with a positive signal excess", () => {
  const game = new Game(passingShipMission(), createRandom(11));
  const boat = game.world.getVessel("boat");
  const path = game.world.soundPath(game.own, boat);
  assert.ok(Math.abs(path.horizontalRange - 4_000) < 50, `boat ${path.horizontalRange.toFixed(0)} m away`);
  const excess =
    boat.noiseSignature(game.world.water).broadbandDb -
    transmissionLossDb(path) +
    ACOUSTICS.arrayGainDb +
    ACOUSTICS.processingGainDb -
    game.sonar.noiseBudget().totalDb;
  assert.ok(excess > 0, `excess ${excess.toFixed(1)} dB`);
  assert.ok(Math.abs(excess - game.sonar.signalExcessDb(boat)) < 0.01, "same sum the game's sonar does");
});
