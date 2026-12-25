/**
 * debrief-view.ts — the Debrief after a mission: your chart beside the truth,
 * with a timeline replay.
 *
 * Plain-language summary:
 *   When a mission ends, the Debrief shows what really happened. One map,
 *   two ways to look at it (switch with "Your Chart" / "True Map"):
 *     - Your chart: what you had to work with. The charted seafloor (with its
 *       gaps), where you THOUGHT you were (dead reckoning), your bearing
 *       lines, your contacts' bearings and solutions, your plotting marks,
 *       search areas, water probes and reports.
 *     - True map: the real seafloor (optionally coloured by bottom type),
 *       rocks your chart didn't show, wrecks, and every vessel's real track.
 *       Your own marks and dead-reckoning track are drawn on top, fainter,
 *       so you can see how far off they were, and each contact's label sits
 *       on the vessel it really was (see replay.ts).
 *   The timeline below the map replays the mission: drag it, or press Play.
 *   Everything shown is only up to the chosen moment.
 *
 *   It reuses the proofing suite's map drawing (seafloor picture, rocks,
 *   wrecks, vessel arrows, scale) but none of its developer tools. Nothing
 *   is saved: the Debrief reads the finished mission still held in the tab.
 */

import { BOTTOM_TYPES } from "../world/index.ts";
import { TRACK_INTERVAL_SECONDS } from "../sensors/navigation.ts";
import { trackCanvasSize, type SizedCanvas } from "../ui/canvas.ts";
import { renderBathymetry } from "../ui/bathymetry.ts";
import { BOTTOM_COLORS } from "../ui/palette.ts";
import { onThemeChange, rgba, sideRgb, ui } from "../ui/theme.ts";
import {
  drawRain,
  drawScaleAndNorth,
  drawSeaLife,
  drawUnchartedRocks,
  drawVesselMarker,
  drawWrecks,
} from "../ui/map-layers.ts";
import { drawPlotMarks, drawProbeMarks, type PlotState } from "./plot-marks.ts";
import { solutionPosition, type Contact } from "./contacts.ts";
import { identifyContacts, positionAt, trackUpTo, trueTrack, type ContactTruth, type RecordedTrack } from "./replay.ts";
import type { Game } from "./game.ts";

/** Which map the Debrief shows. */
export type DebriefMode = "chart" | "truth";

/** Replay speeds offered (mission seconds per real second). */
export const REPLAY_SPEEDS = [30, 60, 120] as const;

/** Resolution of the cached seafloor pictures. */
const MAP_RESOLUTION = 720;

/** Element ids the Debrief uses (all in src/game/index.html). */
const IDS = {
  canvas: "debrief-map",
  chartButton: "debrief-chart",
  truthButton: "debrief-truth",
  bottom: "debrief-bottom",
  bottomLabel: "debrief-bottom-label",
  play: "debrief-play",
  time: "debrief-time",
  clock: "debrief-clock",
  speed: "debrief-speed",
  help: "debrief-map-help",
  contacts: "debrief-contacts",
  hover: "debrief-hover",
  key: "debrief-key",
} as const;

/** Find a part of the page by its id. */
function el<T extends HTMLElement = HTMLElement>(id: string): T {
  return document.getElementById(id) as T;
}

