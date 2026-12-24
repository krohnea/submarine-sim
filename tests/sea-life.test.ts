/**
 * sea-life.test.ts — checks the living and moving parts of the sea: animals
 * that make sound, rain, and currents that differ by place and depth.
 *
 * Plain-language summary:
 *   Each animal must sound the way its source says and show on the displays
 *   the way the contact database tells the player. Rain and currents must
 *   follow their published formulas. Missions 1 and 2 must have none of it.
 *   Mission 3 must still be winnable with all of it switched on, by a
 *   scripted player who uses only what the screens show.
 */

import assert from "node:assert/strict";
import { test } from "node:test";
import { databaseHtml, describeSeaLife } from "../src/game/contact-database.ts";
import { Game } from "../src/game/game.ts";
import { MISSIONS, type MissionDefinition } from "../src/game/missions.ts";
import { toneShiftFor } from "../src/game/sonar-audio.ts";
import { makePops } from "../src/game/pops.ts";
import { identifyContacts } from "../src/game/replay.ts";
import { ambientBandLevelDb, rainRiseDb } from "../src/sensors/acoustics.ts";
import { ActiveSonar } from "../src/sensors/active-sonar.ts";
import { NarrowbandSonar } from "../src/sensors/narrowband.ts";
import { PassiveSonar } from "../src/sensors/passive-sonar.ts";
import { halfAngleOf } from "../src/sensors/sonar-array.ts";
import { listenScene } from "../src/sensors/sonar-audio-model.ts";
import {
  FIN_WHALE,
  FISH_CHORUS,
  HUMPBACK,
  SEA_LIFE_CLASSES,
  SNAPPING_SHRIMP,
  SUNSET_HOUR,
  SeaLife,
  World,
  createRandom,
  degToRad,
  headingDifference,
  mpsToKnots,
  rainNoiseDb,
  windDrift,
  type SeaLifeClass,
  type SeaLifeSpec,
} from "../src/world/index.ts";

const near = (a: number, b: number, tolerance: number) => Math.abs(headingDifference(a, b)) <= tolerance;

/** One animal at a place. */
const one = (kind: SeaLifeClass, more: Partial<SeaLifeSpec> = {}): SeaLifeSpec => ({
  id: "animal",
  name: kind.name,
  kind,
  x: 12_000,
  y: 15_000,
  depth: 30,
  ...more,
});

/** Mission 3's sea with only you and the given sea life, dry. */
function seaWith(seaLife: SeaLifeSpec[]): MissionDefinition {
  const scenario = MISSIONS.layer.scenario;
  return {
    ...MISSIONS.layer,
    scenario: { ...scenario, rain: [], seaLife, vessels: scenario.vessels.filter((v) => v.side === "player") },
  };
}

test("a humpback sings separate notes of 0.8 to 1.3 seconds, at its measured loudness", () => {
  const whale = new SeaLife(one(HUMPBACK), 1);
  let singing = 0;
  const levels: number[] = [];
  const pitches = new Set<number>();
  let run = 0;
  for (let t = 21.9; t < 422; t += 0.1) {
    whale.update(t, 19);
    const s = whale.noiseSignature(undefined, 0);
    if (s.tonals.length) {
      singing++;
      run += 0.1;
      levels.push(Math.max(...s.tonals.map((x) => x.levelDb)));
      pitches.add(Math.round(s.tonals[0].hz / 20));
    } else {
      if (run > 0) assert.ok(run > 0.6 && run < 2, `note of ${run.toFixed(1)} s`);
      run = 0;
    }
  }
  assert.ok(singing > 1_000 && singing < 3_200, "gaps between the notes");
  assert.ok(Math.max(...levels) <= 176.1);
  levels.sort((a, b) => a - b);
  const median = levels[levels.length >> 1];
  assert.ok(median > 169 && median < 176, `middle level ${median.toFixed(0)} dB`);
  assert.ok(pitches.size > 8, "the pitch keeps changing");
});

