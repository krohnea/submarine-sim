/**
 * main.ts — the "Towed array" tool of the Proofing and testing suite.
 *
 * Plain-language summary:
 *   Proves the towed array does what the published ones do. It runs the
 *   game's own sub and array (src/sensors/towed-array.ts) in Mission 3's
 *   sea with one still contact, orders a turn, and keeps a picture every 5
 *   seconds, so the slider can go back and forth through the turn. Drawn
 *   from above: the bend travelling down the cable. Beside it: what the
 *   array and the hull array hear on every bearing at that moment. Below:
 *   the numbers, and your own noise at each array by speed.
 */

import { Game } from "../game/game.ts";
import { MISSIONS } from "../game/missions.ts";
import { ACOUSTICS } from "../sensors/acoustics.ts";
import { averageLevels } from "../game/contacts.ts";
import { TOWED_ARRAY } from "../sensors/towed-array.ts";
import { createRandom, degToRad, normalizeHeading } from "../world/index.ts";

/** Find a part of the page by its id. */
const byId = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
/**
 * The page's controls: the turn to order, the speed, the contact's bearing, the time slider and the Play
 * button.
 */
const turnInput = byId<HTMLInputElement>("turn");
const speedSelect = byId<HTMLSelectElement>("speed");
const bearingInput = byId<HTMLInputElement>("bearing");
const timeInput = byId<HTMLInputElement>("time");
const playButton = byId<HTMLButtonElement>("play");

/** Seconds between kept pictures. */
const STEP_SECONDS = 5;
/** How far away the still contact is, metres. */
const CONTACT_METRES = 6_000;
/** The array, and what it hears. */
const TEAL = "#5fd4c4";
/** The real bearing. */
const CORAL = "#ff8a7a";
/** The mirror image. */
const AMBER = "#f2c14e";
/** The hull array. */
const INK = "#e6eef0";
/** Lettering and scale marks. */
const MUTED = "#8fa6ad";

/** Everything drawn for one moment. */
interface Moment {
  ownHeading: number;
  sub: { x: number; y: number };
  line: { x: number; y: number; hydrophones: boolean }[];
  centre: { x: number; y: number };
  arrayHeading: number;
  real: number;
  mirror: number;
  bendLoss: number;
  towedExcess: number;
  hullExcess: number;
  settles: number;
  towed: Float32Array;
  hull: Float32Array;
}

/** Every picture of the turn now showing, in order. */
let moments: Moment[] = [];

/** Mission 3's sea with only your sub and one still contact, the array out and the sub on a steady course north. */
function start(speedKnots: number, contactBearing: number): Game {
  const base = MISSIONS.layer.scenario;
  const [player, enemy] = base.vessels;
  const b = degToRad(contactBearing);
  const own = { ...player, x: 12_000, y: 12_000, depth: 250, headingDeg: 0, speedKnots };
  const game = new Game(
    {
      ...MISSIONS.layer,
      scenario: {
        ...base,
        water: { ...base.water, currentKnots: 0 },
        vessels: [
          own,
          {
            ...enemy,
            // Still, but as loud as a sub at 4 knots: a steady reference to compare bearings with.
            x: own.x + Math.sin(b) * CONTACT_METRES,
            y: own.y + Math.cos(b) * CONTACT_METRES,
            depth: 280,
            speedKnots: 4,
            controller: { kind: "hold" },
          },
        ],
      },
    },
    createRandom(1),
  );
  // Put the contact back where it was after every tick, then pay the array all the way out.
  const contact = game.world.getVessel("enemy");
  const { x, y } = contact;
  game.world.tickListeners.push(() => Object.assign(contact, { x, y }));
  game.towed.stream();
  game.world.advance(game.towed.fullLength / TOWED_ARRAY.winchMps + 20);
  return game;
}

