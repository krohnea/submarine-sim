/**
 * main.ts — the "Sound paths" tool of the Proofing and testing suite.
 *
 * Plain-language summary:
 *   Shows, from the side, how sound from one source spreads through the
 *   hidden ocean, using exactly the same sound tracer the game's sensors use
 *   (src/world/rays.ts and propagation.ts):
 *     - the colour map is how loud the source would be at every range and
 *       depth (transmission loss: bright = little lost, dark = a lot lost)
 *     - the thin lines are the bent sound paths themselves
 *     - the seafloor is coloured by material (mud, sand, rock), because
 *       each one bounces sound differently
 *     - the lime line is the sonic layer depth, the top of the "layer"
 *   Click the picture to put a listener there and read the numbers.
 *
 *   The maps are the real mission maps (the full hidden truth, including
 *   uncharted rocks), plus a deep-ocean test slice that proves the tracer
 *   makes convergence zones (see src/world/deep-ocean.ts). The mission time
 *   slider moves the clock so you can watch the water layers change (the
 *   mixed layer deepening, the afternoon warming).
 */

import {
  CIRCLING_SUB_SCENARIO,
  DEEP_TEST_DEPTH,
  PROPAGATION,
  SeaSurface,
  TREASURE_HUNT_SCENARIO,
  World,
  beamEnergy,
  bearingTo,
  buildSlice,
  classifyPath,
  copyCrossing,
  deepOceanSlice,
  degToRad,
  horizontalDistance,
  traceEnergyGrid,
  traceFan,
  type EnergyGrid,
  type Position,
  type RayCrossing,
  type SliceEnvironment,
} from "../world/index.ts";
import { thorpAbsorptionDbPerKm } from "../sensors/acoustics.ts";
import { trackCanvasSize } from "../ui/canvas.ts";

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const mapSelect = $<HTMLSelectElement>("map");
const lineSelect = $<HTMLSelectElement>("line");
const bearingInput = $<HTMLInputElement>("bearing");
const lengthInput = $<HTMLInputElement>("length");
const depthInput = $<HTMLInputElement>("depth");
const pitchSelect = $<HTMLSelectElement>("pitch");
const timeInput = $<HTMLInputElement>("time");
const seaInput = $<HTMLInputElement>("sea");
const showRays = $<HTMLInputElement>("show-rays");

/** Seafloor colours by material id (mud, sand, rock), matching the legend. */
const MATERIAL_COLORS = ["#6b5a3c", "#c9a85c", "#8a8f96"];

/** The loudness colour ramp: index 0 = loud (bright), 1 = quiet (dark). */
const RAMP: [number, number, number][] = [
  [255, 244, 170],
  [250, 176, 72],
  [214, 92, 88],
  [120, 60, 130],
  [40, 52, 120],
  [10, 22, 40],
];
function rampColor(t: number): [number, number, number] {
  const x = Math.min(1, Math.max(0, t)) * (RAMP.length - 1);
  const i = Math.min(RAMP.length - 2, Math.floor(x));
  const f = x - i;
  return [0, 1, 2].map((k) => RAMP[i][k] + (RAMP[i + 1][k] - RAMP[i][k]) * f) as [number, number, number];
}

const worlds = new Map<string, World>();
function worldFor(map: string): World {
  let w = worlds.get(map);
  if (!w) {
    w = new World(map === "treasure" ? TREASURE_HUNT_SCENARIO : CIRCLING_SUB_SCENARIO);
    worlds.set(map, w);
  }
  return w;
}

/** Everything needed to draw one picture. */
interface Scene {
  env: SliceEnvironment;
  sourceDepth: number;
  length: number;
  maxDepth: number;
  frequency: number;
  grid: EnergyGrid;
  paths: { r: number; z: number }[][];
  /** Sonic layer depth along the slice: [range, depth] pairs (empty for the deep test). */
  layer: [number, number][];
  /** The listener marked on the map's line (Mission 2: your sub's start), if any. */
  marker: { range: number; depth: number } | null;
  fan: { rayCount: number; maxAngleDeg: number; stepMetres: number };
  waterInfo: { mixed: string; sld: string; warm: string; hour: string };
  lossRange: [number, number];
}

