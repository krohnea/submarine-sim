/**
 * main.ts — starts the game and runs its loop.
 *
 * Plain-language summary:
 *   1. Shows the mission menu. Picking a mission builds a Game (hidden world
 *      + your sensors + the mission score) and shows that mission's briefing.
 *      "Random Map" opens the New Map screen (new-map-view.ts) instead.
 *   2. Connects the displays. Layout: a ship's-condition strip across the
 *      top (heading, rudder, speed, depth with under keel, planes, noise,
 *      position), with small pictures from strip-gauges.ts (phones show
 *      only heading, speed and depth with under keel, as numbers); tabs for passive sonar (waterfall), active sonar (scope),
 *      narrowband (LOFAR and DEMON, trained on the shaded listening sector
 *      or else the waterfall cursor), fathometer (with keel depth, chart
 *      depth and tide), a detailed chart, the helm (compass, rudder
 *      dial, engine, depth and planes) and the water probes; and a small chart always on the
 *      right. Only the open tab's displays are redrawn.
 *   3. Connects the controls: engine telegraph (speed), depth orders or
 *      manual diving planes, course orders or manual rudder, ping settings,
 *      fathometer, time compression, bearing marks, pins and reports.
 *   4. Connects the sound (sonar-audio.ts): what the sonar hears, made live
 *      from the simulation, on the shaded listening sector or else a beam
 *      steered by the waterfall cursor.
 *   Depth: everything shown and ordered as "depth" is the pressure depth
 *   gauge's reading (depth-gauge.ts), at the middle of the hull, as on a
 *   real boat; the autopilot is given the true depth that makes the gauge
 *   read the order.
 *   The towed array (towed-array.ts): Stream/Stow and "Listen With" buttons
 *   under the waterfall. The waterfall, narrowband, sound, marks and new
 *   contacts all follow the array chosen there.
 *   5. Every screen refresh: moves the world forward by the real time that
 *      passed times the time compression, then redraws (sound and gauges
 *      about 7 times a second).
 *   6. Shows the Debrief (debrief-view.ts) when the target is found: your
 *      chart beside the hidden truth, your marks and contacts carried over,
 *      and a timeline replay. Nothing is saved.
 *   7. The Manual (manual-view.ts): opened with the Manual button or from
 *      the Esc menu, at any time; the game pauses while it is open. The
 *      Briefing button shows the current mission's briefing again. The
 *      contact database (contact-database.ts): Database button or the Esc
 *      menu; it pauses the game too.
 *   8. Dark and light mode, and palettes (src/ui/theme.ts): every visit starts dark. The
 *      Briefing has a "Start in Light Mode" box under Take Command (it reads
 *      "Light Mode" once the mission is under way); ticking it switches at
 *      once. Below it, a Palette list (Standard, Grayscale, Cool Blue, High
 *      Contrast; src/ui/palettes.ts) recolours everything, sonar screens
 *      included. Both choices last until the tab is closed and are never saved.
 *   9. Settings (settings-view.ts): the Settings button in the top bar, the
 *      Esc menu or the Briefing opens one window with the display choices
 *      (mode, palette, sonar polarity: Bright or Dark Signals), the keyboard
 *      switches and the sound controls. The game pauses while it is open.
 *      The Briefing's Light Mode box and Palette list follow any change.
 *   Warnings on the panel: running aground, and nearing the edge of the
 *   operating area (see map-edge.ts).
 *
 *   Keyboard: every key is listed once in keymap.ts (left-hand, right-hand
 *   and number-pad sets, all live at once) and handled by keyboard.ts,
 *   which calls runKeyAction below. Esc (or Num −) closes the window on
 *   top or opens the Esc menu (Manual, Database, Briefing, Missions,
 *   Settings, time, side panel, the keyboard pointer, and the Controls
 *   card listing every key). Button hover text lists each button's keys,
 *   built from keymap.ts (HOVER_KEYS below).
 */

import { DebriefView } from "./debrief-view.ts";
import type { PingBand, PingBeam, PingPower } from "../sensors/active-sonar.ts";
import { ACOUSTICS } from "../sensors/acoustics.ts";
import type { ProbeKind } from "../sensors/water-probe.ts";
import { TOWED_ARRAY } from "../sensors/towed-array.ts";
import type { ArrayName } from "../sensors/sonar-array.ts";
import { DEMON_BINS, LOFAR_BINS, NARROWBAND } from "../sensors/narrowband.ts";
import { echoTrace, listenScene } from "../sensors/sonar-audio-model.ts";
import { paintCentredSlider, setCentredSlider } from "../ui/centred-slider.ts";
import {
  FULL_PLANES_DEG,
  FULL_RUDDER_DEG,
  clamp,
  degToRad,
  normalizeHeading,
  tideHeight,
  tideTrend,
} from "../world/index.ts";
import { currentPaletteName, currentTheme, onThemeChange, setLook, setTheme, type PaletteName } from "../ui/theme.ts";
import { ChartView } from "./chart-view.ts";
import { CompassView } from "./compass-view.ts";
import { FathometerView } from "./fathometer-view.ts";
import { Game } from "./game.ts";
import { edgeWarning } from "./map-edge.ts";
import { fillFacts, NewMapView } from "./new-map-view.ts";
import { MISSIONS, type MissionDefinition, type MissionId } from "./missions.ts";
import { buildNarrowbandControls } from "./narrowband-controls.ts";
import { NarrowbandView } from "./narrowband-view.ts";
import { PlanesView } from "./planes-view.ts";
import { RudderView } from "./rudder-view.ts";
import { SonarAudio } from "./sonar-audio.ts";
import {
  drawMiniCompass,
  noiseColour,
  noiseFraction,
  setBar,
  setCentredBar,
  UNDER_KEEL_CAUTION_M,
  underKeelColour,
  setWaterColumnBar,
} from "./strip-gauges.ts";
import { KeyboardControls } from "./keyboard.ts";
import { KEY_ACTIONS, TAB_ORDER, keyName, withKeys, type ActionId } from "./keymap.ts";
import { ManualView } from "./manual-view.ts";
import { SettingsView } from "./settings-view.ts";
import { DatabaseView } from "./contact-database.ts";
import { ContactsView } from "./contacts-view.ts";
import { PlotView } from "./plot-view.ts";
import { WaterView, type WaterQuantity } from "./water-view.ts";
import { finishArea, type ChartTool } from "./plot-marks.ts";
import { ScopeView } from "./scope-view.ts";
import { MAX_SECTOR_DEG, WaterfallView, sectorCentre, type ListeningSector } from "./waterfall-view.ts";

/**
 * Find a part of the page by its id. Stops with a clear message if it isn't there, so a typing mistake in the
 * page
 * layout shows up at once.
 */
