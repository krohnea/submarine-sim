/**
 * contacts.test.ts — checks the contact log, its trackers, the target
 * motion analysis maths and the hand-plotted chart marks.
 *
 * Plain-language summary:
 *   - A tracker put on the enemy's faint trace follows it for 10 minutes,
 *     through your own turn, staying within a degree of the true bearing.
 *   - A tracker put on empty water finds nothing and reports "lost".
 *   - Contacts are numbered S-1, S-2... and a removed number is not reused.
 *   - Bearings-only ambiguity (the reason crews turn): on one steady leg, a
 *     solution at half the range (with half the relative speed) fits the
 *     bearings exactly as well as the true one; after a turn it no longer
 *     does. Built from exact made-up bearings, so it tests the maths alone.
 *   - On the real enemy after two legs, the true track fits within 2° and a
 *     solution at half the range misses by more than 4°.
 *   - Legs are counted from steady courses, not from the turn in between.
 *   - Chart marks: each tool plots, moves or erases what it should; a
 *     search area needs three corners; times are written as four digits.
 *   Run with:  npm test
 */

import assert from "node:assert/strict";
import { test } from "node:test";
import {
  ContactLog,
  fitScore,
  legCount,
  type BearingRecord,
  type Contact,
  type Solution,
} from "../src/game/contacts.ts";
import { Game } from "../src/game/game.ts";
import { MISSIONS } from "../src/game/missions.ts";
import { applyTool, emptyPlotState, finishArea, plotTime } from "../src/game/plot-marks.ts";

const ownOf = (g: Game) => ({ x: g.navigation.x, y: g.navigation.y, headingDeg: g.own.headingDeg });
const angleGap = (a: number, b: number) => Math.abs(((((a - b) % 360) + 540) % 360) - 180);

/** Mission 2, dived below the layer, with a tracker on the enemy; then a turn to a second leg. */
function trackedEnemy(): { game: Game; contact: Contact; worstMissDeg: number } {
  const game = new Game(MISSIONS.circling, () => 0.5);
  game.own.orders.depth = 200;
  game.world.advance(600);
  const enemy = game.world.getVessel("enemy");
  const contact = game.contacts.create(
    game.world.soundPath(game.own, enemy).bearingDeg,
    game.world.timeSeconds,
    ownOf(game),
  );
  let worstMissDeg = 0;
  for (let minute = 0; minute < 18; minute++) {
    if (minute === 9) game.own.orders.headingDeg = 90;
    game.world.advance(60);
    const truth = game.world.soundPath(game.own, enemy).bearingDeg;
    worstMissDeg = Math.max(worstMissDeg, angleGap(contact.bearings.at(-1)!.bearingDeg, truth));
  }
  return { game, contact, worstMissDeg };
}

test("a tracker follows the enemy's faint trace through your turn, within a degree", () => {
  const { contact, worstMissDeg } = trackedEnemy();
  assert.ok(contact.tracking, "still tracking after 18 minutes");
  assert.ok(contact.bearings.length > 400, `${contact.bearings.length} bearings recorded`);
  assert.ok(worstMissDeg < 1, `worst miss ${worstMissDeg.toFixed(2)}°`);
});

test("a tracker on empty water finds nothing and reports lost", () => {
  const game = new Game(MISSIONS.circling, () => 0.5);
  game.world.advance(120);
  // 100° from the start: no vessel there in the first minutes.
  const c = game.contacts.create(100, game.world.timeSeconds, ownOf(game));
  game.world.advance(120);
  assert.equal(c.tracking, false);
  assert.equal(c.bearings.length, 1, "only the bearing it was started on");
});

test("contacts are numbered S-1, S-2... and numbers are not reused", () => {
  const log = new ContactLog();
  const own = { x: 0, y: 0, headingDeg: 0 };
  const a = log.create(10, 0, own);
  const b = log.create(20, 0, own);
  log.remove(a);
  const c = log.create(30, 0, own);
  assert.deepEqual([b.label, c.label], ["S-2", "S-3"]);
  assert.equal(log.newest(), c);
});

/** A contact with exact bearings: own ship at 5 kn north, then (optionally) east; target steady. */
function syntheticContact(turn: boolean): { contact: Contact; truth: Solution } {
  const v = (5 * 1852) / 3600;
  const target = { x: 6_000, y: 8_000, vx: -2, vy: 1 }; // m and m/s
  const bearings: BearingRecord[] = [];
  let ox = 0;
  let oy = 0;
  for (let t = 0; t <= 1200; t += 10) {
    const heading = turn && t > 600 ? 90 : 0;
    if (t > 0) {
      ox += Math.sin((heading * Math.PI) / 180) * v * 10;
      oy += Math.cos((heading * Math.PI) / 180) * v * 10;
    }
    const tx = target.x + target.vx * t;
    const ty = target.y + target.vy * t;
    const b = ((Math.atan2(tx - ox, ty - oy) * 180) / Math.PI + 360) % 360;
    bearings.push({ timeSeconds: t, bearingDeg: b, ownX: ox, ownY: oy, ownHeadingDeg: heading });
  }
  const last = bearings.at(-1)!;
  const tx = target.x + target.vx * 1200;
  const ty = target.y + target.vy * 1200;
  const truth: Solution = {
    timeSeconds: 1200,
    bearingDeg: last.bearingDeg,
    rangeMetres: Math.hypot(tx - last.ownX, ty - last.ownY),
    courseDeg: ((Math.atan2(target.vx, target.vy) * 180) / Math.PI + 360) % 360,
    speedKnots: (Math.hypot(target.vx, target.vy) * 3600) / 1852,
  };
  const contact: Contact = {
    label: "S-1",
    number: 1,
    classification: "Unknown",
    classId: null,
    createdSeconds: 0,
    array: "hull",
    tracking: true,
    lastSeenSeconds: 1200,
    bearings,
    solution: null,
  };
  return { contact, truth };
}

