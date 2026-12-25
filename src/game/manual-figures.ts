/**
 * manual-figures.ts — draws the Manual's pictures live, with the game's own
 * display code.
 *
 * Plain-language summary:
 *   The Manual text marks a picture with a line like
 *   "[[figure: waterfall | caption]]". The build turns that into an empty
 *   <figure data-fig="waterfall"> box (src/manual/markdown.ts). When the
 *   player opens a topic, manual-view.ts calls renderFigures(), which fills
 *   each box:
 *     1. it builds a tiny made-up sea (src/manual/figure-scenes.ts) and runs
 *        the real simulation for a few minutes, in a split second;
 *     2. it draws the result with the very same display classes the game
 *        screens use (waterfall, LOFAR, DEMON, scope, fathometer), or with
 *        the proofing suite's tools (water layers, bent sound paths).
 *   Nothing is stored as an image, so the game file grows only by this code,
 *   and each picture shows exactly what the game itself does. A scene is
 *   built once and shared by every picture that uses it. The pictures are
 *   just to look at: clicks on them do nothing.
 *
 *   The few plain diagrams (absorption curves, the baffles, the sonar
 *   budget) are drawn here from the game's own numbers (ACOUSTICS, Thorp's
 *   absorption formula, a real sonar budget from the passing-ship scene).
 */

import { Game } from "./game.ts";
import type { MissionDefinition } from "./missions.ts";
import { WaterfallView } from "./waterfall-view.ts";
import { NarrowbandView } from "./narrowband-view.ts";
import { ScopeView } from "./scope-view.ts";
import { FathometerView } from "./fathometer-view.ts";
import { WaterView } from "../debug/water-view.ts";
import { DEMON_BINS, LOFAR_BINS, NARROWBAND } from "../sensors/narrowband.ts";
import { ACOUSTICS, thorpAbsorptionDbPerKm, transmissionLossDb } from "../sensors/acoustics.ts";
import { coastDistance, createRandom, World } from "../world/index.ts";
import { trackCanvasSize, type SizedCanvas } from "../ui/canvas.ts";
import { con, onThemeChange, rgba, sonar } from "../ui/theme.ts";
import { drawSoundField, type SoundFieldPicture } from "../ui/sound-field.ts";
import {
  FISHING_BOAT_SECTOR,
  PICTURE_ISLAND,
  SCENE_SECONDS,
  bouncePicture,
  deepPicture,
  echoesMission,
  fishingBoatMission,
  islandMission,
  layerPicture,
  passingShipMission,
  ridgeMission,
} from "../manual/figure-scenes.ts";

/** A seed for the sensor flicker, so every picture looks the same each time. */
const FLICKER_SEED = 11;

// ---- shared scenes (built on first use) -------------------------------------------

/** The passing-ship scene, once built. */
let passingShip: Game | null = null;
/** The passing-ship scene (carrier passes 1 km off), run for its full 5 minutes. */
function passingShipGame(): Game {
  if (!passingShip) {
    passingShip = new Game(passingShipMission(), createRandom(FLICKER_SEED));
    passingShip.world.advance(SCENE_SECONDS.passingShip);
  }
  return passingShip;
}

/** The fishing-boat scene, once built. */
let fishingBoat: Game | null = null;
/** A lone fishing boat under way, with the narrowband sonar trained on it, for 5 minutes. */
function fishingBoatGame(): Game {
  if (!fishingBoat) {
    fishingBoat = new Game(fishingBoatMission(), createRandom(FLICKER_SEED));
    fishingBoat.trainNarrowband(FISHING_BOAT_SECTOR.centreDeg, FISHING_BOAT_SECTOR.widthDeg);
    fishingBoat.world.advance(SCENE_SECONDS.passingShip);
  }
  return fishingBoat;
}

/** The echoes scene, once built. */
let echoes: Game | null = null;
/** The echoes scene: one ping, run until its echoes are all back. */
function echoesGame(): Game {
  echoes ??= pingedGame(echoesMission());
  return echoes;
}

/** The island scene, once built. */
let island: Game | null = null;
/** The island scene: one ping toward and around a small island. */
function islandGame(): Game {
  island ??= pingedGame(islandMission());
  return island;
}