const byId = <T extends HTMLElement = HTMLElement>(id: string) => {
  const el = document.getElementById(id);
  if (!el) throw new Error(`Page is missing element #${id}`);
  return el as T;
};
/** Put text in a part of the page. Skipped when nothing changed, which saves the browser work. */
const setText = (id: string, text: string) => {
  const el = byId(id);
  if (el.textContent !== text) el.textContent = text;
};
/** A compass direction the way sailors write it, always three digits: 7 becomes "007°". */
const pad3 = (deg: number) => `${String(Math.round(normalizeHeading(deg)) % 360).padStart(3, "0")}°`;
/** Seconds as h:mm:ss: 3,725 becomes "1:02:05". */
const clock = (seconds: number) => {
  const s = Math.floor(seconds);
  return `${Math.floor(s / 3600)}:${String(Math.floor((s % 3600) / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;
};
/** A map position in words: "12.3 km E, 4.5 km N", measured from the map's south-west corner. */
const position = (p: { x: number; y: number }) => `${(p.x / 1000).toFixed(1)} km E, ${(p.y / 1000).toFixed(1)} km N`;

/** Engine telegraph steps (knots). The labels are the traditional orders. */
const TELEGRAPH = [0, 4, 8, 12, 18, 25];

/**
 * The mission being played. It starts as Mission 1 behind the menu, so that the displays always have
 * something to draw.
 */
let game = new Game(MISSIONS.treasure);
/** Broadband passive sonar: bearing across, time down. */
const waterfall = new WaterfallView(byId<HTMLCanvasElement>("waterfall"), game);
/** Active sonar: the echoes of your pings. */
const scope = new ScopeView(byId<HTMLCanvasElement>("scope"), game);
/** The echo sounder's record of the seafloor under you. */
const fathometerView = new FathometerView(byId<HTMLCanvasElement>("fathometer"), game);
/** The small chart that is always in view. */
const chart = new ChartView(byId<HTMLCanvasElement>("chart"), game);
// The Chart tab's detailed chart shares the pin and cursor line with the small one.
const chartBig = new ChartView(byId<HTMLCanvasElement>("chart-big"), game, { detailed: true, marks: chart.marks });
/** The Helm tab's instruments: compass, rudder dial and diving-plane gauge. */
const compass = new CompassView(byId<HTMLCanvasElement>("compass"), game);
const rudderDial = new RudderView(byId<HTMLCanvasElement>("rudder-dial"), game);
const planesGauge = new PlanesView(byId<HTMLCanvasElement>("planes-gauge"), game);
/** LOFAR: which steady hums make up the sound on one bearing, one line at a time. */
const lofar = new NarrowbandView(byId<HTMLCanvasElement>("lofar"), game, {
  kind: "lofar",
  binHz: NARROWBAND.lofarBinHz,
  bins: LOFAR_BINS,
  tickHz: 25,
});
/** DEMON: how fast the propeller blades beat, on the same bearing. */
const demon = new NarrowbandView(byId<HTMLCanvasElement>("demon"), game, {
  kind: "demon",
  binHz: NARROWBAND.demonBinHz,
  bins: DEMON_BINS,
  tickHz: 5,
});
buildNarrowbandControls(byId("lofar-controls"), lofar, "LOFAR");
buildNarrowbandControls(byId("demon-controls"), demon, "DEMON");
/** The contact log in the side panel. */
const contactsView = new ContactsView(byId("contacts-list"), game);
/** The Plot tab, where a contact's course, speed and distance are worked out. */
const plotView = new PlotView(byId<HTMLCanvasElement>("plot-canvas"), game);
/** The Water tab's graph of what a probe measured. */
const waterView = new WaterView(byId<HTMLCanvasElement>("water-graph"), game);
/** The Debrief (made the first time a mission ends). */
let debrief: DebriefView | null = null;

// ---- missions: menu, starting, briefing and debrief -------------------------------

/**
 * The full-screen windows, of which one at most is open. Both showOverlay and the keyboard (openDialog, below) read
 * this one list, so a window added here can't be left out of either.
 */
const OVERLAYS = ["menu", "new-map", "briefing", "debrief"] as const;
/** The name of one of the full-screen windows. */
type OverlayId = (typeof OVERLAYS)[number];
/** True while one of them covers the game. The mission is paused then. */
let overlayOpen = true;
/** Show one of the full-screen windows and hide the others; null hides them all, so the player is back at the controls. */
function showOverlay(id: OverlayId | null): void {
  for (const name of OVERLAYS) byId(name).hidden = name !== id;
  overlayOpen = id !== null;
  if (id !== "debrief") debrief?.pause();
  if (!id) return;
  // The first button gets the keyboard, so Enter works straight away. But a
  // browser scrolls to whatever gets the keyboard, and in the briefing that
  // button is at the very end, so the player would miss the orders at the top.
  // preventScroll stops that, and the reset undoes scrolling from last time.
  const screen = byId(id);
  screen.querySelector<HTMLButtonElement>("button")?.focus({ preventScroll: true });
  screen.scrollTop = 0;
  const card = screen.querySelector(".card");
  if (card) card.scrollTop = 0;
}

/** Throw away the current game and start a fresh copy of a mission (at the briefing). */
function startMission(definition: MissionDefinition): void {
  game = new Game(definition);
  // Each new line of sonar goes straight to the display that shows it.
  game.onSweep = (sweep) => waterfall.addSweep(sweep);
  game.onNarrowband = (line) => {
    lofar.addLine(line);
    demon.addLine(line);
  };
  // Point every display at the new game, and wipe what the last one left behind.
  lofar.game = game;
  demon.game = game;
  lofar.clear();
  demon.clear();
  setText("nb-bearing", "no bearing yet");
  waterfall.game = game;
  scope.game = game;
  fathometerView.game = game;
  compass.game = game;
  rudderDial.game = game;
  planesGauge.game = game;
  chart.setGame(game);
  chartBig.setGame(game);
  contactsView.game = game;
  plotView.game = game;
  waterView.game = game;
  waterView.shallow = false;
  setText("layer-result", "");
  byId("report-layer").hidden = !definition.layerGoal;
  refreshWater();
  game.contacts.onChange = refreshContacts;
  pickContact(null);
  refreshChartTools();
  // Nothing chosen yet: no cursor, no shaded sector, no pin.
  waterfall.clear();
  waterfall.cursorBearing = null;
  waterfall.sector = null;
  refreshSector();
  refreshArray();
  refreshWaterfallHelp();
  depthOrderOnGauge = null;
  scope.reset();
  clearPin();
  setText("cursor-bearing", "click the waterfall");
  setText("scope-cursor", "click the scope");
  byId<HTMLButtonElement>("pin-echo").disabled = true;
  setText("report-result", "");
  const random = definition.randomMap;
  setText("mission-title", random ? `Random Map ${random.code}` : `Mission ${definition.number}: ${definition.title}`);
  if (random) {
    setText("random-title", `Random Map: ${definition.title}`);
    setText("random-code", random.code);
    setText("random-orders", random.orders);
    fillFacts(byId("random-facts"), random.facts);
    for (const el of document.querySelectorAll<HTMLElement>("#briefing [data-goal]")) {
      el.hidden = el.dataset.goal !== definition.target.kind;
    }
  }
  // The Debrief repeats the code, so a map worth playing again can be written down.
  byId("debrief-code").hidden = !random;
  // "Identify every contact" hands in the contact log instead of a position.
  byId("report").hidden = definition.target.kind === "contacts";
  byId("report-contacts").hidden = definition.target.kind !== "contacts";
  setText("debrief-map-code", random?.code ?? "");
  // The briefing's navigation tip names the size of the area, which differs between map sizes.
  setText("area-km", String(definition.scenario.sizeMetres / 1_000));
  document.title = `${definition.title} · Submarine Sonar Missions v__GAME_VERSION__`; // version filled in by the build
  for (const el of document.querySelectorAll<HTMLElement>("#briefing [data-mission]")) {
    el.hidden = el.dataset.mission !== definition.id;
  }
  // Finish on the sonar that suits the mission, with the briefing in front.
  showTab(definition.startSonar);
  refreshPingControls();
  showBriefing();
}

/**
 * The briefing: at the start "Take Command" begins the mission; reopened
 * mid-mission it says "Carry on" and offers "Give Up and Debrief".
 */
function showBriefing(): void {
  const running = game.mission.state === "running";
  byId("start").textContent = running ? "Carry on" : "Take Command";
  setText("light-mode-label", running ? "Light Mode" : "Start in Light Mode");
  byId<HTMLInputElement>("light-mode").checked = currentTheme() === "light";
  byId<HTMLSelectElement>("palette").value = currentPaletteName();
  const giveUp = byId<HTMLButtonElement>("give-up");
  giveUp.hidden = !running;
  giveUp.textContent = giveUpLabel();
  delete giveUp.dataset.armed;
  showOverlay("briefing");
}

/** The button that ends a mission early. In freeplay there is nothing to give up on. */
function giveUpLabel(): string {
  return game.definition.target.kind === "none" ? "End and Debrief" : "Give Up and Debrief";
}

// Giving up ends the mission, so the first click only asks "are you sure" on the button itself.
byId("give-up").addEventListener("click", () => {
  const b = byId<HTMLButtonElement>("give-up");
  if (!b.dataset.armed) {
    b.dataset.armed = "yes";
    b.textContent = "Click again to end the mission";
    return;
  }
  game.mission.giveUp();
  showDebrief();
});

// ---- the Missions menu ----
// Opened mid-mission it must not trap you: "Back to Your Mission" (or Esc,
// or a click on the dark background) returns to where you were, and picking
// a mission while one is under way asks twice, because it starts over.

/** True once the player has picked a mission (the first menu has nothing to go back to). */
let missionChosen = false;

/** Open the Missions menu, offering the way back when there is somewhere to go back to. */
function showMenu(): void {
  const back = byId<HTMLButtonElement>("menu-back");
  const state = game.mission.state;
  back.hidden = !missionChosen;
  back.textContent =
    state === "running"
      ? "Back to Your Mission"
      : state === "briefing"
        ? "Back to the briefing"
        : "Back to the Debrief";
  for (const b of document.querySelectorAll<HTMLButtonElement>("[data-start]")) delete b.dataset.armed;
  setText("menu-warning", "");
  showOverlay("menu");
}

/** Close the menu and return to the running mission, its briefing, or its Debrief. */
function leaveMenu(): void {
  if (!missionChosen) return;
  const state = game.mission.state;
  if (state === "running") showOverlay(null);
  else if (state === "briefing") showBriefing();
  else showOverlay("debrief");
}

for (const b of document.querySelectorAll<HTMLButtonElement>("[data-start]")) {
  b.addEventListener("click", () => {
    // A mission under way: the first click only warns, the second starts over.
    if (game.mission.state === "running" && !b.dataset.armed) {
      for (const other of document.querySelectorAll<HTMLButtonElement>("[data-start]")) delete other.dataset.armed;
      b.dataset.armed = "yes";
      setText("menu-warning", "Click that mission again to abandon this one and start over.");
      return;
    }
    missionChosen = true;
    startMission(MISSIONS[b.dataset.start as MissionId]);
  });
}

// ---- random maps ----

/** Has Play This Map been pressed once already while another mission is under way? */
let playArmed = false;
/** The New Map screen. This tells it what to do when the player picks a map to play. */
const newMap = new NewMapView((definition) => {
  // As on the menu: a mission under way is only abandoned on the second click.
  if (game.mission.state === "running" && !playArmed) {
    playArmed = true;
    setText("map-status", "Press Play This Map again to abandon your mission and start this one.");
    return;
  }
  missionChosen = true;
  startMission(definition);
});
/** Open the New Map screen, with a map ready on it. */
function showNewMap(): void {
  playArmed = false;
  setText("map-status", "");
  showOverlay("new-map");
  // Opening a window puts the keyboard on its first button; on a phone that scrolls past the chart, so go back up.
  byId("new-map").querySelector(".card")!.scrollTop = 0;
  newMap.opened();
}
byId("random-map").addEventListener("click", showNewMap);
byId("map-back").addEventListener("click", showMenu);
byId("menu-back").addEventListener("click", leaveMenu);
// A click on the dark area around the menu card counts as "back".
byId("menu").addEventListener("click", (e) => {
  if (e.target === e.currentTarget) leaveMenu();
});
byId("start").addEventListener("click", () => {
  if (game.mission.state === "briefing") game.mission.state = "running";
  showOverlay(null);
});
byId("help").addEventListener("click", () => showBriefing());
// Dark/light mode: switches the moment the box is ticked or cleared, so the Briefing itself previews it.
byId<HTMLSelectElement>("palette").addEventListener("change", (e) =>
  setLook(currentTheme(), (e.target as HTMLSelectElement).value as PaletteName),
);
byId<HTMLInputElement>("light-mode").addEventListener("change", (e) =>
  setTheme((e.target as HTMLInputElement).checked ? "light" : "dark"),
);
// A change made in Settings shows in the Briefing's box and list too.
onThemeChange(() => {
  byId<HTMLInputElement>("light-mode").checked = currentTheme() === "light";
  byId<HTMLSelectElement>("palette").value = currentPaletteName();
});
// The Manual (same in every mission); the game pauses while it is open.
const manual = new ManualView();
// The contact database (Database button, or the Esc menu); the game pauses while it is open too.
// Its source numbers open the Manual at that source.
const database = new DatabaseView((id) => manual.openAt(id));
/** True while a window that pauses the game (Manual, contact database, Settings or the Esc menu) covers it. */
const referenceOpen = (): boolean =>
  manual.isOpen() || database.isOpen() || settingsView?.isOpen() === true || !byId("game-menu").hidden;
byId("menu-button").addEventListener("click", showMenu);
byId("debrief-menu").addEventListener("click", showMenu);
byId("again").addEventListener("click", () => {
  startMission(game.definition);
  game.mission.state = "running";
  showOverlay(null);
});

/** Write the Debrief's words (won or given up, and by how much) and open it. */
function showDebrief(): void {
  const m = game.mission;
  const d = game.definition;
  // How far your estimated position is from where you really are.
  const navError = Math.hypot(game.own.x - game.navigation.x, game.own.y - game.navigation.y);
  const goal = d.layerGoal;
  const layer = m.layerReports.find((r) => r.confirmed) ?? m.layerReports.at(-1);
  const layerText = !goal
    ? ""
    : layer
      ? `You put the layer at ${layer.depth} m; where ${layer.probe} fell it was really at ${layer.trueDepth} m ` +
        `(within ${goal.toleranceMetres} m counts). `
      : `You never reported the layer; it was at ${game.world.waterAt(game.own.x, game.own.y).sonicLayerDepth} m where you ended. `;
  // The last sentence is the same however the mission ended.
  const drift = `Your navigation estimate had drifted ${navError.toFixed(0)} m from your true position, because of the current.`;
  // Ended early: say what was there and how close you came.
  if (m.state === "gaveUp") {
    const target = m.targetPosition();
    const nearest = m.reports.length ? Math.min(...m.reports.map((r) => r.errorMetres)) : null;
    const handedIn = m.contactsReports.at(-1);
    const confirmed = m.reports.filter((r) => r.found).length;
    // What happened depends on what was asked for: one target, every contact, or nothing (freeplay).
    const outcome = target
      ? `${d.targetName[0].toUpperCase()}${d.targetName.slice(1)} was at ` +
        `${(target.x / 1000).toFixed(1)} km E, ${(target.y / 1000).toFixed(1)} km N: see it on the True Map. ` +
        (nearest === null
          ? "You made no reports. "
          : `Your closest report was ${nearest.toFixed(0)} m away (within ${d.successRadiusMetres} m counts). `)
      : d.target.kind === "contacts"
        ? handedIn
          ? `Your last list had ${handedIn.right} of ${handedIn.total} right: compare it with the table below. `
          : "You never handed in your contacts: compare your log with the table below. "
        : `See everything that was about on the True Map. ${m.reports.length ? `${confirmed} of your ${m.reports.length} report${m.reports.length === 1 ? "" : "s"} found something. ` : ""}`;
    setText("debrief-title", "Mission ended");
    setText(
      "debrief-text",
      `You ended the mission after ${clock(game.world.timeSeconds)}. ${outcome}${layerText}${drift}`,
    );
    showOverlay("debrief");
    debrief ??= new DebriefView();
    debrief.show(game, chart.marks.plot);
    return;
  }
  // Won by naming every contact.
  if (d.target.kind === "contacts") {
    const total = m.contactsReports.at(-1)!.total;
    setText("debrief-title", "Every Contact Identified");
    setText(
      "debrief-text",
      `You identified all ${total} in ${clock(game.world.timeSeconds)} of mission time, on list ${m.contactsReports.length}. ${drift}`,
    );
    showOverlay("debrief");
    debrief ??= new DebriefView();
    debrief.show(game, chart.marks.plot);
    return;
  }
  // Won by finding the target.
  setText("debrief-title", "Contact Found");
  const found = m.reports.find((r) => r.found)!;
  const effort =
    d.target.kind === "wreck"
      ? `using ${game.pingCount} ping${game.pingCount === 1 ? "" : "s"}`
      : `using ${m.marks.length} bearing mark${m.marks.length === 1 ? "" : "s"}`;
  setText(
    "debrief-text",
    `Found ${d.targetName} in ${clock(found.timeSeconds)} of mission time, on report ${m.reports.indexOf(found) + 1}, ${effort}. ` +
      `Your report was ${found.errorMetres.toFixed(0)} m from ${d.targetName} (within ${d.successRadiusMetres} m counts). ` +
      layerText +
      drift,
  );
  showOverlay("debrief");
  // Your chart vs the true map, with your marks and contacts, and a timeline replay.
  debrief ??= new DebriefView();
  debrief.show(game, chart.marks.plot);
}

// ---- tabs: sensors, fathometer, chart, helm ---------------------------------------------

/** The tabs, in the order they appear on screen. */
const TABS = ["passive", "active", "narrowband", "fathometer", "chart", "plot", "helm", "water"] as const;
/** The name of one of the tabs. */
type TabName = (typeof TABS)[number];
/** Open one tab and close the rest. */
function showTab(which: TabName): void {
  for (const name of TABS) {
    byId(`tab-${name}`).setAttribute("aria-selected", String(name === which));
    byId(`tab-${name}`).setAttribute("aria-pressed", String(name === which));
    byId(`panel-${name}`).hidden = name !== which;
  }
}
for (const name of TABS) byId(`tab-${name}`).addEventListener("click", () => showTab(name));
/** Is this tab open (so its displays need drawing)? */
const tabOpen = (name: TabName) => !byId(`panel-${name}`).hidden;

// Centre bearing of the true-bearing waterfall (relative mode always centres on the bow).
/** The box where a centre bearing can be typed. */
const centreInput = byId<HTMLInputElement>("wf-centre");
/** Everything that chooses the centre bearing, so it can all be switched off in relative mode. */
const centreControls = [
  centreInput,
  ...document.querySelectorAll<HTMLButtonElement>("[data-wf-centre], #wf-centre-cursor, #wf-centre-heading"),
];
/** Put a bearing in the middle of the waterfall, and show the rounded value in the box. */
function centreWaterfall(bearing: number): void {
  waterfall.setCentre(bearing);
  centreInput.value = String(waterfall.centreBearing).padStart(3, "0");
}
centreInput.addEventListener("change", () => {
  const value = Number(centreInput.value);
  centreWaterfall(Number.isFinite(value) ? value : 0);
});
for (const b of document.querySelectorAll<HTMLButtonElement>("[data-wf-centre]")) {
  b.addEventListener("click", () => centreWaterfall(Number(b.dataset.wfCentre)));
}
byId("wf-centre-cursor").addEventListener("click", () => {
  if (waterfall.cursorBearing === null) setText("cursor-bearing", "click the waterfall first");
  else centreWaterfall(waterfall.cursorBearing + 0.5);
});
byId("wf-centre-heading").addEventListener("click", () => centreWaterfall(game.own.headingDeg));

byId<HTMLInputElement>("relative").addEventListener("change", (e) => {
  const relative = (e.target as HTMLInputElement).checked;
  waterfall.setRelative(relative);
  for (const el of centreControls) el.disabled = relative;
  refreshWaterfallHelp();
});
/** The words under "How to Read the Waterfall", for the bearing mode and the array in use. */
function refreshWaterfallHelp(): void {
  setText(
    "wf-help",
    (byId<HTMLInputElement>("relative").checked
      ? "Across: relative bearing, your bow at the centre (it shifts when you turn). Down: time, newest at top. "
      : "Across: true bearing, with the bearing you choose below in the middle. Down: time, newest at top. Bright = loud. ") +
      (game.listeningWith === "towed"
        ? "Towed array: every contact shows twice, on its real bearing and mirrored across the array (short bar at the top = the way it points). The dotted line is the cursor's mirror image. Turn: the real streak stays, the mirror moves. A full coral strip = the array is bent or drooping, and deaf."
        : "Coral strip = your baffles (deaf zone)."),
  );
}

// ---- time compression ---------------------------------------------------------

/** Time compression: how many seconds pass in the game for each real second. */
let timeScale = 4;
/** Is time stopped? */
let paused = false;
/** The time buttons in the top bar. */
const timeButtons = Array.from(document.querySelectorAll<HTMLButtonElement>("[data-time]"));
/** Light up the button that matches the present speed. */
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

/** The engine telegraph's buttons. */
const telegraphButtons = Array.from(document.querySelectorAll<HTMLButtonElement>("[data-knots]"));
/** Order a speed. The boat then takes its time to reach it, as a real one does. */
function orderSpeed(knots: number): void {
  // The towed array would not stand it: the order is refused, and the panel says why.
  if (game.towed.inWater && knots > TOWED_ARRAY.maxKnots) {
    arrayNote = `${knots} kn refused: ${TOWED_ARRAY.maxKnots} kn at most with the array out`;
    announce(arrayNote);
    return;
  }
  arrayNote = "";
  game.own.orders.speedKnots = knots;
}
for (const b of telegraphButtons) b.addEventListener("click", () => orderSpeed(Number(b.dataset.knots)));

/**
 * The depth last ordered, as the GAUGE should read it (null = none yet; the
 * scenario's starting order is shown as the gauge reading at that depth).
 * The autopilot itself is given the true depth that makes the gauge read
 * this, the way a crew holds "depth 250" on their gauge.
 */
let depthOrderOnGauge: number | null = null;
/** The ordered depth as the gauge would show it. */
const orderedGaugeDepth = () => depthOrderOnGauge ?? Math.round(game.depthGauge.readingAt(game.own.orders.depth));
/** Order a depth (as read on the gauge) for the autopilot to reach and hold (takes the planes off manual). */
function orderDepth(gaugeDepth: number): void {
  depthOrderOnGauge = clamp(Math.round(gaugeDepth), 20, 400);
  game.own.orders.depth = game.depthGauge.trueDepthForReading(depthOrderOnGauge);
  game.own.orders.planesDeg = null;
  setCentredSlider(planesSlider, 0);
}
for (const b of document.querySelectorAll<HTMLButtonElement>("[data-depth]")) {
  b.addEventListener("click", () => orderDepth(Number(b.dataset.depth)));
}
/** Step the depth order (metres, + = deeper). From manual planes, step from the current depth rather than an old order. */
function stepDepth(stepMetres: number): void {
  const base = game.own.orders.planesDeg === null ? orderedGaugeDepth() : game.depthGauge.hullCentreDepth();
  orderDepth(base + stepMetres);
}
for (const b of document.querySelectorAll<HTMLButtonElement>("[data-depth-step]")) {
  b.addEventListener("click", () => stepDepth(Number(b.dataset.depthStep)));
}
byId("hold-depth").addEventListener("click", () => orderDepth(game.depthGauge.hullCentreDepth()));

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
/** Step the rudder order 5° from the current order (from the autopilot's order if it was steering). */
const stepRudder = (step: number) => orderRudder(Math.round((game.own.orderedRudderDeg + step) / 5) * 5);
/** Order a course for the autopilot to steer. This takes the rudder off manual. */
function steerCourse(course: number): void {
  const o = game.own.orders;
  o.headingDeg = normalizeHeading(Math.round(course));
  // null means "nobody is holding the rudder by hand", so the autopilot steers.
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

/**
 * Point the narrowband sonar at the shaded sector, or else at the cursor
 * bearing. A change starts its displays afresh.
 */
function trainNarrowband(): void {
  const sector = waterfall.sector;
  const cursor = waterfall.cursorBearing;
  // Remember where it was pointing, to tell whether this changes anything.
  const before = [game.narrowbandBearing, game.narrowbandWidth].join();
  if (sector) game.trainNarrowband(sectorCentre(sector), sector.widthDeg);
  else game.trainNarrowband(cursor === null ? null : cursor + 0.5, ACOUSTICS.beamWidthDeg);
  // A new direction is a new sound, so the old lines no longer belong with it.
  if ([game.narrowbandBearing, game.narrowbandWidth].join() !== before) {
    lofar.clear();
    demon.clear();
  }
  setText(
    "nb-bearing",
    sector ? `sector ${sectorText(sector)}` : cursor === null ? "no bearing yet" : pad3(cursor + 0.5),
  );
}
/** "040° to 075° (35° wide)". */
const sectorText = (s: ListeningSector) =>
  `${pad3(s.fromDeg)} to ${pad3(s.fromDeg + s.widthDeg)} (${s.widthDeg}° wide)`;
/** The shaded listening sector changed: update its words and button, and point the narrowband displays at it. */
function refreshSector(): void {
  const s = waterfall.sector;
  setText("sector-text", s ? sectorText(s) : "none (drag across the waterfall)");
  byId<HTMLButtonElement>("clear-sector").disabled = !s;
  trainNarrowband();
}
waterfall.onCursor = (bearing) => {
  chart.cursorBearing = bearing;
  setText("cursor-bearing", pad3(bearing + 0.5));
  trainNarrowband();
};
waterfall.onSector = refreshSector;
byId("clear-sector").addEventListener("click", () => {
  sectorStart = null;
  setText("sector-at-cursor", "Start Sector at Cursor");
  waterfall.clearSector();
});

/**
 * Shading a sector without dragging (for the keyboard, and anyone who finds
 * dragging hard): press once with the cursor on one edge, move the cursor,
 * press again on the other edge. The narrower way round between the two is used.
 */
let sectorStart: number | null = null;
byId("sector-at-cursor").addEventListener("click", () => {
  const cursor = waterfall.cursorBearing;
  if (cursor === null) return setText("cursor-bearing", "move the cursor first");
  if (sectorStart === null) {
    sectorStart = cursor;
    setText("sector-at-cursor", "Finish Sector at Cursor");
    return;
  }
  const clockwise = (((cursor - sectorStart) % 360) + 360) % 360;
  const [from, span] = clockwise <= 180 ? [sectorStart, clockwise] : [cursor, 360 - clockwise];
  sectorStart = null;
  setText("sector-at-cursor", "Start Sector at Cursor");
  waterfall.sector = { fromDeg: from, widthDeg: Math.min(MAX_SECTOR_DEG, span + 1) };
  waterfall.onSector(waterfall.sector);
});
lofar.onCursor = (hz) => setText("lofar-cursor", `${hz.toFixed(1)} Hz`);
demon.onCursor = (hz) => setText("demon-cursor", `${hz.toFixed(1)} Hz (${(hz * 60).toFixed(0)} per minute)`);
/** Mark a bearing: draw a line on the chart along the bearing under the cursor. */
function markBearing(): void {
  if (waterfall.cursorBearing === null) {
    setText("cursor-bearing", "click the waterfall first");
    return;
  }
  // The line starts from the array that heard it (the towed array is well astern).
  const from = game.arrayPosition();
  game.mission.addMark({
    timeSeconds: game.world.timeSeconds,
    fromX: from.x,
    fromY: from.y,
    bearingDeg: waterfall.cursorBearing + 0.5,
  });
}
byId("mark").addEventListener("click", markBearing);

// ---- towed array: stream, stow, and which array to listen with -----------------------------

/** Why the last order was refused, shown until the next one ("" = nothing to say). */
let arrayNote = "";
/** The "Listen With" buttons: hull sonar or towed array. */
const arrayButtons = [...document.querySelectorAll<HTMLButtonElement>("[data-array]")];
for (const b of arrayButtons) {
  b.addEventListener("click", () => {
    if (!game.listenWith(b.dataset.array as ArrayName)) return;
    refreshArray();
    showArrayChanged();
  });
}
byId("array-stream").addEventListener("click", () => {
  const { towed } = game;
  if (towed.state === "stowed" || towed.state === "recovering") {
    const tooFast = game.own.orders.speedKnots > TOWED_ARRAY.maxKnots;
    arrayNote =
      !tooFast && towed.stream() ? "" : `make ${TOWED_ARRAY.minKnots} to ${TOWED_ARRAY.maxKnots} kn to stream it`;
  } else {
    const changed = game.listeningWith === "towed";
    game.stowArray();
    arrayNote = "";
    if (changed) showArrayChanged();
  }
  refreshArray();
});

/** The waterfall, narrowband displays and help follow the newly chosen array. */
function showArrayChanged(): void {
  waterfall.repaint();
  lofar.clear();
  demon.clear();
  refreshWaterfallHelp();
}

/** What the towed array is doing, in a few words. */
function arrayStatus(): string {
  const { towed } = game;
  const out = `${Math.round(towed.paidOutMetres)} of ${towed.fullLength} m`;
  if (towed.state === "stowed") return "stowed";
  if (towed.state === "recovering") return `coming in, ${out} still out`;
  if (towed.state === "streaming") return towed.canStream ? `going out, ${out}` : `waiting for speed, ${out}`;
  if (!towed.listening) return `drooping: needs ${TOWED_ARRAY.minKnots} kn`;
  const seconds = towed.secondsToStraighten();
  const pointing = `pointing ${pad3(towed.shape.headingDeg)}`;
  if (towed.bent) return `bent by your turn, straight in ${clock(seconds)}`;
  return seconds > 0 ? `${pointing}, on your new course in ${clock(seconds)}` : `out and straight, ${pointing}`;
}

/** Update the towed array's buttons and status. */
function refreshArray(): void {
  const { towed } = game;
  for (const b of arrayButtons) {
    b.setAttribute("aria-pressed", String(b.dataset.array === game.listeningWith));
    if (b.dataset.array === "towed") b.disabled = towed.state !== "out";
  }
  const stowed = towed.state === "stowed" || towed.state === "recovering";
  setText("array-stream", stowed ? "Stream Towed Array" : "Stow Towed Array");
  setText("array-status", arrayStatus() + (arrayNote ? ` (${arrayNote})` : ""));
  for (const b of telegraphButtons)
    if (Number(b.dataset.knots) > TOWED_ARRAY.maxKnots) {
      b.disabled = towed.inWater;
      b.title = towed.inWater ? `Stow the towed array first: ${TOWED_ARRAY.maxKnots} kn at most while it is out` : "";
    }
}

// ---- contact log: trackers, side panel, Plot tab -----------------------------------------

/** Start a new contact on a bearing (the waterfall cursor, or the trained narrowband bearing). */
function newContact(bearingDeg: number | null, from: string): void {
  if (bearingDeg === null) {
    setText("cursor-bearing", `${from} first`);
    return;
  }
  // The log gives it the next label (S-1, S-2...) and its tracker starts following the sound.
  const c = game.contacts.create(bearingDeg, game.world.timeSeconds, game.arrayPosition(), game.listeningWith);
  pickContact(c.label);
}
byId("track-new").addEventListener("click", () =>
  newContact(waterfall.cursorBearing === null ? null : waterfall.cursorBearing + 0.5, "click the waterfall"),
);
byId("nb-track-new").addEventListener("click", () => newContact(game.trainedBearingDeg, "click the waterfall"));
/** Put the picked contact's tracker back on the waterfall cursor. */
function retrackAtCursor(label: string): void {
  const c = game.contacts.byLabel(label);
  if (!c) return;
  if (waterfall.cursorBearing === null) {
    setText("cursor-bearing", "click the waterfall first");
    return;
  }
  // The bearing starts from the array that is listening, which may be well astern of the boat.
  const { listeningWith, world } = game;
  game.contacts.retrack(c, waterfall.cursorBearing + 0.5, world.timeSeconds, game.arrayPosition(), listeningWith);
}
byId("track-picked").addEventListener("click", () => {
  if (contactsView.selected) retrackAtCursor(contactsView.selected);
});
contactsView.onRetrack = retrackAtCursor;
contactsView.onSelect = (label) => {
  chart.marks.selectedContact = label;
  if (plotView.selected !== label) plotView.select(label);
  const button = byId<HTMLButtonElement>("track-picked");
  button.disabled = label === null;
  button.textContent = label ? `Track ${label} here` : "Track Picked Contact Here";
};
contactsView.onPlot = (label) => {
  pickContact(label);
  showTab("plot");
};
plotView.onSolution = refreshContacts;
byId("plot-contact").addEventListener("change", () => pickContact(plotView.selected));

/** Pick a contact everywhere at once (side panel, charts, Plot tab). */
function pickContact(label: string | null): void {
  contactsView.select(label);
}

/** The contact log changed: redraw the list, the count and the Plot tab. */
function refreshContacts(): void {
  contactsView.render();
  plotView.refresh();
  const n = game.contacts.contacts.length;
  setText("contact-count", n ? `(${n})` : "");
}

// The side panel switch: small chart or contact log.
function showSide(which: "chart" | "contacts"): void {
  byId("side-chart").setAttribute("aria-pressed", String(which === "chart"));
  byId("side-contacts").setAttribute("aria-pressed", String(which === "contacts"));
  byId("side-chart-view").hidden = which !== "chart";
  byId("side-contacts-view").hidden = which !== "contacts";
  if (which === "contacts") contactsView.render(true);
}
byId("side-chart").addEventListener("click", () => showSide("chart"));
byId("side-contacts").addEventListener("click", () => showSide("contacts"));

// Chart tools: what a click on either chart does.
const toolButtons = [...document.querySelectorAll<HTMLButtonElement>("[data-tool]")];
/** Light up the chosen chart tool. An area needs at least 3 corners before it can be finished. */
function refreshChartTools(): void {
  const plot = chart.marks.plot;
  for (const b of toolButtons) b.setAttribute("aria-pressed", String(b.dataset.tool === plot.tool));
  byId<HTMLButtonElement>("finish-area").disabled = !plot.draftArea || plot.draftArea.points.length < 3;
}
for (const b of toolButtons) {
  b.addEventListener("click", () => {
    const plot = chart.marks.plot;
    // Leaving the area tool finishes the area (or drops it if it has under 3 corners).
    if (plot.tool === "area" && b.dataset.tool !== "area") finishArea(plot);
    plot.moving = null;
    plot.tool = b.dataset.tool as ChartTool;
    refreshChartTools();
  });
}
byId("finish-area").addEventListener("click", () => {
  finishArea(chart.marks.plot);
  refreshChartTools();
});
byId<HTMLInputElement>("object-note").addEventListener("input", (e) => {
  chart.marks.plot.nextNote = (e.target as HTMLInputElement).value;
});
byId("plot-dr-now").addEventListener("click", () => {
  chart.marks.plot.marks.push({
    kind: "dr",
    x: game.navigation.x,
    y: game.navigation.y,
    timeSeconds: game.world.timeSeconds,
    note: "",
  });
});
chart.onPlot = chartBig.onPlot = refreshChartTools;
byId("undo-mark").addEventListener("click", () => game.mission.undoMark());

chart.onPin = chartBig.onPin = () => {
  byId<HTMLButtonElement>("report").disabled = false;
  byId<HTMLButtonElement>("clear-pin").disabled = false;
  const pin = chart.pin!;
  setText("pin-position", position(pin));
};
/** Take the report pin off the chart. */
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
  if (game.mission.state !== "running") {
    setText("report-result", "Contact confirmed!");
    showDebrief();
  } else if (game.definition.target.kind === "none") {
    setText("report-result", result.found ? "Confirmed: you found something real there!" : "Nothing confirmed there.");
  } else if (result.found) {
    setText("report-result", "Contact confirmed! Now report the layer's depth: launch a probe on the Water tab.");
  } else {
    setText(
      "report-result",
      `Report ${game.mission.reports.length}: nothing confirmed there. Keep ${game.definition.target.kind === "wreck" ? "searching" : "listening"}.`,
    );
  }
});

// "Identify every contact": hand in the whole log and hear how many are right, but not which.
byId("report-contacts").addEventListener("click", () => {
  if (game.mission.state !== "running") return;
  const { right, total } = game.mission.reportContacts(game.contacts.contacts);
  setText("report-result", `${right} of ${total} identified correctly.`);
  if (game.mission.state !== "running") showDebrief();
});

// ---- water probes: the Water tab -----------------------------------------------------

/** Pick a probe's reading for the graph. */
function pickProbe(label: string | null): void {
  waterView.selected = label;
  refreshWater();
}
/** The two launch buttons, one for each kind of probe. */
const launchButtons = [...document.querySelectorAll<HTMLButtonElement>("[data-probe]")];
for (const b of launchButtons) {
  b.addEventListener("click", () => {
    const reading = game.launchProbe(b.dataset.probe as ProbeKind);
    if (reading) pickProbe(reading.label);
  });
}
for (const b of document.querySelectorAll<HTMLButtonElement>("[data-water]")) {
  b.addEventListener("click", () => {
    waterView.quantity = b.dataset.water as WaterQuantity;
    refreshWater();
  });
}
for (const b of document.querySelectorAll<HTMLButtonElement>("[data-water-depth]")) {
  b.addEventListener("click", () => {
    waterView.shallow = b.dataset.waterDepth === "shallow";
    refreshWater();
  });
}
/** The list for choosing which probe's reading to look at. */
const probePick = byId<HTMLSelectElement>("probe-pick");
probePick.addEventListener("change", () => pickProbe(probePick.value || null));
waterView.onMark = refreshWater;
byId("report-layer").addEventListener("click", () => {
  const reading = waterView.reading();
  const depth = waterView.mark;
  if (!reading || depth === null || game.mission.state !== "running") return;
  const result = game.mission.reportLayer(reading, depth);
  if (game.mission.state !== "running") return showDebrief();
  setText(
    "layer-result",
    result.confirmed
      ? `Layer confirmed at about ${depth} m. Now go below it and find ${game.definition.targetName}.`
      : `${depth} m doesn't match the water. Look for the depth where the sound-speed line turns back.`,
  );
});

