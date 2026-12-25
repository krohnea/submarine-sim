/**
 * water-view.ts — the Water tab: what your water probes measured, as a graph.
 *
 * Plain-language summary:
 *   Depth runs down the side and sound speed (or temperature) along the
 *   bottom, the way real crews read a sound speed profile. The picked
 *   probe's line is bright, earlier probes are faint behind it, and your own
 *   depth is a dashed line across. A solid probe line was measured; a dashed
 *   one was calculated (a temperature probe measures temperature, and its
 *   sound speed is worked out from that). The key in the corner says so too. The graph never says where the layer is:
 *   reading that off the bend in the line is the player's job. Clicking the
 *   graph puts YOUR layer mark there (a solid line), and in missions that
 *   ask for the layer the mark can be reported.
 *
 *   It shows only what the probes sent back (src/sensors/water-probe.ts),
 *   never the hidden water itself. Marks last until the mission ends.
 */

import type { ProbeReading } from "../sensors/water-probe.ts";
import { trackCanvasSize, type SizedCanvas } from "../ui/canvas.ts";
import { rgba, sonar } from "../ui/theme.ts";
import type { Game } from "./game.ts";

/** What the graph can show across the bottom. */
export type WaterQuantity = "soundSpeed" | "temperature";

/** Depth shown by the "Top 200 m" view. */
export const SHALLOW_VIEW_METRES = 200;
/** Room for the labels: depths on the left, values along the bottom, a little above and to the right. */
const MARGIN = { left: 46, right: 14, top: 12, bottom: 34 };

/** Dashes of a calculated line, and how strong the lines of the probes not picked are drawn. */
const DASHES = [9, 5];
/** How strong the lines of the probes not picked are drawn (1 is full strength). */
const FAINT = 0.55;

/** A round step (1, 2 or 5 times a power of ten) that splits `span` into at most `most` parts. */
export function roundStep(span: number, most: number): number {
  const power = 10 ** Math.floor(Math.log10(span / most));
  return [1, 2, 5, 10].map((m) => m * power).find((step) => span / step <= most)!;
}

/** Did the probe measure this quantity itself, or was it calculated from what it did measure? */
export function lineSource(kind: ProbeReading["kind"], quantity: WaterQuantity): "measured" | "calculated" {
  return kind === quantity ? "measured" : "calculated";
}

/** The Water tab's graph: depth down, temperature or sound speed across, one line per probe. */
export class WaterView {
  /** The session it reads. */
  private currentGame: Game;
  /** Which probe is picked, by label (null = none launched yet). */
  selected: string | null = null;
  /** Which of the two is shown now. */
  quantity: WaterQuantity = "soundSpeed";
  /** Show only the top 200 m, where the layer usually is. */
  shallow = false;
  /** Your layer mark on each probe's graph (m), by probe label. */
  readonly marks = new Map<string, number>();
  /** Called after a click moved the layer mark. */
  onMark: () => void = () => {};
  /** The canvas it draws on, with its present size and drawing tools. */
  private readonly surface: SizedCanvas;

  /** Attach the graph to its canvas and listen for clicks on it. */
  constructor(canvas: HTMLCanvasElement, game: Game) {
    this.currentGame = game;
    this.surface = trackCanvasSize(canvas, () => this.draw());
    canvas.addEventListener("pointerdown", (e) => this.pressAt(e.offsetY));
  }

  /** The session it reads. Set it to start a new mission. */
  get game(): Game {
    return this.currentGame;
  }
  /** A new mission starts with an empty graph. */
  set game(game: Game) {
    this.currentGame = game;
    this.selected = null;
    this.marks.clear();
  }

  /** The picked probe's reading, or null. */
  reading(): ProbeReading | null {
    return this.game.probes.readings.find((r) => r.label === this.selected) ?? null;
  }

  /** Your layer mark on the picked probe's graph (m), or null. */
  get mark(): number | null {
    return this.selected === null ? null : (this.marks.get(this.selected) ?? null);
  }

  /** Can this probe's line be drawn? A sound-speed probe measures no temperature. */
  hasLine(r: ProbeReading): boolean {
    return r.samples.length > 1 && (this.quantity === "soundSpeed" || r.kind === "temperature");
  }

  /** Deepest depth on the graph (m): the deepest point any probe reached, or at least 200 m. */
  private bottomDepth(): number {
    if (this.shallow) return SHALLOW_VIEW_METRES;
    const deepest = Math.max(SHALLOW_VIEW_METRES, ...this.game.probes.readings.map((r) => r.samples.length));
    return Math.ceil(deepest / 50) * 50;
  }

