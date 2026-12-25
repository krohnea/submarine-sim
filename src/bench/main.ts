/**
 * main.ts — runs the developer audio test bench: the Audio bench tab of the
 * Proofing and testing suite (dist/proof-suite.html#audio-bench).
 *
 * Plain-language summary:
 *   1. Builds a world with only your sub and one contact (bench-setup.ts),
 *      wrapped in the game's own Game object, so the sensors, waterfall,
 *      narrowband displays and sound are exactly the game's.
 *   2. Connects the controls: time speed, sound on/off, where the listening
 *      beam points, contact sound on/off, the Set-up form, the change
 *      buttons (commands.ts), the tuning knobs with their A/B sets
 *      (tuning.ts), and the guided listening tests (listening-tests.ts).
 *   3. Every screen refresh: moves the world on by the real time passed x
 *      the time speed, fires any test steps that are due, redraws, and
 *      about 10 times a second sends the latest audio picture to the sound
 *      engine and refreshes the numbers panel.
 *
 *   Remembers nothing: the tuning sets A and B and the tests' Pass/Fail
 *   marks and comments live only in memory while the page is open, and are
 *   gone when it is closed or reloaded. Nothing is written to the computer
 *   (no browser storage, no cookies, no downloads), and there is no save or
 *   export: a scene is reproduced from its set-up or listening test instead.
 *   This page never connects to the internet.
 */

import { Game } from "../game/game.ts";
import { SonarAudio, SOUND_ENGINE } from "../game/sonar-audio.ts";
import { buildNarrowbandControls } from "../game/narrowband-controls.ts";
import { NarrowbandView } from "../game/narrowband-view.ts";
import { WaterfallView } from "../game/waterfall-view.ts";
import { MapView } from "../debug/map-view.ts";
import { formatClock } from "../debug/readouts.ts";
import { ACOUSTICS } from "../sensors/acoustics.ts";
import { DEMON_BINS, LOFAR_BINS, NARROWBAND } from "../sensors/narrowband.ts";
import { echoTrace, listenScene, SONAR_AUDIO, type AudioScene } from "../sensors/sonar-audio-model.ts";
import { bearingTo, clamp, headingDifference, normalizeHeading, type Vessel } from "../world/index.ts";
import {
  CONTACT_ID,
  CONTACT_TYPES,
  DEFAULT_SETUP,
  benchMission,
  copySetup,
  type BenchSetup,
  type ContactTypeId,
} from "./bench-setup.ts";
import { BENCH_COMMANDS, runCommand, type BenchContext } from "./commands.ts";
import { LISTENING_TESTS, type ListenAim, type TestResult, type TestStep } from "./listening-tests.ts";
import { GAME_DEFAULTS, TUNING_KNOBS, applyLive, changedKnobs, type TuningSet } from "./tuning.ts";

/** Find a part of the page by its id, with a clear error if it is missing. */
const byId = <T extends HTMLElement>(id: string) => {
  const el = document.getElementById(id);
  if (!el) throw new Error(`Page is missing element #${id}`);
  return el as T;
};
/** A bearing as three digits, such as 007. */
const pad3 = (deg: number) => String(Math.round(normalizeHeading(deg)) % 360).padStart(3, "0");

// ---- the world and the displays ----------------------------------------------------

/** The starting picture now in use. */
let setup: BenchSetup = copySetup(DEFAULT_SETUP);
/** The game session the bench is running. */
let game = new Game(benchMission(setup));
/** The one contact in it. */
let contact: Vessel = game.world.getVessel(CONTACT_ID);

/** The displays: the map, then the game's own waterfall, LOFAR and DEMON. */
const mapView = new MapView(byId<HTMLCanvasElement>("map"), game.world);
const waterfall = new WaterfallView(byId<HTMLCanvasElement>("waterfall"), game);
const lofar = new NarrowbandView(byId<HTMLCanvasElement>("lofar"), game, {
  kind: "lofar",
  binHz: NARROWBAND.lofarBinHz,
  bins: LOFAR_BINS,
  tickHz: 25,
});
const demon = new NarrowbandView(byId<HTMLCanvasElement>("demon"), game, {
  kind: "demon",
  binHz: NARROWBAND.demonBinHz,
  bins: DEMON_BINS,
  tickHz: 5,
});
buildNarrowbandControls(byId("lofar-controls"), lofar, "LOFAR");
buildNarrowbandControls(byId("demon-controls"), demon, "DEMON");

