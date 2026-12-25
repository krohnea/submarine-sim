/**
 * readouts.ts — the text panels beside the map: true numbers for each sub,
 * the geometry between them, the weather, recent events and performance.
 *
 * Plain-language summary:
 *   These are the hidden "answers" that the player's sensors try to work
 *   out. Seeing them here lets us check that the sonar is
 *   telling the truth. Values are written into the page as plain text, never
 *   as HTML, so nothing in them can break the page.
 */

import { PassiveSonar } from "../sensors/passive-sonar.ts";
import { BOTTOM_TYPES, mpsToKnots, tideTrend, type Vessel, type World } from "../world/index.ts";

/** Timing figures measured by main.ts, shown in the performance panel. */
export interface PerformanceStats {
  simulationMsPerFrame: number;
  drawingMsPerFrame: number;
  ticksPerSecond: number;
  framesPerSecond: number;
  worldBuildMs: number;
}

/** Put text in a part of the page. Skipped when nothing changed, which saves the browser work. */
const set = (id: string, text: string) => {
  const el = document.getElementById(id);
  if (el && el.textContent !== text) el.textContent = text;
};

/** A compass direction the way sailors write it, always three digits: 7 becomes "007°". */
const pad3 = (deg: number) => `${Math.round(deg) % 360}`.padStart(3, "0") + "°";

