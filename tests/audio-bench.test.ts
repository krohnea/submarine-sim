/**
 * audio-bench.test.ts — automatic checks for the developer audio test bench (src/bench/).
 *
 * Plain-language summary:
 *   Checks that the bench's ocean holds only your sub and one contact; that
 *   the "drive past" and "hide behind terrain" shortcuts put the contact
 *   where they say; that the change buttons respect what a vessel can do (a
 *   ship can't dive); that the tuning knobs really change the live sound
 *   settings and that the saved report lists the changes; and that each
 *   guided listening test runs and the key effect its "you should hear" note
 *   promises really happens in the simulation (cavitation, the layer step,
 *   the terrain block, the Doppler drop as a ship passes).
 *   Run with:  npm test
 */

import assert from "node:assert/strict";
import { test } from "node:test";
import { CONTACT_ID, CONTACT_TYPES, DEFAULT_SETUP, benchMission, benchScenario } from "../src/bench/bench-setup.ts";
import { BENCH_COMMANDS, drivePastPlacement, findTerrainSpot, runCommand } from "../src/bench/commands.ts";
import { LISTENING_TESTS, resultsChecklist } from "../src/bench/listening-tests.ts";
import { GAME_DEFAULTS, TUNING_KNOBS, applyLive, changedKnobs, readLive, settingsReport } from "../src/bench/tuning.ts";
import { Game } from "../src/game/game.ts";
import { SOUND_ENGINE } from "../src/game/sonar-audio.ts";
import { listenScene, SONAR_AUDIO } from "../src/sensors/sonar-audio-model.ts";
import { horizontalDistance, knotsToMps } from "../src/world/index.ts";

/** A bench game for a listening test, plus a helper to run its timed steps up to a time. */
function runTestScene(id: string) {
  const t = LISTENING_TESTS.find((x) => x.id === id)!;
  const game = new Game(benchMission(t.setup), () => 0.5);
  const contact = game.world.getVessel(CONTACT_ID);
  const ctx = { world: game.world, own: game.own, contact, requestPing: () => game.requestPing() };
  const steps = t.steps.filter((s) => s.kind === "command");
  const log: string[] = [];
  const until = (seconds: number) => {
    while (game.world.timeSeconds < seconds) {
      while (steps.length && steps[0].atSeconds <= game.world.timeSeconds) {
        const s = steps.shift()!;
        if (s.kind === "command") log.push(runCommand(ctx, s.command, s.value));
      }
      game.world.advance(1);
    }
  };
  const heard = () =>
    listenScene(game.world, game.own, game.sonar, game.world.soundPath(game.own, contact).bearingDeg).contacts[0];
  return { game, contact, until, heard, log };
}

test("the bench ocean holds only your sub and the one contact", () => {
  const scenario = benchScenario(DEFAULT_SETUP);
  assert.deepEqual(
    scenario.vessels.map((v) => v.id),
    ["player", CONTACT_ID],
  );
  for (const v of scenario.vessels) assert.equal(v.controller.kind, "hold");
  // A surface ship is put at its propeller depth whatever depth was typed.
  const ship = benchScenario({
    ...DEFAULT_SETUP,
    contactType: "merchant",
    contact: { ...DEFAULT_SETUP.contact, depth: 200 },
  });
  assert.equal(ship.vessels[1].depth, CONTACT_TYPES.merchant.fixedDepth);
  assert.equal(ship.vessels[1].noise, CONTACT_TYPES.merchant.noise);
});

test("'drive past' puts the contact on a track that passes at the chosen distance", () => {
  for (const ownSpeed of [0, 3]) {
    const own = { x: 12_000, y: 12_000, headingDeg: 30, speedMps: ownSpeed };
    const speed = knotsToMps(12);
    const spot = drivePastPlacement(own, 270, speed, 800);
    // Step both along their tracks and find the closest approach.
    let best = Infinity;
    let bestTime = 0;
    for (let t = 0; t < 2_000; t += 0.5) {
      const ox = own.x + Math.sin((30 * Math.PI) / 180) * ownSpeed * t;
      const oy = own.y + Math.cos((30 * Math.PI) / 180) * ownSpeed * t;
      const cx = spot.x - speed * t;
      const d = Math.hypot(cx - ox, spot.y - oy);
      if (d < best) [best, bestTime] = [d, t];
    }
    assert.ok(Math.abs(best - 800) < 5, `closest ${best.toFixed(0)} m with own speed ${ownSpeed}`);
    assert.ok(Math.abs(bestTime - spot.secondsToClosest) < 2, "the time to the closest point is right");
  }
});

test("'hide behind terrain' finds a blocked spot, and 'back into clear water' a clear one", () => {
  const { game, contact } = runTestScene("terrain");
  const hidden = findTerrainSpot(game.world, game.own, contact, true);
  assert.ok(hidden, "a hidden spot exists near the ridge");
  assert.ok(game.world.terrain.checkLine(game.own, hidden).blocked);
  assert.ok(hidden.depth + contact.performance.keelOffsetMetres < game.world.terrain.depthAt(hidden.x, hidden.y));
  const clear = findTerrainSpot(game.world, game.own, contact, false);
  assert.ok(clear && !game.world.terrain.checkLine(game.own, clear).blocked);
});

