/**
 * main.ts — the "Water probes" tool of the Proofing and testing suite.
 *
 * Plain-language summary:
 *   Proves the water probes read the simulated sea and are only as wrong as
 *   real ones. It launches the game's own probe (src/sensors/water-probe.ts)
 *   at a chosen map, place and time, and draws what it reported on top of
 *   the true water there (World.waterField), which players never see. The
 *   numbers below give the true layer depth, the layer read off the probe,
 *   the largest errors, and how long the probe took. "Launch Another" gives
 *   a different probe, with its own small errors, in the same water.
 */

import { MISSIONS, type MissionId } from "../game/missions.ts";
import { PROBES, probeFallSeconds, WaterProbes, type ProbeKind, type ProbeReading } from "../sensors/water-probe.ts";
import { createRandom, World, type WaterColumn } from "../world/index.ts";

/** Find a part of the page by its id. */
const byId = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
/** The page's controls: map, kind of probe, what to show, place, minutes into the mission and launch depth. */
const mapSelect = byId<HTMLSelectElement>("map");
const kindSelect = byId<HTMLSelectElement>("kind");
const showSelect = byId<HTMLSelectElement>("show");
const xInput = byId<HTMLInputElement>("x");
const yInput = byId<HTMLInputElement>("y");
const minutesInput = byId<HTMLInputElement>("minutes");
const depthInput = byId<HTMLInputElement>("depth");
/** The graph. */
const graph = byId<HTMLCanvasElement>("graph");

/** Which probe of the box is launched: changes its random errors, repeatably. */
let probeNumber = 1;
/** One world per map: building the seafloor takes a moment. */
const worlds = new Map<string, World>();

/** Launch the game's probe at the chosen place and time and let it run to its end. */
function launch(): { reading: ProbeReading; water: WaterColumn; seafloor: number } {
  const id = mapSelect.value as MissionId;
  let world = worlds.get(id);
  if (!world) worlds.set(id, (world = new World(MISSIONS[id].scenario)));
  const own = world.getVessel("player");
  own.x = Number(xInput.value);
  own.y = Number(yInput.value);
  own.depth = Number(depthInput.value);
  world.timeSeconds = Number(minutesInput.value) * 60;
  const probes = new WaterProbes(world, own, createRandom(probeNumber));
  const reading = probes.launch(kindSelect.value as ProbeKind, own)!;
  while (reading.phase !== "done") probes.update(1);
  return { reading, water: world.waterAt(own.x, own.y), seafloor: world.terrain.depthAt(own.x, own.y) };
}