/** Formats simulated seconds as h:mm:ss. */
export function formatClock(seconds: number): string {
  const s = Math.floor(seconds);
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  return `${h}:${String(m).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;
}

/** Refresh every panel. Called about 4 times a second. */
export function updateReadouts(world: World, stats: PerformanceStats): void {
  for (const vessel of world.vessels) updateVessel(world, vessel);
  if (!world.vessels.some((v) => v.side === "enemy")) clearEnemy();
  updateBetween(world);
  updateSonarCheck(world);
  updateEnvironment(world);
  updateEvents(world);
  set("perf-sim", `${stats.simulationMsPerFrame.toFixed(3)} ms`);
  set("perf-draw", `${stats.drawingMsPerFrame.toFixed(2)} ms`);
  set("perf-ticks", `${Math.round(stats.ticksPerSecond).toLocaleString()}`);
  set("perf-fps", `${Math.round(stats.framesPerSecond)}`);
  set("perf-build", `${stats.worldBuildMs.toFixed(0)} ms`);
}

/** One vessel's true numbers. The panels are named after its side: "player-depth", "enemy-depth" and so on. */
function updateVessel(world: World, v: Vessel): void {
  // The start of this vessel's panel names.
  const p = `${v.side}-`;
  const noise = v.noiseSignature(world.water);
  const floor = world.terrain.depthAt(v.x, v.y);
  set(p + "pos", `${(v.x / 1000).toFixed(2)} km E, ${(v.y / 1000).toFixed(2)} km N`);
  set(p + "depth", `${v.depth.toFixed(0)} m (ordered ${v.orders.depth.toFixed(0)})`);
  set(p + "floor", `${floor.toFixed(0)} m below surface, ${(floor - v.depth).toFixed(0)} m under keel`);
  set(p + "heading", `${pad3(v.headingDeg)} (ordered ${pad3(v.orders.headingDeg)})`);
  set(p + "speed", `${v.speedKnots.toFixed(1)} kn (ordered ${v.orders.speedKnots.toFixed(0)})`);
  set(p + "layer", world.water.layerAt(v.depth));
  set(p + "pressure", `${(world.water.pressureAt(v.depth) / 100).toFixed(1)} bar`);
  set(p + "noise", `${noise.broadbandDb.toFixed(0)} dB`);
  set(
    p + "cav",
    noise.cavitating
      ? `YES, above ${noise.cavitationOnsetKnots.toFixed(1)} kn`
      : `no (starts at ${noise.cavitationOnsetKnots.toFixed(1)} kn here)`,
  );
  set(p + "hums", noise.tonals.map((t) => `${t.hz.toFixed(t.hz < 10 ? 1 : 0)} Hz`).join(", "));
  set(p + "status", v.grounded ? "AGROUND" : (world.controllers.get(v.id)?.describe() ?? ""));
  document.getElementById(p + "status")?.classList.toggle("alert", v.grounded);
}

/** Maps without an enemy sub (Mission 1): blank its panels instead of showing the last map's numbers. */
const ENEMY_FIELDS = [
  "enemy-pos",
  "enemy-depth",
  "enemy-heading",
  "enemy-speed",
  "enemy-layer",
  "enemy-noise",
  "enemy-hums",
  "enemy-status",
];
/** The panel lines about the two subs together, blanked in the same way. */
const BETWEEN_FIELDS = [
  "between-range",
  "between-bearing",
  "between-terrain",
  "between-layer",
  "between-time",
  "between-sonar",
];
/** Say "none on this map" in every enemy panel. */
function clearEnemy(): void {
  for (const id of [...ENEMY_FIELDS, ...BETWEEN_FIELDS]) set(id, "none on this map");
  document.getElementById("between-terrain")?.classList.remove("alert");
  document.getElementById("enemy-status")?.classList.remove("alert");
}

/** Range, bearing and the state of the sound path between the two subs. */
function updateBetween(world: World): void {
  const player = world.vessels.find((v) => v.side === "player");
  const enemy = world.vessels.find((v) => v.side === "enemy");
  if (!player || !enemy) return;
  const path = world.soundPath(player, enemy);
  set("between-range", `${(path.horizontalRange / 1000).toFixed(2)} km`);
  set("between-bearing", pad3(path.bearingDeg));
  const hit = path.terrain.firstHit;
  set(
    "between-terrain",
    hit
      ? `BLOCKED by seafloor ${(Math.hypot(hit.x - player.x, hit.y - player.y) / 1000).toFixed(1)} km out`
      : `clear (closest ${path.terrain.minimumClearance.toFixed(0)} m above seafloor)`,
  );
  document.getElementById("between-terrain")?.classList.toggle("alert", path.terrain.blocked);
  set("between-layer", path.acrossLayer ? "opposite sides of the layer" : "not separated by the layer");
  set(
    "between-path",
    `${path.propagation.dominantPath()}, ${path.propagation.lossDb(950).toFixed(1)} dB lost at 950 Hz (straight line: ${(20 * Math.log10(Math.max(1, path.slantRange))).toFixed(1)})`,
  );
  set("between-time", `${path.travelTimeSeconds.toFixed(1)} s`);
}

/** Sonar used only to report what the player's sonar should hear (no random flicker). */
const sonarChecks = new WeakMap<World, PassiveSonar>();

/** How well the player's sonar should hear the enemy right now. 0 dB is only just detectable. */
function updateSonarCheck(world: World): void {
  const player = world.vessels.find((v) => v.side === "player");
  const enemy = world.vessels.find((v) => v.side === "enemy");
  if (!player || !enemy) return;
  // Make a sonar the first time this world is seen, and keep it for next time.
  let sonar = sonarChecks.get(world);
  if (!sonar) {
    sonar = new PassiveSonar(world, player.id, () => 0.5);
    sonarChecks.set(world, sonar);
  }
  const excess = sonar.signalExcessDb(enemy);
  const verdict = excess >= 3 ? "clearly visible" : excess >= 0 ? "faint" : "buried in noise";
  set("between-sonar", `${excess >= 0 ? "+" : ""}${excess.toFixed(1)} dB, ${verdict}`);
}

/** Weather, current, rain, layer, tide and seafloor. */
function updateEnvironment(world: World): void {
  const s = world.surface;
  const player = world.vessels.find((v) => v.side === "player");
  // The current at your sub if there is one, else the area's general current.
  const c = player ? world.currentAt(player) : world.water.currentVelocity;
  const toward = (Math.atan2(c.east, c.north) * 180) / Math.PI;
  set("env-sea", `${s.seaState} (${s.description}), waves ~${s.waveHeightM} m, wind ~${s.windKnots} kn`);
  set("env-ambient", `${s.ambientNoiseDb(1000).toFixed(1)} dB at 1 kHz (100 m deep)`);
  set(
    "env-current",
    `${mpsToKnots(Math.hypot(c.east, c.north)).toFixed(1)} kn toward ${pad3((toward + 360) % 360)}${player ? ", at your sub" : ""}`,
  );
  const rain = player ? world.rainAt(player.x, player.y) : 0;
  set("env-rain", rain > 0 ? `${rain.toFixed(1)} mm per hour over your sub` : "none over your sub");
  set("env-sld", `${world.water.sonicLayerDepth.toFixed(0)} m`);
  const tide = world.scenario.tide;
  set(
    "env-tide",
    tide
      ? `${world.terrain.tideMetres.toFixed(2)} m above chart datum, ${tideTrend(tide, world.timeSeconds)} (range ${tide.rangeMetres} m, 12.42 h cycle)`
      : "none on this map",
  );
  set(
    "env-floor",
    `${world.terrain.minDepth.toFixed(0)}–${world.terrain.maxDepth.toFixed(0)} m, ${BOTTOM_TYPES.map((b) => b.name).join(" / ")}`,
  );
}

/** The last 6 things that happened, newest first. The list is only rebuilt when it has changed. */
function updateEvents(world: World): void {
  const list = document.getElementById("events");
  if (!list) return;
  const recent = world.events.slice(-6).reverse();
  const text = recent.map((e) => `${formatClock(e.timeSeconds)}  ${e.message}`);
  // Compare with what is already on screen, and leave it alone if nothing is new.
  const current = Array.from(list.children).map((li) => li.textContent);
  if (text.join("\n") === current.join("\n")) return;
  list.replaceChildren(
    ...(text.length ? text : ["Nothing yet. Try steering your sub into the seamount."]).map((t) => {
      const li = document.createElement("li");
      li.textContent = t;
      return li;
    }),
  );
}