let scene: Scene | null = null;
let listener: { range: number; depth: number } | null = null;

/** Build the slice and trace it, from the current control settings. */
function buildScene(): Scene {
  const map = mapSelect.value;
  const frequency = Number(pitchSelect.value);
  const timeSeconds = Number(timeInput.value) * 3600;
  const wave = new SeaSurface(Number(seaInput.value)).waveHeightM;
  const sourceDepthWanted = Number(depthInput.value);

  if (map === "deep") {
    const length = 100_000;
    const env = deepOceanSlice(length, wave);
    const fan = { rayCount: 241, maxAngleDeg: 30, stepMetres: 50 };
    const paths: { r: number; z: number }[][] = [];
    const grid = traceEnergyGrid(
      env,
      sourceDepthWanted,
      frequency,
      { rangeStep: length / 320, depthStep: DEEP_TEST_DEPTH / 160, maxRange: length, maxDepth: DEEP_TEST_DEPTH },
      fan,
      paths,
    );
    return {
      env,
      sourceDepth: sourceDepthWanted,
      length,
      maxDepth: DEEP_TEST_DEPTH,
      frequency,
      grid,
      paths,
      layer: [],
      marker: null,
      fan,
      waterInfo: { mixed: "none (Munk profile)", sld: "sound channel axis 1,300 m", warm: "–", hour: "–" },
      lossRange: [60, 125],
    };
  }

  const world = worldFor(map);
  const player = world.getVessel("player");
  let source: Position;
  let far: Position;
  let marker: Scene["marker"] = null;
  const useEnemy = lineSelect.value === "enemy" && map === "circling";
  if (useEnemy) {
    const enemy = world.getVessel("enemy");
    source = { x: enemy.x, y: enemy.y, depth: sourceDepthWanted };
    const toPlayer = horizontalDistance(source, player);
    const b = degToRad(bearingTo(source, player));
    const length = Math.min(world.terrain.sizeMetres * 1.4, toPlayer + 2_000);
    far = { x: source.x + Math.sin(b) * length, y: source.y + Math.cos(b) * length, depth: 0 };
    marker = { range: toPlayer, depth: player.depth };
  } else {
    source = { x: player.x, y: player.y, depth: sourceDepthWanted };
    const b = degToRad(Number(bearingInput.value));
    const length = Number(lengthInput.value) * 1000;
    far = { x: source.x + Math.sin(b) * length, y: source.y + Math.cos(b) * length, depth: 0 };
  }
  const length = horizontalDistance(source, far);
  const env = buildSlice(world.terrain, world.waterField, wave, timeSeconds, source, far);
  let maxDepth = 0;
  for (const d of env.bottomDepths) maxDepth = Math.max(maxDepth, d);
  maxDepth *= 1.06;
  const sourceDepth = Math.min(sourceDepthWanted, env.bottomDepths[0] - 2);
  const fan = {
    rayCount: PROPAGATION.rayCount,
    maxAngleDeg: PROPAGATION.maxAngleDeg,
    stepMetres: PROPAGATION.stepMetres,
  };
  const paths: { r: number; z: number }[][] = [];
  const grid = traceEnergyGrid(
    env,
    sourceDepth,
    frequency,
    { rangeStep: length / 320, depthStep: maxDepth / 160, maxRange: length, maxDepth },
    fan,
    paths,
  );
  const layer: [number, number][] = [];
  for (let i = 0; i <= 24; i++) {
    const r = (length * i) / 24;
    const x = source.x + ((far.x - source.x) * r) / length;
    const y = source.y + ((far.y - source.y) * r) / length;
    layer.push([r, world.waterField.columnAt(x, y, timeSeconds).sonicLayerDepth]);
  }
  const column = world.waterField.columnAt(source.x, source.y, timeSeconds);
  const hour = world.waterField.hourOfDay(timeSeconds);
  return {
    env,
    sourceDepth,
    length,
    maxDepth,
    frequency,
    grid,
    paths,
    layer,
    marker,
    fan,
    waterInfo: {
      mixed: `${column.spec.mixedLayerDepth.toFixed(0)} m`,
      sld: `${column.sonicLayerDepth.toFixed(0)} m`,
      warm: column.warming.celsius > 0 ? `+${column.warming.celsius.toFixed(1)} °C at the surface` : "none",
      hour: `${String(Math.floor(hour)).padStart(2, "0")}:${String(Math.round((hour % 1) * 60)).padStart(2, "0")}`,
    },
    lossRange: [45, 110],
  };
}

