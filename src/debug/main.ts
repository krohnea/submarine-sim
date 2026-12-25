/**
 * main.ts — starts the developer debug page and runs its loop.
 *
 * Plain-language summary:
 *   1. Builds the hidden world of the chosen mission's map (Mission 2, the
 *      circling sub, unless you pick another in the Map menu). "Random map"
 *      shows a code box: type a code from the game to see that map's truth.
 *   2. Connects the views (map, cross-section, water charts, readouts).
 *   3. Connects the developer controls: map choice, time speed, restart, and a simple
 *      helm for your sub (heading, speed, depth sliders, or click the map).
 *   4. Every screen refresh (about 60 times a second): moves the world
 *      forward by the real time that passed multiplied by the time speed,
 *      then redraws. It measures how long each part takes, so we can see
 *      the simulation's true cost on this computer.
 *
 *   This page is a developer tool: the World map tab of the Proofing and
 *   testing suite (dist/proof-suite.html#world-map). In the real game the
 *   player never sees it; they only get instruments (src/game).
 */

import {
  CIRCLING_SUB_SCENARIO,
  LAYER_TRAINING_SCENARIO,
  TREASURE_HUNT_SCENARIO,
  World,
  bearingTo,
  clamp,
  type Scenario,
} from "../world/index.ts";
import { formatCode, generateMap, parseCode } from "../generator/index.ts";
import { MapView } from "./map-view.ts";
import { formatClock, updateReadouts, type PerformanceStats } from "./readouts.ts";
import { SectionView } from "./section-view.ts";
import { WaterView } from "./water-view.ts";

const byId = <T extends HTMLElement>(id: string) => {
  const el = document.getElementById(id);
  if (!el) throw new Error(`Page is missing element #${id}`);
  return el as T;
};

/** The maps the Map menu can show, by its option values. */
const MAPS: Record<string, Scenario> = {
  treasure: TREASURE_HUNT_SCENARIO,
  circling: CIRCLING_SUB_SCENARIO,
  layer: LAYER_TRAINING_SCENARIO,
};
const mapPicker = byId<HTMLSelectElement>("scenario");
/** Where a random map's code is typed; only shown while "Random map" is chosen. */
const codeInput = byId<HTMLInputElement>("map-code");

/**
 * The map to show. For a random map the code is turned into its map by the
 * game's own generator. A code that makes no sense shows SUB-1 instead, and
 * the box is rewritten so it always names the map on the screen.
 */
function chosenMap(): Scenario {
  const random = mapPicker.value === "random";
  byId("code-box").hidden = !random;
  if (!random) return MAPS[mapPicker.value] ?? CIRCLING_SUB_SCENARIO;
  const code = parseCode(codeInput.value, "sub") ?? { goal: "sub", seed: 1 };
  codeInput.value = formatCode(code);
  return generateMap(code).scenario;
}

const buildStart = performance.now();
let world = new World(chosenMap());
const stats: PerformanceStats = {
  simulationMsPerFrame: 0,
  drawingMsPerFrame: 0,
  ticksPerSecond: 0,
  framesPerSecond: 0,
  worldBuildMs: performance.now() - buildStart,
};

const mapView = new MapView(byId<HTMLCanvasElement>("map"), world);
const sectionView = new SectionView(byId<HTMLCanvasElement>("section"), world);
const waterView = new WaterView(byId<HTMLCanvasElement>("water"), world);

// ---- time controls -----------------------------------------------------------

let timeScale = 10;
let paused = false;
const speedButtons = Array.from(document.querySelectorAll<HTMLButtonElement>("[data-speed]"));
const pauseButton = byId<HTMLButtonElement>("pause");

