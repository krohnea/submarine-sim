/**
 * main.ts — the "Sea life and weather" tool of the Proofing and testing suite.
 *
 * Plain-language summary:
 *   Proves that the living, moving parts of the sea are really in the hidden
 *   world and follow their sources. For a chosen mission, time and depth it
 *   draws the current (src/world/currents.ts), the sea life
 *   (src/world/sea-life.ts) and any rain (src/world/rain.ts) on the true
 *   map; one minute of an animal's call, taken from the same function the
 *   sonar listens to; and the sea-life layer's depth through a day
 *   (src/world/scattering.ts) with the old, too-slow movement for comparison.
 *   The numbers give each sound's level at the animal and how far above the
 *   background your hull array would hear it from where you click.
 */

import { MISSIONS, type MissionId } from "../game/missions.ts";
import { PassiveSonar } from "../sensors/passive-sonar.ts";
import { drawRain, drawSeaLife } from "../ui/map-layers.ts";
import { depthColor } from "../ui/palette.ts";
import {
  DEFAULT_SCATTERING,
  mpsToKnots,
  rainNoiseDb,
  scatteringLayerDepth,
  type SeaLife,
  World,
} from "../world/index.ts";

/** Find a part of the page by its id. */
const byId = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
/** The page's controls: map, animal, minutes into the mission and depth. */
const mapSelect = byId<HTMLSelectElement>("map");
const animalSelect = byId<HTMLSelectElement>("animal");
const minutesInput = byId<HTMLInputElement>("minutes");
const depthInput = byId<HTMLInputElement>("depth");
/** The map picture. */
const chart = byId<HTMLCanvasElement>("chart");

/** The sea-life layer as it is now. */
const TEAL = "#5fd4c4";
/** Lettering, and the old movement. */
const MUTED = "#8fa6ad";
/** The dot marking this moment. */
const INK = "#e6eef0";

/** One world and one drawn seafloor per map: building them takes a moment. */
const worlds = new Map<MissionId, { world: World; seafloor: HTMLCanvasElement }>();

/** Paint a map's seafloor once, small and darkened, to draw everything else on. */
function drawSeafloor(world: World): HTMLCanvasElement {
  const n = 220;
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = n;
  const ctx = canvas.getContext("2d")!;
  const image = ctx.createImageData(n, n);
  const { sizeMetres, maxDepth } = world.terrain;
  for (let j = 0; j < n; j++)
    for (let i = 0; i < n; i++) {
      const d = world.terrain.depthAt(((i + 0.5) / n) * sizeMetres, (1 - (j + 0.5) / n) * sizeMetres);
      const [r, g, b] = depthColor(d, maxDepth);
      // Darkened, so the arrows and rings stand out.
      image.data.set([r * 0.6, g * 0.6, b * 0.6, 255], (j * n + i) * 4);
    }
  ctx.putImageData(image, 0, 0);
  return canvas;
}

/** The chosen map, with its clock and animals moved to the chosen time. */
function currentMap() {
  const id = mapSelect.value as MissionId;
  let entry = worlds.get(id);
  if (!entry) {
    const world = new World(MISSIONS[id].scenario);
    worlds.set(id, (entry = { world, seafloor: drawSeafloor(world) }));
  }
  const { world } = entry;
  world.timeSeconds = Number(minutesInput.value) * 60;
  for (const a of world.seaLife) a.update(world.timeSeconds, world.waterField.hourOfDay(world.timeSeconds));
  return entry;
}

/** "19:35" for an hour of the day such as 19.58. */
function clock(hour: number): string {
  const minutes = Math.round(hour * 60) % 1440;
  return `${String(Math.floor(minutes / 60)).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}`;
}

/** The map: seafloor, rain, an arrow for the current in each square, sea life, and your sub as a white dot. */
function drawChart(world: World, seafloor: HTMLCanvasElement): void {
  const ctx = chart.getContext("2d")!;
  const { width, height } = chart;
  const size = world.terrain.sizeMetres;
  const toScreen = (p: { x: number; y: number }): [number, number] => [(p.x / size) * width, (1 - p.y / size) * height];
  ctx.drawImage(seafloor, 0, 0, width, height);
  drawRain(ctx, world, toScreen, width / size, world.timeSeconds);
  const depth = Number(depthInput.value);
  ctx.strokeStyle = ctx.fillStyle = "rgba(255, 255, 255, 0.85)";
  ctx.lineWidth = 1.5;
  const step = size / 12;
  for (let x = step / 2; x < size; x += step)
    for (let y = step / 2; y < size; y += step) {
      // One arrow: it points where the water is going, and is longer where it is faster.
      const c = world.currentAt({ x, y, depth });
      const knots = mpsToKnots(Math.hypot(c.east, c.north));
      const [sx, sy] = toScreen({ x, y });
      // 0.5 knots fills one grid square.
      const long = (knots / 0.5) * (width / 12);
      const a = Math.atan2(c.east, c.north);
      const [dx, dy] = [Math.sin(a), -Math.cos(a)];
      ctx.beginPath();
      ctx.moveTo(sx - (dx * long) / 2, sy - (dy * long) / 2);
      const [ex, ey] = [sx + (dx * long) / 2, sy + (dy * long) / 2];
      ctx.lineTo(ex, ey);
      ctx.moveTo(ex - dx * 6 - dy * 4, ey - dy * 6 + dx * 4);
      ctx.lineTo(ex, ey);
      ctx.lineTo(ex - dx * 6 + dy * 4, ey - dy * 6 - dx * 4);
      ctx.stroke();
    }
  const at = (id: string) => world.seaLife.find((a) => a.id === id) ?? null;
  drawSeaLife(ctx, world, toScreen, width / size, at, (_id, name) => name);
  const own = world.getVessel("player");
  const [ox, oy] = toScreen(own);
  ctx.fillStyle = "#fff";
  ctx.beginPath();
  ctx.arc(ox, oy, 6, 0, Math.PI * 2);
  ctx.fill();
}

