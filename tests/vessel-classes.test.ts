/**
 * vessel-classes.test.ts — checks vessel classes, per-ship variation, twin
 * shafts, the quiet state and the contact database.
 *
 * Plain-language summary:
 *   - Every ship in both missions, with several seeds, picks every value
 *     from inside its class's ranges.
 *   - Container ships have 7 or 8 engine cylinders and bulk carriers 5 or 6,
 *     about half each, and the engine's hum follows the ship's own count.
 *   - The same seed always gives the same ships; another seed gives
 *     different ones (variation is real but repeatable).
 *   - A twin-shaft ferry turns its two shafts at slightly different rates,
 *     and its constant-rate shafts don't speed up when the ferry does.
 *   - On DEMON, the ferry's two shafts make two lines a little apart (clearest
 *     at twice the blade rate).
 *   - The quiet state silences the enemy's securable pump and lowers its
 *     machinery floor; its 60 Hz generator keeps running.
 *   - Every class cites at least one source from the shared list (src/sources/sources.ts).
 *   - The contact database lists every class with its LOFAR lines.
 *   - It puts a "?" beside every value the game assumes and beside no
 *     sourced one, and each "?" opens the Manual's Not Sourced Yet topic.
 *   Run with:  npm test
 */

import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import { UNSOURCED_ID, manualToHtml } from "../src/manual/markdown.ts";
import { sourceById } from "../src/sources/sources.ts";
import {
  ASSUMED_MARK,
  PAGE_INTRO,
  databaseHtml,
  describeClass,
  describeSeaLife,
  type DatabaseRow,
} from "../src/game/contact-database.ts";
import { Game } from "../src/game/game.ts";
import { MISSIONS } from "../src/game/missions.ts";
import { NARROWBAND } from "../src/sensors/narrowband.ts";
import {
  CIRCLING_SUB_SCENARIO,
  SEA_LIFE_CLASSES,
  TREASURE_HUNT_SCENARIO,
  VESSEL_CLASSES,
  World,
  buildShip,
  vesselClassById,
  type Range,
} from "../src/world/index.ts";

const inside = (v: number, r: Range) => v >= r.min - 1e-9 && v <= r.max + 1e-9;

test("every ship's values sit inside its class ranges, for several seeds", () => {
  for (const base of [CIRCLING_SUB_SCENARIO, TREASURE_HUNT_SCENARIO]) {
    for (const seed of [base.seed, 1, 42, 987654321]) {
      const world = new World({ ...base, seed });
      for (const v of world.vessels) {
        assert.ok(v.classId, `${v.id} has a class`);
        const cls = vesselClassById(v.classId!);
        const n = v.noise;
        const where = `${base.name} seed ${seed} ${v.id}`;
        assert.ok(
          inside(n.broadbandAt5KnotsDb, cls.broadbandAt5KnotsDb),
          `${where} broadband ${n.broadbandAt5KnotsDb}`,
        );
        assert.ok(inside(n.cavitationOnsetSurfaceKnots, cls.cavitationOnsetSurfaceKnots), `${where} cavitation`);
        assert.equal(n.propellerBlades, cls.propellerBlades);
        if (cls.shaftSpeed.kind === "per-knot") assert.ok(inside(n.shaftRpmPerKnot, cls.shaftSpeed.rpmPerKnot), where);
        else assert.ok(inside(n.constantShaftRpm!, cls.shaftSpeed.rpm), where);
        cls.machineryTonals.forEach((t, i) => {
          assert.ok(inside(n.machineryTonals[i].hz, t.hz), `${where} ${t.label} ${n.machineryTonals[i].hz} Hz`);
          assert.ok(inside(n.machineryTonals[i].levelDb, t.levelDb), `${where} ${t.label} level`);
        });
      }
    }
  }
});

test("the same seed gives the same ships; a different seed gives different ones", () => {
  const a = new World(CIRCLING_SUB_SCENARIO);
  const b = new World(CIRCLING_SUB_SCENARIO);
  const c = new World({ ...CIRCLING_SUB_SCENARIO, seed: 12345 });
  for (const v of a.vessels) assert.deepEqual(v.noise, b.getVessel(v.id).noise, `${v.id} repeatable`);
  const changed = a.vessels.filter((v) => JSON.stringify(v.noise) !== JSON.stringify(c.getVessel(v.id).noise));
  // Your own boat has no variation; every other ship should change.
  assert.ok(changed.length >= a.vessels.length - 1, `only ${changed.length} ships changed`);
  // Two ships of the same class in one mission differ from each other.
  assert.notDeepEqual(a.getVessel("fishing-1").noise, a.getVessel("fishing-2").noise);
});