/** Update the Water tab's words, buttons and probe list (the graph itself is drawn every frame). */
function refreshWater(): void {
  const { probes, navigation, world } = game;
  const names: Record<ProbeKind, string> = { temperature: "Temperature", soundSpeed: "Sound-Speed" };
  for (const b of launchButtons) {
    const kind = b.dataset.probe as ProbeKind;
    b.disabled = !probes.canLaunch(kind);
    const text = `Launch ${names[kind]} Probe (${probes.stock[kind]} left)`;
    if (b.textContent !== text) b.textContent = text;
  }
  for (const b of document.querySelectorAll<HTMLButtonElement>("[data-water]"))
    b.setAttribute("aria-pressed", String(b.dataset.water === waterView.quantity));
  for (const b of document.querySelectorAll<HTMLButtonElement>("[data-water-depth]"))
    b.setAttribute("aria-pressed", String((b.dataset.waterDepth === "shallow") === waterView.shallow));
  // Rebuild the list only when a probe was launched (or a new mission emptied it), so it can stay open.
  if (probePick.dataset.count !== String(probes.readings.length)) {
    probePick.dataset.count = String(probes.readings.length);
    const options = probes.readings.map(
      (r) => new Option(`${r.label}: ${names[r.kind]}, launched ${clock(r.launchedSeconds)}`, r.label),
    );
    probePick.replaceChildren(...(options.length ? options : [new Option("none yet", "")]));
  }
  probePick.value = waterView.selected ?? "";
  const r = waterView.reading();
  // One sample per metre, so counting them says how deep the probe has got.
  const reached = r ? r.samples.length - 1 : 0;
  setText(
    "probe-status",
    !r
      ? "no probe launched"
      : r.phase === "rising"
        ? "rising to the surface"
        : r.phase === "falling"
          ? `sinking, ${reached} m so far`
          : r.endedBy === "seafloor"
            ? `done: hit the seafloor at ${reached} m`
            : `done: end of the wire at ${reached} m`,
  );
  // Old or far-off readings can be out of date: say how old and how far.
  const minutes = r ? Math.floor((world.timeSeconds - r.launchedSeconds) / 60) : 0;
  const km = r ? Math.hypot(navigation.x - r.estimatedX, navigation.y - r.estimatedY) / 1000 : 0;
  setText("probe-age", r ? `${minutes} min ago, ${km.toFixed(1)} km away` : "-");
  const mark = waterView.mark;
  const above = mark === null ? 0 : mark - game.depthGauge.hullCentreDepth();
  setText(
    "layer-mark",
    mark === null
      ? "click the graph"
      : `${mark} m (you are ${Math.abs(above).toFixed(0)} m ${above >= 0 ? "above" : "below"} it)`,
  );
  byId<HTMLButtonElement>("report-layer").disabled = mark === null || game.mission.layerFound;
}