test("a singing humpback's streak never breaks on the waterfall, so it looks like a ship's; the gaps show on LOFAR", () => {
  const game = new Game(seaWith([one(HUMPBACK, { depth: 20 })]), createRandom(1));
  const whale = game.world.seaLife[0];
  const bearing = () => game.world.soundPath(game.own, whale).bearingDeg;
  game.narrowbandBearing = bearing();
  let faintest = Infinity;
  const marks: number[] = [];
  game.onSweep = (sweep) => (faintest = Math.min(faintest, sweep.levels[Math.floor(bearing())]));
  game.onNarrowband = (line) => marks.push([...line.lofar].findIndex((db) => db > 15));
  game.world.advance(300);
  assert.ok(faintest > 15, `never under ${faintest.toFixed(0)} dB`);
  assert.ok(new Set(marks).size > 5, "the pitch on LOFAR keeps changing");
});

test("a fin whale's pulse comes every 14.5 seconds near 20 Hz: dashes on LOFAR and nothing on the waterfall", () => {
  const game = new Game(seaWith([one(FIN_WHALE, { depth: 15 })]), createRandom(1));
  const whale = game.world.seaLife[0];
  const bearing = game.world.soundPath(game.own, whale).bearingDeg;
  game.narrowbandBearing = bearing;
  const times: number[] = [];
  let loudest = -Infinity;
  game.onNarrowband = (line) => {
    const at = (hz: number) => line.lofar[hz * 2];
    if (at(22) > 20 && line.timeSeconds - (times.at(-1) ?? -9) > 4) times.push(line.timeSeconds);
    assert.ok(at(60) < 10, "nothing at 60 Hz");
  };
  game.onSweep = (sweep) => (loudest = Math.max(loudest, sweep.levels[Math.floor(bearing)]));
  game.world.advance(290);
  assert.ok(Math.abs(times.length - 20) <= 1, `${times.length} pulses in 290 s`);
  assert.ok(loudest < 8, "only flicker on the waterfall");
});

test("a fish chorus swells after sunset, peaks 2.1 hours later and is 3 dB down an hour either side", () => {
  const fish = new SeaLife(one(FISH_CHORUS, { radiusMetres: 1_200 }), 1);
  const level = (hour: number) => {
    fish.update(0, hour % 24);
    return fish.noiseSignature().broadbandDb;
  };
  const peak = level(SUNSET_HOUR + 2.1);
  assert.ok(Math.abs(peak - level(SUNSET_HOUR + 1.05) - 3) < 0.01);
  assert.ok(Math.abs(peak - level(SUNSET_HOUR + 3.15) - 3) < 0.01);
  assert.ok(peak - level(12) > 40, "silent at noon");
});

test("inside or under a school or a bed the sound is as loud as was measured there", () => {
  for (const [kind, radius, away] of [
    [FISH_CHORUS, 1_200, 330],
    [SNAPPING_SHRIMP, 700, 1],
  ] as const) {
    const animal = new SeaLife(one(kind, { radiusMetres: radius, depth: 100 }), 1);
    animal.update(0, SUNSET_HOUR + 2.1);
    const sound = kind.sound;
    assert.equal(sound.kind, "crowd");
    if (sound.kind !== "crowd") return;
    // Add up a sheet of equal small sources by spherical spreading, as a check on the short formula.
    const perSquareMetre = 10 ** ((animal.noiseSignature().broadbandDb - 10 * Math.log10(Math.PI * radius ** 2)) / 10);
    let power = 0;
    const rings = 200_000;
    for (let i = 0; i < rings; i++) {
      const r = ((i + 0.5) / rings) * radius;
      power += (perSquareMetre * 2 * Math.PI * r * (radius / rings)) / (r * r + away * away);
    }
    assert.ok(Math.abs(10 * Math.log10(power) - sound.insideDb) < 0.1, kind.name);
  }
});

test("a school fills more bearings the closer you are, and all of them from inside", () => {
  const fish = new SeaLife(one(FISH_CHORUS, { radiusMetres: 1_000 }), 1);
  const from = (d: number) => halfAngleOf(fish, { x: fish.x - d, y: fish.y, depth: 100 });
  assert.ok(Math.abs(from(2_000) - 30) < 0.01);
  assert.ok(from(8_000) < 8);
  assert.ok(Math.abs(from(0) - 180) < 0.01);
  for (let d = 0; d < 4_000; d += 50) assert.ok(from(d) >= from(d + 50));
});