function refreshTimeButtons(): void {
  for (const b of speedButtons)
    b.setAttribute("aria-pressed", String(!paused && Number(b.dataset.speed) === timeScale));
  pauseButton.textContent = paused ? "Resume" : "Pause";
  pauseButton.setAttribute("aria-pressed", String(paused));
}
for (const b of speedButtons) {
  b.addEventListener("click", () => {
    timeScale = Number(b.dataset.speed);
    paused = false;
    refreshTimeButtons();
  });
}
pauseButton.addEventListener("click", () => {
  paused = !paused;
  refreshTimeButtons();
});
/** Start the chosen map afresh (Restart button, or picking another map). */
function restart(): void {
  const start = performance.now();
  world = new World(chosenMap());
  stats.worldBuildMs = performance.now() - start;
  mapView.setWorld(world);
  sectionView.world = world;
  waterView.world = world;
  syncHelmFromOrders();
}
byId("restart").addEventListener("click", restart);
mapPicker.addEventListener("change", restart);
codeInput.addEventListener("change", restart);
refreshTimeButtons();

// ---- developer helm for the player's sub -------------------------------------

const helm = {
  heading: byId<HTMLInputElement>("helm-heading"),
  speed: byId<HTMLInputElement>("helm-speed"),
  depth: byId<HTMLInputElement>("helm-depth"),
};
const player = () => world.getVessel("player");

function syncHelmFromOrders(): void {
  const o = player().orders;
  helm.heading.value = String(Math.round(o.headingDeg) % 360);
  helm.speed.value = String(o.speedKnots);
  helm.depth.value = String(o.depth);
  showHelmValues();
}
function showHelmValues(): void {
  byId("helm-heading-value").textContent = `${helm.heading.value.padStart(3, "0")}°`;
  byId("helm-speed-value").textContent = `${helm.speed.value} kn`;
  byId("helm-depth-value").textContent = `${helm.depth.value} m`;
}
function applyHelm(): void {
  const o = player().orders;
  o.headingDeg = Number(helm.heading.value);
  o.speedKnots = Number(helm.speed.value);
  o.depth = Number(helm.depth.value);
  showHelmValues();
}
for (const input of Object.values(helm)) input.addEventListener("input", applyHelm);
syncHelmFromOrders();

mapView.onPick = (point) => {
  const p = player();
  const bearing = bearingTo(p, { ...point, depth: p.depth });
  helm.heading.value = String(Math.round(bearing) % 360);
  applyHelm();
};
mapView.onHover = (text) => {
  byId("hover").textContent = text || "Hover over the map for depth and bottom type. Click to steer your sub there.";
};

const bottomToggle = byId<HTMLInputElement>("show-bottom");
bottomToggle.addEventListener("change", () => {
  mapView.showBottomType = bottomToggle.checked;
  mapView.renderChart();
});

// ---- main loop ------------------------------------------------------------------

let lastFrame = performance.now();
let lastReadout = 0;
let tickCount = 0;
let frameCount = 0;
let lastStatsReset = performance.now();
const smooth = (old: number, sample: number) => old * 0.9 + sample * 0.1;

function frame(now: number): void {
  // Cap the step so returning to a background tab doesn't jump hours ahead.
  const realDt = clamp((now - lastFrame) / 1000, 0, 0.25);
  lastFrame = now;

  const simStart = performance.now();
  if (!paused) tickCount += world.advance(realDt * timeScale);
  const drawStart = performance.now();
  stats.simulationMsPerFrame = smooth(stats.simulationMsPerFrame, drawStart - simStart);

  mapView.draw();
  sectionView.draw();
  stats.drawingMsPerFrame = smooth(stats.drawingMsPerFrame, performance.now() - drawStart);
  frameCount++;

  if (now - lastReadout > 250) {
    lastReadout = now;
    waterView.draw();
    updateReadouts(world, stats);
    byId("clock").textContent = formatClock(world.timeSeconds);
  }
  if (now - lastStatsReset > 1000) {
    const seconds = (now - lastStatsReset) / 1000;
    stats.ticksPerSecond = tickCount / seconds;
    stats.framesPerSecond = frameCount / seconds;
    tickCount = 0;
    frameCount = 0;
    lastStatsReset = now;
  }
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