// ---- active sonar: ping settings, ping, scope cursor ---------------------------------

/** Show which ping settings are selected (pressed buttons). */
function refreshPingControls(): void {
  const s = game.pingSettings;
  const pressed = (selector: string, attr: string, value: string) => {
    for (const b of document.querySelectorAll<HTMLButtonElement>(selector)) {
      b.setAttribute("aria-pressed", String(b.getAttribute(attr) === value));
    }
  };
  pressed("[data-band]", "data-band", s.band);
  pressed("[data-power]", "data-power", s.power);
  pressed("[data-beam]", "data-beam", s.beam);
  pressed("[data-range]", "data-range", String(s.rangeMetres));
  pressed("[data-interval]", "data-interval", String(game.autoPingIntervalSeconds));
  showToggle("auto-ping", "auto-ping-state", game.autoPing, "Auto ping", "Start Auto Ping", "Stop Auto Ping");
  byId<HTMLButtonElement>("aim").disabled = s.beam !== "narrow";
}
/**
 * Connect one group of ping-setting buttons: a click stores that button's value, then lights the right
 * button.
 */
const wireSetting = (attr: string, apply: (value: string) => void) => {
  for (const b of document.querySelectorAll<HTMLButtonElement>(`[${attr}]`)) {
    b.addEventListener("click", () => {
      apply(b.getAttribute(attr)!);
      refreshPingControls();
    });
  }
};
wireSetting("data-band", (v) => (game.pingSettings.band = v as PingBand));
wireSetting("data-power", (v) => (game.pingSettings.power = v as PingPower));
wireSetting("data-beam", (v) => (game.pingSettings.beam = v as PingBeam));
wireSetting("data-range", (v) => (game.pingSettings.rangeMetres = Number(v)));
wireSetting("data-interval", (v) => (game.autoPingIntervalSeconds = Number(v)));
byId("auto-ping").addEventListener("click", () => {
  game.autoPing = !game.autoPing;
  refreshPingControls();
});
byId("ping").addEventListener("click", () => game.requestPing());
byId("aim").addEventListener("click", () => {
  const bearing = scope.cursor?.bearingDeg ?? waterfall.cursorBearing;
  if (bearing === null || bearing === undefined) {
    setText("scope-cursor", "click the scope first");
    return;
  }
  game.pingSettings.steerDeg = Math.round(bearing);
});

