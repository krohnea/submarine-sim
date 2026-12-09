/**
 * main.ts — starts the playable prototype and runs its loop.
 *
 * Plain-language summary:
 *   1. Builds a Game (hidden world + your sensors + the mission).
 *   2. Connects the displays: sonar waterfall, chart, compass, gauges.
 *   3. Connects the controls: engine telegraph (speed), depth orders or
 *      manual diving planes, course orders or manual rudder, time
 *      compression, bearing marks and reports.
 *   4. Every screen refresh: moves the world forward by the real time that
 *      passed times the time compression, then redraws.
 *   5. Shows the briefing at the start and the debrief (with the hidden
 *      truth revealed) when the enemy is found.
 *
 *   Keyboard: ← → change course 5°, ↑ ↓ change speed, A D rudder 5° left or
 *   right, M marks the cursor bearing, Space pauses.
 */

import { MapView } from "../debug/map-view.ts";
import { paintCentredSlider, setCentredSlider } from "../ui/centred-slider.ts";
import { FULL_PLANES_DEG, FULL_RUDDER_DEG, clamp, normalizeHeading, type World } from "../world/index.ts";
import { ChartView } from "./chart-view.ts";
import { CompassView } from "./compass-view.ts";
import { RudderView } from "./rudder-view.ts";
import { Game } from "./game.ts";
import { SUCCESS_RADIUS_METRES } from "./mission.ts";
import { WaterfallView } from "./waterfall-view.ts";

