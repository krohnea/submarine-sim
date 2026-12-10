/**
 * treasure-hunt.test.ts — proves Mission 1 (find the sunken ship) can be won
 * using only what the player can see.
 *
 * Plain-language summary:
 *   A scripted "player" searches the dashed box on the chart the way the
 *   briefing describes, using only active sonar pings and the
 *   dead-reckoning position (never the wreck's true position):
 *     1. dive, then drive to a few survey points that cover the search box
 *        (chosen from the box alone) and ping on low pitch at each one
 *     2. ignore the ring of seafloor echo close around the sub, and note the
 *        brightest echoes as chart positions
 *     3. drive close to the brightest one and ping on high pitch for a sharp
 *        fix, then report it
 *   If this ever fails, a change has made Mission 1 unwinnable or the
 *   active sonar misleading. Run with:  npm test
 */

import assert from "node:assert/strict";
import { test } from "node:test";
import { Game } from "../src/game/game.ts";
import { MISSIONS } from "../src/game/missions.ts";
import type { PingResult, PingSettings } from "../src/sensors/active-sonar.ts";
import { bearingTo, createRandom, degToRad } from "../src/world/index.ts";

interface Echo {
  x: number;
  y: number;
  levelDb: number;
}

/** Strongest echoes of a ping as chart positions, from where the player thinks the ping was sent. */
function brightestEchoes(ping: PingResult, from: { x: number; y: number }, minRange: number, count: number): Echo[] {
  const cells: Echo[] = [];
  for (let b = 0; b < ping.bearingBins; b++) {
    for (let r = 0; r < ping.rangeBins; r++) {
      const level = ping.levels[b * ping.rangeBins + r];
      const range = (r + 0.5) * ping.cellMetres;
      if (!(level > 15) || range < minRange) continue;
      const a = degToRad(((b + 0.5) * 360) / ping.bearingBins);
      cells.push({ x: from.x + Math.sin(a) * range, y: from.y + Math.cos(a) * range, levelDb: level });
    }
  }
  cells.sort((p, q) => q.levelDb - p.levelDb);
  const picked: Echo[] = [];
  for (const c of cells) {
    if (picked.some((p) => Math.hypot(p.x - c.x, p.y - c.y) < 400)) continue;
    picked.push(c);
    if (picked.length === count) break;
  }
  return picked;
}

for (const seed of [1, 7, 42]) {
  test(`a player using only pings and the chart can find the wreck (seed ${seed})`, () => {
    const game = new Game(MISSIONS.treasure, createRandom(seed));
    game.mission.state = "running";
    const orders = game.own.orders;
    const area = MISSIONS.treasure.searchArea!;

    /** Drive (by dead reckoning) to a point, then slow down. */
    const driveTo = (x: number, y: number) => {
      orders.speedKnots = 8;
      for (let i = 0; i < 400; i++) {
        const nav = game.navigation;
        if (Math.hypot(x - nav.x, y - nav.y) < 150) break;
        orders.headingDeg = bearingTo({ ...nav, depth: 0 }, { x, y, depth: 0 });
        game.world.advance(10);
      }
      orders.speedKnots = 4;
    };
    /** Ping once and wait for the echoes; return the ping and where we thought we were. */
    const ping = (settings: PingSettings) => {
      game.pingSettings = settings;
      const from = { x: game.navigation.x, y: game.navigation.y };
      game.requestPing();
      game.world.advance(Game.listenSeconds(settings) + 0.5);
      return { result: game.pings[0], from };
    };

    // 1. Go deep, then survey the box: two lines of three points.
    orders.depth = 250;
    const candidates: Echo[] = [];
    const xs = [area.x0 + (area.x1 - area.x0) / 3, area.x0 + (2 * (area.x1 - area.x0)) / 3];
    const ys = [area.y0 + 1_000, (area.y0 + area.y1) / 2, area.y1 - 1_000];
    for (const x of xs) {
      for (const y of ys) {
        driveTo(x, y);
        const { result, from } = ping({ band: "low", power: "medium", beam: "wide", steerDeg: 0, rangeMetres: 4_000 });
        // 2. Skip the seafloor ring right around us (about twice our height above the bottom).
        const altitude = game.world.chartTerrain.depthAt(from.x, from.y) - game.own.depth;
        candidates.push(...brightestEchoes(result, from, Math.max(800, 5 * altitude), 3));
      }
    }
    candidates.sort((p, q) => q.levelDb - p.levelDb);
    const best = candidates[0];

    // 3. Close in to about 800 m and take a sharp high-pitch fix.
    driveTo(best.x, best.y - 800);
    const close = ping({ band: "high", power: "medium", beam: "wide", steerDeg: 0, rangeMetres: 2_000 });
    const altitude = game.world.chartTerrain.depthAt(close.from.x, close.from.y) - game.own.depth;
    const fix = brightestEchoes(close.result, close.from, 2.5 * altitude, 5).find(
      (e) => Math.hypot(e.x - best.x, e.y - best.y) < 500,
    );
    assert.ok(fix, "the bright echo should still be there on the close-in ping");

    const report = game.mission.report(fix.x, fix.y);
    assert.ok(report.found, `report was ${report.errorMetres.toFixed(0)} m from the wreck`);
    assert.ok(!game.own.grounded, "the scripted player should not run aground");
  });
}
