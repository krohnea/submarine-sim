/**
 * main.ts — the "Vessels" tool of the Proofing and testing suite.
 *
 * Plain-language summary:
 *   Proves that every ship is built from its class (src/world/vessel-classes.ts)
 *   the way the design says:
 *     - each value this ship picked is shown next to its class range, with a
 *       tick when it sits inside the range
 *     - the same seed always gives the same ships (change the seed and back)
 *     - twin-shaft ships turn their two shafts at slightly different rates
 *     - the quiet state removes the securable lines and lowers the
 *       machinery floor
 *   The sound it shows ("Sound now") is the vessel's own noiseSignature(),
 *   the same numbers the game's sonar, narrowband displays and audio use.
 */

import { MISSIONS, type MissionId } from "../game/missions.ts";
import { World, type Range, type Scenario, type Vessel, type VesselClass, vesselClassById } from "../world/index.ts";

/** Find a part of the page by its id. */
const byId = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
/** The page's controls: map, seed and speed. */
const mapSelect = byId<HTMLSelectElement>("map");
const seedInput = byId<HTMLInputElement>("seed");
const speedSelect = byId<HTMLSelectElement>("speed");
/** Where the ships' cards go. */
const cards = byId<HTMLDivElement>("cards");

/** Ticks or crosses a picked value against its range. */
function check(value: number, r: Range, digits: number, unit = ""): string {
  const inside = value >= r.min - 1e-9 && value <= r.max + 1e-9;
  const range = r.min === r.max ? r.min.toFixed(digits) : `${r.min.toFixed(digits)}-${r.max.toFixed(digits)}`;
  return `${value.toFixed(digits)}${unit} <span class="${inside ? "ok" : "bad"}">${inside ? "✓" : "✗"} ${range}${unit}</span>`;
}

/** Table rows comparing the ship's picks with its class. */
function picksTable(v: Vessel, cls: VesselClass): string {
  const n = v.noise;
  const rows: [string, string][] = [
    ["Hiss at 5 kn", check(n.broadbandAt5KnotsDb, cls.broadbandAt5KnotsDb, 1, " dB")],
    ["Cavitation from", check(n.cavitationOnsetSurfaceKnots, cls.cavitationOnsetSurfaceKnots, 1, " kn")],
  ];
  // Most shafts turn faster as the ship goes faster. Variable-pitch ships keep one shaft speed.
  if (cls.shaftSpeed.kind === "per-knot")
    rows.push(["Shaft rpm per knot", check(n.shaftRpmPerKnot, cls.shaftSpeed.rpmPerKnot, 2)]);
  else rows.push(["Constant shaft rpm", check(n.constantShaftRpm ?? 0, cls.shaftSpeed.rpm, 1)]);
  if (cls.shafts === 2 && cls.secondShaftOffset) {
    const ratio = (n.shaftRpmRatios ?? [1, 1])[1] - 1;
    rows.push([
      "Shaft 2 faster by",
      check(ratio * 100, { min: cls.secondShaftOffset.min * 100, max: cls.secondShaftOffset.max * 100 }, 2, " %"),
    ]);
  }
  if (cls.directDriveCylinders)
    rows.push(["Engine cylinders", check(n.directDriveCylinders ?? 0, cls.directDriveCylinders, 0)]);
  cls.machineryTonals.forEach((t, i) => {
    const picked = n.machineryTonals[i];
    rows.push([t.label, `${check(picked.hz, t.hz, 1, " Hz")}, ${check(picked.levelDb, t.levelDb, 1, " dB")}`]);
  });
  return `<table><tbody>${rows.map(([a, b]) => `<tr><th>${a}</th><td>${b}</td></tr>`).join("")}</tbody></table>`;
}

/** Table of the sound the ship makes right now. */
function soundTable(world: World, v: Vessel): string {
  const sig = v.noiseSignature(world.water);
  const shafts = v.shaftRatesHz();
  const rows: [string, string][] = [
    ["Speed", `${v.speedKnots.toFixed(1)} kn${v.quiet ? " (quiet)" : ""}`],
    ["Hiss (broadband)", `${sig.broadbandDb.toFixed(1)} dB${sig.cavitating ? " (cavitating)" : ""}`],
    ["Shaft rates", shafts.map((s) => `${s.toFixed(3)} Hz`).join(" and ")],
    ...sig.tonals.map((t): [string, string] => [t.label, `${t.hz.toFixed(2)} Hz, ${t.levelDb.toFixed(1)} dB`]),
  ];
  return `<table><tbody>${rows.map(([a, b]) => `<tr><th>${a}</th><td>${b}</td></tr>`).join("")}</tbody></table>`;
}

/** The hidden world built from the chosen map and seed. */
let world: World;

/** Make a card for every ship: what it picked from its class, and the sound it makes now. */
function render(): void {
  const speed = speedSelect.value;
  cards.innerHTML = "";
  for (const v of world.vessels) {
    if (!v.classId) continue;
    const cls = vesselClassById(v.classId);
    if (speed !== "start") v.speedMps = (Number(speed) * 1852) / 3600;
    const card = document.createElement("section");
    card.className = "card";
    // Only classes that can run quiet get the tick box.
    const quietBox =
      cls.quietFloorReductionDb > 0
        ? `<label style="flex-direction: row; gap: 6px; align-items: center"><input type="checkbox" ${v.quiet ? "checked" : ""} data-quiet="${v.id}" /> Quiet</label>`
        : "";
    card.innerHTML =
      `<h2>${v.name} (${v.id})</h2><p>${cls.name}. ${cls.shafts === 2 ? "Two shafts." : "One shaft."} ${cls.propellerBlades} blades.</p>` +
      quietBox +
      `<p style="margin-top: 8px"><b>Picked from the class ranges</b></p>${picksTable(v, cls)}` +
      `<p style="margin-top: 8px"><b>Sound now</b></p>${soundTable(world, v)}`;
    cards.appendChild(card);
  }
  // Ticking a box switches that ship's quiet state and shows its new sound.
  for (const box of cards.querySelectorAll<HTMLInputElement>("[data-quiet]")) {
    box.addEventListener("change", () => {
      world.getVessel(box.dataset.quiet!).quiet = box.checked;
      render();
    });
  }
}

/** Build the chosen map with the chosen seed. */
function rebuild(): void {
  const base: Scenario = MISSIONS[mapSelect.value as MissionId].scenario;
  const seed = Number(seedInput.value);
  world = new World({ ...base, seed: Number.isFinite(seed) ? seed : base.seed });
  render();
}

mapSelect.addEventListener("change", () => {
  seedInput.value = String(MISSIONS[mapSelect.value as MissionId].scenario.seed);
  rebuild();
});
seedInput.addEventListener("change", rebuild);
speedSelect.addEventListener("change", rebuild);
seedInput.value = String(MISSIONS.circling.scenario.seed);
rebuild();