test("a snapping shrimp bed is a wide band on the waterfall, centred on the bed", () => {
  const bed = one(SNAPPING_SHRIMP, { x: 22_000, y: 14_000, depth: 40, radiusMetres: 700 });
  const world = new World(seaWith([bed]).scenario);
  const own = Object.assign(world.getVessel("player"), { x: 18_000, y: 14_000, headingDeg: 90 });
  const levels = new Float64Array(360);
  const sonar = new PassiveSonar(world, own.id, createRandom(3));
  for (let i = 0; i < 40; i++) sonar.sweep().levels.forEach((db, b) => (levels[b] += db / 40));
  const bright = [...levels.keys()].filter((b) => levels[b] > 6);
  assert.ok(bright.length >= 18, `${bright.length} degrees wide`);
  assert.ok(near((bright[0] + bright.at(-1)! + 1) / 2, 90, 2));
});

test("no animal gives a DEMON line or a steady LOFAR line", () => {
  for (const kind of SEA_LIFE_CLASSES) {
    const radiusMetres = kind.sound.kind === "crowd" ? 700 : 0;
    const world = new World(seaWith([one(kind, { radiusMetres })]).scenario);
    const own = world.getVessel("player");
    const sonar = new NarrowbandSonar(world, own, new PassiveSonar(world, own.id, () => 0.5), createRandom(5));
    const lofar = new Float64Array(500);
    const demon = new Float64Array(300);
    const lines = 60;
    for (let i = 0; i < lines; i++) {
      world.advance(2);
      const line = sonar.sample(world.soundPath(own, world.seaLife[0]).bearingDeg);
      line.demon.forEach((db, k) => (demon[k] += db / lines));
      line.lofar.forEach((db, k) => (lofar[k] += (db > 6 ? 1 : 0) / lines));
    }
    assert.ok(Math.max(...demon) < 2, `${kind.name} on DEMON`);
    assert.ok(Math.max(...lofar) < 0.5, `${kind.name}: some pitch is there half the time`);
  }
});

test("by ear, whales are only notes and shrimp are separate clicks; ships stay a steady hiss", () => {
  const game = new Game(MISSIONS.layer, createRandom(1));
  game.world.advance(30);
  const scene = listenScene(game.world, game.own, game.sonar, null);
  const texture = (key: string) => scene.contacts.find((c) => c.key === key)!.texture;
  assert.equal(texture("humpback"), "tones only");
  assert.deepEqual(texture("shrimp"), { pulsesPerSecond: 30, fadeSeconds: 0.0004 });
  assert.equal(texture("merchant"), undefined);
  for (const c of scene.contacts) {
    assert.ok(Number.isFinite(c.aboveNoiseDb), c.key);
    for (const t of c.tones) assert.ok(Number.isFinite(t.aboveNoiseDb), c.key);
  }
});

/** Mean ping level at a bearing and range over a few pings, dB above the noise. */
function pingLevel(world: World, bearing: number, range: number, pings = 6): number {
  const sonar = new ActiveSonar(world, "player", createRandom(4));
  let power = 0;
  for (let i = 0; i < pings; i++) {
    const p = sonar.ping({ band: "low", power: "high", beam: "narrow", steerDeg: bearing, rangeMetres: 4_000 });
    const bin = Math.floor((bearing / 360) * p.bearingBins);
    power += 10 ** (p.levels[bin * p.rangeBins + Math.floor(range / p.cellMetres)] / 10) / pings;
  }
  return 10 * Math.log10(power);
}

