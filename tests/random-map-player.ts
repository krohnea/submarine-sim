/**
 * random-map-player.ts — a scripted player that tries to win random maps.
 * Not a test itself: tests/random-maps.test.ts plays a few maps with it, and
 * scripts/play-random-maps.ts plays as many as you like and prints a table.
 *
 * Plain-language summary:
 *   The script knows only what a player knows: the chart, the dashed box,
 *   its own dead-reckoning position, and what the sonar shows. It never
 *   looks at where the target is.
 *     - Wreck: ping from six spots that cover the box, list the brightest
 *       echoes, and report them one after another, brightest first.
 *     - Submarine: drive round the box, stop now and then to listen above and
 *       below the layer, and report where two bearings cross.
 *     - Every contact: stop at a few places, start a contact on every trace
 *       that stands out, and let the trackers follow them.
 *   It is a poor player. It can't tell a rock from a wreck by shape, or a
 *   cargo ship from a submarine by ear, so submarine maps are played without
 *   the other ships and the sea life. A map it wins, a person can win.
 *
 *   One thing it is given: in "every contact" it can't read LOFAR or DEMON,
 *   so once it has tracked something, the right name is filled in for it.
 *   Those games prove that everything can be heard, followed and matched,
 *   not that the names are easy to work out.
 */

import { Game } from "../src/game/game.ts";
import { rightClassification } from "../src/game/mission.ts";
import { missionFor } from "../src/game/random-map.ts";
import type { GeneratedMap } from "../src/generator/index.ts";
import type { PingResult } from "../src/sensors/active-sonar.ts";
import { BEARING_BINS } from "../src/sensors/sonar-array.ts";
import { identifyContacts } from "../src/game/replay.ts";
import { bearingTo, createRandom, degToRad, headingDifference } from "../src/world/index.ts";

/** A place on the map, metres east (x) and north (y) of its south-west corner. */
interface Point {
  x: number;
  y: number;
}

/** How a scripted game went. */
export interface PlayResult {
  won: boolean;
  reports: number;
  /** Mission time used, minutes. */
  minutes: number;
  ranAground: boolean;
}

/** One bearing the script heard, from where it thought it was. */
interface Bearing extends Point {
  bearingDeg: number;
  levelDb: number;
}

/** Play one random map. `seed` sets the sonar's random flicker, so a game can be repeated exactly. */
export function playRandomMap(map: GeneratedMap, seed: number): PlayResult {
  const mission = missionFor(map);
  const alone = map.goal === "sub";
  const scenario = alone
    ? { ...map.scenario, seaLife: [], vessels: map.scenario.vessels.filter((v) => v.side !== "neutral") }
    : map.scenario;
  const game = new Game({ ...mission, scenario }, createRandom(seed));
  game.mission.state = "running";
  const hunt = { wreck: huntWreck, sub: huntSubmarine, contacts: trackEverything, free: () => 0 }[map.goal];
  const reports = hunt(game, map);
  return {
    won: (game.mission.state as string) === "found",
    reports,
    minutes: game.world.timeSeconds / 60,
    ranAground: game.world.events.some((e) => e.vesselId === "player" && e.message.includes("aground")),
  };
}

/** Water the script won't cross on the chart, metres: the same as the fairness checks ask for. */
const SAFE_DEPTH = 80;

/**
 * Turning points that take the sub from one chart position to another without
 * crossing shallows, by the shortest way over 500 m squares of the chart. With
 * nothing in the way it is just the goal itself. A goal on land or in the
 * shallows is swapped for the nearest square that can be reached.
 */