/** Mission time as h:mm:ss. */
function clockText(seconds: number): string {
  const s = Math.max(0, Math.round(seconds));
  return `${Math.floor(s / 3600)}:${String(Math.floor(s / 60) % 60).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;
}

/** The Debrief screen: the map, the replay controls and the table of contacts. */
export class DebriefView {
  /** The finished mission, or null before one is shown. */
  private game: Game | null = null;
  /** The marks and search areas you drew. */
  private plot: PlotState | null = null;
  /** What each of your contacts really was, worked out when the Debrief opens. */
  private truths: ContactTruth[] = [];
  /** Your chart, or the true map. */
  mode: DebriefMode = "truth";
  /** Colour the true map by what the seafloor is made of. */
  showBottomType = false;
  /** The replay moment, in mission seconds. */
  timeSeconds = 0;
  /** When the mission ended, simulated seconds. */
  private endSeconds = 0;
  /** Mission seconds replayed in each real second. */
  private speed: number = REPLAY_SPEEDS[1];
  /** True while the replay is running. */
  private playing = false;
  /** Real time of the last replay frame, milliseconds. */
  private lastFrame = 0;
  /** The canvas it draws on, with its present size and drawing tools. */
  private readonly surface: SizedCanvas;
  /** Picture of the charted seafloor, drawn once and reused. */
  private readonly chartImage = document.createElement("canvas");
  /** Picture of the real seafloor, drawn once and reused. */
  private readonly truthImage = document.createElement("canvas");

  /** Connect the buttons, slider and map to this screen. */
  constructor() {
    const canvas = el<HTMLCanvasElement>(IDS.canvas);
    this.surface = trackCanvasSize(canvas, () => this.draw());
    el(IDS.chartButton).addEventListener("click", () => this.setMode("chart"));
    el(IDS.truthButton).addEventListener("click", () => this.setMode("truth"));
    el<HTMLInputElement>(IDS.bottom).addEventListener("change", (e) => {
      this.showBottomType = (e.target as HTMLInputElement).checked;
      this.renderKey();
      this.renderTruth();
      this.draw();
    });
    // Dragging the time slider stops the replay and jumps to that moment.
    el<HTMLInputElement>(IDS.time).addEventListener("input", (e) => {
      this.pause();
      this.setTime(Number((e.target as HTMLInputElement).value));
    });
    el(IDS.play).addEventListener("click", () => (this.playing ? this.pause() : this.play()));
    el<HTMLSelectElement>(IDS.speed).addEventListener("change", (e) => {
      this.speed = Number((e.target as HTMLSelectElement).value);
    });
    canvas.addEventListener("mousemove", (e) => this.describe(e.offsetX, e.offsetY));
    canvas.addEventListener("mouseleave", () => (el(IDS.hover).textContent = "\u00a0"));
    // Light/dark switch: repaint both seafloor pictures and the colour words in the help line.
    onThemeChange(() => {
      if (!this.game) return;
      this.renderChartImage();
      this.renderTruth();
      this.setMode(this.mode);
    });
  }

  /** Draw the charted seafloor into its picture. */
  private renderChartImage(): void {
    if (!this.game) return;
    renderBathymetry(this.chartImage, this.game.world.chartTerrain, {
      resolution: MAP_RESOLUTION,
      brightness: ui.chartBrightness,
      depthStops: ui.depthStops,
      land: ui.land,
      coast: ui.coast,
    });
  }

  /** Show a finished mission. Starts at the end, on the true map. */
  show(game: Game, plot: PlotState): void {
    this.pause();
    this.game = game;
    this.plot = plot;
    // Rounded up so the winning report (made a fraction of a second before) is included at the end.
    this.endSeconds = Math.ceil(game.world.timeSeconds);
    this.timeSeconds = this.endSeconds;
    this.truths = identifyContacts(game.contacts.contacts, game.world);
    this.renderChartImage();
    this.renderTruth();
    const slider = el<HTMLInputElement>(IDS.time);
    slider.min = String(Math.floor(game.world.historyStartSeconds));
    slider.max = String(this.endSeconds);
    slider.step = "1";
    slider.value = String(this.endSeconds);
    this.renderContacts();
    this.setMode("truth");
  }

  /** Stop the replay (called when the Debrief closes, too). */
  pause(): void {
    this.playing = false;
    el(IDS.play).textContent = "Play";
  }

  /** Run the replay. Each screen frame moves the clock on by the real time passed, times the replay speed. */
  private play(): void {
    if (!this.game) return;
    // Playing from the end starts again from the beginning.
    if (this.timeSeconds >= this.endSeconds) this.setTime(Number(el<HTMLInputElement>(IDS.time).min));
    this.playing = true;
    el(IDS.play).textContent = "Pause";
    this.lastFrame = performance.now();
    const step = (now: number) => {
      if (!this.playing) return;
      const dt = Math.min(0.25, (now - this.lastFrame) / 1000);
      this.lastFrame = now;
      this.setTime(Math.min(this.endSeconds, this.timeSeconds + dt * this.speed));
      if (this.timeSeconds >= this.endSeconds) this.pause();
      else requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  }

  /** Move the replay to a moment: slider, clock and map together. */
  private setTime(t: number): void {
    this.timeSeconds = t;
    el<HTMLInputElement>(IDS.time).value = String(Math.round(t));
    el(IDS.clock).textContent = clockText(t);
    this.draw();
  }

  /** Show your chart or the true map, and change the help line to suit. */
  private setMode(mode: DebriefMode): void {
    this.mode = mode;
    el(IDS.chartButton).setAttribute("aria-pressed", String(mode === "chart"));
    el(IDS.truthButton).setAttribute("aria-pressed", String(mode === "truth"));
    el(IDS.bottomLabel).hidden = mode !== "truth";
    this.renderKey();
    el(IDS.help).textContent =
      mode === "chart"
        ? `Your chart: the charted seafloor, where you thought you were (${ui.ownName}), your bearing lines, contacts and plotting marks. This is all you had to go on.`
        : `The truth: the real seafloor, rocks missing from your chart (dashed rings), wrecks (${ui.goldName}), every vessel's real track (you in ${ui.ownName}, the enemy in coral, civilian ships in blue)${this.game?.world.seaLife.length ? ", sea life and rain showers" : ""}. Your own plot is drawn faintly on top.`;
    this.setTime(this.timeSeconds);
  }

  /** The colour key for bottom types, shown only while they are coloured in. */
  private renderKey(): void {
    const key = el(IDS.key);
    key.replaceChildren();
    key.hidden = !(this.mode === "truth" && this.showBottomType);
    for (const type of BOTTOM_TYPES) {
      const swatch = document.createElement("span");
      swatch.className = "swatch";
      swatch.style.background = `rgb(${BOTTOM_COLORS[type.id].join(",")})`;
      const item = document.createElement("span");
      item.append(swatch, ` ${type.name}`);
      key.append(item);
    }
  }

  /** Draw the real seafloor into its picture. */
  private renderTruth(): void {
    if (!this.game) return;
    renderBathymetry(this.truthImage, this.game.world.terrain, {
      resolution: MAP_RESOLUTION,
      showBottomType: this.showBottomType,
      depthStops: ui.depthStops,
      land: ui.land,
      coast: ui.coast,
    });
  }

  /** The table under the map: each contact, what you called it, and what it really was. */
  private renderContacts(): void {
    const box = el(IDS.contacts);
    const contacts = this.game?.contacts.contacts ?? [];
    box.replaceChildren();
    if (contacts.length === 0) {
      const p = document.createElement("p");
      p.className = "sub";
      p.textContent = "You logged no contacts this time.";
      box.append(p);
      return;
    }
    // The heading row, then one row for each contact.
    const table = document.createElement("table");
    table.className = "debrief-table";
    const head = table.createTHead().insertRow();
    for (const h of ["Contact", "You called it", "It really was"]) {
      const th = document.createElement("th");
      th.textContent = h;
      head.append(th);
    }
    const body = table.createTBody();
    contacts.forEach((c, i) => {
      const truth = this.truths[i];
      const row = body.insertRow();
      row.insertCell().textContent = c.label;
      row.insertCell().textContent = c.classification;
      // Three answers are possible: it matched a vessel, it matched nothing, or there were too few bearings to say.
      row.insertCell().textContent = truth?.vesselName
        ? `${truth.vesselName} (bearings within ${truth.medianMissDeg!.toFixed(1)}°)`
        : truth?.medianMissDeg != null
          ? `Nothing: no vessel or animal within ${truth.medianMissDeg.toFixed(0)}° of its bearings`
          : "Not enough bearings to tell";
    });
    box.append(table);
  }

  /** Map metres to canvas pixels. North is up, so the up-down direction is turned over. */
  private toScreen = (p: { x: number; y: number }): [number, number] => {
    const size = this.game!.world.terrain.sizeMetres;
    return [(p.x / size) * this.surface.width, (1 - p.y / size) * this.surface.height];
  };

  /**
   * Hover text: map position, and on the true map the real and charted depth
   * and bottom type, for a point of the map (canvas pixels). Mouse hover and
   * the keyboard pointer (keyboard.ts) both use it.
   */
  describe(sx: number, sy: number): void {
    if (!this.game) return;
    const w = this.game.world;
    const size = w.terrain.sizeMetres;
    const x = (sx / this.surface.width) * size;
    const y = (1 - sy / this.surface.height) * size;
    if (!w.terrain.contains(x, y)) return;
    const where = `${(x / 1000).toFixed(1)} km E, ${(y / 1000).toFixed(1)} km N`;
    const chart = w.chartTerrain.depthAt(x, y);
    el(IDS.hover).textContent =
      this.mode === "chart"
        ? `${where} · ${chart > 0 ? `chart depth ${chart.toFixed(0)} m` : "land"}`
        : chart <= 0
          ? `${where} · land, ${(-chart).toFixed(0)} m above the sea`
          : `${where} · real seafloor ${(w.terrain.depthAt(x, y) - w.terrain.tideMetres).toFixed(0)} m at low water, chart says ${chart.toFixed(0)} m · ${BOTTOM_TYPES[w.terrain.bottomTypeAt(x, y)].name}`;
  }

  /** Draw the map at the replay moment. */
  draw(): void {
    const game = this.game;
    const { ctx, width, height } = this.surface;
    ctx.clearRect(0, 0, width, height);
    if (!game || width === 0) return;
    const size = game.world.terrain.sizeMetres;
    const t = this.timeSeconds;
    const truth = this.mode === "truth";
    ctx.imageSmoothingEnabled = true;
    ctx.drawImage(truth ? this.truthImage : this.chartImage, 0, 0, width, height);
    this.drawGrid(size);

    if (truth) {
      drawUnchartedRocks(ctx, game.world, this.toScreen, width / size);
      drawWrecks(ctx, game.world, this.toScreen);
    }
    // Your own plot: full strength on your chart, faint over the truth.
    ctx.save();
    ctx.globalAlpha = truth ? 0.55 : 1;
    this.drawPlayerPlot(game, t);
    ctx.restore();
    if (truth) this.drawTrueVessels(game, t);
    drawScaleAndNorth(ctx, width, size);
  }

  /** Kilometre grid lines with their numbers. */
  private drawGrid(size: number): void {
    const { ctx, width, height } = this.surface;
    ctx.save();
    ctx.strokeStyle = ui.gridLine;
    ctx.fillStyle = ui.gridLabel;
    ctx.font = "11px system-ui, sans-serif";
    ctx.lineWidth = 1;
    // Lines every 2 km, or every 4 km on a narrow screen.
    const stepKm = width < 420 ? 4 : 2;
    for (let km = stepKm; km < size / 1000; km += stepKm) {
      const [x, y] = this.toScreen({ x: km * 1000, y: km * 1000 });
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, height);
      ctx.moveTo(0, y);
      ctx.lineTo(width, y);
      ctx.stroke();
      ctx.fillText(`${km}`, x + 3, height - 4);
      ctx.fillText(`${km}`, 3, y - 3);
    }
    ctx.restore();
  }

  /** Everything you drew or worked out, up to time t. */
  private drawPlayerPlot(game: Game, t: number): void {
    const { ctx, width } = this.surface;
    const line = (x: number, y: number, bearingDeg: number, lengthMetres: number) => {
      const b = (bearingDeg * Math.PI) / 180;
      const [ax, ay] = this.toScreen({ x, y });
      const [bx, by] = this.toScreen({ x: x + Math.sin(b) * lengthMetres, y: y + Math.cos(b) * lengthMetres });
      ctx.beginPath();
      ctx.moveTo(ax, ay);
      ctx.lineTo(bx, by);
      ctx.stroke();
    };

    // Bearing lines you marked by hand.
    ctx.strokeStyle = rgba(ui.lime, 0.7);
    ctx.lineWidth = 1;
    for (const m of game.mission.marks) if (m.timeSeconds <= t) line(m.fromX, m.fromY, m.bearingDeg, 12_000);

    // Your plotting marks and search areas.
    if (this.plot) {
      const visible: PlotState = {
        ...this.plot,
        marks: this.plot.marks.filter((m) => m.timeSeconds <= t),
        draftArea: null,
        moving: null,
      };
      drawPlotMarks(ctx, visible, (x, y) => this.toScreen({ x, y }), true);
    }

    drawProbeMarks(
      ctx,
      game.probes.readings.filter((p) => p.launchedSeconds <= t),
      (x, y) => this.toScreen({ x, y }),
    );

    // Contacts: latest bearing heard by time t, and the solution (if one was set by then).
    for (const c of game.contacts.contacts) this.drawContactPlot(c, t, line);

    // Reports.
    ctx.strokeStyle = rgba(ui.ink, 0.8);
    ctx.lineWidth = 1.5;
    for (const r of game.mission.reports) {
      if (r.timeSeconds > t) continue;
      const [rx, ry] = this.toScreen(r);
      ctx.beginPath();
      if (r.found) {
        ctx.strokeStyle = rgba(ui.coral);
        ctx.arc(rx, ry, 7, 0, Math.PI * 2);
      } else {
        ctx.moveTo(rx - 4, ry - 4);
        ctx.lineTo(rx + 4, ry + 4);
        ctx.moveTo(rx + 4, ry - 4);
        ctx.lineTo(rx - 4, ry + 4);
      }
      ctx.stroke();
    }

    // Where you thought you were.
    const dr: RecordedTrack = {
      points: game.navigation.track,
      startSeconds: 0,
      intervalSeconds: TRACK_INTERVAL_SECONDS,
    };
    const path = trackUpTo(dr, t);
    ctx.strokeStyle = rgba(ui.own, 0.6);
    ctx.lineWidth = 1.5;
    ctx.setLineDash([5, 4]);
    this.polyline(path);
    ctx.setLineDash([]);
    // The marker goes at your estimated position at this moment (or at the end of the line so far).
    const now =
      positionAt(dr, t) ?? (path.length ? { ...path[path.length - 1], headingDeg: game.own.headingDeg } : null);
    if (now) {
      const [x, y] = this.toScreen(now);
      drawVesselMarker(
        ctx,
        x,
        y,
        "headingDeg" in now ? now.headingDeg : 0,
        rgba(ui.own),
        this.mode === "chart" ? "You (estimated)" : "",
        width,
      );
    }
  }

  /** One contact as you knew it at time t: its latest bearing line, and where your solution puts it. */
  private drawContactPlot(c: Contact, t: number, line: (x: number, y: number, b: number, len: number) => void): void {
    const { ctx } = this.surface;
    const heard = c.bearings.filter((r) => r.timeSeconds <= t);
    const last = heard.at(-1);
    if (!last) return;
    ctx.save();
    ctx.strokeStyle = rgba(ui.teal, 0.8);
    ctx.fillStyle = rgba(ui.teal);
    ctx.lineWidth = 1.2;
    // A bearing gives a direction but no range, so it is drawn as a line 3 km long, not a point.
    line(last.ownX, last.ownY, last.bearingDeg, 3_000);
    const b = (last.bearingDeg * Math.PI) / 180;
    const [lx, ly] = this.toScreen({ x: last.ownX + Math.sin(b) * 3_000, y: last.ownY + Math.cos(b) * 3_000 });
    ctx.font = "600 11px system-ui, sans-serif";
    ctx.fillText(c.label, lx + 4, ly - 4);
    const s = c.solution;
    if (s && s.timeSeconds <= t) {
      // A solution is measured from where you thought you were when you made it.
      const anchor = c.bearings.reduce((a, r) =>
        Math.abs(r.timeSeconds - s.timeSeconds) < Math.abs(a.timeSeconds - s.timeSeconds) ? r : a,
      );
      const p = solutionPosition(s, { x: anchor.ownX, y: anchor.ownY }, t);
      const [sx, sy] = this.toScreen(p);
      ctx.beginPath();
      ctx.arc(sx, sy, 5, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillText(`${c.label} solution`, sx + 7, sy + 12);
    }
    ctx.restore();
  }

  /** Every vessel's real track up to t, its arrow at t, and the contact labels you gave it. */
  private drawTrueVessels(game: Game, t: number): void {
    const { ctx, width } = this.surface;
    const perMetre = width / game.world.terrain.sizeMetres;
    drawRain(ctx, game.world, this.toScreen, perMetre, t);
    const labelled = (id: string, name: string) => {
      const labels = this.truths.filter((tr) => tr.vesselId === id).map((tr) => tr.label);
      return labels.length ? `${name} = ${labels.join(", ")}` : name;
    };
    drawSeaLife(ctx, game.world, this.toScreen, perMetre, (id) => positionAt(trueTrack(game.world, id), t), labelled);
    for (const v of game.world.vessels) {
      // The track so far, coloured by whose vessel it is.
      const track = trueTrack(game.world, v.id);
      const color = rgba(sideRgb(v.side));
      ctx.strokeStyle = rgba(sideRgb(v.side), 0.7);
      ctx.lineWidth = 1.5;
      this.polyline(trackUpTo(track, t));
      const p = positionAt(track, t);
      if (!p) continue;
      // Add the labels you gave it, so you can see which of your contacts this was.
      const labels = this.truths.filter((tr) => tr.vesselId === v.id).map((tr) => tr.label);
      const name = v.side === "player" ? "You (really)" : v.name;
      const said = labels.length ? ` = ${labels.join(", ")}` : "";
      const size = game.world.terrain.sizeMetres;
      if (p.x < 0 || p.y < 0 || p.x > size || p.y > size) {
        // Ships may sail beyond the operating area: pin them to the edge, pointing the way they're heading.
        const edge = { x: Math.min(size, Math.max(0, p.x)), y: Math.min(size, Math.max(0, p.y)) };
        const [ex, ey] = this.toScreen(edge);
        const awayKm = Math.hypot(p.x - edge.x, p.y - edge.y) / 1000;
        ctx.save();
        ctx.globalAlpha = 0.8;
        drawVesselMarker(
          ctx,
          ex,
          ey,
          p.headingDeg,
          color,
          `${name}${said} · ${awayKm.toFixed(1)} km off the map`,
          width,
        );
        ctx.restore();
        continue;
      }
      const [x, y] = this.toScreen(p);
      drawVesselMarker(ctx, x, y, p.headingDeg, color, `${name}${said} · ${p.depth.toFixed(0)} m`, width);
    }
  }

  /** Draw a joined-up line through map points. */
  private polyline(points: { x: number; y: number }[]): void {
    if (points.length < 2) return;
    const { ctx } = this.surface;
    ctx.beginPath();
    points.forEach((p, i) => {
      const [x, y] = this.toScreen(p);
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    });
    ctx.stroke();
  }
}