/** Send one low-pitch ping, 4 km range, in a made-up sea, and run it until its echoes are all back. */
function pingedGame(mission: MissionDefinition): Game {
  const game = new Game(mission, createRandom(FLICKER_SEED));
  game.pingSettings = { band: "low", power: "medium", beam: "wide", steerDeg: 0, rangeMetres: 4_000 };
  game.requestPing();
  game.world.advance(SCENE_SECONDS.echoes);
  return game;
}

/** The ridge scene, once built. */
let ridge: Game | null = null;
/** The ridge scene: five minutes at 8 knots with the fathometer sounding. */
function ridgeGame(): Game {
  if (!ridge) {
    ridge = new Game(ridgeMission(), createRandom(FLICKER_SEED));
    ridge.fathometerOn = true;
    ridge.world.advance(SCENE_SECONDS.ridge);
  }
  return ridge;
}

/** The traced sound-path pictures, kept after the first tracing because tracing is slow. */
const soundFields = new Map<string, SoundFieldPicture>();
/** One traced sound-path picture, traced the first time it is asked for. */
function soundField(id: "layer" | "deep" | "sand" | "mud"): SoundFieldPicture {
  let picture = soundFields.get(id);
  if (!picture) {
    picture = id === "layer" ? layerPicture() : id === "deep" ? deepPicture() : bouncePicture(id);
    soundFields.set(id, picture);
  }
  return picture;
}

// ---- the pictures -------------------------------------------------------------------

/** Add a canvas of the given height (CSS pixels) to a figure's drawing area. */
function addCanvas(art: HTMLElement, heightPx: number): HTMLCanvasElement {
  const canvas = document.createElement("canvas");
  canvas.style.height = `${heightPx}px`;
  art.append(canvas);
  return canvas;
}

/** A plain diagram: draw() runs now and again whenever the canvas changes size. */
function diagram(art: HTMLElement, heightPx: number, draw: (s: SizedCanvas) => void): void {
  const canvas = addCanvas(art, heightPx);
  const surface: SizedCanvas = trackCanvasSize(canvas, () => draw(surface));
  draw(surface);
}

/** The lettering used on the plain diagrams. */
const FONT = "12px 'IBM Plex Sans', system-ui, sans-serif";

/** Each picture's id (as written in manual.md) and the code that draws it. */
const FIGURES: Record<string, (art: HTMLElement) => void> = {
  /** Passive waterfall: the carrier's trace swings across as it passes; the stopped boat stays put. */
  waterfall(art) {
    const game = passingShipGame();
    const view = new WaterfallView(addCanvas(art, 300), game);
    for (const sweep of [...game.sweeps].reverse()) view.addSweep(sweep);
    view.draw();
  },

  /** LOFAR on a fishing boat closing from 3 km to 2 km: its steady machinery tones as vertical lines. */
  lofar(art) {
    const game = fishingBoatGame();
    const view = new NarrowbandView(addCanvas(art, 240), game, {
      kind: "lofar",
      binHz: NARROWBAND.lofarBinHz,
      bins: LOFAR_BINS,
      tickHz: 25,
    });
    for (const line of [...game.narrowbandLines].reverse()) view.addLine(line);
    view.draw();
  },

  /** DEMON on the same boat: its shaft and blade rates. */
  demon(art) {
    const game = fishingBoatGame();
    const view = new NarrowbandView(addCanvas(art, 240), game, {
      kind: "demon",
      binHz: NARROWBAND.demonBinHz,
      bins: DEMON_BINS,
      tickHz: 5,
    });
    for (const line of [...game.narrowbandLines].reverse()) view.addLine(line);
    view.draw();
  },

  /** Active sonar scope after one ping: outcrop, wreck and seamount flank. */
  scope(art) {
    const view = new ScopeView(addCanvas(art, 300), echoesGame());
    view.draw();
  },

  /** Active sonar scope beside an island, with the true coast traced on top so the two can be compared. */
  island(art) {
    const view = new ScopeView(addCanvas(art, 340), islandGame());
    const { own } = view.game;
    view.overlay = (ctx, place) => {
      ctx.strokeStyle = rgba(sonar.lime);
      ctx.lineWidth = 1.5;
      ctx.setLineDash([5, 4]);
      ctx.beginPath();
      for (let deg = 0; deg < 360; deg += 3) {
        const angle = (deg * Math.PI) / 180;
        const reach = coastDistance(PICTURE_ISLAND, angle);
        ctx.lineTo(
          ...place(
            PICTURE_ISLAND.x + Math.cos(angle) * reach - own.x,
            PICTURE_ISLAND.y + Math.sin(angle) * reach - own.y,
          ),
        );
      }
      ctx.closePath();
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.lineWidth = 1;
    };
    view.draw();
  },

  /** Fathometer trace while crossing a ridge. */
  fathometer(art) {
    const view = new FathometerView(addCanvas(art, 140), ridgeGame());
    view.draw();
  },

  /** Temperature, salinity and sound speed against depth (the proofing suite's water view). */
  "sound-speed"(art) {
    const world = new World(echoesMission().scenario);
    const view = new WaterView(addCanvas(art, 240), world);
    view.draw();
  },

  /** Bent sound paths from a source in the mixed layer: surface duct and shadow zone. */
  layer(art) {
    // Without the path lines: here they would hide the quiet shadow below the layer.
    diagram(art, 240, (s) => drawSoundField(s, soundField("layer"), { showRays: false }));
  },

  /** Bent sound paths in the deep ocean: convergence zones. */
  deep(art) {
    diagram(art, 240, (s) => drawSoundField(s, soundField("deep"), { showRays: true }));
  },

  /** The same shallow sea over sand, then over mud: mud swallows more at each bounce. */
  bounce(art) {
    // Path lines on: they show the sound zig-zagging between surface and seafloor.
    diagram(art, 130, (s) => drawSoundField(s, soundField("sand"), { showRays: true }));
    diagram(art, 130, (s) => drawSoundField(s, soundField("mud"), { showRays: true }));
  },

  /** Loss with range at three pitches: spreading alone, then spreading plus absorption. */
  absorption(art) {
    diagram(art, 220, drawAbsorption);
  },

  /** Top-down sketch of the baffles: the blind arc astern. */
  baffles(art) {
    diagram(art, 220, drawBaffles);
  },

  /** The passive sonar budget for the fishing boat in the passing-ship scene. */
  "sonar-budget"(art) {
    diagram(art, 230, drawSonarBudget);
  },
};