/** What a change command can act on, for the current world. */
const context = (): BenchContext => ({
  world: game.world,
  own: game.own,
  contact,
  requestPing: (band) => {
    game.pingSettings.band = band;
    game.requestPing();
  },
});

/** Throw away the world and start again from `next` (clock back to zero, displays cleared). */
function startFrom(next: BenchSetup): void {
  setup = copySetup(next);
  game = new Game(benchMission(setup));
  contact = game.world.getVessel(CONTACT_ID);
  game.timeScale = timeScale;
  // Point every display at the new session, and wipe the old pictures.
  game.onSweep = (sweep) => waterfall.addSweep(sweep);
  game.onNarrowband = (line) => {
    lofar.addLine(line);
    demon.addLine(line);
  };
  waterfall.game = game;
  lofar.game = game;
  demon.game = game;
  waterfall.clear();
  lofar.clear();
  demon.clear();
  mapView.setWorld(game.world);
  lastPingHeard = -Infinity;
  runningTest = null;
  pendingSteps = [];
  refreshCommands();
  refreshTests();
}

// ---- time controls -----------------------------------------------------------------

/** How many times faster than real time the bench's clock runs. */
let timeScale = 1;
/** True while the clock is stopped. */
let paused = false;
/** The time speed buttons. */
const speedButtons = Array.from(document.querySelectorAll<HTMLButtonElement>("[data-speed]"));

/** Run the clock at a new speed. */
function setTimeScale(scale: number): void {
  timeScale = scale;
  game.timeScale = scale;
  paused = false;
  refreshTimeButtons();
}
/** Show which speed is picked, and whether the clock is paused. */
function refreshTimeButtons(): void {
  for (const b of speedButtons)
    b.setAttribute("aria-pressed", String(!paused && Number(b.dataset.speed) === timeScale));
  byId("pause").textContent = paused ? "Resume" : "Pause";
  byId("pause").setAttribute("aria-pressed", String(paused));
}
for (const b of speedButtons) b.addEventListener("click", () => setTimeScale(Number(b.dataset.speed)));
byId("pause").addEventListener("click", () => {
  paused = !paused;
  refreshTimeButtons();
});

// ---- sound ---------------------------------------------------------------------------

/** The game's own sound engine. */
const audio = new SonarAudio();
/** When the last ping already played was sent, so each ping is played once. */
let lastPingHeard = -Infinity;
/** True while the contact is silenced, to hear the background alone. */
let contactMuted = false;

/** Show the state of the two sound buttons. */
function refreshSoundButton(): void {
  byId("sound-lamp").classList.toggle("on", audio.enabled);
  byId("sound-label").textContent = audio.enabled ? "Turn sound off" : "Turn sound on";
  byId("mute").textContent = `Contact sound: ${contactMuted ? "OFF" : "on"}`;
  byId("mute").setAttribute("aria-pressed", String(contactMuted));
}
byId("sound-toggle").addEventListener("click", async () => {
  if (audio.enabled) await audio.disable();
  else await audio.enable();
  lastPingHeard = game.pings[0]?.timeSeconds ?? -Infinity;
  refreshSoundButton();
});
// In the Proofing and testing suite this page sits in a tab. When you switch
// to another tab, the suite (src/suite/main.ts) sends "suite-tab-hidden", and
// the sound turns off so it doesn't keep playing out of sight.
window.addEventListener("message", async (e) => {
  if (e.data !== "suite-tab-hidden" || !audio.enabled) return;
  await audio.disable();
  refreshSoundButton();
});
byId<HTMLInputElement>("volume").addEventListener("input", (e) =>
  audio.setVolume(Number((e.target as HTMLInputElement).value) / 100),
);
/** Silence the contact, or let it be heard again. */
function setMuted(muted: boolean): void {
  contactMuted = muted;
  refreshSoundButton();
}
byId("mute").addEventListener("click", () => setMuted(!contactMuted));