function chartRoute(game: Game, from: Point, goal: Point): Point[] {
  const chart = game.world.chartTerrain;
  /** Is the straight way between two places deep enough all along? */
  const clear = (a: Point, b: Point) => {
    const steps = Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / 100);
    for (let i = 0; i <= steps; i++) {
      const t = i / Math.max(1, steps);
      if (chart.depthAt(a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t) < SAFE_DEPTH) return false;
    }
    return true;
  };
  if (chart.islands.length === 0 || clear(from, goal)) return [goal];
  const size = 500;
  const n = Math.round(chart.sizeMetres / size);
  const middle = (cell: number): Point => ({
    x: ((cell % n) + 0.5) * size,
    y: (Math.floor(cell / n) + 0.5) * size,
  });
  const cellOf = (p: Point) =>
    Math.min(n - 1, Math.floor(p.y / size)) * n + Math.min(n - 1, Math.max(0, Math.floor(p.x / size)));
  const came = new Map<number, number>([[cellOf(from), -1]]);
  // Spread out from the start one ring of squares at a time. Good enough for a script: corners are cut afterwards.
  const queue = [cellOf(from)];
  for (const cell of queue) {
    for (const [dx, dy] of [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ]) {
      const [col, row] = [(cell % n) + dx, Math.floor(cell / n) + dy];
      const next = row * n + col;
      if (col < 0 || row < 0 || col >= n || row >= n || came.has(next)) continue;
      const m = middle(next);
      if (chart.depthAt(m.x, m.y) < SAFE_DEPTH + 10) continue;
      came.set(next, cell);
      queue.push(next);
    }
  }
  const off = (cell: number) => Math.hypot(middle(cell).x - goal.x, middle(cell).y - goal.y);
  const last = queue.reduce((best, cell) => (off(cell) < off(best) ? cell : best));
  const squares: Point[] = [];
  for (let cell = last; cell !== -1; cell = came.get(cell)!) squares.unshift(middle(cell));
  // Cut the corners: from each place, go straight to the furthest square that can be reached safely.
  const route: Point[] = [];
  let at = from;
  for (let i = 0; i < squares.length; ) {
    let far = i;
    for (let j = squares.length - 1; j > i; j--)
      if (clear(at, squares[j])) {
        far = j;
        break;
      }
    route.push((at = squares[far]));
    i = far + 1;
  }
  return route;
}

/** Drive to a chart position, round any island on the way. */
function driveTo(game: Game, to: Point, wantedDepth: () => number): void {
  for (const turn of chartRoute(game, game.navigation, to)) driveStraight(game, turn, wantedDepth);
}

/** Drive at 8 knots to a chart position, keeping 50 m off the bottom under the keel and on the chart ahead. */
function driveStraight(game: Game, to: Point, wantedDepth: () => number): void {
  const { world, own } = game;
  own.orders.speedKnots = 8;
  for (let i = 0; i < 700; i++) {
    const at = game.navigation;
    if (Math.hypot(to.x - at.x, to.y - at.y) < 200) break;
    own.orders.headingDeg = bearingTo({ x: at.x, y: at.y, depth: 0 }, { ...to, depth: 0 });
    const a = degToRad(own.orders.headingDeg);
    // The fathometer shows the water below; the chart is all there is for the water ahead.
    let floor = world.terrain.depthAt(own.x, own.y);
    for (const ahead of [300, 600, 900])
      floor = Math.min(floor, world.chartTerrain.depthAt(at.x + Math.sin(a) * ahead, at.y + Math.cos(a) * ahead));
    own.orders.depth = Math.max(30, Math.min(wantedDepth(), floor - 50));
    world.advance(10);
  }
  own.orders.speedKnots = 4;
}

/** The brightest separate echoes of a ping, as chart positions, leaving out the ring of seafloor close by. */
function brightEchoes(ping: PingResult, from: Point, nearest: number): (Point & { levelDb: number })[] {
  const echoes: (Point & { levelDb: number })[] = [];
  for (let b = 0; b < ping.bearingBins; b++) {
    for (let r = 0; r < ping.rangeBins; r++) {
      const levelDb = ping.levels[b * ping.rangeBins + r];
      const range = (r + 0.5) * ping.cellMetres;
      if (!(levelDb > 15) || range < nearest) continue;
      const a = degToRad(((b + 0.5) * 360) / ping.bearingBins);
      echoes.push({ x: from.x + Math.sin(a) * range, y: from.y + Math.cos(a) * range, levelDb });
    }
  }
  echoes.sort((p, q) => q.levelDb - p.levelDb);
  const separate: typeof echoes = [];
  for (const e of echoes) {
    if (separate.every((s) => Math.hypot(s.x - e.x, s.y - e.y) >= 400)) separate.push(e);
    if (separate.length === 3) break;
  }
  return separate;
}

