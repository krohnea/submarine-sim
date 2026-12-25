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

/** Find a part of the page by its id, and stop with a clear message if it isn't there. */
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
/** The Map menu. */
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
  const code = parseCode(codeInput.value, "sub") ?? { goal: "sub" as const, size: "standard" as const, seed: 1 };
  codeInput.value = formatCode(code);
  return generateMap(code).scenario;
}

/** When building the world began, so that the time it takes can be shown. */
const buildStart = performance.now();
/** The hidden world on show. Restarting or picking a map replaces it. */
let world = new World(chosenMap());
/** How hard the computer is working (shown in the performance panel). */
const stats: PerformanceStats = {
  simulationMsPerFrame: 0,
  drawingMsPerFrame: 0,
  ticksPerSecond: 0,
  framesPerSecond: 0,
  worldBuildMs: performance.now() - buildStart,
};

/** The map from above. */
const mapView = new MapView(byId<HTMLCanvasElement>("map"), world);
/** The slice through the sea between the two subs. */
const sectionView = new SectionView(byId<HTMLCanvasElement>("section"), world);
/** The charts of temperature, salt and sound speed against depth. */
const waterView = new WaterView(byId<HTMLCanvasElement>("water"), world);

// ---- time controls -----------------------------------------------------------

/** How many seconds of simulated time pass in each real second. */
let timeScale = 10;
/** Is time stopped? */
let paused = false;
/** The time-speed buttons. */
const speedButtons = Array.from(document.querySelectorAll<HTMLButtonElement>("[data-speed]"));
/** The Pause button. */
const pauseButton = byId<HTMLButtonElement>("pause");

/** Light up the button that matches the present time speed. */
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

/** The three sliders that steer your sub. */
const helm = {
  heading: byId<HTMLInputElement>("helm-heading"),
  speed: byId<HTMLInputElement>("helm-speed"),
  depth: byId<HTMLInputElement>("helm-depth"),
};
/** Your own sub. Looked up each time, because a restart makes a new one. */
const player = () => world.getVessel("player");

/** Move the sliders to match the sub's present orders. */
function syncHelmFromOrders(): void {
  const o = player().orders;
  helm.heading.value = String(Math.round(o.headingDeg) % 360);
  helm.speed.value = String(o.speedKnots);
  helm.depth.value = String(o.depth);
  showHelmValues();
}
/** Write each slider's value beside it. */
function showHelmValues(): void {
  byId("helm-heading-value").textContent = `${helm.heading.value.padStart(3, "0")}°`;
  byId("helm-speed-value").textContent = `${helm.speed.value} kn`;
  byId("helm-depth-value").textContent = `${helm.depth.value} m`;
}
/** Send the sliders' values to the sub as orders. */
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

/** The box that switches the map's colours from depth to bottom material. */
const bottomToggle = byId<HTMLInputElement>("show-bottom");
bottomToggle.addEventListener("change", () => {
  mapView.showBottomType = bottomToggle.checked;
  mapView.renderChart();
});

// ---- main loop ------------------------------------------------------------------

/** When the last screen refresh happened, in milliseconds. */
let lastFrame = performance.now();
/** When the text panels were last updated. They change 4 times a second, slow enough to read. */
let lastReadout = 0;
/** Simulation steps and screen refreshes since the figures below were last worked out. */
let tickCount = 0;
let frameCount = 0;
/** When the "per second" figures were last worked out. */
let lastStatsReset = performance.now();
/** Blend a new measurement into the running average (90% old, 10% new), so the numbers don't jump about. */
const smooth = (old: number, sample: number) => old * 0.9 + sample * 0.1;

/** One screen refresh: move the world on, draw it, and ask the browser to call this again next time. */
function frame(now: number): void {
  // Cap the step so returning to a background tab doesn't jump hours ahead.
  const realDt = clamp((now - lastFrame) / 1000, 0, 0.25);
  lastFrame = now;

  // Move the world on, and time how long that takes.
  const simStart = performance.now();
  if (!paused) tickCount += world.advance(realDt * timeScale);
  const drawStart = performance.now();
  stats.simulationMsPerFrame = smooth(stats.simulationMsPerFrame, drawStart - simStart);

  // Draw it, and time that too.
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