/**
 * A new palette or mode: every picture already drawn is drawn again in the
 * new colours. Open topics on screen redraw now; the rest redraw when they
 * next show (a topic opening, or the Manual opening: manual-view.ts). A
 * hidden picture has no size, so it can't be drawn until it shows.
 */
onThemeChange(() => {
  for (const figure of document.querySelectorAll<HTMLElement>("figure.m-fig[data-drawn]")) {
    delete figure.dataset.drawn;
  }
  for (const topic of document.querySelectorAll<HTMLDetailsElement>("details[open]")) {
    if (topic.offsetParent !== null && topic.querySelector("figure.m-fig")) renderFigures(topic);
  }
});

/** The picture ids the Manual may use (the tests check manual.md uses only these). */
export const FIGURE_IDS = Object.keys(FIGURES);

/**
 * Fill every picture box in an open topic that hasn't been drawn yet. The
 * work waits a moment so the topic opens at once, with "Drawing…" showing.
 */
export function renderFigures(topic: HTMLElement): void {
  for (const figure of topic.querySelectorAll<HTMLElement>("figure.m-fig")) {
    if (figure.dataset.drawn) continue;
    figure.dataset.drawn = "1";
    const art = figure.querySelector<HTMLElement>(".m-fig-art")!;
    art.textContent = "Drawing…";
    setTimeout(() => {
      art.textContent = "";
      const draw = FIGURES[figure.dataset.fig ?? ""];
      if (draw) draw(art);
      else art.textContent = `(Missing picture: ${figure.dataset.fig})`;
    }, 30);
  }
}

// ---- plain diagrams --------------------------------------------------------------

/** Start a diagram: dark background, returns the context. */
function background(s: SizedCanvas): CanvasRenderingContext2D {
  const { ctx, width, height } = s;
  ctx.clearRect(0, 0, width, height);
  ctx.fillStyle = rgba(con.well);
  ctx.fillRect(0, 0, width, height);
  ctx.font = FONT;
  return ctx;
}

/**
 * Transmission loss against range for 1, 3.5 and 25 kHz: spherical
 * spreading (20 log r) plus Thorp absorption, the same formula the game's
 * sound tracer uses. Real paths also bend and bounce; this shows only the
 * two basic losses.
 */