/** Search the box with pings, then report up to six echoes, brightest first. Returns how many it reported. */
function huntWreck(game: Game, map: GeneratedMap): number {
  const { x0, y0, x1, y1 } = map.searchArea!;
  const settings = { band: "low", power: "medium", beam: "wide", steerDeg: 0, rangeMetres: 4_000 } as const;
  const echoes: (Point & { levelDb: number })[] = [];
  for (const across of [1 / 3, 2 / 3]) {
    for (const up of [1 / 7, 1 / 2, 6 / 7]) {
      driveTo(game, { x: x0 + across * (x1 - x0), y: y0 + up * (y1 - y0) }, () => 250);
      const from = { x: game.navigation.x, y: game.navigation.y };
      game.pingSettings = settings;
      game.requestPing();
      game.world.advance(Game.listenSeconds(settings) + 0.5);
      const height = game.world.chartTerrain.depthAt(from.x, from.y) - game.own.depth;
      echoes.push(...brightEchoes(game.pings[0], from, Math.max(800, 5 * height)));
    }
  }
  echoes.sort((p, q) => q.levelDb - p.levelDb);
  const reported: Point[] = [];
  for (const e of echoes) {
    // The same thing seen from two places is one echo.
    if (reported.some((r) => Math.hypot(r.x - e.x, r.y - e.y) < 500)) continue;
    reported.push(e);
    if (game.mission.report(e.x, e.y).found || reported.length === 6) break;
  }
  return reported.length;
}

/** Listen for a minute and give the loudest bearing. */
function listen(game: Game): Bearing {
  const power = new Float64Array(BEARING_BINS);
  let sweeps = 0;
  game.onSweep = (sweep) => {
    sweeps++;
    sweep.levels.forEach((db, i) => (power[i] += 10 ** (db / 10)));
  };
  game.world.advance(60);
  game.onSweep = () => {};
  const best = power.indexOf(Math.max(...power));
  const { x, y } = game.navigation;
  return { x, y, bearingDeg: best + 0.5, levelDb: 10 * Math.log10(power[best] / sweeps) };
}

/** Listen above and below the layer, turning once so nothing stays in the blind zone astern. Null: heard nothing. */
function listenAround(game: Game): Bearing | null {
  const { world, own } = game;
  const layer = world.waterAt(own.x, own.y).sonicLayerDepth; // a water probe tells the player this
  let best: Bearing | null = null;
  for (const depth of [Math.max(40, layer - 30), Math.max(120, layer + 70)]) {
    own.orders.depth = Math.max(30, Math.min(depth, 400, world.terrain.depthAt(own.x, own.y) - 50));
    world.advance(120);
    for (const turn of [0, 120]) {
      own.orders.headingDeg = (own.orders.headingDeg + turn) % 360;
      world.advance(turn ? 90 : 10);
      const heard = listen(game);
      // Random flicker alone reaches about 2 dB; ask for clearly more.
      if (heard.levelDb > 4 && heard.levelDb > (best?.levelDb ?? 0)) best = heard;
    }
  }
  return best;
}

/** Where two bearing lines cross, or null if they meet at too thin an angle to trust. */
function crossing(p: Bearing, q: Bearing): Point | null {
  const angle = Math.abs(headingDifference(p.bearingDeg, q.bearingDeg));
  if (angle < 25 || angle > 155) return null;
  const [ax, ay] = [Math.sin(degToRad(p.bearingDeg)), Math.cos(degToRad(p.bearingDeg))];
  const [bx, by] = [Math.sin(degToRad(q.bearingDeg)), Math.cos(degToRad(q.bearingDeg))];
  const t = (-(q.x - p.x) * by + (q.y - p.y) * bx) / (-ax * by + ay * bx);
  return { x: p.x + ax * t, y: p.y + ay * t };
}