scope.onCursor = (c) => {
  setText("scope-cursor", `${pad3(c.bearingDeg)}, ${(c.rangeMetres / 1000).toFixed(2)} km`);
  byId<HTMLButtonElement>("pin-echo").disabled = false;
};
/** Put the report pin at the scope cursor, measured from where we THINK we are. */
byId("pin-echo").addEventListener("click", () => {
  const c = scope.cursor;
  if (!c) return;
  const a = degToRad(c.bearingDeg);
  const size = game.world.terrain.sizeMetres;
  chart.pin = {
    x: clamp(game.navigation.x + Math.sin(a) * c.rangeMetres, 0, size),
    y: clamp(game.navigation.y + Math.cos(a) * c.rangeMetres, 0, size),
  };
  chart.onPin();
});

// ---- fathometer -----------------------------------------------------------------------

byId("fatho-toggle").addEventListener("click", () => {
  game.fathometerOn = !game.fathometerOn;
});

// ---- sound: listening to the sonar -----------------------------------------------------

/** Turns numbers into sound for your speakers or headphones. Silent until you switch it on. */
const audio = new SonarAudio();
/** The Settings window (made once the keyboard controls exist, below). */
let settingsView: SettingsView | undefined;
/** "beam" listens on the waterfall cursor bearing; "all" listens all round. */
let listenMode: "beam" | "all" = "beam";
/** Time of the newest ping already played, so each ping is played once. */
let lastPingHeard = -Infinity;