  /** A depth in metres to a place down the canvas, in pixels. */
  private yOf(depth: number): number {
    return MARGIN.top + (depth / this.bottomDepth()) * (this.surface.height - MARGIN.top - MARGIN.bottom);
  }

  /** A click at a height on the graph (canvas pixels) puts the layer mark at that depth. */
  pressAt(sy: number): void {
    const r = this.reading();
    if (!r || r.samples.length < 2) return;
    const plotHeight = this.surface.height - MARGIN.top - MARGIN.bottom;
    const depth = Math.round(((sy - MARGIN.top) / plotHeight) * this.bottomDepth());
    // Only where this probe measured something.
    this.marks.set(r.label, Math.min(r.samples.length - 1, Math.max(0, depth)));
    this.onMark();
    this.draw();
  }

  /** Draw the graph: scales, probe lines, then your own depth and layer mark. */
  draw(): void {
    const { ctx, width, height } = this.surface;
    ctx.clearRect(0, 0, width, height);
    ctx.fillStyle = rgba(sonar.well);
    ctx.fillRect(0, 0, width, height);
    ctx.font = "12px 'IBM Plex Sans', system-ui, sans-serif";
    const picked = this.reading();
    const lines = this.game.probes.readings.filter((r) => this.hasLine(r));
    const bottom = this.bottomDepth();
    const right = width - MARGIN.right;
    const floor = height - MARGIN.bottom;

    // Depth scale.
    ctx.lineWidth = 1;
    const depthStep = roundStep(bottom, Math.max(3, (floor - MARGIN.top) / 45));
    for (let d = 0; d <= bottom; d += depthStep) {
      ctx.strokeStyle = rgba(sonar.muted, 0.2);
      ctx.beginPath();
      ctx.moveTo(MARGIN.left, this.yOf(d));
      ctx.lineTo(right, this.yOf(d));
      ctx.stroke();
      ctx.fillStyle = rgba(sonar.muted);
      ctx.textAlign = "right";
      ctx.fillText(`${d} m`, MARGIN.left - 6, this.yOf(d) + 4);
    }

    // No line to draw yet: say why.
    if (lines.length === 0) {
      ctx.textAlign = "center";
      ctx.fillStyle = rgba(sonar.muted);
      const words = !picked
        ? "No probe launched yet"
        : picked.kind === "soundSpeed" && this.quantity === "temperature"
          ? `${picked.label} measures sound speed only`
          : `${picked.label} is on its way to the surface…`;
      ctx.fillText(words, (MARGIN.left + right) / 2, height / 2);
    } else {
      this.drawLines(lines, bottom, right, floor);
    }

    // Your own depth, and your layer mark, right across the graph.
    const own = this.game.depthGauge.hullCentreDepth();
    if (own <= bottom) {
      ctx.setLineDash([5, 4]);
      this.across(own, right, rgba(sonar.player, 0.8), "Your depth");
      ctx.setLineDash([]);
    }
    if (this.mark !== null && this.mark <= bottom) {
      this.across(this.mark, right, rgba(sonar.lime), `Your layer mark ${this.mark} m`);
    }
  }