const byId = <T extends HTMLElement = HTMLElement>(id: string) => {
  const el = document.getElementById(id);
  if (!el) throw new Error(`Page is missing element #${id}`);
  return el as T;
};
const setText = (id: string, text: string) => {
  const el = byId(id);
  if (el.textContent !== text) el.textContent = text;
};
const pad3 = (deg: number) => `${String(Math.round(normalizeHeading(deg)) % 360).padStart(3, "0")}°`;
const clock = (seconds: number) => {
  const s = Math.floor(seconds);
  return `${Math.floor(s / 3600)}:${String(Math.floor((s % 3600) / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;
};

/** Engine telegraph steps (knots). The labels are the traditional orders. */
const TELEGRAPH = [0, 4, 8, 12, 18, 25];

let game = new Game();
const waterfall = new WaterfallView(byId<HTMLCanvasElement>("waterfall"), game);
const chart = new ChartView(byId<HTMLCanvasElement>("chart"), game);
const compass = new CompassView(byId<HTMLCanvasElement>("compass"), game);
const rudderDial = new RudderView(byId<HTMLCanvasElement>("rudder-dial"), game);
let debriefMap: MapView | null = null;

function attachGame(g: Game): void {
  g.onSweep = (sweep) => waterfall.addSweep(sweep);
}
attachGame(game);

// ---- overlays: briefing, help and debrief -----------------------------------

let overlayOpen = true;
function showOverlay(id: "briefing" | "debrief" | null): void {
  for (const name of ["briefing", "debrief"]) byId(name).hidden = name !== id;
  overlayOpen = id !== null;
  if (id) byId(id).querySelector<HTMLButtonElement>("button")?.focus();
}
byId("start").addEventListener("click", () => {
  if (game.mission.state === "briefing") game.mission.state = "running";
  showOverlay(null);
});
byId("help").addEventListener("click", () => showOverlay("briefing"));
byId("again").addEventListener("click", () => {
  game = new Game();
  attachGame(game);
  waterfall.game = game;
  chart.game = game;
  compass.game = game;
  rudderDial.game = game;
  waterfall.clear();
  waterfall.cursorBearing = null;
  chart.cursorBearing = null;
  clearPin();
  setText("cursor-bearing", "click the waterfall");
  setText("report-result", "");
  game.mission.state = "running";
  showOverlay(null);
});

function showDebrief(world: World): void {
  const m = game.mission;
  const found = m.reports.at(-1)!;
  const navError = Math.hypot(game.own.x - game.navigation.x, game.own.y - game.navigation.y);
  setText(
    "debrief-text",
    `Found in ${clock(found.timeSeconds)} of mission time, on report ${m.reports.length}, ` +
      `using ${m.marks.length} bearing marks. Your report was ${(found.errorMetres / 1000).toFixed(2)} km ` +
      `from the enemy (within ${SUCCESS_RADIUS_METRES / 1000} km counts). Your navigation estimate had drifted ` +
      `${navError.toFixed(0)} m from your true position, because of the current.`,
  );
  showOverlay("debrief");
  // The after-action map: the same truth view as the developer debug map.
  if (!debriefMap) debriefMap = new MapView(byId<HTMLCanvasElement>("debrief-map"), world);
  else debriefMap.world = world;
  debriefMap.draw();
}

// ---- time compression ---------------------------------------------------------

let timeScale = 4;
let paused = false;
const timeButtons = Array.from(document.querySelectorAll<HTMLButtonElement>("[data-time]"));
function refreshTime(): void {
  for (const b of timeButtons) b.setAttribute("aria-pressed", String(!paused && Number(b.dataset.time) === timeScale));
  byId("pause").setAttribute("aria-pressed", String(paused));
  byId("pause").textContent = paused ? "Resume" : "Pause";
}
for (const b of timeButtons) {
  b.addEventListener("click", () => {
    timeScale = Number(b.dataset.time);
    paused = false;
    refreshTime();
  });
}
byId("pause").addEventListener("click", () => {
  paused = !paused;
  refreshTime();
});
refreshTime();

// ---- helm: speed, depth, steering ---------------------------------------------------

const telegraphButtons = Array.from(document.querySelectorAll<HTMLButtonElement>("[data-knots]"));
function orderSpeed(knots: number): void {
  game.own.orders.speedKnots = knots;
}
for (const b of telegraphButtons) b.addEventListener("click", () => orderSpeed(Number(b.dataset.knots)));

/** Order a depth for the autopilot to reach and hold (takes the planes off manual). */
function orderDepth(depth: number): void {
  game.own.orders.depth = clamp(Math.round(depth), 20, 400);
  game.own.orders.planesDeg = null;
  setCentredSlider(planesSlider, 0);
}
for (const b of document.querySelectorAll<HTMLButtonElement>("[data-depth]")) {
  b.addEventListener("click", () => orderDepth(Number(b.dataset.depth)));
}
for (const b of document.querySelectorAll<HTMLButtonElement>("[data-depth-step]")) {
  b.addEventListener("click", () => {
    // From manual planes, step from the current depth rather than an old order.
    const base = game.own.orders.planesDeg === null ? game.own.orders.depth : game.own.depth;
    orderDepth(base + Number(b.dataset.depthStep));
  });
}
byId("hold-depth").addEventListener("click", () => orderDepth(game.own.depth));

// Diving planes (the sub's "elevator"): manual control of how fast it dives or rises.
const planesSlider = byId<HTMLInputElement>("planes");
planesSlider.max = String(FULL_PLANES_DEG);
planesSlider.min = String(-FULL_PLANES_DEG);
planesSlider.addEventListener("input", () => {
  game.own.orders.planesDeg = Number(planesSlider.value);
  paintCentredSlider(planesSlider);
});
paintCentredSlider(planesSlider);

/** Take the helm by hand: order a fixed rudder angle (the autopilot lets go). */
function orderRudder(rudderDeg: number): void {
  game.own.orders.rudderDeg = clamp(rudderDeg, -FULL_RUDDER_DEG, FULL_RUDDER_DEG);
}
rudderDial.onOrder = orderRudder;
for (const b of document.querySelectorAll<HTMLButtonElement>("[data-rudder]")) {
  b.addEventListener("click", () => orderRudder(Number(b.dataset.rudder)));
}
/** Step the rudder 5° from where it is now (from the autopilot's angle if it was steering). */
const stepRudder = (step: number) => orderRudder(Math.round((game.own.rudderAngleDeg + step) / 5) * 5);
function steerCourse(course: number): void {
  const o = game.own.orders;
  o.headingDeg = normalizeHeading(Math.round(course));
  o.rudderDeg = null;
}
byId("hold-course").addEventListener("click", () => steerCourse(game.own.headingDeg));
for (const b of document.querySelectorAll<HTMLButtonElement>("[data-course-step]")) {
  b.addEventListener("click", () => {
    const o = game.own.orders;
    const base = o.rudderDeg === null ? o.headingDeg : game.own.headingDeg;
    steerCourse(base + Number(b.dataset.courseStep));
  });
}

// ---- sonar cursor, bearing marks and reports ---------------------------------------

waterfall.onCursor = (bearing) => {
  chart.cursorBearing = bearing;
  setText("cursor-bearing", pad3(bearing + 0.5));
};
function markBearing(): void {
  if (waterfall.cursorBearing === null) {
    setText("cursor-bearing", "click the waterfall first");
    return;
  }
  game.mission.addMark({
    timeSeconds: game.world.timeSeconds,
    fromX: game.navigation.x,
    fromY: game.navigation.y,
    bearingDeg: waterfall.cursorBearing + 0.5,
  });
}
byId("mark").addEventListener("click", markBearing);
byId("undo-mark").addEventListener("click", () => game.mission.undoMark());

chart.onPin = () => {
  byId<HTMLButtonElement>("report").disabled = false;
  byId<HTMLButtonElement>("clear-pin").disabled = false;
  const pin = chart.pin!;
  setText("pin-position", `${(pin.x / 1000).toFixed(1)} km E, ${(pin.y / 1000).toFixed(1)} km N`);
};
function clearPin(): void {
  chart.pin = null;
  setText("pin-position", "none");
  byId<HTMLButtonElement>("report").disabled = true;
  byId<HTMLButtonElement>("clear-pin").disabled = true;
}
byId("clear-pin").addEventListener("click", clearPin);
byId("report").addEventListener("click", () => {
  if (!chart.pin || game.mission.state !== "running") return;
  const result = game.mission.report(chart.pin.x, chart.pin.y);
  if (result.found) {
    setText("report-result", "Contact confirmed!");
    showDebrief(game.world);
  } else {
    setText("report-result", `Report ${game.mission.reports.length}: no contact confirmed there. Keep listening.`);
  }
});

// ---- keyboard shortcuts ---------------------------------------------------------------

document.addEventListener("keydown", (e) => {
  if (overlayOpen || e.target instanceof HTMLInputElement) return;
  const o = game.own.orders;
  const step = TELEGRAPH.indexOf(o.speedKnots);
  const handled = new Map<string, () => void>([
    ["ArrowLeft", () => steerCourse((o.rudderDeg === null ? o.headingDeg : game.own.headingDeg) - 5)],
    ["ArrowRight", () => steerCourse((o.rudderDeg === null ? o.headingDeg : game.own.headingDeg) + 5)],
    ["ArrowUp", () => orderSpeed(TELEGRAPH[Math.min(TELEGRAPH.length - 1, step + 1)])],
    ["ArrowDown", () => orderSpeed(TELEGRAPH[Math.max(0, step - 1)])],
    ["a", () => stepRudder(-5)],
    ["A", () => stepRudder(-5)],
    ["d", () => stepRudder(5)],
    ["D", () => stepRudder(5)],
    ["m", markBearing],
    ["M", markBearing],
    [" ", () => byId("pause").click()],
  ]).get(e.key);
  if (handled) {
    e.preventDefault();
    handled();
  }
});

// ---- instruments ----------------------------------------------------------------------

function updateInstruments(): void {
  const { own, world, sonar, navigation } = game;
  const o = own.orders;
  const noise = own.noiseSignature(world.water);
  const budget = sonar.noiseBudget();
  setText("clock", clock(world.timeSeconds));
  setText("depth", `${own.depth.toFixed(0)} m`);
  const rate = own.verticalSpeedMps;
  setText(
    "depth-order",
    Math.abs(rate) < 0.05 ? "steady" : `${rate > 0 ? "diving" : "rising"} ${Math.abs(rate * 60).toFixed(0)} m/min`,
  );
  setText(
    "depth-mode",
    o.planesDeg === null
      ? `Autopilot holding ${o.depth} m`
      : `Manual planes: ${o.planesDeg === 0 ? "level" : `${Math.abs(o.planesDeg)}° ${o.planesDeg > 0 ? "dive" : "rise"}`}${own.speedKnots < 1 ? " (no effect when stopped)" : ""}`,
  );
  setText("speed", `${own.speedKnots.toFixed(1)} kn`);
  setText("speed-order", `ordered ${o.speedKnots} kn`);
  setText(
    "steer-mode",
    o.rudderDeg === null
      ? `steering course ${pad3(o.headingDeg)}`
      : `rudder ${Math.abs(o.rudderDeg)}° ${o.rudderDeg < 0 ? "left" : o.rudderDeg > 0 ? "right" : "amidships"}`,
  );
  setText("pressure", `${(world.water.pressureAt(own.depth) / 100).toFixed(1)} bar`);
  setText("chart-depth", `${world.terrain.depthAt(navigation.x, navigation.y).toFixed(0)} m`);
  setText("own-noise", `${noise.broadbandDb.toFixed(0)} dB`);
  setText("deafening", budget.selfDeafeningDb < 0.5 ? "none" : `+${budget.selfDeafeningDb.toFixed(0)} dB`);
  setText("position", `${(navigation.x / 1000).toFixed(1)} km E, ${(navigation.y / 1000).toFixed(1)} km N`);
  byId("cav-light").classList.toggle("on", noise.cavitating);
  byId("deaf-meter").style.width = `${clamp(budget.selfDeafeningDb * 4, 0, 100)}%`;
  byId("aground").hidden = !own.grounded;
  for (const b of telegraphButtons) b.setAttribute("aria-pressed", String(Number(b.dataset.knots) === o.speedKnots));
  setCentredSlider(planesSlider, o.planesDeg ?? 0);
}

// ---- main loop -----------------------------------------------------------------------

let lastFrame = performance.now();
let lastInstruments = 0;
function frame(now: number): void {
  const realDt = clamp((now - lastFrame) / 1000, 0, 0.25);
  lastFrame = now;
  if (!paused && !overlayOpen && game.mission.state === "running") game.world.advance(realDt * timeScale);
  waterfall.draw();
  chart.draw();
  compass.draw();
  rudderDial.draw();
  if (now - lastInstruments > 150) {
    lastInstruments = now;
    updateInstruments();
  }
  requestAnimationFrame(frame);
}
showOverlay("briefing");
requestAnimationFrame(frame);