// ---- listening beam ------------------------------------------------------------------

/** Where the listening beam is told to point. */
let listenAim: ListenAim = "contact";
/** The box for typing a fixed bearing. */
const fixedBearingInput = byId<HTMLInputElement>("listen-bearing");

/** True bearing the listening beam points at now, or null for all round. */
function listenBearing(): number | null {
  const toContact = bearingTo(game.own, contact);
  if (listenAim === "all") return null;
  if (listenAim === "contact") return toContact;
  if (typeof listenAim === "object") return normalizeHeading(toContact + listenAim.offset);
  return normalizeHeading(listenAim);
}
/** Point the listening beam somewhere else and show it on the buttons. */
function setListenAim(aim: ListenAim): void {
  listenAim = aim;
  if (typeof aim === "number") fixedBearingInput.value = String(Math.round(aim));
  const mode = aim === "all" ? "all" : typeof aim === "number" ? "fixed" : "contact";
  for (const b of document.querySelectorAll<HTMLButtonElement>("[data-listen]"))
    b.setAttribute("aria-pressed", String(b.dataset.listen === mode));
}
for (const b of document.querySelectorAll<HTMLButtonElement>("[data-listen]")) {
  b.addEventListener("click", () => {
    const mode = b.dataset.listen;
    setListenAim(mode === "all" ? "all" : mode === "fixed" ? Number(fixedBearingInput.value) || 0 : "contact");
  });
}
fixedBearingInput.addEventListener("change", () => setListenAim(Number(fixedBearingInput.value) || 0));
waterfall.onCursor = (bearing) => setListenAim(bearing);

/** The audio picture now, with the contact removed while it is muted. */
function scene(): AudioScene {
  const s = listenScene(game.world, game.own, game.sonar, listenBearing());
  return contactMuted ? { ...s, contacts: [] } : s;
}

// ---- the map: click to place ---------------------------------------------------------

/** What a click on the map moves. */
let placing: "own" | "contact" | "none" = "contact";
/** Choose what a click on the map moves. */
function setPlacing(mode: typeof placing): void {
  placing = mode;
  for (const b of document.querySelectorAll<HTMLButtonElement>("[data-place]"))
    b.setAttribute("aria-pressed", String(b.dataset.place === mode));
  mapView.cursorLabel =
    mode === "none" ? () => "" : () => `click: move ${mode === "own" ? "your sub" : "the contact"} here`;
}
for (const b of document.querySelectorAll<HTMLButtonElement>("[data-place]"))
  b.addEventListener("click", () => setPlacing(b.dataset.place as typeof placing));
mapView.onPick = (point) => {
  if (placing === "none") return;
  const v = placing === "own" ? game.own : contact;
  v.x = point.x;
  v.y = point.y;
  v.grounded = false;
  logLine(`${v.name}: moved to ${(point.x / 1000).toFixed(1)} km E, ${(point.y / 1000).toFixed(1)} km N`);
};
mapView.onHover = (text) => {
  byId("hover").textContent = text || "Hover for depth. The dashed line means the seafloor blocks the sound path.";
};

// ---- Set-up tab ----------------------------------------------------------------------

/** The list of contact kinds on the Set-up tab. */
const contactTypeSelect = byId<HTMLSelectElement>("contact-type");
for (const type of Object.values(CONTACT_TYPES)) contactTypeSelect.add(new Option(type.label, type.id));
/** One of the Set-up tab's number boxes, by its id. */
const field = (id: string) => byId<HTMLInputElement>(id);