/** Go round the box listening, and report each place where bearings cross. Returns how many it reported. */
function huntSubmarine(game: Game, map: GeneratedMap): number {
  const { x0, y0, x1, y1 } = map.searchArea!;
  const flat = (p: Point) => ({ x: p.x, y: p.y, depth: 0 });
  const onMap = (v: number) => Math.max(500, Math.min(map.scenario.sizeMetres - 500, v));
  const box = { x: (x0 + x1) / 2, y: (y0 + y1) / 2 };
  const start = bearingTo(flat(box), flat(game.own));
  const heard: Bearing[] = [];
  let estimate: Point | null = null;
  let reports = 0;
  for (let leg = 0; leg < 12; leg++) {
    // With no estimate yet, circle the box. With one, close in and zigzag round it.
    const aim: Point = estimate ?? box;
    const direction = estimate ? bearingTo(flat(aim), flat(game.navigation)) + (leg % 2 ? 70 : -70) : start + leg * 75;
    const off = estimate ? 3_000 : 4_500;
    const a = degToRad(direction);
    const to = { x: onMap(aim.x + Math.sin(a) * off), y: onMap(aim.y + Math.cos(a) * off) };
    driveTo(game, to, () => Math.max(120, game.world.waterAt(game.own.x, game.own.y).sonicLayerDepth + 60));
    const latest = listenAround(game);
    if (!latest) continue;
    for (const earlier of [...heard].reverse()) {
      const fix = crossing(earlier, latest);
      const nearBox = fix && fix.x > x0 - 1_500 && fix.x < x1 + 1_500 && fix.y > y0 - 1_500 && fix.y < y1 + 1_500;
      if (!nearBox) continue;
      estimate = fix;
      reports++;
      if (game.mission.report(fix.x, fix.y).found) return reports;
      break;
    }
    heard.push(latest);
  }
  return reports;
}

/** Start contacts on every trace that stands out, at up to eight places. Returns how many lists it handed in. */
function trackEverything(game: Game, map: GeneratedMap): number {
  const { own, world, contacts } = game;
  const start = { x: own.x, y: own.y };
  const onMap = (v: number) => Math.max(500, Math.min(map.scenario.sizeMetres - 500, v));
  for (let stop = 1; stop <= 8; stop++) {
    const layer = world.waterAt(own.x, own.y).sonicLayerDepth;
    for (const depth of [Math.max(40, layer - 30), Math.max(120, layer + 70)]) {
      own.orders.depth = Math.max(30, Math.min(depth, world.terrain.depthAt(own.x, own.y) - 50));
      // Turn once, so that nothing stays hidden in the blind zone astern.
      for (const turn of [0, 120]) {
        own.orders.headingDeg = (own.orders.headingDeg + turn) % 360;
        world.advance(150);
        startContacts(game);
        world.advance(90);
      }
    }
    // Drop what no tracker could hold for long: a person would remove such a false start too.
    for (const c of [...contacts.contacts]) if (c.bearings.length < 20) contacts.remove(c);
    const truths = identifyContacts(contacts.contacts, world);
    contacts.contacts.forEach((c, i) => {
      const source = world.soundSources.find((s) => s.id === truths[i].vesselId);
      c.classification = source ? rightClassification(source) : "Unknown";
    });
    if (game.mission.reportContacts(contacts.contacts).right === map.targetIds.length) return stop;
    const a = degToRad(stop * 100);
    driveTo(game, { x: onMap(start.x + Math.sin(a) * 5_000), y: onMap(start.y + Math.cos(a) * 5_000) }, () => 120);
  }
  return 8;
}

/** Put a new tracker on every peak of the last minute's waterfall that no tracker is following yet. */
function startContacts(game: Game): void {
  const recent = game.sweeps.slice(0, 30);
  const level = (bin: number) => {
    let power = 0;
    for (const sweep of recent) power += 10 ** (sweep.levels[(bin + BEARING_BINS) % BEARING_BINS] / 10);
    return 10 * Math.log10(power / recent.length);
  };
  const levels = Array.from({ length: BEARING_BINS }, (_, bin) => level(bin));
  for (let bin = 0; bin < BEARING_BINS; bin++) {
    const near = [-4, -3, -2, -1, 1, 2, 3, 4].map((d) => levels[(bin + d + BEARING_BINS) % BEARING_BINS]);
    if (levels[bin] < 4 || near.some((l) => l > levels[bin])) continue;
    const bearing = bin + 0.5;
    const followed = game.contacts.contacts.some(
      (c) => c.tracking && Math.abs(headingDifference(c.bearings.at(-1)!.bearingDeg, bearing)) < 6,
    );
    if (!followed) game.contacts.create(bearing, game.world.timeSeconds, game.arrayPosition());
  }
}