/** Run the turn and keep a moment every few seconds. */
function run(): void {
  const game = start(Number(speedSelect.value), Number(bearingInput.value));
  const { own, towed, sonar, world } = game;
  const contact = world.getVessel("enemy");
  // The view from above is centred on where the turn was ordered.
  const from = { x: own.x, y: own.y };
  own.orders.headingDeg = normalizeHeading(own.headingDeg + Number(turnInput.value));
  moments = [];
  for (let t = 0; t <= Number(timeInput.max); t += STEP_SECONDS) {
    // Write down everything the drawings need for this moment, then move on five seconds.
    const shape = towed.shape;
    const real = world.soundPath(towed.listener, contact).bearingDeg;
    const sub = { x: own.x - from.x, y: own.y - from.y };
    moments.push({
      ownHeading: own.headingDeg,
      sub,
      line: towed.line(60).map((p) => ({ ...p, x: p.x + sub.x, y: p.y + sub.y })),
      centre: { x: shape.x + sub.x, y: shape.y + sub.y },
      arrayHeading: shape.headingDeg,
      real,
      mirror: towed.bearingsHeard(real)[1],
      bendLoss: towed.bendLossDb(real),
      towedExcess: towed.signalExcessDb(contact),
      hullExcess: sonar.signalExcessDb(contact),
      settles: towed.secondsToStraighten(),
      towed: averageLevels(game.arraySweeps.towed.slice(0, 5).map((s) => s.levels)),
      hull: averageLevels(game.arraySweeps.hull.slice(0, 5).map((s) => s.levels)),
    });
    world.advance(STEP_SECONDS);
  }
}

/** A bearing as three digits: 7 becomes "007°". */
const deg = (v: number) => `${String(Math.round(normalizeHeading(v)) % 360).padStart(3, "0")}°`;