test("the twin-shaft ferry turns two shafts at slightly different, constant rates", () => {
  const world = new World(CIRCLING_SUB_SCENARIO);
  const ferry = world.getVessel("ferry");
  const at18 = ferry.shaftRatesHz();
  assert.equal(at18.length, 2);
  const offset = at18[1] / at18[0] - 1;
  assert.ok(offset >= 0.01 && offset <= 0.02, `second shaft ${(offset * 100).toFixed(2)} % faster`);
  ferry.speedMps = (10 * 1852) / 3600;
  assert.deepEqual(ferry.shaftRatesHz(), at18, "variable-pitch shafts keep the same rate at 10 kn");
  // Each shaft makes its own blade-rate line.
  const blades = ferry.noiseSignature(world.water).tonals.filter((t) => t.label.startsWith("blade rate"));
  assert.equal(blades.length, 2);
});

test("engine cylinders vary from ship to ship, and never overlap between the two cargo classes", () => {
  for (const [id, counts] of [["container-ship", [7, 8]], ["bulk-carrier", [5, 6]]] as const) {
    const cls = vesselClassById(id);
    const seen = new Map<number, number>();
    for (let seed = 0; seed < 1000; seed++) {
      const n = buildShip(cls, seed).noise.directDriveCylinders!;
      seen.set(n, (seen.get(n) ?? 0) + 1);
    }
    assert.deepEqual([...seen.keys()].sort(), [...counts], id);
    for (const n of counts) assert.ok(seen.get(n)! > 400, `${id}: only ${seen.get(n)} of 1000 have ${n}`);
  }
  // Ships with other engines have no cylinder count.
  assert.equal(buildShip(vesselClassById("ropax-ferry"), 1).noise.directDriveCylinders, undefined);
  // The hand-built missions keep the engines they always had, and the hum follows each ship's own count.
  const world = new World(TREASURE_HUNT_SCENARIO);
  for (const [id, cylinders] of [["merchant", 6], ["container", 7]] as const) {
    const ship = world.getVessel(id);
    assert.equal(ship.noise.directDriveCylinders, cylinders, id);
    const firing = ship.noiseSignature(world.water).tonals.find((t) => t.label.startsWith("engine firing"))!;
    assert.ok(Math.abs(firing.hz - ship.shaftRatesHz()[0] * cylinders) < 1e-9, id);
  }
  // The card gives both counts and a range that covers them.
  const row = describeClass(vesselClassById("container-ship")).find((r) => r.label === "Engine Firing")!;
  assert.equal(row.value, "8.4-15.0 Hz (diesel bolted to the shaft: 7 or 8 x shaft rate)");
});

test("DEMON shows the ferry's two shaft lines a little apart", () => {
  const game = new Game(MISSIONS.circling, () => 0.5);
  const ferry = game.world.getVessel("ferry");
  // Put the ferry 3 km west of you, so it is loud and alone on its bearing.
  ferry.x = game.own.x - 3_000;
  ferry.y = game.own.y;
  const bearing = game.world.soundPath(game.own, ferry).bearingDeg;
  const line = game.narrowband.sample(bearing);
  const [s1, s2] = ferry.shaftRatesHz();
  const bin = (hz: number) => Math.round(hz / NARROWBAND.demonBinHz);
  // The shafts differ by about 1 %, so the gap grows with each multiple of the
  // shaft rate: at twice the blade rate (8 x shaft rate) the two lines fall
  // in different 0.1 Hz bins.
  const b1 = bin(s1 * 8);
  const b2 = bin(s2 * 8);
  assert.ok(b2 > b1, `lines ${s1 * 8} and ${s2 * 8} Hz share a bin`);
  const floor = line.demon[bin(25)];
  assert.ok(line.demon[b1] > floor + 3 && line.demon[b2] > floor + 3, "both lines stand out");
});

test("the quiet state silences the enemy's pump and lowers its machinery floor", () => {
  const world = new World(CIRCLING_SUB_SCENARIO);
  const enemy = world.getVessel("enemy");
  enemy.speedMps = 0.3; // nearly stopped, so the machinery floor sets the hiss
  const loud = enemy.noiseSignature(world.water);
  enemy.quiet = true;
  const quiet = enemy.noiseSignature(world.water);
  assert.ok(loud.tonals.some((t) => t.label === "coolant pump"));
  assert.ok(!quiet.tonals.some((t) => t.label === "coolant pump"), "pump secured");
  assert.ok(
    quiet.tonals.some((t) => t.label.startsWith("generator")),
    "generator still running",
  );
  assert.ok(Math.abs(loud.broadbandDb - quiet.broadbandDb - 6) < 0.01, `${loud.broadbandDb} -> ${quiet.broadbandDb}`);
});

test("every class cites at least one source from the shared list", () => {
  for (const cls of VESSEL_CLASSES) {
    assert.ok(cls.sources.length > 0, cls.id);
    for (const id of cls.sources) assert.ok(sourceById(id), `${cls.id}: unknown source "${id}"`);
  }
});

