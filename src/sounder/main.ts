/**
 * main.ts — the "Fathometer" tool of the Proofing and testing suite.
 *
 * Plain-language summary:
 *   Proves the echo sounder works like a real single-beam sounder: it calls
 *   the game's own nearestEcho() (src/sensors/fathometer.ts) at a chosen
 *   spot and draws what happened:
 *     - from above: the true seafloor around the sub, the beam's footprint
 *       circle (it grows with depth), the wreck outline, and the nearest echo
 *     - side-on: the seafloor along the line from the sub through the echo,
 *       the 30 degree cone, and the echo's path
 *   and lists the depth straight down next to what the sounder reads. The
 *   presets put the sub where the cone matters: beside (not over) the
 *   wreck, on the flank of an uncharted rock, on the steepest slope, and on the
 *   flattest bottom (where both numbers should match).
 */

import { MISSIONS, type MissionId } from "../game/missions.ts";
import { FATHOMETER, nearestEcho } from "../sensors/fathometer.ts";
import { type Scenario, World } from "../world/index.ts";

/** Find a part of the page by its id. */
const byId = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
/** The page's controls: map, ready-made spot, position and keel depth. */
const mapSelect = byId<HTMLSelectElement>("map");
const presetSelect = byId<HTMLSelectElement>("preset");
const xInput = byId<HTMLInputElement>("x");
const yInput = byId<HTMLInputElement>("y");
const keelInput = byId<HTMLInputElement>("keel");
/** The drawing from above. */
const plan = byId<HTMLCanvasElement>("plan");
/** The drawing from the side. */
const side = byId<HTMLCanvasElement>("side");
/** How far the cone spreads sideways for each metre down. */
const TAN_HALF = Math.tan(((FATHOMETER.beamWidthDeg / 2) * Math.PI) / 180);

/** The chosen map's hidden world. */
let world: World;

/** Where to put the sub for a preset, and how deep its keel sits. */
function presetSpot(name: string): { x: number; y: number; keel: number } {
  const t = world.terrain;
  if (name === "wreck" && world.wrecks.length) {
    const w = world.wrecks[0];
    // 25 m off the side of the hull, keel 150 m above the bottom (footprint about 80 m across):
    // the hull is inside the beam although you are not over it.
    const across = w.spec.beamMetres / 2 + 25;
    const h = (w.spec.headingDeg * Math.PI) / 180;
    return { x: w.x + across * Math.cos(h), y: w.y - across * Math.sin(h), keel: Math.max(10, w.bottomDepth - 150) };
  }
  const rock = (world.scenario.outcrops ?? []).find((r) => !r.charted) ?? world.scenario.outcrops?.[0];
  if (name === "rock" && rock) {
    // Uncharted outcrops are broad mounds (a few hundred metres across): sit on the west flank,
    // where it is steepest, with 150 m of water under the keel. The beam hears the up-slope side.
    const x = rock.x - rock.radius / 1.5;
    return { x, y: rock.y, keel: Math.max(10, t.depthAt(x, rock.y) - 150) };
  }
  // Search a coarse grid for the steepest or flattest spot with room under the keel.
  let best = { x: t.sizeMetres / 2, y: t.sizeMetres / 2, score: -Infinity };
  for (let x = 1_000; x < t.sizeMetres - 1_000; x += 250) {
    for (let y = 1_000; y < t.sizeMetres - 1_000; y += 250) {
      const s = t.slopeAt(x, y);
      const score = name === "flat" ? -s : s;
      if (score > best.score) best = { x, y, score };
    }
  }
  return { x: best.x, y: best.y, keel: Math.max(10, t.depthAt(best.x, best.y) * 0.5) };
}

/** Light-to-dark blue-grey for a depth between shallow and deep. */
function shade(depth: number, shallow: number, deep: number): string {
  const f = Math.max(0, Math.min(1, (depth - shallow) / Math.max(1, deep - shallow)));
  const v = Math.round(150 - 120 * f);
  return `rgb(${v - 30}, ${v}, ${v + 20})`;
}