/** Show whether the sound is on, and how it is listening. */
function refreshSoundControls(): void {
  showToggle("sound-toggle", "sound-state", audio.enabled, "Sound", "Turn Sound On", "Turn Sound Off");
  byId("listen-beam").setAttribute("aria-pressed", String(listenMode === "beam"));
  byId("listen-all").setAttribute("aria-pressed", String(listenMode === "all"));
  settingsView?.refresh();
}
/**
 * Where the listening beam points: the shaded sector if there is one, else
 * the cursor bearing (one beam wide). Null bearing = listening all round.
 */
function listeningBeam(): { bearing: number | null; widthDeg: number; sector: ListeningSector | null } {
  const sector = waterfall.sector;
  if (listenMode === "beam" && sector) return { bearing: sectorCentre(sector), widthDeg: sector.widthDeg, sector };
  const cursor = waterfall.cursorBearing;
  return {
    bearing: listenMode === "beam" && cursor !== null ? cursor + 0.5 : null,
    widthDeg: ACOUSTICS.beamWidthDeg,
    sector: null,
  };
}
byId("sound-toggle").addEventListener("click", async () => {
  if (audio.enabled) await audio.disable();
  else await audio.enable();
  // Don't replay pings sent while the sound was off.
  lastPingHeard = game.pings[0]?.timeSeconds ?? -Infinity;
  refreshSoundControls();
});
byId<HTMLInputElement>("volume").addEventListener("input", (e) => {
  audio.setVolume(Number((e.target as HTMLInputElement).value) / 100);
});
byId("listen-beam").addEventListener("click", () => {
  listenMode = "beam";
  refreshSoundControls();
});
byId("listen-all").addEventListener("click", () => {
  listenMode = "all";
  refreshSoundControls();
});

/**
 * Feed the sound engine any new ping (checked every frame, so echo timing is
 * exact) and, when `refreshScene` is true, the latest audio picture.
 */
function updateSound(running: boolean, refreshScene: boolean): void {
  const beam = listeningBeam();
  const bearing = beam.bearing;
  setText(
    "listen-status",
    !audio.enabled
      ? "sound is off"
      : bearing === null
        ? listenMode === "beam"
          ? "listening all round (click the waterfall to steer the beam)"
          : "listening all round"
        : beam.sector
          ? `listening on sector ${sectorText(beam.sector)}`
          : `listening on ${pad3(bearing)}`,
  );
  audio.setPaused(!running);
  if (!audio.enabled || !running) return;
  if (refreshScene) audio.update(listenScene(game.world, game.own, game.array, bearing, beam.widthDeg));
  // The newest ping comes first in the list. Play it once, then remember its time.
  const ping = game.pings[0];
  if (ping && ping.timeSeconds > lastPingHeard) {
    lastPingHeard = ping.timeSeconds;
    audio.playPing(ping.settings.band, echoTrace(ping, bearing), timeScale);
  }
}
refreshSoundControls();

// ---- keyboard controls (keymap.ts lists the keys, keyboard.ts handles them) --------------

/** The Esc menu: Manual, Database, Briefing, Missions, Settings, pointer, time, side panel and the Controls card. */
const gameMenu = byId("game-menu");
/** Is the Esc menu open? */
const gameMenuOpen = () => !gameMenu.hidden;
/** Open the Esc menu, with its switches up to date and the keyboard on its first button. */
function openGameMenu(): void {
  refreshGameMenu();
  gameMenu.hidden = false;
  byId("gm-carry-on").focus();
}
/** Close it. The mission carries on. */
function closeGameMenu(): void {
  gameMenu.hidden = true;
}

/** Tell the player something (screen readers read it out; the pointer shows it too). */
function announce(text: string): void {
  setText("kb-status", text);
}

/**
 * Listens to every key. It is told here what to do for each action, which window is on top, and where the
 * keyboard
 * pointer should start.
 */
const keyboard = new KeyboardControls({
  run: runKeyAction,
  escape: onEscape,
  openDialog: () => {
    if (manual.isOpen()) return byId("manual");
    if (database.isOpen()) return byId("database");
    if (settingsView?.isOpen()) return byId("settings");
    if (gameMenuOpen()) return gameMenu;
    for (const id of OVERLAYS) if (!byId(id).hidden) return byId(id);
    return null;
  },
  pointerHome: () => {
    const open = TABS.find((name) => tabOpen(name)) ?? "passive";
    const canvas = byId(`panel-${open}`).querySelector("canvas");
    return canvas ?? byId(`panel-${open}`);
  },
  announce,
});
settingsView = new SettingsView(keyboard, refreshGameMenu);
keyboard.onChange = () => {
  refreshGameMenu();
  settingsView?.refresh();
};
for (const id of ["settings-button", "briefing-settings"])
  byId(id).addEventListener("click", () => settingsView?.open());