test("a whale echoes a ping where it really is: strongest side-on, and weaker than a submarine", () => {
  const level = (kind: SeaLifeClass | "sub" | null, headingDeg: number) => {
    const base = seaWith(kind && kind !== "sub" ? [one(kind, { x: 12_000, y: 12_000, depth: 60 })] : []).scenario;
    const enemy = MISSIONS.layer.scenario.vessels.find((v) => v.side === "enemy")!;
    const world = new World(kind === "sub" ? { ...base, vessels: [...base.vessels, enemy] } : base);
    Object.assign(world.getVessel("player"), { x: 9_000, y: 12_000, depth: 60 });
    if (kind === "sub") Object.assign(world.getVessel(enemy.id), { x: 12_000, y: 12_000, depth: 60, headingDeg });
    else if (kind) Object.assign(world.seaLife[0], { headingDeg });
    return pingLevel(world, 90, 3_000);
  };
  const nothing = level(null, 0);
  const side = level(HUMPBACK, 0);
  const end = level(HUMPBACK, 90);
  assert.ok(end > nothing + 1 && side > end + 6, `nothing ${nothing}, end-on ${end}, side-on ${side}`);
  assert.ok(level("sub", 0) > side + 10);
  assert.ok(Math.abs(level(SNAPPING_SHRIMP, 0) - nothing) < 3, "shrimp give no echo of their own");
});

test("a fish school echoes as a faint patch as wide as the school", () => {
  const patch = (seaLife: SeaLifeSpec[], y: number) => {
    const world = new World(seaWith(seaLife).scenario);
    Object.assign(world.getVessel("player"), { x: 9_000, y: 12_000, depth: 60 });
    const bearing = (Math.atan2(3_000, y) * 180) / Math.PI;
    return pingLevel(world, bearing, Math.hypot(3_000, y), 24);
  };
  const school = [one(FISH_CHORUS, { x: 12_000, y: 12_000, depth: 110, radiusMetres: 1_200 })];
  for (const y of [0, 800]) {
    const above = patch(school, y) - patch([], y);
    assert.ok(above > 1 && above < 8, `${above.toFixed(1)} dB over the haze, ${y} m from the middle`);
  }
  assert.ok(Math.abs(patch(school, 1_900) - patch([], 1_900)) < 1.5, "nothing outside the school");
});

test("whales are played at their real pitch; machinery hums stay raised for small speakers", () => {
  const game = new Game(MISSIONS.layer, createRandom(1));
  game.world.advance(30);
  const { contacts } = listenScene(game.world, game.own, game.sonar, null);
  const shift = (key: string) => toneShiftFor(contacts.find((c) => c.key === key)!);
  assert.equal(shift("humpback"), 1);
  assert.equal(shift("merchant"), 4);
});

test("a singing humpback leaves rests between its notes", () => {
  const whale = new SeaLife(one(HUMPBACK), 1);
  let on = 0;
  const steps = 6_000;
  for (let i = 0; i < steps; i++) {
    whale.update(20 + i * 0.1, 19);
    if (whale.noiseSignature(undefined, 0.1).tonals.length) on++;
  }
  assert.ok(on / steps > 0.3 && on / steps < 0.5, `sound ${((100 * on) / steps).toFixed(0)}% of the time`);
});

test("fish pops ring near 2,200 Hz for the measured 4.7 ms, shrimp snaps die faster, and no stretch repeats", () => {
  const rate = 48_000;
  const popsOf = (kind: SeaLifeClass) => {
    assert.ok(kind.sound.kind === "crowd");
    return kind.sound.pops;
  };
  /** Time that holds the middle 90% of one pop's energy, seconds, averaged over many pops. */
  const length = (kind: SeaLifeClass) => {
    const random = createRandom(2);
    let sum = 0;
    for (let n = 0; n < 50; n++) {
      const pop = makePops({ ...popsOf(kind), pulsesPerSecond: 1 }, 1, rate, random);
      const total = pop.reduce((s, v) => s + v * v, 0);
      let [so, from, to] = [0, 0, 0];
      pop.forEach((v, i) => {
        so += v * v;
        if (so < 0.05 * total) from = i;
        if (so < 0.95 * total) to = i;
      });
      sum += (to - from) / rate / 50;
    }
    return sum;
  };
  assert.ok(Math.abs(length(FISH_CHORUS) - 0.0047) < 0.0005, `${(1_000 * length(FISH_CHORUS)).toFixed(1)} ms`);
  assert.ok(length(SNAPPING_SHRIMP) < 0.001);
  assert.equal(popsOf(FISH_CHORUS).ringHz, 2_200);
  for (const kind of [FISH_CHORUS, SNAPPING_SHRIMP]) {
    const random = createRandom(3);
    const [a, b] = [0, 1].map(() => makePops(popsOf(kind), 4, rate, random));
    const power = a.reduce((s, v) => s + v * v, 0) / a.length;
    assert.ok(power > 0.7 && power < 1.4, `${kind.name}: power ${power.toFixed(2)}`);
    const alike = a.reduce((s, v, i) => s + v * b[i], 0) / a.length / power;
    assert.ok(Math.abs(alike) < 0.1, `${kind.name}: the next stretch is new`);
  }
});