function drawAbsorption(s: SizedCanvas): void {
  const ctx = background(s);
  const { width: W, height: H } = s;
  const pad = { l: 46, r: 12, t: 14, b: 28 };
  const maxKm = 20;
  const lossTop = 40;
  const lossBottom = 160;
  const x = (km: number) => pad.l + (km / maxKm) * (W - pad.l - pad.r);
  const y = (db: number) => pad.t + ((db - lossTop) / (lossBottom - lossTop)) * (H - pad.t - pad.b);
  // x() turns a range into a place across the picture and y() a loss into a place down it.
  // Grid and axes.
  ctx.strokeStyle = rgba(con.ink, 0.1);
  ctx.fillStyle = rgba(con.muted);
  for (let km = 0; km <= maxKm; km += 5) {
    ctx.beginPath();
    ctx.moveTo(x(km), pad.t);
    ctx.lineTo(x(km), H - pad.b);
    ctx.stroke();
    ctx.fillText(`${km} km`, x(km) - 12, H - 10);
  }
  for (let db = lossTop; db <= lossBottom; db += 20) {
    ctx.beginPath();
    ctx.moveTo(pad.l, y(db));
    ctx.lineTo(W - pad.r, y(db));
    ctx.stroke();
    ctx.fillText(`${db} dB`, 4, y(db) + 4);
  }
  // The four curves: spreading alone, then the same with the sea's absorption at three pitches.
  const lines: { absorption: number; color: string; label: string; dash: number[] }[] = [
    { absorption: 0, color: rgba(con.muted), label: "spreading only", dash: [5, 4] },
    ...(
      [
        [1, rgba(con.teal)],
        [3.5, rgba(con.lime)],
        [25, rgba(con.coral)],
      ] as const
    ).map(([khz, color]) => ({
      absorption: thorpAbsorptionDbPerKm(khz),
      color,
      label: `${khz} kHz: + ${thorpAbsorptionDbPerKm(khz).toFixed(2)} dB per km`,
      dash: [],
    })),
  ];
  lines.forEach((line, i) => {
    ctx.strokeStyle = line.color;
    ctx.setLineDash(line.dash);
    ctx.lineWidth = 2;
    ctx.beginPath();
    // Loss at each range: spreading (20 log of the distance in metres), plus absorption for each kilometre.
    for (let k = 1; k <= 200; k++) {
      const km = (k / 200) * maxKm;
      const loss = Math.min(lossBottom, 20 * Math.log10(km * 1000) + line.absorption * km);
      k === 1 ? ctx.moveTo(x(km), y(loss)) : ctx.lineTo(x(km), y(loss));
    }
    ctx.stroke();
    // Legend, lower right (an empty corner: the low pitches sit above it, 25 kHz runs off below).
    const ly = y(106) + i * 17;
    const lx = W - pad.r - 210;
    ctx.beginPath();
    ctx.moveTo(lx, ly - 4);
    ctx.lineTo(lx + 22, ly - 4);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.lineWidth = 1;
    ctx.fillStyle = rgba(con.ink);
    ctx.fillText(line.label, lx + 28, ly);
  });
}

/**
 * Top-down sketch: your sub pointing up the page, the listening arc all
 * round, and the baffles (ACOUSTICS.baffleHalfWidthDeg either side of dead
 * astern) shaded where the sonar is deaf.
 */