// Displays the keyboard pointer can click (the same as a mouse click there).
keyboard.registerCanvas(byId<HTMLCanvasElement>("waterfall"), { press: (x) => waterfall.pressAt(x) });
keyboard.registerCanvas(byId<HTMLCanvasElement>("scope"), { press: (x, y) => scope.pressAt(x, y) });
keyboard.registerCanvas(byId<HTMLCanvasElement>("lofar"), { press: (x) => lofar.pressAt(x) });
keyboard.registerCanvas(byId<HTMLCanvasElement>("demon"), { press: (x) => demon.pressAt(x) });
keyboard.registerCanvas(byId<HTMLCanvasElement>("chart"), { press: (x, y) => chart.pressAt(x, y) });
keyboard.registerCanvas(byId<HTMLCanvasElement>("chart-big"), { press: (x, y) => chartBig.pressAt(x, y) });
keyboard.registerCanvas(byId<HTMLCanvasElement>("water-graph"), { press: (_x, y) => waterView.pressAt(y) });
keyboard.registerCanvas(byId<HTMLCanvasElement>("rudder-dial"), { press: (x, y) => rudderDial.pressAt(x, y) });
keyboard.registerCanvas(byId<HTMLCanvasElement>("debrief-map"), {
  press: (x, y) => debrief?.describe(x, y),
  hover: (x, y) => debrief?.describe(x, y),
});

/**
 * Esc (or Num −): close the window on top, or else open the Esc menu.
 * (The keyboard pointer, if on, is put away first by keyboard.ts.)
 */
function onEscape(): void {
  if (manual.isOpen()) return manual.close();
  if (database.isOpen()) return database.close();
  if (settingsView?.isOpen()) return settingsView.close();
  if (gameMenuOpen()) return closeGameMenu();
  // Esc on the Missions menu goes back to the mission (same as "Back to Your Mission").
  if (!byId("menu").hidden) return leaveMenu();
  if (!byId("new-map").hidden) return showMenu();
  // A briefing reopened mid-mission: Esc carries on, like its "Carry on" button.
  if (!byId("briefing").hidden && game.mission.state === "running") return showOverlay(null);
  if (!overlayOpen) openGameMenu();
}

/** Run one game action from the keyboard (only when no window covers the game). */
function runKeyAction(action: ActionId): void {
  const o = game.own.orders;
  const courseBase = () => (o.rudderDeg === null ? o.headingDeg : game.own.headingDeg);
  // Which telegraph step is ordered now, so the keys can move one up or down.
  const step = TELEGRAPH.indexOf(o.speedKnots);
  switch (action) {
    case "speedUp":
      return orderSpeed(TELEGRAPH[Math.min(TELEGRAPH.length - 1, step + 1)]);
    case "speedDown":
      return orderSpeed(TELEGRAPH[Math.max(0, step - 1)]);
    case "courseLeft":
      return steerCourse(courseBase() - 5);
    case "courseRight":
      return steerCourse(courseBase() + 5);
    case "depthUp":
      return stepDepth(-10);
    case "depthDown":
      return stepDepth(10);
    case "cursorLeft":
      return stepSonarCursor(-1);
    case "cursorRight":
      return stepSonarCursor(1);
    case "rudderLeft":
      return stepRudder(-5);
    case "rudderRight":
      return stepRudder(5);
    case "ping":
      return game.requestPing();
    case "mark":
      return markBearing();
    case "newContact":
      return byId("track-new").click();
    case "nextTab": {
      const open = TABS.findIndex((name) => tabOpen(name));
      return showTab(TABS[(open + 1) % TABS.length]);
    }
    case "pause":
      return byId("pause").click();
    default:
      if (action.startsWith("tab")) showTab(TAB_ORDER[Number(action.slice(3)) - 1]);
  }
}

/**
 * Move the sonar cursor 1° (keys Q/E, U/O, Num 7/Num 1). With no cursor yet,
 * it starts in the middle of the waterfall (your heading in relative mode).
 */
function stepSonarCursor(stepDeg: number): void {
  const relative = byId<HTMLInputElement>("relative").checked;
  const from = waterfall.cursorBearing ?? Math.round(relative ? game.own.headingDeg : waterfall.centreBearing);
  waterfall.setCursor(from + stepDeg);
}

// ---- the Esc menu ----

byId("gm-carry-on").addEventListener("click", closeGameMenu);
gameMenu.addEventListener("click", (e) => {
  if (e.target === gameMenu) closeGameMenu(); // a click on the dark background
});
byId("gm-manual").addEventListener("click", () => {
  closeGameMenu();
  manual.open();
});
byId("gm-database").addEventListener("click", () => {
  closeGameMenu();
  database.open();
});
byId("gm-briefing").addEventListener("click", () => {
  closeGameMenu();
  showBriefing();
});
byId("gm-missions").addEventListener("click", () => {
  closeGameMenu();
  showMenu();
});
byId("gm-pointer").addEventListener("click", () => {
  closeGameMenu();
  keyboard.setPointer(true);
});
byId("gm-settings").addEventListener("click", () => {
  closeGameMenu();
  settingsView?.open();
});
for (const b of document.querySelectorAll<HTMLButtonElement>("[data-gm-time]")) {
  b.addEventListener("click", () => {
    const value = b.dataset.gmTime!;
    if (value === "pause") paused = true;
    else {
      timeScale = Number(value);
      paused = false;
    }
    refreshTime();
    refreshGameMenu();
  });
}
for (const b of document.querySelectorAll<HTMLButtonElement>("[data-gm-side]")) {
  b.addEventListener("click", () => {
    showSide(b.dataset.gmSide as "chart" | "contacts");
    refreshGameMenu();
  });
}

/** Show the current state of the menu's switches. */
function refreshGameMenu(): void {
  for (const b of document.querySelectorAll<HTMLButtonElement>("[data-gm-time]")) {
    const value = b.dataset.gmTime!;
    b.setAttribute("aria-pressed", String(value === "pause" ? paused : !paused && Number(value) === timeScale));
  }
  for (const b of document.querySelectorAll<HTMLButtonElement>("[data-gm-side]")) {
    b.setAttribute("aria-pressed", String(!byId(`side-${b.dataset.gmSide}-view`).hidden));
  }
}

/** The Controls card in the Esc menu: every action and its keys, from keymap.ts. */
function buildControlsCard(): void {
  const cell = (codes: string[]) => (codes.length ? codes.map(keyName).join(", ") : "–");
  const rows = KEY_ACTIONS.map(
    (a) =>
      `<tr><th scope="row">${a.label}</th><td>${cell(a.left)}</td><td>${cell(a.right)}</td>` +
      `<td>${cell(a.pad)}</td><td>${cell(a.extra)}</td></tr>`,
  ).join("");
  byId("gm-controls-body").innerHTML = rows;
}
buildControlsCard();

// ---- hover text: every button with a key says which (built from keymap.ts) ----

/** Which hover texts mention which keys: parts of the page on the left, the actions they do on the right. */
const HOVER_KEYS: [string, ActionId[]][] = [
  ["#ping", ["ping"]],
  ["#mark", ["mark"]],
  ["#track-new, #nb-track-new", ["newContact"]],
  ["#pause", ["pause"]],
  ["[data-knots]", ["speedUp", "speedDown"]],
  ["[data-course-step]", ["courseLeft", "courseRight"]],
  ["[data-rudder]", ["rudderLeft", "rudderRight"]],
  ["[data-depth], [data-depth-step]", ["depthUp", "depthDown"]],
  ["#manual-button, #database-button, #help, #menu-button", ["menu"]],
  ["#waterfall", ["cursorLeft", "cursorRight"]],
];
for (const [selector, ids] of HOVER_KEYS) {
  for (const el of document.querySelectorAll<HTMLElement>(selector)) el.title = withKeys(el.title, ids);
}
TAB_ORDER.forEach((name, i) => {
  const tab = byId(`tab-${name}`);
  tab.title = withKeys(tab.title, [`tab${i + 1}` as ActionId, "nextTab"]);
});

// ---- instruments ----------------------------------------------------------------------

/**
 * Show an on/off switch clearly: the lamp (`stateId`) is lit and says ON
 * when the thing is on; the button's words say what pressing it will do.
 */
function showToggle(
  buttonId: string,
  stateId: string,
  on: boolean,
  name: string,
  turnOn: string,
  turnOff: string,
): void {
  setText(buttonId, on ? turnOff : turnOn);
  const lamp = byId(stateId);
  lamp.classList.toggle("on", on);
  // Only the words change; the lamp itself (the <i>) stays.
  const words = lamp.querySelector("b")!;
  const text = `${name} ${on ? "ON" : "OFF"}`;
  if (words.textContent !== text) words.textContent = text;
}

/** A rudder angle as the helm says it: "15° right", "3° left", "amidships". */
function rudderText(deg: number): string {
  const whole = Math.round(deg);
  return whole === 0 ? "amidships" : `${Math.abs(whole)}° ${whole < 0 ? "left" : "right"}`;
}

/** A diving-plane angle in words: "10° dive", "4° rise", "level". */
function planesText(deg: number): string {
  const whole = Math.round(deg);
  return whole === 0 ? "level" : `${Math.abs(whole)}° ${whole > 0 ? "dive" : "rise"}`;
}

/**
 * Refresh every number and gauge outside the big displays. Called about 7 times a second, slow enough to
 * read.
 */