/**
 * The classic bearings-only twin of a solution on one leg: halve the range
 * and halve the target's velocity RELATIVE to you. Every bearing on that
 * leg is the same. Works out the twin's course and speed in true terms.
 */
function halfRangeTwin(truth: Solution, ownVelocity: { vx: number; vy: number }): Solution {
  const tv = {
    vx: Math.sin((truth.courseDeg * Math.PI) / 180) * ((truth.speedKnots * 1852) / 3600),
    vy: Math.cos((truth.courseDeg * Math.PI) / 180) * ((truth.speedKnots * 1852) / 3600),
  };
  const rel = { vx: (tv.vx - ownVelocity.vx) / 2, vy: (tv.vy - ownVelocity.vy) / 2 };
  const twin = { vx: rel.vx + ownVelocity.vx, vy: rel.vy + ownVelocity.vy };
  return {
    ...truth,
    rangeMetres: truth.rangeMetres / 2,
    courseDeg: ((Math.atan2(twin.vx, twin.vy) * 180) / Math.PI + 360) % 360,
    speedKnots: (Math.hypot(twin.vx, twin.vy) * 3600) / 1852,
  };
}

test("one leg can't tell range; a second leg can (bearings-only ambiguity)", () => {
  const v = (5 * 1852) / 3600;
  const oneLeg = syntheticContact(false);
  const twinOne = halfRangeTwin(oneLeg.truth, { vx: 0, vy: v });
  assert.ok(fitScore(oneLeg.contact, oneLeg.truth) < 0.01, "truth fits exactly");
  assert.ok(
    fitScore(oneLeg.contact, twinOne) < 0.01,
    `half-range twin fits too on one leg: ${fitScore(oneLeg.contact, twinOne)}`,
  );
  assert.equal(legCount(oneLeg.contact), 1);

  const twoLegs = syntheticContact(true);
  // The same trick, built for the newest leg (heading east), now fails on the first leg's bearings.
  const twinTwo = halfRangeTwin(twoLegs.truth, { vx: v, vy: 0 });
  assert.ok(fitScore(twoLegs.contact, twoLegs.truth) < 0.01, "truth still fits exactly");
  assert.ok(
    fitScore(twoLegs.contact, twinTwo) > 3,
    `twin misses after the turn: ${fitScore(twoLegs.contact, twinTwo)}`,
  );
  assert.equal(legCount(twoLegs.contact), 2);
});

test("on the real enemy after two legs, the true track fits and half the range doesn't", () => {
  const { game, contact } = trackedEnemy();
  const enemy = game.world.getVessel("enemy");
  const last = contact.bearings.at(-1)!;
  const dx = enemy.x - last.ownX;
  const dy = enemy.y - last.ownY;
  const truth: Solution = {
    timeSeconds: last.timeSeconds,
    bearingDeg: ((Math.atan2(dx, dy) * 180) / Math.PI + 360) % 360,
    rangeMetres: Math.hypot(dx, dy),
    courseDeg: enemy.headingDeg,
    speedKnots: enemy.speedKnots,
  };
  assert.equal(legCount(contact), 2);
  // The enemy circles, so a straight track can't fit perfectly; it still fits well.
  assert.ok(fitScore(contact, truth) < 2, `truth ${fitScore(contact, truth).toFixed(2)}°`);
  assert.ok(fitScore(contact, { ...truth, rangeMetres: truth.rangeMetres / 2 }) > 4, "half range misses");
});

test("chart tools plot, move and erase marks; areas need three corners", () => {
  const plot = emptyPlotState();
  assert.equal(applyTool(plot, 100, 100, 0, 50), false, "the pin tool is left to the chart");
  for (const tool of ["fix", "dr", "ep"] as const) {
    plot.tool = tool;
    applyTool(plot, 1_000, 1_000, 3_720, 50);
  }
  plot.tool = "object";
  plot.nextNote = " strong echo ";
  applyTool(plot, 5_000, 5_000, 60, 50);
  assert.deepEqual(
    plot.marks.map((m) => m.kind),
    ["fix", "dr", "ep", "object"],
  );
  assert.equal(plot.marks[3].note, "strong echo");
  plot.tool = "move";
  applyTool(plot, 5_010, 5_010, 0, 50); // pick up the object mark
  applyTool(plot, 7_000, 7_000, 0, 50); // put it down
  assert.deepEqual([plot.marks[3].x, plot.marks[3].y], [7_000, 7_000]);
  plot.tool = "erase";
  applyTool(plot, 7_020, 6_990, 0, 50);
  assert.equal(plot.marks.length, 3);
  plot.tool = "area";
  applyTool(plot, 0, 0, 0, 50);
  applyTool(plot, 1_000, 0, 0, 50);
  assert.equal(finishArea(plot), false, "two corners are not an area");
  for (const [x, y] of [
    [0, 0],
    [1_000, 0],
    [1_000, 1_000],
  ])
    applyTool(plot, x, y, 0, 50);
  assert.equal(finishArea(plot), true);
  assert.equal(plot.areas.length, 1);
  assert.equal(plotTime(3_720), "0102");
});