/** Launch a probe and draw what it reported over the true water, with the numbers below. */
function render(): void {
  const { reading, water, seafloor } = launch();
  const samples = reading.samples;
  // A sound-speed probe has no temperature to show.
  const temperature = showSelect.value === "temperature" && reading.kind === "temperature";
  const measured = samples.map((s) => (temperature ? s.temperature! : s.soundSpeed));
  const truth = samples.map((s) => (temperature ? water.temperatureAt(s.depth) : water.soundSpeedAt(s.depth)));

  // ---- the graph: depth down, value across ----
  const ctx = graph.getContext("2d")!;
  const { width, height } = graph;
  const left = 60;
  const floor = height - 40;
  const low = Math.min(...measured, ...truth) - 1;
  const high = Math.max(...measured, ...truth) + 1;
  const bottom = samples.length;
  // x() turns a value into a place across, y() a depth into a place down.
  const x = (v: number) => left + ((v - low) / (high - low)) * (width - left - 20);
  const y = (d: number) => 15 + (d / bottom) * (floor - 15);
  ctx.fillStyle = "#0b1a1e";
  ctx.fillRect(0, 0, width, height);
  ctx.font = "13px system-ui, sans-serif";
  ctx.lineWidth = 1;
  ctx.strokeStyle = "rgba(230, 238, 240, 0.12)";
  ctx.fillStyle = "#8fa6ad";
  for (let d = 0; d <= bottom; d += 100) {
    ctx.beginPath();
    ctx.moveTo(left, y(d));
    ctx.lineTo(width - 20, y(d));
    ctx.stroke();
    ctx.fillText(`${d} m`, 8, y(d) + 4);
  }
  const step = high - low > 20 ? 5 : 2;
  for (let v = Math.ceil(low / step) * step; v <= high; v += step) {
    ctx.beginPath();
    ctx.moveTo(x(v), 15);
    ctx.lineTo(x(v), floor);
    ctx.stroke();
    ctx.fillText(String(v), x(v) - 12, floor + 16);
  }
  ctx.fillText(temperature ? "Temperature (°C)" : "Sound speed (m/s)", width / 2 - 50, height - 6);
  // The probe's report as a thick line, with the truth dashed on top of it.
  const line = (values: number[], colour: string, dash: number[], thick: number) => {
    ctx.strokeStyle = colour;
    ctx.setLineDash(dash);
    ctx.lineWidth = thick;
    ctx.beginPath();
    values.forEach((v, d) => (d === 0 ? ctx.moveTo(x(v), y(d)) : ctx.lineTo(x(v), y(d))));
    ctx.stroke();
    ctx.setLineDash([]);
  };
  line(measured, "#5fd4c4", [], 4);
  line(truth, "#e6eef0", [6, 5], 1.5);
  // The true layer depth.
  ctx.strokeStyle = "#c8e66f";
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(left, y(water.sonicLayerDepth));
  ctx.lineTo(width - 20, y(water.sonicLayerDepth));
  ctx.stroke();
  ctx.fillStyle = "#c8e66f";
  ctx.fillText(`true layer ${water.sonicLayerDepth} m`, left + 8, y(water.sonicLayerDepth) + 16);

  // ---- numbers ----
  // The layer as the probe shows it: the first sound-speed peak in the upper water, as WaterColumn defines it.
  const upper = samples.slice(0, water.spec.thermoclineBottomDepth);
  const peak = upper.reduce((best, s) => (s.soundSpeed > best.soundSpeed ? s : best));
  const worst = (a: number[], b: number[]) => Math.max(...a.map((v, i) => Math.abs(v - b[i])));
  const speedError = worst(
    samples.map((s) => s.soundSpeed),
    samples.map((s) => water.soundSpeedAt(s.depth)),
  );
  const rows: [string, string][] = [
    ["True layer depth here", `${water.sonicLayerDepth} m`],
    ["Layer read off this probe", `${peak.depth} m (${Math.abs(peak.depth - water.sonicLayerDepth)} m out)`],
    ["Largest sound-speed error", `${speedError.toFixed(2)} m/s, at any depth`],
    [
      "Largest temperature error",
      reading.kind === "temperature"
        ? `${worst(
            samples.map((s) => s.temperature!),
            samples.map((s) => water.temperatureAt(s.depth)),
          ).toFixed(2)} °C, at any depth`
        : "not measured by this probe",
    ],
    ["Rise to the surface", `${(Number(depthInput.value) / PROBES.riseMps).toFixed(0)} s (our choice of speed)`],
    ["Fall to the last reading", `${probeFallSeconds(samples.length - 1).toFixed(0)} s to ${samples.length - 1} m`],
    [
      "Stopped by",
      reading.endedBy === "seafloor"
        ? `the seafloor (truly ${seafloor.toFixed(0)} m)`
        : `the end of its wire (${PROBES.maxDepthMetres[reading.kind]} m)`,
    ],
  ];
  byId("numbers").innerHTML = rows.map(([a, b]) => `<tr><th>${a}</th><td>${b}</td></tr>`).join("");
}

/** Start each map at the player's own starting place. */
function startOfMap(): void {
  const own = MISSIONS[mapSelect.value as MissionId].scenario.vessels.find((v) => v.id === "player")!;
  xInput.value = String(own.x);
  yInput.value = String(own.y);
  depthInput.value = String(own.depth);
  render();
}

mapSelect.addEventListener("change", startOfMap);
for (const input of [kindSelect, showSelect, xInput, yInput, minutesInput, depthInput])
  input.addEventListener("change", render);
byId("another").addEventListener("click", () => {
  probeNumber++;
  render();
});
startOfMap();
