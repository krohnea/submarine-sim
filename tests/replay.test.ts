/**
 * replay.test.ts — checks the arithmetic behind the Debrief's replay.
 *
 * Plain-language summary:
 *   - A recorded track gives the right in-between position and heading at
 *     any moment, and nothing outside the recording.
 *   - "Track so far" stops exactly at the chosen moment.
 *   - The world's history and the dead-reckoning track are stamped every
 *     10 s from the start, so the replay lines up with mission time.
 *   - "What was that contact, really?": a tracker on the enemy is matched to
 *     the enemy, and a made-up contact whose bearings point at nothing is
 *     matched to no vessel.
 *   Run with:  npm test
 */

import assert from "node:assert/strict";
import { test } from "node:test";
import { Game } from "../src/game/game.ts";
import { MISSIONS } from "../src/game/missions.ts";
import { identifyContacts, positionAt, trackUpTo, trueTrack, type RecordedTrack } from "../src/game/replay.ts";
import { TRACK_INTERVAL_SECONDS } from "../src/sensors/navigation.ts";

const track: RecordedTrack = {
  points: [
    { x: 0, y: 0, depth: 50 },
    { x: 0, y: 100, depth: 60 },
    { x: 100, y: 100, depth: 60 },
  ],
  startSeconds: 0,
  intervalSeconds: 10,
};

test("a recorded track gives in-between positions and headings, and nothing outside it", () => {
  const a = positionAt(track, 5)!;
  assert.deepEqual([a.x, a.y, a.depth, Math.round(a.headingDeg)], [0, 50, 55, 0]);
  const b = positionAt(track, 15)!;
  assert.deepEqual([b.x, b.y, Math.round(b.headingDeg)], [50, 100, 90]);
  const end = positionAt(track, 20)!;
  assert.deepEqual([end.x, end.y, Math.round(end.headingDeg)], [100, 100, 90]);
  assert.equal(positionAt(track, -1), null);
  // Up to one interval past the last record it holds the last position; after that, nothing.
  assert.deepEqual([positionAt(track, 25)!.x, positionAt(track, 25)!.y], [100, 100]);
  assert.equal(positionAt(track, 31), null);
});

test("the track so far stops exactly at the chosen moment", () => {
  const upTo = trackUpTo(track, 12);
  assert.equal(upTo.length, 3, "two records plus the point at 12 s");
  assert.deepEqual([Math.round(upTo[2].x), upTo[2].y], [20, 100]);
});

test("world history and the dead-reckoning track are both stamped every 10 s from the start", () => {
  const game = new Game(MISSIONS.circling, () => 0.5);
  game.world.advance(600);
  assert.equal(game.world.historyStartSeconds, 0);
  const own = trueTrack(game.world, game.own.id);
  // One record per 10 s (0, 10, ... up to the last full 10 s before now).
  const expected = Math.floor(game.world.timeSeconds / 10 + 1e-6) + 1;
  assert.equal(own.points.length, expected);
  assert.equal(TRACK_INTERVAL_SECONDS, 10);
  assert.equal(game.navigation.track.length, expected, "dead-reckoning track: same count, same stamps");
  // The replay at "now" shows the sub within 10 s of travel (4 kn = about 21 m) of where it really is.
  const now = positionAt(own, game.world.timeSeconds)!;
  assert.ok(Math.hypot(now.x - game.own.x, now.y - game.own.y) < 25);
});

test("the Debrief names the vessel a contact really was, and nothing for an empty bearing", () => {
  const game = new Game(MISSIONS.circling, () => 0.5);
  game.own.orders.depth = 200;
  game.world.advance(600);
  const enemy = game.world.getVessel("enemy");
  const own = { x: game.navigation.x, y: game.navigation.y, headingDeg: game.own.headingDeg };
  game.contacts.create(game.world.soundPath(game.own, enemy).bearingDeg, game.world.timeSeconds, own);
  game.world.advance(300);
  // A made-up contact whose bearings point 100° away from the enemy.
  const fake = game.contacts.create(0, game.world.timeSeconds, own);
  fake.tracking = false;
  fake.bearings.length = 0;
  for (const r of game.contacts.contacts[0].bearings)
    fake.bearings.push({ ...r, bearingDeg: (r.bearingDeg + 100) % 360 });

  const [real, made] = identifyContacts(game.contacts.contacts, game.world);
  assert.equal(real.vesselId, "enemy", `matched ${real.vesselName}, miss ${real.medianMissDeg?.toFixed(2)}°`);
  assert.ok(real.medianMissDeg! < 1.5);
  assert.equal(made.vesselId, null, `fake matched ${made.vesselName}`);
});

test("a moment a hair before the first record counts as the first record", () => {
  // In missions over 2 hours the start of the record is a long sum of small steps, so this really happens.
  const track = { points: [{ x: 1, y: 2 }, { x: 3, y: 4 }], startSeconds: 100, intervalSeconds: 10 }; // prettier-ignore
  assert.equal(positionAt(track, 100 - 1e-9)?.x, 1);
  assert.equal(positionAt(track, 99), null, "a whole second before is outside the record");
});