function drawBaffles(s: SizedCanvas): void {
  const ctx = background(s);
  const { width: W, height: H } = s;
  const cx = W / 2;
  const cy = H / 2;
  const r = Math.min(W, H) / 2 - 22;
  const half = (ACOUSTICS.baffleHalfWidthDeg * Math.PI) / 180;
  // Canvas angles: 0 = east, measured clockwise; astern (down the page) = +90°.
  const astern = Math.PI / 2;
  ctx.fillStyle = rgba(con.teal, 0.12);
  ctx.beginPath();
  ctx.moveTo(cx, cy);
  ctx.arc(cx, cy, r, astern + half, astern - half + 2 * Math.PI);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = rgba(con.coral, 0.35);
  ctx.beginPath();
  ctx.moveTo(cx, cy);
  ctx.arc(cx, cy, r, astern - half, astern + half);
  ctx.closePath();
  ctx.fill();
  // Hull: a long rounded shape pointing up.
  ctx.fillStyle = rgba(con.player);
  ctx.beginPath();
  ctx.ellipse(cx, cy, 7, 30, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillRect(cx - 1.5, cy + 28, 3, 8);
  ctx.fillStyle = rgba(con.ink);
  ctx.textAlign = "center";
  ctx.fillText("bow (000 relative)", cx, cy - r - 6);
  ctx.fillText(
    `baffles: ${2 * ACOUSTICS.baffleHalfWidthDeg}° astern, about ${ACOUSTICS.baffleLossDb} dB deafer`,
    cx,
    cy + r + 16,
  );
  ctx.textAlign = "left";
  ctx.fillStyle = rgba(con.teal);
  ctx.fillText("sonar hears", cx + r * 0.45, cy - r * 0.55);
  ctx.textAlign = "start";
}

/**
 * The passive sonar equation as a staircase of bars, using the game's own
 * numbers for the fishing boat in the passing-ship scene (4 km away and
 * stopped): source level, minus transmission loss along the bent
 * paths, against the noise, plus the array and processing gains.
 */
function drawSonarBudget(s: SizedCanvas): void {
  const game = new Game(passingShipMission(), createRandom(FLICKER_SEED));
  const boat = game.world.getVessel("boat");
  const path = game.world.soundPath(game.own, boat);
  const sourceDb = boat.noiseSignature(game.world.water).broadbandDb;
  const lossDb = transmissionLossDb(path);
  const noiseDb = game.sonar.noiseBudget().totalDb;
  // The same sums the sonar does: what arrives, plus what the array and the averaging gain, against the
  // noise.
  const received = sourceDb - lossDb;
  const afterGains = received + ACOUSTICS.arrayGainDb + ACOUSTICS.processingGainDb;
  const excess = afterGains - noiseDb;

  const ctx = background(s);
  const { width: W, height: H } = s;
  const pad = { l: 14, r: 14, t: 26, b: 34 };
  // Choose a scale, in round tens of decibels, that holds every bar.
  const top = Math.ceil((sourceDb + 10) / 10) * 10;
  const bottom = Math.floor((Math.min(received, noiseDb) - 10) / 10) * 10;
  const y = (db: number) => pad.t + ((top - db) / (top - bottom)) * (H - pad.t - pad.b);
  const steps: { label: string; from: number; to: number; color: string }[] = [
    { label: `source ${sourceDb.toFixed(0)} dB`, from: bottom, to: sourceDb, color: rgba(con.neutral) },
    { label: `− path loss ${lossDb.toFixed(0)}`, from: received, to: sourceDb, color: rgba(con.coral) },
    {
      label: `+ gains ${ACOUSTICS.arrayGainDb + ACOUSTICS.processingGainDb}`,
      from: received,
      to: afterGains,
      color: rgba(con.teal),
    },
    { label: `noise ${noiseDb.toFixed(0)} dB`, from: bottom, to: noiseDb, color: rgba(con.muted) },
  ];
  // One bar for each step, side by side.
  const slot = (W - pad.l - pad.r) / steps.length;
  steps.forEach((step, i) => {
    const x0 = pad.l + i * slot + slot * 0.18;
    const w = slot * 0.64;
    ctx.fillStyle = step.color;
    ctx.globalAlpha = 0.75;
    ctx.fillRect(x0, y(Math.max(step.from, step.to)), w, Math.abs(y(step.from) - y(step.to)));
    ctx.globalAlpha = 1;
    ctx.fillStyle = rgba(con.ink);
    ctx.textAlign = "center";
    ctx.fillText(step.label, x0 + w / 2, H - 14);
  });
  // The signal level after gains, carried across to the noise bar.
  ctx.strokeStyle = rgba(con.lime);
  ctx.setLineDash([5, 4]);
  ctx.beginPath();
  ctx.moveTo(pad.l + 2 * slot, y(afterGains));
  ctx.lineTo(W - pad.r, y(afterGains));
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.fillStyle = rgba(con.lime);
  ctx.fillText(
    `signal excess ${excess >= 0 ? "+" : ""}${excess.toFixed(0)} dB: ${excess >= 0 ? "it shows on the waterfall" : "buried in noise"}`,
    W / 2,
    16,
  );
  ctx.textAlign = "start";
}