/** One minute of the chosen animal's call, from the function the sonar uses (averaged over half a second). */
function drawCall(world: World): void {
  const canvas = byId<HTMLCanvasElement>("call");
  const ctx = canvas.getContext("2d")!;
  const { width, height } = canvas;
  ctx.fillStyle = "#0b1a1e";
  ctx.fillRect(0, 0, width, height);
  ctx.font = "14px system-ui, sans-serif";
  ctx.fillStyle = MUTED;
  const animal = world.seaLife.find((a) => a.id === animalSelect.value);
  if (!animal) {
    ctx.fillText("No sea life with a voice on this map.", 20, 40);
    return;
  }
  // Shrimp and fish choruses have no single call to draw.
  if (animal.kind.sound.kind === "crowd") {
    const s = animal.noiseSignature();
    ctx.fillText(`${animal.name}: a steady crowd of calls, with no pitch or pattern to draw.`, 20, 40);
    ctx.fillText(`${s.broadbandDb.toFixed(0)} dB in the listening band (300-3,000 Hz).`, 20, 64);
    return;
  }
  const top = animal.kind.sound.kind === "pulse" ? 50 : 1_800;
  const left = 50;
  const floor = height - 26;
  const start = world.timeSeconds;
  // Step through the minute in quarter seconds. Pitch runs across, time runs down, and loud is bright.
  const lines = 240;
  for (let i = 0; i < lines; i++) {
    animal.update(start + (i / lines) * 60, 12);
    for (const t of animal.noiseSignature(undefined, 0.5).tonals) {
      if (t.hz > top) continue;
      const strength = Math.min(1, Math.max(0, (t.levelDb - 145) / 40));
      ctx.fillStyle = `rgba(200, 230, 111, ${strength})`;
      ctx.fillRect(left + (t.hz / top) * (width - left - 10), (i / lines) * floor, 6, floor / lines + 0.5);
    }
  }
  // Put the animal's clock back to the chosen moment.
  animal.update(start, world.waterField.hourOfDay(start));
  ctx.fillStyle = MUTED;
  for (let s = 0; s < 60; s += 15) ctx.fillText(`${s} s`, 6, (s / 60) * floor + 14);
  for (let k = 0; k <= 4; k++) ctx.fillText(`${(top * k) / 4} Hz`, left + (k / 4) * (width - left - 70), height - 6);
}

/** The sea-life layer's depth through a day: solid as it is now, dashed as it was before v0.5.2. */
function drawLayer(world: World): void {
  const canvas = byId<HTMLCanvasElement>("layer");
  const ctx = canvas.getContext("2d")!;
  const { width, height } = canvas;
  const spec = world.scenario.scattering ?? DEFAULT_SCATTERING;
  const left = 50;
  const floor = height - 26;
  const x = (h: number) => left + (h / 24) * (width - left - 10);
  const y = (d: number) => 10 + (d / 500) * (floor - 10);
  ctx.fillStyle = "#0b1a1e";
  ctx.fillRect(0, 0, width, height);
  ctx.font = "14px system-ui, sans-serif";
  ctx.fillStyle = MUTED;
  for (let d = 0; d <= 400; d += 100) ctx.fillText(`${d} m`, 6, y(d) + 5);
  for (let h = 0; h < 24; h += 6) ctx.fillText(clock(h), x(h) - 4, height - 6);
  // The movement before v0.5.2: 3 hours each way, the same middle.
  const slow = { ...spec, migrationMps: (spec.dayDepthM - spec.nightDepthM) / (3 * 3600) };
  // Work out the depth every 3 minutes and join the points.
  const line = (s: typeof spec, colour: string, dash: number[], thick: number) => {
    ctx.strokeStyle = colour;
    ctx.setLineDash(dash);
    ctx.lineWidth = thick;
    ctx.beginPath();
    for (let h = 0; h <= 24; h += 0.05) ctx.lineTo(x(h), y(scatteringLayerDepth(h, s)));
    ctx.stroke();
    ctx.setLineDash([]);
  };
  line(slow, MUTED, [6, 5], 1.5);
  line(spec, TEAL, [], 3);
  const now = world.waterField.hourOfDay(world.timeSeconds);
  ctx.fillStyle = INK;
  ctx.beginPath();
  ctx.arc(x(now), y(scatteringLayerDepth(now, spec)), 5, 0, Math.PI * 2);
  ctx.fill();
}