test("change commands: unique ids, and a surface ship can't be ordered to dive", () => {
  const ids = BENCH_COMMANDS.map((c) => c.id);
  assert.equal(new Set(ids).size, ids.length);
  const game = new Game(benchMission({ ...DEFAULT_SETUP, contactType: "fishing" }), () => 0.5);
  const contact = game.world.getVessel(CONTACT_ID);
  const ctx = { world: game.world, own: game.own, contact, requestPing: () => game.requestPing() };
  const before = contact.orders.depth;
  assert.match(runCommand(ctx, "contact-deep"), /not possible/);
  assert.equal(contact.orders.depth, before);
  runCommand(ctx, "contact-flank");
  assert.equal(contact.orders.speedKnots, contact.performance.maxSpeedKnots);
  runCommand(ctx, "own-course", 450);
  assert.equal(game.own.orders.headingDeg, 90);
});

test("every listening test uses real commands and runs without error", () => {
  for (const t of LISTENING_TESTS) {
    for (const s of t.steps)
      if (s.kind === "command")
        assert.ok(
          BENCH_COMMANDS.some((c) => c.id === s.command),
          s.command,
        );
    const { until } = runTestScene(t.id);
    until(Math.max(0, ...t.steps.map((s) => s.atSeconds)) + 5);
  }
});

test("listening tests: the effects the notes promise really happen", () => {
  // Cavitation: not at the start, yes at flank, and much louder.
  const cav = runTestScene("cavitation");
  const quiet = cav.heard().aboveNoiseDb;
  assert.equal(cav.contact.noiseSignature(cav.game.world.water).cavitating, false);
  cav.until(150);
  assert.equal(cav.contact.noiseSignature(cav.game.world.water).cavitating, true);
  assert.ok(cav.heard().aboveNoiseDb - quiet > 20);

  // Layer: a 10 dB step once the contact is below the thermocline.
  const layer = runTestScene("layer");
  const above = layer.heard().aboveNoiseDb;
  layer.until(200);
  assert.ok(layer.game.world.soundPath(layer.game.own, layer.contact).acrossLayer);
  assert.ok(Math.abs(above - layer.heard().aboveNoiseDb - 10) < 1.5);

  // Terrain: blocked and muffled after 15 s, clear again after 45 s.
  const terrain = runTestScene("terrain");
  terrain.until(20);
  assert.ok(terrain.game.world.soundPath(terrain.game.own, terrain.contact).terrain.blocked, terrain.log.join("; "));
  assert.equal(terrain.heard().lowpassHz, SONAR_AUDIO.terrainMuffleHz);
  terrain.until(50);
  assert.ok(!terrain.game.world.soundPath(terrain.game.own, terrain.contact).terrain.blocked);

  // Pass-by: closest about 800 m, Doppler above 1 before and below 1 after.
  const pass = runTestScene("pass-by");
  pass.until(1);
  const early = pass.heard().doppler;
  let closest = Infinity;
  for (let t = 2; t < 600; t += 2) {
    pass.until(t);
    closest = Math.min(closest, horizontalDistance(pass.game.own, pass.contact));
  }
  assert.ok(Math.abs(closest - 800) < 60, `closest ${closest.toFixed(0)} m`);
  assert.ok(early > 1.002 && pass.heard().doppler < 0.999);
});

test("tuning knobs change the live sound settings, and the report lists the changes", () => {
  try {
    assert.deepEqual(readLive(), GAME_DEFAULTS);
    const b = { ...GAME_DEFAULTS, "model.earPenaltyDb": 10, "engine.toneShift": 2 };
    applyLive(b);
    assert.equal(SONAR_AUDIO.earPenaltyDb, 10);
    assert.equal(SOUND_ENGINE.toneShift, 2);
    assert.deepEqual(
      changedKnobs(b).map((k) => k.id),
      ["model.earPenaltyDb", "engine.toneShift"],
    );
    const report = settingsReport({ A: { ...GAME_DEFAULTS }, B: b }, "B", "B is clearer");
    assert.match(report, /Set A: same as the game/);
    assert.match(report, /Ear penalty: 18 dB -> 10 dB {3}\(SONAR_AUDIO\.earPenaltyDb\)/);
    assert.match(report, /Note: B is clearer/);
    for (const k of TUNING_KNOBS) {
      assert.ok(GAME_DEFAULTS[k.id] >= k.min && GAME_DEFAULTS[k.id] <= k.max, `${k.id} game value inside its range`);
    }
  } finally {
    applyLive(GAME_DEFAULTS);
  }
  assert.equal(SONAR_AUDIO.earPenaltyDb, GAME_DEFAULTS["model.earPenaltyDb"]);
});

test("the results checklist marks passes, fails and comments", () => {
  const text = resultsChecklist(
    { "pass-by": { verdict: "pass", comment: "drop heard" }, layer: { verdict: "fail", comment: "" } },
    "9.9.9",
  );
  assert.match(text, /\[x\] PASS {2}Merchant ship passes ahead at 800 m\n {6}Comment: drop heard/);
  assert.match(text, /\[!\] FAIL {2}Contact dives below the layer/);
  assert.match(text, /1 passed, 1 failed, 9 not marked\./);
});