/** The view from above: the sub, the cable and array behind it, and the two bearings it can't choose between. */
function drawMap(m: Moment): void {
  const canvas = byId<HTMLCanvasElement>("map");
  const ctx = canvas.getContext("2d")!;
  const { width, height } = canvas;
  ctx.fillStyle = "#0b1a1e";
  ctx.fillRect(0, 0, width, height);
  // Follow the middle of sub and array, so both stay in view at any speed.
  const mid = { x: (m.sub.x + m.centre.x) / 2, y: (m.sub.y + m.centre.y) / 2 };
  const scale = height / 1_100;
  // at() turns metres into pixels. ray() draws a bearing as a line from the middle of the array.
  const at = (p: { x: number; y: number }): [number, number] => [
    width / 2 + (p.x - mid.x) * scale,
    height / 2 - (p.y - mid.y) * scale,
  ];
  const ray = (bearing: number, colour: string, label: string) => {
    const b = degToRad(bearing);
    const end = { x: m.centre.x + Math.sin(b) * 2_000, y: m.centre.y + Math.cos(b) * 2_000 };
    ctx.strokeStyle = ctx.fillStyle = colour;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(...at(m.centre));
    ctx.lineTo(...at(end));
    ctx.stroke();
    const [lx, ly] = at({ x: m.centre.x + Math.sin(b) * 260, y: m.centre.y + Math.cos(b) * 260 });
    ctx.fillText(`${label} ${deg(bearing)}`, lx + 8, ly);
  };
  ctx.font = "16px system-ui, sans-serif";
  ray(m.mirror, AMBER, "mirror");
  ray(m.real, CORAL, "real");
  // The whole cable thin, then the hydrophone section thick on top.
  ctx.strokeStyle = TEAL;
  for (const thick of [false, true]) {
    ctx.lineWidth = thick ? 7 : 2;
    ctx.beginPath();
    m.line.filter((p) => !thick || p.hydrophones).forEach((p) => ctx.lineTo(...at(p)));
    ctx.stroke();
  }
  // The sub (drawn bigger than life so its heading can be seen).
  ctx.save();
  ctx.translate(...at(m.sub));
  ctx.rotate(degToRad(m.ownHeading));
  ctx.fillStyle = TEAL;
  ctx.beginPath();
  ctx.ellipse(0, 0, 8, 24, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
  // The scale bar.
  ctx.strokeStyle = ctx.fillStyle = MUTED;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(20, height - 20);
  ctx.lineTo(20 + 200 * scale, height - 20);
  ctx.stroke();
  ctx.fillText("200 m", 24, height - 28);
}

/** What each array hears all round the compass at that moment. */
function drawLevels(m: Moment): void {
  const canvas = byId<HTMLCanvasElement>("levels");
  const ctx = canvas.getContext("2d")!;
  const { width, height } = canvas;
  const left = 50;
  const floor = height - 34;
  // Bearing across, loudness up. Values are held between -3 and 30 dB so nothing leaves the graph.
  const x = (bearing: number) => left + (bearing / 360) * (width - left - 10);
  const y = (db: number) => floor - ((Math.min(30, Math.max(-3, db)) + 3) / 33) * (floor - 30);
  ctx.fillStyle = "#0b1a1e";
  ctx.fillRect(0, 0, width, height);
  ctx.font = "16px system-ui, sans-serif";
  ctx.fillStyle = MUTED;
  ctx.strokeStyle = "rgba(230, 238, 240, 0.12)";
  ctx.lineWidth = 1;
  for (let db = 0; db <= 30; db += 10) {
    ctx.beginPath();
    ctx.moveTo(left, y(db));
    ctx.lineTo(width, y(db));
    ctx.stroke();
    ctx.fillText(`${db} dB`, 2, y(db) + 5);
  }
  for (let b = 0; b < 360; b += 45) ctx.fillText(deg(b), x(b), height - 10);
  const mark = (bearing: number, colour: string, label: string, row: number) => {
    ctx.strokeStyle = ctx.fillStyle = colour;
    ctx.setLineDash([5, 5]);
    ctx.beginPath();
    ctx.moveTo(x(bearing), 26);
    ctx.lineTo(x(bearing), floor);
    ctx.stroke();
    ctx.setLineDash([]);
    // Labels sit on their own rows, so they stay readable when bearings meet.
    ctx.fillText(label, Math.min(width - 90, x(bearing) + 4), 40 + row * 18);
  };
  mark(m.real, CORAL, "real", 0);
  mark(m.mirror, AMBER, "mirror", 1);
  mark(m.arrayHeading, MUTED, "own sub", 2);
  const plot = (levels: Float32Array, colour: string, thick: number) => {
    ctx.strokeStyle = colour;
    ctx.lineWidth = thick;
    ctx.beginPath();
    levels.forEach((v, i) => ctx.lineTo(x(i + 0.5), y(v)));
    ctx.stroke();
  };
  plot(m.hull, INK, 1.2);
  plot(m.towed, TEAL, 2.5);
}

/** Fill a table on the page. With `header`, the first row is column names. */
function rowsInto(id: string, rows: string[][], header = false): void {
  byId(id).innerHTML = rows
    .map(
      (r, i) =>
        `<tr>${r.map((c, j) => (j === 0 || (header && i === 0) ? `<th>${c}</th>` : `<td>${c}</td>`)).join("")}</tr>`,
    )
    .join("");
}

/** Draw the moment the slider is on. */
function draw(): void {
  const t = Number(timeInput.value);
  const m = moments[Math.min(moments.length - 1, Math.round(t / STEP_SECONDS))];
  byId("time-text").textContent = `${Math.floor(t / 60)}:${String(t % 60).padStart(2, "0")}`;
  drawMap(m);
  drawLevels(m);
  rowsInto("numbers", [
    ["Your heading", deg(m.ownHeading)],
    ["The array points", deg(m.arrayHeading)],
    ["All on the new course in", m.settles > 0 ? `${m.settles.toFixed(0)} s` : "it is now"],
    ["Real bearing from the array", deg(m.real)],
    ["Mirror image", deg(m.mirror)],
    ["Lost to the bend", `${m.bendLoss.toFixed(1)} dB`],
    ["Contact on the towed array", `${m.towedExcess.toFixed(1)} dB (0 = just visible)`],
    ["Contact on the hull array", `${m.hullExcess.toFixed(1)} dB`],
  ]);
}

/** Your own noise at each array once the sub has settled at each speed. */
function noiseTable(): void {
  const rows = [["Speed", "Sea", "You, at the hull array", "You, at the towed array", "Towed array's lead"]];
  for (const knots of [4, 8, 12, 18]) {
    const { sonar, towed } = start(knots, 50);
    const hull = sonar.noiseBudget();
    const tow = towed.noiseBudget();
    const lead = towed.arrayGainDb - tow.totalDb - (ACOUSTICS.arrayGainDb - hull.totalDb);
    rows.push([
      `${knots} kn`,
      hull.ambientDb.toFixed(1),
      hull.selfNoiseDb.toFixed(1),
      tow.selfNoiseDb.toFixed(1),
      `+${lead.toFixed(1)}`,
    ]);
  }
  rowsInto("noise", rows, true);
}

/** The running Play timer, or undefined when stopped. */
let playing: number | undefined;
/** Stop playing and put the button back to "Play". */
function stopPlaying(): void {
  clearInterval(playing);
  playing = undefined;
  playButton.textContent = "Play";
}
playButton.addEventListener("click", () => {
  if (playing !== undefined) return stopPlaying();
  if (timeInput.value === timeInput.max) timeInput.value = "0";
  playButton.textContent = "Stop";
  playing = window.setInterval(() => {
    timeInput.value = String(Number(timeInput.value) + STEP_SECONDS);
    draw();
    if (timeInput.value === timeInput.max) stopPlaying();
  }, 80);
});
timeInput.addEventListener("input", draw);
for (const input of [turnInput, speedSelect, bearingInput])
  input.addEventListener("change", () => {
    run();
    draw();
  });
run();
draw();
noiseTable();