/** Take one sounding and draw it from above and from the side, with the numbers below. */
function render(): void {
  const x = Number(xInput.value);
  const y = Number(yInput.value);
  const keel = Number(keelInput.value);
  const r = nearestEcho(world, x, y, keel);
  const straightDown = Math.max(0, world.terrain.depthAt(x, y) - keel);
  const half = Math.max(30, r.footprintRadius * 1.6); // metres from centre to edge of the plan view

  // ---- from above ----
  const pc = plan.getContext("2d")!;
  const size = plan.width;
  const toPx = (dx: number) => ((dx + half) / (2 * half)) * size;
  const cells = 70;
  const samples: number[] = [];
  for (let j = 0; j < cells; j++)
    for (let i = 0; i < cells; i++) {
      const sx = x - half + ((i + 0.5) / cells) * 2 * half;
      const sy = y + half - ((j + 0.5) / cells) * 2 * half;
      samples.push(world.terrain.depthAt(sx, sy));
    }
  const lo = Math.min(...samples);
  const hi = Math.max(...samples);
  const cell = size / cells;
  // Squares shaded by depth: light is shallow.
  samples.forEach((d, k) => {
    pc.fillStyle = shade(d, lo, hi);
    pc.fillRect((k % cells) * cell, Math.floor(k / cells) * cell, cell + 1, cell + 1);
  });
  // The wreck's outline, the beam's footprint, your sub in the middle, and the nearest echo.
  for (const w of world.wrecks) {
    pc.strokeStyle = "#ff8a7a";
    pc.lineWidth = 2;
    pc.beginPath();
    w.corners().forEach((c, k) => {
      const px = toPx(c.x - x);
      const py = toPx(-(c.y - y));
      if (k === 0) pc.moveTo(px, py);
      else pc.lineTo(px, py);
    });
    pc.closePath();
    pc.stroke();
  }
  pc.strokeStyle = "#5fd4c4";
  pc.lineWidth = 2;
  pc.beginPath();
  pc.arc(size / 2, size / 2, (r.footprintRadius / (2 * half)) * size, 0, 2 * Math.PI);
  pc.stroke();
  pc.fillStyle = "#e6eef0";
  pc.fillRect(size / 2 - 3, size / 2 - 3, 6, 6);
  pc.fillStyle = "#c8e66f";
  pc.beginPath();
  pc.arc(toPx(r.echo.dx), toPx(-r.echo.dy), 6, 0, 2 * Math.PI);
  pc.fill();
  pc.fillStyle = "#e6eef0";
  pc.font = "13px system-ui, sans-serif";
  pc.fillText(`${Math.round(2 * half)} m across`, 8, size - 10);

  // ---- side view along the line from the sub through the echo (or east if straight down) ----
  const sc = side.getContext("2d")!;
  const off = Math.hypot(r.echo.dx, r.echo.dy);
  // The direction from the sub to the echo. The side view looks along it.
  const ux = off > 0.01 ? r.echo.dx / off : 1;
  const uy = off > 0.01 ? r.echo.dy / off : 0;
  const top = keel - 0.15 * (straightDown + 10);
  const bottom = keel + 1.25 * (straightDown + 10);
  const sx = (d: number) => ((d + half) / (2 * half)) * size;
  const sy = (z: number) => ((z - top) / (bottom - top)) * size;
  sc.fillStyle = "#0b1a1e";
  sc.fillRect(0, 0, size, size);
  sc.fillStyle = "#2c3b40";
  sc.beginPath();
  sc.moveTo(0, size);
  // The seafloor's outline along that line, with the wreck standing on it.
  for (let k = 0; k <= 200; k++) {
    const d = -half + (k / 200) * 2 * half;
    const wreck = world.wrecks.find((w) => w.contains(x + ux * d, y + uy * d));
    const z = wreck ? wreck.topDepth : world.terrain.depthAt(x + ux * d, y + uy * d);
    sc.lineTo(sx(d), sy(z));
  }
  sc.lineTo(size, size);
  sc.closePath();
  sc.fill();
  // The two edges of the cone, then the path of the nearest echo.
  sc.strokeStyle = "#5fd4c4";
  sc.setLineDash([6, 4]);
  sc.beginPath();
  const reach = (bottom - keel) * TAN_HALF;
  sc.moveTo(sx(0), sy(keel));
  sc.lineTo(sx(-reach), sy(bottom));
  sc.moveTo(sx(0), sy(keel));
  sc.lineTo(sx(reach), sy(bottom));
  sc.stroke();
  sc.setLineDash([]);
  sc.strokeStyle = "#c8e66f";
  sc.lineWidth = 2;
  sc.beginPath();
  sc.moveTo(sx(0), sy(keel));
  sc.lineTo(sx(off), sy(r.echo.depth));
  sc.stroke();
  sc.fillStyle = "#e6eef0";
  sc.fillRect(sx(0) - 10, sy(keel) - 4, 20, 8);

  // ---- numbers ----
  const rows: [string, string][] = [
    ["Depth straight down (true)", `${straightDown.toFixed(1)} m under the keel`],
    ["Fathometer reads", `${r.range.toFixed(1)} m under the keel`],
    ["Difference", `${(straightDown - r.range).toFixed(1)} m shallower than straight down`],
    ["Nearest echo from", `${r.echo.from}, ${off.toFixed(0)} m to the side`],
    [
      "Footprint",
      `${(2 * r.footprintRadius).toFixed(0)} m across (${FATHOMETER.beamWidthDeg}° beam: 0.54 x water under the keel)`,
    ],
  ];
  byId("numbers").innerHTML = rows.map(([a, b]) => `<tr><th>${a}</th><td>${b}</td></tr>`).join("");
}

/** Move the sub to the chosen ready-made spot. */
function applyPreset(): void {
  const p = presetSpot(presetSelect.value);
  xInput.value = p.x.toFixed(0);
  yInput.value = p.y.toFixed(0);
  keelInput.value = p.keel.toFixed(0);
  render();
}

/** Build the chosen map, and offer only the spots it has. */
function rebuild(): void {
  const base: Scenario = MISSIONS[mapSelect.value as MissionId].scenario;
  world = new World(base);
  // Only offer the wreck and rock spots on maps that have them.
  const has = { wreck: world.wrecks.length > 0, rock: (base.outcrops ?? []).length > 0 };
  for (const option of presetSelect.options) {
    const available = has[option.value as keyof typeof has] ?? true;
    option.disabled = !available;
  }
  if (presetSelect.selectedOptions[0]?.disabled) presetSelect.value = "slope";
  applyPreset();
}

/** Clicking the top-down drawing moves the sub to that spot. */
plan.addEventListener("click", (e) => {
  const rect = plan.getBoundingClientRect();
  const half = Math.max(
    30,
    nearestEcho(world, Number(xInput.value), Number(yInput.value), Number(keelInput.value)).footprintRadius * 1.6,
  );
  const fx = (e.clientX - rect.left) / rect.width;
  const fy = (e.clientY - rect.top) / rect.height;
  xInput.value = (Number(xInput.value) + (fx - 0.5) * 2 * half).toFixed(0);
  yInput.value = (Number(yInput.value) - (fy - 0.5) * 2 * half).toFixed(0);
  render();
});

mapSelect.addEventListener("change", rebuild);
presetSelect.addEventListener("change", applyPreset);
for (const input of [xInput, yInput, keelInput]) input.addEventListener("change", render);
rebuild();