/** Trace to one listener point and add up what arrives (same rules as the game). */
function listenAt(s: Scene, range: number, depth: number) {
  const crossings: RayCrossing[] = [];
  traceFan(s.env, s.sourceDepth, {
    ...s.fan,
    recordRanges: [range],
    onCrossing: (_i, c) => crossings.push(copyCrossing(c)),
  });
  const spacing = (2 * s.fan.maxAngleDeg * Math.PI) / 180 / (s.fan.rayCount - 1);
  const c0 = s.env.profiles[0].speeds[Math.round(s.sourceDepth)];
  const absorption = thorpAbsorptionDbPerKm(s.frequency / 1000);
  let total = 0;
  let best: RayCrossing | null = null;
  let bestEnergy = 0;
  for (const c of crossings) {
    const e = beamEnergy(c, depth, range, spacing, c0, s.frequency, absorption);
    total += e;
    if (e > bestEnergy) {
      bestEnergy = e;
      best = c;
    }
  }
  const layerAtSource = s.layer.length ? s.layer[0][1] : 0;
  return {
    lossDb: total > 0 ? -10 * Math.log10(total) : Infinity,
    path: best ? classifyPath(best, range, layerAtSource) : "none (shadow zone)",
    time: best ? best.travelTime : NaN,
  };
}

// ---- drawing ---------------------------------------------------------------------

const field = trackCanvasSize($<HTMLCanvasElement>("field"), () => draw());
const profiles = trackCanvasSize($<HTMLCanvasElement>("profiles"), () => draw());

function drawScale(s: Scene) {
  const c = $<HTMLCanvasElement>("scale");
  const ctx = c.getContext("2d")!;
  for (let x = 0; x < c.width; x++) {
    const [r, g, b] = rampColor(x / (c.width - 1));
    ctx.fillStyle = `rgb(${r},${g},${b})`;
    ctx.fillRect(x, 0, 1, c.height);
  }
  $("scale-range").textContent = `${s.lossRange[0]} to ${s.lossRange[1]} dB lost`;
}