test("rain noise follows the measured rule and hides contacts only while the shower is overhead", () => {
  for (const rate of [1, 10, 50]) assert.ok(Math.abs(10 ** ((rainNoiseDb(5_000, rate) - 42.4) / 15.4) - rate) < 1e-6);
  assert.equal(rainNoiseDb(5_000, 0), -Infinity);
  const world = new World(MISSIONS.layer.scenario);
  const at = { x: 12_000, y: 12_500, depth: 230 };
  const rise = (minutes: number) => {
    world.timeSeconds = minutes * 60;
    return rainRiseDb(world, at, ambientBandLevelDb(world, at.depth));
  };
  assert.equal(rise(0), 0);
  assert.ok(rise(32) > 3 && rise(32) < 6, `${rise(32).toFixed(1)} dB under the middle`);
  assert.equal(rise(75), 0);
});

test("wind drift turns right and fades with depth as the published spiral does", () => {
  const toward = (d: number) => {
    const v = windDrift(10, 0, 45, d);
    return { deg: (Math.atan2(v.east, v.north) * 180) / Math.PI, speed: Math.hypot(v.east, v.north) };
  };
  const root = Math.sqrt(Math.sin(degToRad(45)));
  assert.ok(near(toward(0).deg, 45, 0.01));
  assert.ok(Math.abs(toward(0).speed - (0.0068 / root) * 10) < 1e-9);
  // At the bottom of the layer the flow is backwards and 23 times weaker.
  const bottom = (7.12 / root) * 10;
  assert.ok(near(toward(bottom).deg, 225, 0.01));
  assert.ok(Math.abs(toward(0).speed / toward(bottom).speed - Math.exp(Math.PI)) < 1e-6);
});

test("Mission 3's current differs by place and depth, and going deep cuts the drift", () => {
  const world = new World(MISSIONS.layer.scenario);
  const knots = (x: number, y: number, depth: number) => {
    const c = world.currentAt({ x, y, depth });
    return mpsToKnots(Math.hypot(c.east, c.north));
  };
  const surface = [knots(14_000, 10_500, 0), knots(14_000, 17_500, 0)];
  assert.ok(Math.abs(surface[0] - surface[1]) > 0.3, `${surface} either side of the eddy`);
  assert.ok(knots(10_000, 9_500, 230) < 0.5 * knots(10_000, 9_500, 50));
  const drift = (depth: number) => {
    const game = new Game(MISSIONS.layer, createRandom(1));
    game.own.depth = game.own.orders.depth = depth;
    game.world.advance(1_800);
    return Math.hypot(game.own.x - game.navigation.x, game.own.y - game.navigation.y);
  };
  assert.ok(drift(230) < 0.6 * drift(50));
});

test("Missions 1 and 2 have no sea life with a voice, no rain and one steady current", () => {
  for (const id of ["treasure", "circling"] as const) {
    const world = new World(MISSIONS[id].scenario);
    assert.equal(world.seaLife.length, 0);
    assert.equal(world.soundSources.length, world.vessels.length);
    assert.equal(world.rainAt(12_000, 12_000), 0);
    for (const depth of [0, 300])
      assert.equal(world.currentAt({ x: 3_000, y: 9_000, depth }), world.water.currentVelocity);
  }
});

test("the same seed sings the same song, and another seed a different one", () => {
  const song = (seed: number) => {
    const whale = new SeaLife(one(HUMPBACK), seed);
    return Array.from({ length: 200 }, (_, i) => {
      whale.update(i * 0.5, 19);
      return whale.noiseSignature().broadbandDb;
    });
  };
  assert.deepEqual(song(5), song(5));
  assert.notDeepEqual(song(5), song(6));
});