  /** The probes' lines and the scale along the bottom. */
  private drawLines(lines: ProbeReading[], bottom: number, right: number, floor: number): void {
    const { ctx } = this.surface;
    const value = (s: ProbeReading["samples"][number]) =>
      this.quantity === "temperature" ? s.temperature! : s.soundSpeed;
    // Find the smallest and largest value on show, so the scale fits them.
    let low = Infinity;
    let high = -Infinity;
    for (const r of lines) {
      for (const s of r.samples.slice(0, bottom + 1)) {
        low = Math.min(low, value(s));
        high = Math.max(high, value(s));
      }
    }
    // At least 2 units wide, so a probe that has only just started doesn't fill the graph with nothing.
    const pad = Math.max(1, (high - low) * 0.06);
    low -= pad;
    high += pad;
    const x = (v: number) => MARGIN.left + ((v - low) / (high - low)) * (right - MARGIN.left);

    const step = roundStep(high - low, Math.max(2, (right - MARGIN.left) / 90));
    ctx.textAlign = "center";
    for (let k = Math.ceil(low / step); k * step <= high; k++) {
      const v = k * step;
      ctx.strokeStyle = rgba(sonar.muted, 0.2);
      ctx.beginPath();
      ctx.moveTo(x(v), MARGIN.top);
      ctx.lineTo(x(v), floor);
      ctx.stroke();
      ctx.fillStyle = rgba(sonar.muted);
      ctx.fillText(step < 1 ? v.toFixed(1) : String(v), x(v), floor + 14);
    }
    ctx.fillText(
      this.quantity === "temperature" ? "Temperature (°C)" : "Sound speed (metres per second)",
      (MARGIN.left + right) / 2,
      floor + 29,
    );

    // The picked probe last, on top. Names already placed, so that no two are written over each other.
    const picked = this.reading();
    const names: { label: string; x: number; y: number; bright: boolean }[] = [];
    for (const r of [...lines.filter((l) => l !== picked), ...lines.filter((l) => l === picked)]) {
      const bright = r === picked;
      ctx.strokeStyle = rgba(sonar.teal, bright ? 1 : FAINT);
      ctx.lineWidth = bright ? 2.5 : 1.5;
      const source = lineSource(r.kind, this.quantity);
      ctx.setLineDash(source === "calculated" ? DASHES : []);
      ctx.beginPath();
      const shown = r.samples.slice(0, bottom + 1);
      shown.forEach((s, i) =>
        i === 0 ? ctx.moveTo(x(value(s)), this.yOf(s.depth)) : ctx.lineTo(x(value(s)), this.yOf(s.depth)),
      );
      ctx.stroke();
      ctx.setLineDash([]);
      // Name each line at its deep end, on the left, where the curve never runs, and above any name already there.
      const last = shown.at(-1)!;
      const wide = ctx.measureText(r.label).width;
      const nameX = Math.max(MARGIN.left + 2, x(value(last)) - wide - 8);
      let nameY = Math.max(MARGIN.top + 10, this.yOf(last.depth) - 4);
      while (names.some((n) => Math.abs(n.y - nameY) < 14 && Math.abs(n.x - nameX) < wide + 8) && nameY > 40)
        nameY -= 14;
      names.push({ label: r.label, x: nameX, y: nameY, bright });
    }
    // The names go on last, with an edge in the background colour, so they stay readable where a line passes.
    ctx.textAlign = "left";
    ctx.lineWidth = 4;
    ctx.lineJoin = "round";
    ctx.strokeStyle = rgba(sonar.well);
    for (const n of names) {
      ctx.strokeText(n.label, n.x, n.y);
      ctx.fillStyle = rgba(sonar.teal, n.bright ? 1 : 0.75);
      ctx.fillText(n.label, n.x, n.y);
    }
    ctx.lineWidth = 1;
    this.drawKey(lines, picked, right, floor);
  }

  /**
   * The key: each probe's line style, its kind, and whether this quantity was
   * measured or calculated. It sits in the lower right, which stays empty
   * because the curve swings to the left below the layer.
   */
  private drawKey(lines: ProbeReading[], picked: ProbeReading | null, right: number, floor: number): void {
    const { ctx } = this.surface;
    const sample = 30;
    const rows = lines.map((r) => {
      const source = lineSource(r.kind, this.quantity);
      const kind = r.kind === "temperature" ? "Temperature" : "Sound-Speed";
      return { r, source, text: `${r.label} ${kind} Probe: ${source}` };
    });
    // Place the key so that its longest line just fits.
    const left = right - 8 - sample - 8 - Math.max(...rows.map((row) => ctx.measureText(row.text).width));
    ctx.textAlign = "left";
    rows.forEach(({ r, source, text }, i) => {
      const y = floor - 14 - (rows.length - 1 - i) * 18;
      const bright = r === picked;
      ctx.strokeStyle = rgba(sonar.teal, bright ? 1 : FAINT);
      ctx.lineWidth = bright ? 2.5 : 1.5;
      ctx.setLineDash(source === "calculated" ? DASHES : []);
      ctx.beginPath();
      ctx.moveTo(left, y - 4);
      ctx.lineTo(left + sample, y - 4);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = rgba(sonar.teal, bright ? 1 : 0.75);
      ctx.fillText(text, left + sample + 8, y);
    });
    ctx.lineWidth = 1;
  }

  /** A line right across the graph at a depth, with its name at the left, where the graph's line seldom is. */
  private across(depth: number, right: number, colour: string, name: string): void {
    const { ctx } = this.surface;
    const y = this.yOf(depth);
    ctx.strokeStyle = colour;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(MARGIN.left, y);
    ctx.lineTo(right, y);
    ctx.stroke();
    ctx.fillStyle = colour;
    ctx.textAlign = "left";
    ctx.fillText(name, MARGIN.left + 6, y > MARGIN.top + 16 ? y - 5 : y + 14);
    ctx.lineWidth = 1;
  }
}