function draw() {
  const s = scene;
  if (!s) return;
  drawScale(s);
  const { ctx, width: W, height: H } = field;
  const sx = (r: number) => (r / s.length) * W;
  const sy = (z: number) => (z / s.maxDepth) * H;

  // Loudness map, drawn at grid size and stretched smoothly.
  const g = s.grid;
  const img = new ImageData(g.rangeCells, g.depthCells);
  const [lo, hi] = s.lossRange;
  for (let col = 0; col < g.rangeCells; col++) {
    for (let row = 0; row < g.depthCells; row++) {
      const e = g.energy[col * g.depthCells + row];
      const loss = e > 0 ? -10 * Math.log10(e) : 999;
      const [r, gg, b] = rampColor((loss - lo) / (hi - lo));
      const i = (row * g.rangeCells + col) * 4;
      img.data[i] = r;
      img.data[i + 1] = gg;
      img.data[i + 2] = b;
      img.data[i + 3] = 255;
    }
  }
  const off = document.createElement("canvas");
  off.width = g.rangeCells;
  off.height = g.depthCells;
  off.getContext("2d")!.putImageData(img, 0, 0);
  ctx.clearRect(0, 0, W, H);
  ctx.imageSmoothingEnabled = true;
  ctx.drawImage(off, 0, 0, W, sy(g.depthCells * g.depthStep));

  // Bent paths.
  if (showRays.checked) {
    ctx.strokeStyle = "rgba(255,255,255,0.22)";
    ctx.lineWidth = 0.7;
    // Only the flatter paths (within 15 degrees of level), about 25 of them:
    // steeper ones bounce up and down so often they would hide the picture.
    const n = s.paths.length;
    const every = Math.max(1, Math.round(n / 120));
    s.paths.forEach((p, i) => {
      const launchDeg = -s.fan.maxAngleDeg + (2 * s.fan.maxAngleDeg * i) / Math.max(1, n - 1);
      if (i % every || Math.abs(launchDeg) > 15) return;
      ctx.beginPath();
      p.forEach((pt, k) => (k ? ctx.lineTo(sx(pt.r), sy(pt.z)) : ctx.moveTo(sx(pt.r), sy(pt.z))));
      ctx.stroke();
    });
  }

  // Seafloor, coloured by material.
  const step = s.env.bottomStep;
  for (let i = 0; i < s.env.bottomDepths.length - 1 && i * step <= s.length; i++) {
    ctx.fillStyle = MATERIAL_COLORS[s.env.bottomTypes[i]] ?? "#555";
    ctx.beginPath();
    ctx.moveTo(sx(i * step), sy(s.env.bottomDepths[i]));
    ctx.lineTo(sx((i + 1) * step) + 0.5, sy(s.env.bottomDepths[i + 1]));
    ctx.lineTo(sx((i + 1) * step) + 0.5, H);
    ctx.lineTo(sx(i * step), H);
    ctx.fill();
  }

  // Sonic layer depth.
  if (s.layer.length) {
    ctx.strokeStyle = "#c8e66f";
    ctx.setLineDash([6, 4]);
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    s.layer.forEach(([r, z], k) => (k ? ctx.lineTo(sx(r), sy(z)) : ctx.moveTo(sx(r), sy(z))));
    ctx.stroke();
    ctx.setLineDash([]);
  }

  // Source, map marker and listener.
  const dot = (r: number, z: number, color: string, label: string) => {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(sx(r), sy(z), 5, 0, Math.PI * 2);
    ctx.fill();
    ctx.font = "12px system-ui, sans-serif";
    ctx.fillText(label, Math.min(W - 90, sx(r) + 8), Math.max(12, sy(z) - 8));
  };
  dot(0, s.sourceDepth, "#ff7a59", "source");
  if (s.marker) dot(s.marker.range, s.marker.depth, "#f4f7f2", "your sub (start)");
  const onMarker = listener && s.marker && listener.range === s.marker.range && listener.depth === s.marker.depth;
  if (listener && !onMarker) dot(listener.range, listener.depth, "#9ecbff", "listener");

  // Axes: range ticks along the top, depth ticks down the side.
  ctx.fillStyle = "rgba(230,238,240,0.8)";
  ctx.font = "11px system-ui, sans-serif";
  const kmStep = s.length > 50_000 ? 10 : s.length > 12_000 ? 2 : 1;
  for (let km = kmStep; km * 1000 < s.length; km += kmStep) ctx.fillText(`${km} km`, sx(km * 1000) - 12, 12);
  const zStep = s.maxDepth > 2_000 ? 1_000 : s.maxDepth > 500 ? 100 : 50;
  for (let z = zStep; z < s.maxDepth; z += zStep) ctx.fillText(`${z} m`, 4, sy(z) + 4);

  drawProfiles(s);
}

function drawProfiles(s: Scene) {
  const { ctx, width: W, height: H } = profiles;
  ctx.clearRect(0, 0, W, H);
  const first = s.env.profiles[0].speeds;
  const last = s.env.profiles[s.env.profiles.length - 1].speeds;
  const maxZ = Math.min(first.length - 1, Math.round(s.maxDepth));
  let cMin = Infinity;
  let cMax = -Infinity;
  for (let z = 0; z <= maxZ; z++) {
    cMin = Math.min(cMin, first[z], last[z]);
    cMax = Math.max(cMax, first[z], last[z]);
  }
  const pad = 30;
  const x = (c: number) => pad + ((c - cMin) / Math.max(1, cMax - cMin)) * (W - 2 * pad);
  const y = (z: number) => 14 + (z / maxZ) * (H - 24);
  const line = (t: Float32Array, color: string, dash: number[]) => {
    ctx.strokeStyle = color;
    ctx.setLineDash(dash);
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    for (let z = 0; z <= maxZ; z += 2) z ? ctx.lineTo(x(t[z]), y(z)) : ctx.moveTo(x(t[z]), y(z));
    ctx.stroke();
    ctx.setLineDash([]);
  };
  line(first, "#f4f7f2", []);
  line(last, "#c8e66f", [5, 4]);
  ctx.fillStyle = "rgba(230,238,240,0.8)";
  ctx.font = "11px system-ui, sans-serif";
  ctx.fillText(
    `Sound speed (m/s) against depth: solid = at the source, dashed = at the far end.  ${cMin.toFixed(1)} … ${cMax.toFixed(1)} m/s. Sound bends toward the slower water.`,
    pad,
    10,
  );
  ctx.fillText(`${maxZ.toFixed(0)} m`, 2, H - 4);
}