/** Fill the Set-up tab's boxes from a set-up. */
function showSetup(s: BenchSetup): void {
  for (const who of ["own", "contact"] as const) {
    const v = s[who];
    field(`${who}-x`).value = (v.x / 1000).toFixed(1);
    field(`${who}-y`).value = (v.y / 1000).toFixed(1);
    field(`${who}-depth`).value = String(Math.round(v.depth));
    field(`${who}-course`).value = String(Math.round(normalizeHeading(v.courseDeg)) % 360);
    field(`${who}-speed`).value = String(Math.round(v.speedKnots));
  }
  contactTypeSelect.value = s.contactType;
  refreshContactDepthField();
}
/** Read the Set-up tab's boxes. An empty or bad box keeps the value it had; positions stay on the map. */
function readSetup(): BenchSetup {
  const num = (id: string, fallback: number) => {
    const n = Number(field(id).value);
    return Number.isFinite(n) && field(id).value !== "" ? n : fallback;
  };
  const size = game.world.terrain.sizeMetres;
  const read = (who: "own" | "contact") => ({
    x: clamp(num(`${who}-x`, setup[who].x / 1000) * 1000, 0, size),
    y: clamp(num(`${who}-y`, setup[who].y / 1000) * 1000, 0, size),
    depth: Math.max(0, num(`${who}-depth`, setup[who].depth)),
    courseDeg: normalizeHeading(num(`${who}-course`, setup[who].courseDeg)),
    speedKnots: clamp(num(`${who}-speed`, setup[who].speedKnots), 0, 25),
  });
  return { own: read("own"), contactType: contactTypeSelect.value as ContactTypeId, contact: read("contact") };
}
/** Surface ships have a fixed (propeller) depth: grey the depth box out for them. */
function refreshContactDepthField(): void {
  const type = CONTACT_TYPES[contactTypeSelect.value as ContactTypeId];
  field("contact-depth").disabled = !type.submerged;
  if (!type.submerged) field("contact-depth").value = String(type.fixedDepth);
}
contactTypeSelect.addEventListener("change", refreshContactDepthField);
byId("apply-setup").addEventListener("click", () => {
  startFrom(readSetup());
  logLine("Started from the set-up");
});
byId("setup-from-now").addEventListener("click", () => {
  const now = (v: Vessel) => ({ x: v.x, y: v.y, depth: v.depth, courseDeg: v.headingDeg, speedKnots: v.speedKnots });
  showSetup({ own: now(game.own), contactType: setup.contactType, contact: now(contact) });
});
byId("setup-default").addEventListener("click", () => showSetup(DEFAULT_SETUP));

// ---- Changes tab ---------------------------------------------------------------------

/** Every change button, with the test for whether it applies now. */
const commandRows: { button: HTMLButtonElement; available?: (ctx: BenchContext) => boolean }[] = [];
for (const command of BENCH_COMMANDS) {
  const row = document.createElement("div");
  row.className = "cmd";
  const button = document.createElement("button");
  button.type = "button";
  button.textContent = command.label;
  button.title = command.hint;
  row.append(button);
  let input: HTMLInputElement | null = null;
  if (command.value) {
    const label = document.createElement("label");
    input = document.createElement("input");
    input.type = "number";
    input.min = String(command.value.min);
    input.max = String(command.value.max);
    input.step = String(command.value.step);
    input.value = String(command.value.initial);
    input.setAttribute("aria-label", `${command.label}: ${command.value.label}`);
    label.append(input, command.value.unit);
    row.append(label);
  } else {
    row.append(document.createElement("span"));
  }
  button.addEventListener("click", () => {
    const v = command.value;
    const value = input && v ? clamp(Number(input.value) || 0, v.min, v.max) : undefined;
    logLine(runCommand(context(), command.id, value));
  });
  byId(command.who === "own" ? "own-commands" : "contact-commands").append(row);
  commandRows.push({ button, available: command.available });
}
/** Grey out commands that don't apply to this contact (a surface ship can't dive). */
function refreshCommands(): void {
  for (const r of commandRows) r.button.disabled = r.available ? !r.available(context()) : false;
}

/** The list of things that have happened. */
const logList = byId("log");
/** Add a line to the top of that list, with the clock time. Only the newest 40 are kept. */
function logLine(text: string): void {
  const li = document.createElement("li");
  li.textContent = `${formatClock(game.world.timeSeconds)}  ${text}`;
  logList.prepend(li);
  while (logList.children.length > 40) logList.lastElementChild?.remove();
}