function updateInstruments(): void {
  const { own, world, navigation } = game;
  const o = own.orders;
  // The noise your boat is making, what that does to its own hearing, and the depth gauge.
  const noise = own.noiseSignature(world.water);
  const budget = game.array.noiseBudget();
  const gauge = game.depthGauge;
  const hullDepth = gauge.hullCentreDepth();
  const keelDepth = gauge.keelDepth();
  setText("clock", clock(world.timeSeconds));
  // Ship's-condition strip (always in view).
  setText("c-heading", pad3(own.headingDeg));
  setText("c-rudder", rudderText(own.rudderAngleDeg));
  setText("c-rudder-order", `ordered ${rudderText(own.orderedRudderDeg)}`);
  setText("c-planes", planesText(own.planesAngleDeg));
  setText("c-planes-order", `ordered ${planesText(own.orderedPlanesDeg)}`);
  // The strip's small pictures (strip-gauges.ts).
  drawMiniCompass(byId<HTMLCanvasElement>("m-heading"), own.headingDeg, o.rudderDeg === null ? o.headingDeg : null);
  setCentredBar(byId("m-rudder"), own.rudderAngleDeg / FULL_RUDDER_DEG, own.orderedRudderDeg / FULL_RUDDER_DEG);
  setCentredBar(byId("m-planes"), own.planesAngleDeg / FULL_PLANES_DEG, own.orderedPlanesDeg / FULL_PLANES_DEG);
  const flank = TELEGRAPH[TELEGRAPH.length - 1];
  setBar(byId("m-speed"), own.speedKnots / flank, o.speedKnots / flank);
  setBar(byId("m-noise"), noiseFraction(noise.broadbandDb), null, noiseColour(noise.broadbandDb));
  setText("depth", `${hullDepth.toFixed(0)} m`);
  const rate = own.verticalSpeedMps;
  setText(
    "depth-order",
    Math.abs(rate) < 0.05 ? "steady" : `${rate > 0 ? "diving" : "rising"} ${Math.abs(rate * 60).toFixed(0)} m/min`,
  );
  setText(
    "depth-mode",
    o.planesDeg === null
      ? `Autopilot holding ${orderedGaugeDepth()} m (hull centre, on the gauge)`
      : `Manual planes: ${o.planesDeg === 0 ? "level" : `${Math.abs(o.planesDeg)}° ${o.planesDeg > 0 ? "dive" : "rise"}`}${own.speedKnots < 1 ? " (no effect when stopped)" : ""}`,
  );
  // Ordered vs actual: the rudder and planes swing to new orders over a few seconds.
  byId("rudder-readout").innerHTML =
    `Ordered <b>${rudderText(own.orderedRudderDeg)}</b> · Actual <b>${rudderText(own.rudderAngleDeg)}</b>`;
  byId("planes-readout").innerHTML =
    `Planes ordered <b>${planesText(own.orderedPlanesDeg)}</b> · actual <b>${planesText(own.planesAngleDeg)}</b>`;
  setText("speed", `${own.speedKnots.toFixed(1)} kn`);
  setText("speed-order", `ordered ${o.speedKnots} kn`);
  const steer =
    o.rudderDeg === null
      ? `steering course ${pad3(o.headingDeg)}`
      : `rudder ${Math.abs(o.rudderDeg)}° ${o.rudderDeg < 0 ? "left" : o.rudderDeg > 0 ? "right" : "amidships"}`;
  setText("steer-mode", steer);
  setText("helm-steer", steer);
  // Sea pressure on the gauge (decibars / 10 = bar), as the crew would read it.
  setText("pressure", `sea pressure ${(gauge.pressureDecibars() / 10).toFixed(1)} bar`);
  // Fathometer tab: keel depth, measured water depth, chart depth and tide.
  const keelOffset = own.performance.keelOffsetMetres;
  const chartDepth = world.chartTerrain.depthAt(navigation.x, navigation.y);
  const tide = tideHeight(world.scenario.tide, world.timeSeconds);
  const trend = tideTrend(world.scenario.tide, world.timeSeconds);
  setText("keel-depth", `${keelDepth.toFixed(0)} m`);
  setText("keel-offset", `hull centre ${hullDepth.toFixed(0)} m + ${keelOffset} m to the keel`);
  setText("chart-depth", chartDepth > 0 ? `${chartDepth.toFixed(0)} m` : "land");
  setText("tide", trend === "none" ? "none" : `+${tide.toFixed(1)} m`);
  setText(
    "tide-trend",
    trend === "none" ? "no tide here" : `${trend}; range 0 to ${world.scenario.tide!.rangeMetres} m`,
  );
  setText("chart-plus-tide", `${(chartDepth + tide).toFixed(0)} m`);
  setText("own-noise", `${noise.broadbandDb.toFixed(0)} dB`);
  setText("deafening", budget.selfDeafeningDb < 0.5 ? "none" : `+${budget.selfDeafeningDb.toFixed(0)} dB`);
  setText("rain", budget.rainDb < 0.5 ? "\u00a0" : `rain overhead +${budget.rainDb.toFixed(0)} dB`);
  setText("position", position(navigation));
  // The latest echo-sounder reading, if there is one.
  const sounding = game.fathometer.history.at(-1);
  const underKeel = !game.fathometerOn ? "off" : sounding ? `${sounding.underKeelMetres.toFixed(0)} m` : "…";
  setText("under-keel", underKeel);
  setText("c-under-keel", underKeel);
  // The small under-keel line in the Depth box takes the bar's warning colour when shallow.
  byId("c-under-keel").style.color =
    game.fathometerOn && sounding && sounding.underKeelMetres < UNDER_KEEL_CAUTION_M
      ? underKeelColour(sounding.underKeelMetres)
      : "";
  setWaterColumnBar(
    byId("m-under-keel"),
    hullDepth,
    keelDepth,
    game.fathometerOn && sounding ? sounding.underKeelMetres : null,
  );
  setText(
    "water-depth",
    game.fathometerOn && sounding ? `${(keelDepth + sounding.underKeelMetres).toFixed(0)} m` : "fathometer off",
  );
  showToggle(
    "fatho-toggle",
    "fatho-state",
    game.fathometerOn,
    "Fathometer",
    "Turn Fathometer On",
    "Turn Fathometer Off",
  );
  const ps = game.pingSettings;
  setText(
    "ping-status",
    (game.listening ? "Listening for echoes…" : "Ready") +
      (game.pingCount > 0 ? ` (${game.pingCount} sent)` : "") +
      (ps.beam === "narrow" ? ` · beam aimed ${pad3(ps.steerDeg)}` : ""),
  );
  byId("cav-light").classList.toggle("on", noise.cavitating);
  byId("deaf-meter").style.width = `${clamp(budget.selfDeafeningDb * 4, 0, 100)}%`;
  byId("aground").hidden = !own.grounded;
  // Deeper down, rising frees the sub. On a shore the crew backs off without being told.
  setText(
    "aground",
    own.asternMps > 0
      ? "AGROUND on a shore. Too shallow to rise clear, so the crew is backing off."
      : "AGROUND. Order a shallower depth to float free.",
  );
  // The warnings: running aground, and getting close to the edge of the map.
  const edge = edgeWarning(navigation.x, navigation.y, world.terrain.sizeMetres, own.atMapEdge);
  const edgeAlert = byId("edge-alert");
  edgeAlert.hidden = edge.level === "none";
  edgeAlert.classList.toggle("caution", edge.level === "caution");
  setText("edge-alert", edge.text);
  // Keep the buttons and sliders in step with the orders, whoever gave them (mouse, key or autopilot).
  for (const b of telegraphButtons) b.setAttribute("aria-pressed", String(Number(b.dataset.knots) === o.speedKnots));
  setCentredSlider(planesSlider, o.planesDeg ?? 0);
  if (!byId("side-contacts-view").hidden) contactsView.render();
  if (tabOpen("plot")) plotView.refresh();
  if (tabOpen("water")) refreshWater();
  refreshArray();
}

// ---- main loop -----------------------------------------------------------------------

/** When the last screen refresh happened, in milliseconds. */
let lastFrame = performance.now();
/** When the gauges were last refreshed. */
let lastInstruments = 0;
/**
 * One screen refresh, about 60 times a second: move the world on, draw what is in view, and ask the browser
 * to call
 * this again next time. Everything in the game hangs off this one loop.
 */
function frame(now: number): void {
  // Real seconds since the last refresh. Capped at a quarter of a second, so coming back to a tab you left doesn't
  // jump the game ahead.
  const realDt = clamp((now - lastFrame) / 1000, 0, 0.25);
  lastFrame = now;
  game.timeScale = timeScale;
  if (!paused && !overlayOpen && !referenceOpen() && game.mission.state === "running")
    game.world.advance(realDt * timeScale);
  // Only the open tab's displays are drawn; the small chart is always in view.
  if (tabOpen("passive")) waterfall.draw();
  if (tabOpen("active")) scope.draw();
  if (tabOpen("narrowband")) {
    lofar.draw();
    demon.draw();
  }
  if (tabOpen("fathometer")) fathometerView.draw();
  if (tabOpen("chart")) chartBig.draw();
  if (tabOpen("water")) waterView.draw();
  if (tabOpen("helm")) {
    compass.draw();
    rudderDial.draw();
    planesGauge.draw();
  }
  chart.draw();
  // Numbers that changed 60 times a second couldn't be read, so the gauges wait at least 150 thousandths of a second.
  const slowUpdate = now - lastInstruments > 150;
  if (slowUpdate) {
    lastInstruments = now;
    updateInstruments();
  }
  updateSound(!paused && !overlayOpen && !referenceOpen() && game.mission.state === "running", slowUpdate);
  requestAnimationFrame(frame);
}
showTab("active");
refreshPingControls();
showOverlay("menu");
requestAnimationFrame(frame);