// ---- controls ---------------------------------------------------------------------

function showValues() {
  $("bearing-value").textContent = `${bearingInput.value.padStart(3, "0")}°`;
  $("length-value").textContent = `${lengthInput.value} km`;
  $("depth-value").textContent = `${depthInput.value} m`;
  const t = Number(timeInput.value);
  $("time-value").textContent = `+${Math.floor(t)} h ${t % 1 ? "30" : "00"} min`;
  const sea = new SeaSurface(Number(seaInput.value));
  $("sea-value").textContent = `${sea.seaState} (${sea.description}, waves ${sea.waveHeightM} m)`;
  const deep = mapSelect.value === "deep";
  const custom = lineSelect.value === "custom" || mapSelect.value !== "circling";
  lineSelect.disabled = deep;
  bearingInput.disabled = deep || !custom;
  lengthInput.disabled = deep || !custom;
}

function updateReadout() {
  const s = scene;
  if (!s || !listener) {
    for (const id of ["r-loss", "r-straight", "r-path", "r-time"]) $(id).textContent = "–";
    $("r-where").textContent = "click the picture";
    return;
  }
  const heard = listenAt(s, listener.range, listener.depth);
  const slant = Math.hypot(listener.range, listener.depth - s.sourceDepth);
  $("r-where").textContent = `${(listener.range / 1000).toFixed(2)} km, ${listener.depth.toFixed(0)} m`;
  $("r-loss").textContent = Number.isFinite(heard.lossDb) ? `${heard.lossDb.toFixed(1)} dB` : "no sound arrives";
  $("r-straight").textContent = `${(20 * Math.log10(Math.max(1, slant))).toFixed(1)} dB (20 log r)`;
  $("r-path").textContent = heard.path;
  $("r-time").textContent = Number.isFinite(heard.time) ? `${heard.time.toFixed(2)} s` : "–";
}

let pending = 0;
function recompute() {
  showValues();
  $("status").textContent = "Tracing…";
  $("status").className = "busy";
  cancelAnimationFrame(pending);
  // Let the "Tracing…" text show before the work starts.
  pending = requestAnimationFrame(() =>
    setTimeout(() => {
      const t0 = performance.now();
      scene = buildScene();
      if (!listener && scene.marker) listener = { ...scene.marker };
      // Deep test: start the listener in the first convergence zone, near the surface.
      if (!listener && mapSelect.value === "deep") listener = { range: 60_000, depth: 100 };
      if (listener) listener.range = Math.min(listener.range, scene.length - 1);
      const w = scene.waterInfo;
      $("w-mixed").textContent = w.mixed;
      $("w-sld").textContent = w.sld;
      $("w-warm").textContent = w.warm;
      $("w-hour").textContent = w.hour;
      draw();
      updateReadout();
      $("status").className = "";
      $("status").textContent = `Traced ${scene.paths.length} paths in ${(performance.now() - t0).toFixed(0)} ms.`;
    }, 0),
  );
}

for (const el of [mapSelect, lineSelect, pitchSelect, showRays])
  el.addEventListener("change", () => {
    if (el === mapSelect) listener = null;
    if (el === showRays) draw();
    else recompute();
  });
for (const el of [bearingInput, lengthInput, depthInput, timeInput, seaInput]) {
  el.addEventListener("input", showValues);
  el.addEventListener("change", recompute);
}

field.canvas.addEventListener("click", (e) => {
  if (!scene) return;
  const rect = field.canvas.getBoundingClientRect();
  const range = ((e.clientX - rect.left) / rect.width) * scene.length;
  const depth = ((e.clientY - rect.top) / rect.height) * scene.maxDepth;
  listener = { range: Math.max(10, range), depth: Math.max(0, depth) };
  draw();
  updateReadout();
});

recompute();