// ---- Tuning tab: knobs, A/B, save ------------------------------------------------------

// Both sets start at the game's values every time the page opens (kept in memory only).
/** The two sets of knob values, and which one is live. */
const tuning: { A: TuningSet; B: TuningSet; active: "A" | "B" } = {
  A: { ...GAME_DEFAULTS },
  B: { ...GAME_DEFAULTS },
  active: "A",
};
/** Each knob's slider, number and name on the page. */
const knobInputs = new Map<string, { input: HTMLInputElement; output: HTMLElement; name: HTMLElement }>();
for (const knob of TUNING_KNOBS) {
  const box = document.createElement("div");
  box.className = "knob";
  const top = document.createElement("div");
  top.className = "top";
  const name = document.createElement("label");
  name.textContent = knob.label;
  name.htmlFor = `knob-${knob.id}`;
  const output = document.createElement("output");
  top.append(name, output);
  const input = document.createElement("input");
  input.type = "range";
  input.id = `knob-${knob.id}`;
  input.min = String(knob.min);
  input.max = String(knob.max);
  input.step = String(knob.step);
  input.title = knob.help;
  const help = document.createElement("p");
  help.textContent = `${knob.help} Game: ${GAME_DEFAULTS[knob.id]}${knob.unit && knob.unit !== "×" ? " " + knob.unit : knob.unit}.`;
  box.append(top, input, help);
  byId("knobs").append(box);
  knobInputs.set(knob.id, { input, output, name });
  input.addEventListener("input", () => {
    tuning[tuning.active][knob.id] = Number(input.value);
    useTuning();
  });
}
/** Show the active set on the knobs, make it live, and remember both sets. */
function useTuning(): void {
  const set = tuning[tuning.active];
  applyLive(set);
  for (const knob of TUNING_KNOBS) {
    // Show each value, marked if it differs from the game's own.
    const k = knobInputs.get(knob.id)!;
    k.input.value = String(set[knob.id]);
    k.output.textContent = `${Number(set[knob.id].toFixed(4))}${knob.unit && knob.unit !== "×" ? " " + knob.unit : knob.unit}`;
    const changed = Math.abs(set[knob.id] - GAME_DEFAULTS[knob.id]) > 1e-9;
    k.output.classList.toggle("changed", changed);
    k.name.classList.toggle("changed", changed);
  }
  for (const b of document.querySelectorAll<HTMLButtonElement>("[data-ab]")) {
    const name = b.dataset.ab as "A" | "B";
    b.setAttribute("aria-pressed", String(name === tuning.active));
    b.title = `Set ${name}: ${changedKnobs(tuning[name]).length} change(s) from the game`;
  }
  byId("editing-set").textContent = tuning.active;
  byId("copy-set").textContent = `Copy to ${tuning.active === "A" ? "B" : "A"}`;
}
/** Switch to the other set (or a named one). */
function flipTuning(to?: "A" | "B"): void {
  tuning.active = to ?? (tuning.active === "A" ? "B" : "A");
  useTuning();
}
for (const b of document.querySelectorAll<HTMLButtonElement>("[data-ab]"))
  b.addEventListener("click", () => flipTuning(b.dataset.ab as "A" | "B"));
byId("copy-set").addEventListener("click", () => {
  const other = tuning.active === "A" ? "B" : "A";
  tuning[other] = { ...tuning[tuning.active] };
  useTuning();
});
byId("reset-set").addEventListener("click", () => {
  tuning[tuning.active] = { ...GAME_DEFAULTS };
  useTuning();
});

// ---- Tests tab -------------------------------------------------------------------------

/** Pass/Fail marks and comments, in memory only (gone when the page closes). */
const results: Record<string, TestResult> = {};
/** The test now running, or null. */
let runningTest: string | null = null;
/** The running test's changes that have not happened yet, soonest first. */
let pendingSteps: TestStep[] = [];
/** Each test's box and buttons on the page. */
interface TestBox {
  box: HTMLElement;
  run: HTMLButtonElement;
  pass: HTMLButtonElement;
  fail: HTMLButtonElement;
  mark: HTMLElement;
}
/** Each test's box, by its id. */
const testBoxes = new Map<string, TestBox>();