test("the contact database and the Debrief both know the sea life", () => {
  for (const kind of SEA_LIFE_CLASSES) {
    const labels = describeSeaLife(kind).map((r) => r.label);
    assert.deepEqual(labels, ["Waterfall", "LOFAR", "DEMON", "By Ear", "On a Ping", "Where and When", "Sources"]);
  }
  // Ships and sea life are on separate pages, each kind on one of them only.
  const lookup = (id: string) => ({ n: "1", name: id });
  for (const kind of SEA_LIFE_CLASSES) {
    assert.ok(databaseHtml("sea-life", lookup).includes(`data-class="${kind.id}"`), kind.id);
    assert.ok(!databaseHtml("ships", lookup).includes(`data-class="${kind.id}"`), kind.id);
  }
  const game = new Game(MISSIONS.layer, createRandom(1));
  game.world.advance(60);
  const whale = game.world.seaLife.find((a) => a.id === "humpback")!;
  const bearing = game.world.soundPath(game.own, whale).bearingDeg;
  const contact = game.contacts.create(bearing, game.world.timeSeconds, game.arrayPosition(), "hull");
  game.world.advance(240);
  assert.ok(contact.tracking, "the tracker holds a singing whale");
  assert.equal(identifyContacts([contact], game.world)[0].vesselId, "humpback");
});

test("Mission 3 can still be won with every ship, animal and shower in it", () => {
  const game = new Game(MISSIONS.layer, createRandom(42));
  game.mission.state = "running";
  const orders = game.own.orders;
  /**
   * Narrow streaks clearly above the noise between two bearings, away from your own sub ahead, averaged for
   * two minutes. Bands wider than 6 degrees are left out: the briefing says this submarine is quiet, and a quiet
   * ship's streak is thin.
   */
  const streaks = (from: number, to: number) => {
    const mean = new Float64Array(360);
    game.onSweep = (sweep) => sweep.levels.forEach((db, b) => (mean[b] += db / 60));
    game.world.advance(120);
    game.onSweep = () => {};
    const found: number[] = [];
    let run: number[] = [];
    for (let i = Math.floor(from); i <= to + 1; i++) {
      const b = (i + 360) % 360;
      if (i <= to && mean[b] > 3) {
        run.push(b);
        continue;
      }
      if (run.length > 0 && run.length <= 6) {
        const peak = run.reduce((best, x) => (mean[x] > mean[best] ? x : best));
        if (!near(peak, game.towed.shape.headingDeg, 14)) found.push(peak + 0.5);
      }
      run = [];
    }
    return found;
  };
  game.launchProbe("temperature");
  assert.ok(game.towed.stream());
  game.world.advance(200);
  orders.depth = 230;
  game.world.advance(420);
  assert.ok(game.listenWith("towed"));
  // The briefing says the submarine is to the north: look only there.
  const before = streaks(-60, 60);
  orders.headingDeg = 90;
  game.world.advance(480);
  const real = streaks(-60, 60).filter((b) => before.some((a) => near(a, b, 4)));
  assert.equal(real.length, 1, `one streak stayed put: ${real}`);
  const first = { ...game.arrayPosition(), bearing: real[0] };
  // Moving east, a contact to the north can only shift left.
  orders.speedKnots = 8;
  game.world.advance(1_200);
  orders.speedKnots = 4;
  game.world.advance(120);
  const later = streaks(real[0] - 50, real[0] - 5);
  assert.equal(later.length, 1, `one streak where it can be: ${later}`);
  const second = { ...game.arrayPosition(), bearing: later[0] };
  const a = [Math.sin(degToRad(first.bearing)), Math.cos(degToRad(first.bearing))];
  const b = [Math.sin(degToRad(second.bearing)), Math.cos(degToRad(second.bearing))];
  const det = -a[0] * b[1] + a[1] * b[0];
  const t = (-(second.x - first.x) * b[1] + (second.y - first.y) * b[0]) / det;
  const report = game.mission.report(first.x + a[0] * t, first.y + a[1] * t);
  assert.ok(report.found, `estimate was ${report.errorMetres.toFixed(0)} m from the submarine`);
});