/** Work everything out again and redraw the whole page. */
function render(): void {
  const { world, seafloor } = currentMap();
  const own = world.getVessel("player");
  own.depth = Math.max(5, Math.min(Number(depthInput.value), world.terrain.depthAt(own.x, own.y) - 10));
  drawChart(world, seafloor);
  drawCall(world);
  drawLayer(world);
  const hour = world.waterField.hourOfDay(world.timeSeconds);
  byId("summary").textContent =
    `Local time ${clock(hour)}, depth ${depthInput.value} m.` +
    (world.seaLife.length ? "" : " This mission has no sea life with a voice, no rain and one steady current.");
  // The numbers for where your sub is.
  const c = world.currentAt(own);
  const toward = ((Math.atan2(c.east, c.north) * 180) / Math.PI + 360) % 360;
  const rain = world.rainAt(own.x, own.y);
  const sonar = new PassiveSonar(world, "player", () => 0.5);
  const spec = world.scenario.scattering ?? DEFAULT_SCATTERING;
  const rows: [string, string][] = [
    ["Current here", `${mpsToKnots(Math.hypot(c.east, c.north)).toFixed(2)} kn toward ${toward.toFixed(0)}°`],
    ["Rain here", rain > 0 ? `${rain.toFixed(1)} mm per hour` : "none"],
    ["Rain noise at 5 kHz", rain > 0 ? `${rainNoiseDb(5_000, rain).toFixed(1)} dB re 1 µPa²/Hz` : "none"],
    ["Sea noise in the band raised by", `${sonar.noiseBudget().rainDb.toFixed(1)} dB`],
    [
      "Sea-life layer",
      `${scatteringLayerDepth(hour, spec).toFixed(0)} m, moves ${(spec.migrationMps * 100).toFixed(0)} cm/s`,
    ],
  ];
  for (const a of world.seaLife) {
    // A whale is silent between notes: take the loudest moment of the next 30 seconds.
    let source = -Infinity;
    let heard = -Infinity;
    for (let s = 0; s < 30; s++) {
      a.update(world.timeSeconds + s, hour);
      const now = a.noiseSignature();
      source = Math.max(source, now.broadbandDb, ...now.tonals.map((t) => t.levelDb));
      heard = Math.max(heard, sonar.signalExcessDb(a));
    }
    a.update(world.timeSeconds, hour);
    const km = Math.hypot(a.x - own.x, a.y - own.y) / 1000;
    const text =
      heard < -50 ? "not in the waterfall's band" : `${heard >= 0 ? "+" : ""}${heard.toFixed(0)} dB on the waterfall`;
    rows.push([a.name, `${source.toFixed(0)} dB at the source, ${km.toFixed(1)} km away: ${text}${echoText(a)}`]);
  }
  byId("numbers").innerHTML = rows.map(([a, b]) => `<tr><th>${a}</th><td>${b}</td></tr>`).join("");
}

/** How strongly an animal echoes a ping, in words. */
function echoText(a: SeaLife): string {
  const echo = a.kind.echo;
  if (!echo) return "; no ping echo";
  return echo.kind === "body"
    ? `; ping echo ${echo.endOnDb} dB end-on to ${echo.broadsideDb} dB side-on`
    : `; ping echo ${echo.perSquareMetreDb.toFixed(1)} dB per m²`;
}

/** Change map: list its animals, then redraw. */
function newMap(): void {
  const { world } = currentMap();
  animalSelect.innerHTML = world.seaLife.length
    ? world.seaLife.map((a) => `<option value="${a.id}">${a.name}</option>`).join("")
    : "<option>none on this map</option>";
  render();
}

chart.addEventListener("click", (e) => {
  const box = chart.getBoundingClientRect();
  const { world } = currentMap();
  const own = world.getVessel("player");
  own.x = ((e.clientX - box.left) / box.width) * world.terrain.sizeMetres;
  own.y = (1 - (e.clientY - box.top) / box.height) * world.terrain.sizeMetres;
  render();
});
mapSelect.addEventListener("change", newMap);
for (const input of [minutesInput, depthInput, animalSelect]) input.addEventListener("input", render);
newMap();