for (const test of LISTENING_TESTS) {
  const box = document.createElement("div");
  box.className = "test";
  const h = document.createElement("h3");
  const title = document.createElement("span");
  title.textContent = `${LISTENING_TESTS.indexOf(test) + 1}. ${test.title}`;
  const mark = document.createElement("span");
  h.append(title, mark);
  const p = document.createElement("p");
  p.textContent = `You should hear: ${test.shouldHear}`;
  const meta = document.createElement("p");
  meta.className = "muted";
  const last = test.steps.length ? Math.max(...test.steps.map((s) => s.atSeconds)) : 0;
  meta.textContent = `Runs at ${test.timeScale}×. ${test.contactMuted ? "Contact muted. " : ""}Last change at ${last} s of game time.`;
  const row = document.createElement("div");
  row.className = "row";
  const run = document.createElement("button");
  run.type = "button";
  run.className = "primary";
  run.textContent = "Run";
  const pass = document.createElement("button");
  pass.type = "button";
  pass.textContent = "Pass";
  const fail = document.createElement("button");
  fail.type = "button";
  fail.textContent = "Fail";
  row.append(run, pass, fail);
  const comment = document.createElement("textarea");
  comment.rows = 2;
  comment.placeholder = "Comment (what you heard)";
  comment.setAttribute("aria-label", `Comment on test: ${test.title}`);
  comment.value = results[test.id]?.comment ?? "";
  box.append(h, p, meta, row, comment);
  byId("tests").append(box);
  testBoxes.set(test.id, { box, run, pass, fail, mark });

  const result = () => (results[test.id] ??= { verdict: "", comment: "" });
  run.addEventListener("click", () => runTest(test.id));
  pass.addEventListener("click", () => {
    result().verdict = result().verdict === "pass" ? "" : "pass";
    refreshTests();
  });
  fail.addEventListener("click", () => {
    result().verdict = result().verdict === "fail" ? "" : "fail";
    refreshTests();
  });
  comment.addEventListener("input", () => {
    result().comment = comment.value;
  });
}

/** Run a guided test from its beginning. */
function runTest(id: string): void {
  const test = LISTENING_TESTS.find((t) => t.id === id)!;
  startFrom(test.setup);
  setMuted(!!test.contactMuted);
  setListenAim("contact");
  setTimeScale(test.timeScale);
  runningTest = id;
  pendingSteps = [...test.steps].sort((a, b) => a.atSeconds - b.atSeconds);
  logLine(`Test started: ${test.title}`);
  refreshTests();
  if (!audio.enabled) logLine("Sound is off: press 'Turn sound on' at the top to listen.");
}
/** Carry out any test steps whose time has come. */
function runDueSteps(): void {
  while (pendingSteps.length && pendingSteps[0].atSeconds <= game.world.timeSeconds) {
    const step = pendingSteps.shift()!;
    if (step.kind === "listen") setListenAim(step.bearing);
    else logLine(runCommand(context(), step.command, step.value));
  }
}
/** Show each test's mark, and which one is running. */
function refreshTests(): void {
  for (const test of LISTENING_TESTS) {
    const t = testBoxes.get(test.id)!;
    const verdict = results[test.id]?.verdict ?? "";
    t.mark.textContent = verdict === "pass" ? "PASS" : verdict === "fail" ? "FAIL" : "";
    t.mark.className = verdict ? `verdict-${verdict}` : "";
    t.box.classList.toggle("running", runningTest === test.id);
    t.run.textContent = runningTest === test.id ? "Run again" : "Run";
    t.pass.setAttribute("aria-pressed", String(verdict === "pass"));
    t.fail.setAttribute("aria-pressed", String(verdict === "fail"));
  }
}
// Clearing needs a second press within 5 seconds, so marks are never lost to a slip.
/** When "Clear all marks" was first pressed, in milliseconds, or 0 if it wasn't. */
let clearArmed = 0;
byId("clear-tests").addEventListener("click", () => {
  const button = byId("clear-tests");
  if (Date.now() - clearArmed > 5_000) {
    clearArmed = Date.now();
    const marked = Object.values(results).filter((r) => r.verdict || r.comment.trim()).length;
    button.textContent = `Press again to clear ${marked} test(s)' marks and comments`;
    setTimeout(() => (button.textContent = "Clear all marks"), 5_000);
    return;
  }
  clearArmed = 0;
  for (const key of Object.keys(results)) delete results[key];
  for (const ta of byId("tests").querySelectorAll("textarea")) ta.value = "";
  button.textContent = "Clear all marks";
  refreshTests();
});