test("the contact database lists every class with its LOFAR lines", () => {
  const numbers = manualToHtml(readFileSync("src/manual/manual.md", "utf8")).sourceNumbers;
  const html = databaseHtml("ships", (id) => ({ n: String(numbers.get(id)), name: id }));
  for (const cls of VESSEL_CLASSES) {
    assert.ok(html.includes(cls.name.replace(/&/g, "&amp;")), cls.name);
    const lofar = describeClass(cls).filter((r) => r.label === "LOFAR Line");
    assert.equal(lofar.length, cls.machineryTonals.length, cls.id);
  }
  // The ferry's card says it has two shafts.
  assert.ok(describeClass(vesselClassById("ropax-ferry")).some((r) => r.value.startsWith("Two shafts")));
  // Sources are numbered buttons that open the Manual's Sources, never web links (the offline game never connects).
  assert.ok(!html.includes("<a "), "no links in the database");
  assert.ok(!/https?:/.test(html), "no web addresses in the database");
  const n = numbers.get("mckenna-2012");
  assert.ok(html.includes(`data-source="m-src-mckenna-2012" title="mckenna-2012 (opens in the Manual)">${n}</button>`));
});

/** The rows of a card that carry a "?" mark, e.g. ["Usual Speed", "LOFAR Line"]. */
const markedRows = (rows: DatabaseRow[]): string[] =>
  rows.filter((r) => r.value.includes(ASSUMED_MARK)).map((r) => r.label);

test("the contact database marks every assumed value, and no sourced one", () => {
  const rates = ["DEMON Shaft Rate", "DEMON Blade Rate"];
  // Checked by hand against the sources each card cites (see "Assumed values" in docs/sources-and-proofs.md).
  const expected: Record<string, string[]> = {
    "enemy-sub-a": ["Usual Speed", "Propellers", ...rates, "LOFAR Line", "LOFAR Line", "Quiet State"],
    "bulk-carrier": ["Propellers", ...rates, "Engine Firing", "LOFAR Line"],
    "container-ship": ["LOFAR Line"],
    "ropax-ferry": ["Usual Speed", "DEMON Shaft Rate"],
    "fishing-boat": ["Propellers", ...rates, "LOFAR Line", "LOFAR Line"],
    "own-sub": ["Usual Speed", "Propellers", ...rates, "LOFAR Line", "LOFAR Line"],
  };
  assert.deepEqual(Object.keys(expected).sort(), VESSEL_CLASSES.map((c) => c.id).sort(), "every class is checked");
  for (const cls of VESSEL_CLASSES) assert.deepEqual(markedRows(describeClass(cls)), expected[cls.id], cls.id);
  // Sea life: only the fin whale's echo, borrowed from a humpback's.
  for (const kind of SEA_LIFE_CLASSES)
    assert.deepEqual(markedRows(describeSeaLife(kind)), kind.id === "fin-whale" ? ["On a Ping"] : [], kind.id);
  // The mark sits right after the assumed number, not after the whole row.
  const quiet = describeClass(vesselClassById("enemy-sub-a")).find((r) => r.label === "Quiet State")!;
  assert.equal(quiet.value, "Yes: secures machinery, hiss about 6 dB lower[?] when slow");
  const shafts = describeClass(vesselClassById("ropax-ferry")).find((r) => r.label === "DEMON Shaft Rate")!;
  assert.match(shafts.value, /Hz \(two close lines, 1-2% apart\[\?\];/);
});

test("a ? on a card opens the Manual's Not Sourced Yet topic, and both pages explain it", () => {
  const manual = manualToHtml(readFileSync("src/manual/manual.md", "utf8")).html;
  assert.ok(manual.includes(`id="${UNSOURCED_ID}"`), "the Manual has the topic");
  for (const page of ["ships", "sea-life"] as const) {
    const html = databaseHtml(page, (id) => ({ n: "1", name: id }));
    const rows = page === "ships" ? VESSEL_CLASSES.flatMap(describeClass) : SEA_LIFE_CLASSES.flatMap(describeSeaLife);
    const marks = rows.reduce((n, r) => n + r.value.split(ASSUMED_MARK).length - 1, 0);
    const buttons = html.match(/<button[^>]*db-assumed[^>]*>\?<\/button>/g) ?? [];
    assert.equal(buttons.length, marks, `${page}: one button per mark`);
    for (const b of buttons) assert.ok(b.includes(`data-source="${UNSOURCED_ID}"`), b);
    assert.ok(!html.includes(ASSUMED_MARK), "no raw [?] left on a card");
    assert.match(PAGE_INTRO[page], /A \? marks a value the game assumes/);
  }
});