// ---- tabs ------------------------------------------------------------------------------

/** The tabs beside the displays. */
const tabs = Array.from(document.querySelectorAll<HTMLButtonElement>('[role="tab"]'));
for (const tab of tabs) {
  tab.addEventListener("click", () => {
    for (const t of tabs) {
      t.setAttribute("aria-selected", String(t === tab));
      byId(t.getAttribute("aria-controls")!).hidden = t !== tab;
    }
  });
}

// ---- keyboard shortcuts ----------------------------------------------------------------

document.addEventListener("keydown", (e) => {
  const typing = e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement;
  if (typing || e.ctrlKey || e.metaKey || e.altKey) return;
  if (e.key === "x" || e.key === "X") flipTuning();
  else if (e.key === "m" || e.key === "M") setMuted(!contactMuted);
});

// ---- numbers panel ---------------------------------------------------------------------

/** The numbers panel: everything the sound depends on right now, with anything unusual picked out. */
function showNumbers(s: AudioScene): void {
  const own = game.own;
  // Ask the same functions the game's sonar asks.
  const path = game.world.soundPath(own, contact);
  const sig = contact.noiseSignature(game.world.water);
  const relative = headingDifference(own.headingDeg, path.bearingDeg);
  const inBaffles = game.sonar.baffleLossDb(path.bearingDeg) > 0;
  const heard = listenScene(game.world, own, game.sonar, listenBearing()).contacts[0];
  const cap = SOUND_ENGINE.selfDeafeningCapDb;
  // Each row is a label, its value, and whether to pick it out as a warning.
  const rows: [string, string, boolean?][] = [
    ["Listening on", listenAim === "all" ? "all round" : `${pad3(listenBearing()!)} true`],
    [
      "Contact",
      `${(path.horizontalRange / 1000).toFixed(2)} km, bearing ${pad3(path.bearingDeg)} (${Math.abs(relative) < 1 ? "dead ahead" : `${Math.abs(relative).toFixed(0)}° ${relative > 0 ? "right" : "left"}`})`,
    ],
    [
      "Contact is doing",
      `${contact.speedKnots.toFixed(1)} kn, course ${pad3(contact.headingDeg)}, ${contact.depth.toFixed(0)} m`,
    ],
    ["You are doing", `${own.speedKnots.toFixed(1)} kn, course ${pad3(own.headingDeg)}, ${own.depth.toFixed(0)} m`],
    [
      "Sound path",
      [
        `mostly ${path.propagation.dominantPath()}, ${path.propagation.lossDb(950).toFixed(0)} dB lost`,
        path.terrain.blocked ? "straight line BLOCKED by seafloor" : "clear of seafloor",
        path.acrossLayer ? "ACROSS the layer" : "same side of the layer",
        inBaffles ? "in your BAFFLES" : "",
      ]
        .filter(Boolean)
        .join(", "),
      path.terrain.blocked || path.acrossLayer || inBaffles,
    ],
    [
      "Your noise adds",
      `${s.selfDeafeningDb.toFixed(1)} dB${s.selfDeafeningDb > cap ? ` (played as ${cap}, the limit)` : ""}`,
      s.selfDeafeningDb > 6,
    ],
  ];
  // What reaches your ears from the contact.
  if (heard) {
    const silent = heard.aboveNoiseDb <= SONAR_AUDIO.silentBelowDb;
    rows.push(
      [
        "Contact hiss",
        contactMuted
          ? "muted (contact sound is off)"
          : `${heard.aboveNoiseDb >= 0 ? "+" : ""}${heard.aboveNoiseDb.toFixed(1)} dB vs background${silent ? " (silent)" : heard.aboveNoiseDb < 0 ? " (below it)" : ""}`,
        contactMuted,
      ],
      [
        "Highest pitch left",
        `${heard.lowpassHz.toFixed(0)} Hz${heard.lowpassHz < SONAR_AUDIO.topHz ? " (muffled)" : ""}`,
      ],
      [
        "Propeller beat",
        heard.bladeRateHz > 0
          ? `${heard.bladeRateHz.toFixed(2)} per second, strength ${heard.beatDepth}`
          : "none (propeller stopped)",
      ],
      [
        "Cavitating",
        sig.cavitating
          ? `YES (starts at ${sig.cavitationOnsetKnots.toFixed(1)} kn at this depth)`
          : `no (starts at ${sig.cavitationOnsetKnots.toFixed(1)} kn at this depth)`,
        sig.cavitating,
      ],
      [
        "Doppler",
        `${heard.doppler >= 1 ? "+" : ""}${((heard.doppler - 1) * 100).toFixed(2)}% (${heard.doppler > 1.0001 ? "closing" : heard.doppler < 0.9999 ? "opening" : "steady"})`,
      ],
    );
    // One row for each hum, with the higher pitch it is played at.
    for (const tone of heard.tones) {
      const played = tone.hz >= 20 && !silent;
      rows.push([
        tone.label,
        `${tone.hz.toFixed(2)} Hz${played ? ` → heard at ${(tone.hz * SOUND_ENGINE.toneShift).toFixed(1)} Hz` : " (under 20 Hz: heard as the beat)"}, ${tone.aboveNoiseDb >= 0 ? "+" : ""}${tone.aboveNoiseDb.toFixed(1)} dB`,
      ]);
    }
  }
  // Put the rows on the page.
  const dl = byId("numbers");
  dl.replaceChildren(
    ...rows.flatMap(([label, value, warn]) => {
      const dt = document.createElement("dt");
      dt.textContent = label;
      const dd = document.createElement("dd");
      dd.textContent = value;
      if (warn) dd.className = "warn";
      return [dt, dd];
    }),
  );
}

// ---- main loop ---------------------------------------------------------------------------

/** Real time of the last screen refresh, milliseconds. */
let lastFrame = performance.now();
/** Real time the slower displays were last refreshed, milliseconds. */
let lastSlow = 0;

/**
 * Run on every screen refresh: move the world on, play any new ping, and about 10 times a second update the
 * sound, numbers and displays.
 */
function frame(now: number): void {
  // Cap the step so returning to a background tab doesn't jump far ahead.
  const realDt = clamp((now - lastFrame) / 1000, 0, 0.25);
  lastFrame = now;
  // Keep the narrowband trained on where we listen (the contact when listening all round).
  game.trainNarrowband(listenBearing() ?? bearingTo(game.own, contact), ACOUSTICS.beamWidthDeg);
  if (!paused) {
    game.world.advance(realDt * timeScale);
    runDueSteps();
  }
  mapView.draw();

  // Pings are checked every frame so echo timing is exact.
  audio.setPaused(paused);
  const ping = game.pings[0];
  if (audio.enabled && !paused && ping && ping.timeSeconds > lastPingHeard) {
    lastPingHeard = ping.timeSeconds;
    audio.playPing(ping.settings.band, echoTrace(ping, listenBearing()), timeScale);
  }
  // The slower work, ten times a second.
  if (now - lastSlow > 100) {
    lastSlow = now;
    const s = scene();
    if (audio.enabled && !paused) audio.update(s);
    showNumbers(s);
    waterfall.draw();
    lofar.draw();
    demon.draw();
    byId("clock").textContent = formatClock(game.world.timeSeconds);
  }
  requestAnimationFrame(frame);
}

// ---- start -------------------------------------------------------------------------------

showSetup(setup);
startFrom(setup);
setPlacing("contact");
setListenAim("contact");
refreshTimeButtons();
refreshSoundButton();
useTuning();
requestAnimationFrame(frame);
