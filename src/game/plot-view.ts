/**
 * plot-view.ts — the Plot tab: the time-bearing plot of one contact and the
 * target motion analysis (TMA) controls.
 *
 * Plain-language summary:
 *   The plot shows the picked contact's recorded bearings (dots) with time
 *   running down, newest at the top, like the waterfall. A contact on a
 *   steady course makes a smooth curve; a kink means it (or you) turned.
 *
 *   To find range, course and speed the player proposes a solution with
 *   the four controls: the contact's bearing and range now, and its course
 *   and speed. The line drawn over the dots is the bearing that solution
 *   would have produced at each moment, from where you thought you were.
 *   The fit score is how far, on average, the dots are from that line.
 *   "Legs" counts your own steady courses: with one leg many solutions fit
 *   equally well, which is why real crews turn to a second leg. The answer
 *   is a fitted track, never certain (contacts.ts explains the maths).
 *
 *   "Use This Solution" stores it on the contact, so the chart draws where
 *   the contact should be now and which way it is heading.
 */

import { trackCanvasSize, type SizedCanvas } from "../ui/canvas.ts";
import { rgba, ui } from "../ui/theme.ts";
import { bearingDiff, fitScore, legCount, ownAt, predictBearing, type Contact, type Solution } from "./contacts.ts";
import type { Game } from "./game.ts";

/** A bearing as three digits: 7 becomes "007°". */
const pad3 = (deg: number) => `${String(Math.round(((deg % 360) + 360) % 360) % 360).padStart(3, "0")}°`;

/** The Plot tab: the plot itself and the controls beside it. */
export class PlotView {
  /** The session it reads. Swapped when a new mission starts. */
  game: Game;
  /** The contact being worked on, by label. */
  selected: string | null = null;
  /** The solution being tried (not yet stored on the contact). */
  working: Solution | null = null;
  /** Called when the player stores or clears a solution (the log and charts redraw). */
  onSolution: () => void = () => {};
  /** The canvas it draws on, with its present size and drawing tools. */
  private readonly surface: SizedCanvas;
  /** The parts of the page this tab uses: controls, readouts and buttons. */
  private readonly el: {
    contact: HTMLSelectElement;
    bearing: HTMLInputElement;
    range: HTMLInputElement;
    course: HTMLInputElement;
    speed: HTMLInputElement;
    rangeOut: HTMLElement;
    courseOut: HTMLElement;
    speedOut: HTMLElement;
    fit: HTMLElement;
    legs: HTMLElement;
    use: HTMLButtonElement;
    clear: HTMLButtonElement;
    latest: HTMLButtonElement;
  };

  /** Find those parts, and connect each control to what it does. */
  constructor(canvas: HTMLCanvasElement, game: Game, root: Document = document) {
    this.game = game;
    const byId = <T extends HTMLElement>(id: string) => {
      const el = root.getElementById(id);
      if (!el) throw new Error(`Plot: missing #${id}`);
      return el as T;
    };
    this.el = {
      contact: byId("plot-contact"),
      bearing: byId("plot-bearing"),
      range: byId("plot-range"),
      course: byId("plot-course"),
      speed: byId("plot-speed"),
      rangeOut: byId("plot-range-out"),
      courseOut: byId("plot-course-out"),
      speedOut: byId("plot-speed-out"),
      fit: byId("plot-fit"),
      legs: byId("plot-legs"),
      use: byId("plot-use"),
      clear: byId("plot-clear"),
      latest: byId("plot-latest"),
    };
    this.surface = trackCanvasSize(canvas, () => this.draw());
    this.el.contact.addEventListener("change", () => this.select(this.el.contact.value || null));
    for (const input of [this.el.bearing, this.el.range, this.el.course, this.el.speed]) {
      input.addEventListener("input", () => this.readControls());
    }
    this.el.latest.addEventListener("click", () => this.startFromLatest());
    // "Use This Solution" stores a copy on the contact, so later changes here don't move it until you press again.
    this.el.use.addEventListener("click", () => {
      const c = this.contact();
      if (!c || !this.working) return;
      c.solution = { ...this.working };
      this.onSolution();
      this.refresh();
    });
    this.el.clear.addEventListener("click", () => {
      const c = this.contact();
      if (!c) return;
      c.solution = null;
      this.onSolution();
      this.refresh();
    });
  }

  /** The contact being worked on, or null. */
  contact(): Contact | null {
    return this.selected ? (this.game.contacts.byLabel(this.selected) ?? null) : null;
  }

  /** Pick a contact to work on (from the list or the contact log). */
  select(label: string | null): void {
    this.selected = label;
    const c = this.contact();
    this.working = c?.solution ? { ...c.solution } : null;
    if (c && !this.working) this.startFromLatest();
    this.writeControls();
    this.refresh();
  }

  /**
   * Start a fresh solution at the contact's latest bearing: 5 km out,
   * stopped. The player then adjusts range, course and speed.
   */
  startFromLatest(): void {
    const c = this.contact();
    const last = c?.bearings.at(-1);
    if (!c || !last) return;
    const keep = this.working;
    this.working = {
      timeSeconds: last.timeSeconds,
      bearingDeg: last.bearingDeg,
      rangeMetres: keep?.rangeMetres ?? 5_000,
      courseDeg: keep?.courseDeg ?? 0,
      speedKnots: keep?.speedKnots ?? 0,
    };
    this.writeControls();
    this.refresh();
  }

  /** Copy the four controls into the working solution, then redraw. */
  private readControls(): void {
    if (!this.working) return;
    const n = (i: HTMLInputElement) => Number(i.value);
    this.working.bearingDeg = ((n(this.el.bearing) % 360) + 360) % 360;
    this.working.rangeMetres = n(this.el.range) * 1000;
    this.working.courseDeg = n(this.el.course);
    this.working.speedKnots = n(this.el.speed);
    this.refresh();
  }

  /** Copy the working solution into the four controls. They are switched off when there is none. */
  private writeControls(): void {
    const w = this.working;
    for (const i of [this.el.bearing, this.el.range, this.el.course, this.el.speed]) i.disabled = !w;
    if (!w) return;
    this.el.bearing.value = w.bearingDeg.toFixed(1);
    this.el.range.value = (w.rangeMetres / 1000).toFixed(1);
    this.el.course.value = String(Math.round(w.courseDeg));
    this.el.speed.value = w.speedKnots.toFixed(1);
  }

  /** Rebuild the contact list, readouts and plot (call after the log changes). */
  refresh(): void {
    const contacts = this.game.contacts.contacts;
    // Rebuild the pick list only when the contacts have changed, so an open list isn't closed under the player's
    // hand.
    const options = ["", ...contacts.map((c) => c.label)];
    const current = [...this.el.contact.options].map((o) => o.value);
    if (current.join() !== options.join()) {
      this.el.contact.innerHTML = options
        .map(
          (l) =>
            `<option value="${l}">${l ? `${l} (${this.game.contacts.byLabel(l)!.classification})` : "pick a contact"}</option>`,
        )
        .join("");
    }
    if (this.selected && !this.game.contacts.byLabel(this.selected)) this.selected = null;
    this.el.contact.value = this.selected ?? "";

    const c = this.contact();
    const w = this.working;
    this.el.rangeOut.textContent = w ? `${(w.rangeMetres / 1000).toFixed(1)} km` : "-";
    this.el.courseOut.textContent = w ? pad3(w.courseDeg) : "-";
    this.el.speedOut.textContent = w ? `${w.speedKnots.toFixed(1)} kn` : "-";
    if (c && w) {
      const score = fitScore(c, w);
      this.el.fit.textContent = `${score.toFixed(1)}° average miss over ${c.bearings.length} bearings`;
    } else this.el.fit.textContent = c ? "no solution yet" : "pick a contact";
    // Say plainly whether range can be solved yet.
    const legs = c ? legCount(c) : 0;
    this.el.legs.textContent = !c
      ? "-"
      : legs >= 2
        ? `${legs} legs: range can be solved`
        : `${legs} leg: range can't be solved yet. Turn at least 20° to a new course, hold it a few minutes, and keep listening.`;
    this.el.use.disabled = !c || !w;
    this.el.clear.disabled = !c?.solution;
    this.el.latest.disabled = !c;
    this.draw();
  }

  /** Draw the time-bearing plot. */
  draw(): void {
    const { ctx, width, height } = this.surface;
    ctx.clearRect(0, 0, width, height);
    ctx.fillStyle = ui.plotPaper;
    ctx.fillRect(0, 0, width, height);
    const c = this.contact();
    ctx.font = "11px 'IBM Plex Sans', system-ui, sans-serif";
    ctx.fillStyle = ui.gridLabel;
    if (!c || c.bearings.length === 0) {
      ctx.fillText("Pick a contact to see its bearings over time.", 12, 20);
      return;
    }
    const recs = c.bearings;
    const last = recs.at(-1)!;
    // Bearings relative to the newest one, so a contact near north doesn't jump 360°.
    const rel = recs.map((r) => bearingDiff(r.bearingDeg, last.bearingDeg));
    const predicted = this.working
      ? recs.map((r) =>
          bearingDiff(predictBearing(this.working!, ownAt(c, this.working!.timeSeconds), r), last.bearingDeg),
        )
      : [];
    const all = [...rel, ...predicted.filter((p) => Math.abs(p) < 90)];
    const span = Math.max(4, Math.max(...all.map(Math.abs)) + 2);
    const t0 = recs[0].timeSeconds;
    const t1 = Math.max(this.game.world.timeSeconds, t0 + 60);
    const left = 36;
    const top = 16;
    const plotW = width - left - 10;
    const plotH = height - top - 22;
    // Turn a bearing (relative to the newest) into a place across, and a time into a place down.
    const xOf = (d: number) => left + ((d + span) / (2 * span)) * plotW;
    const yOf = (t: number) => top + ((t1 - t) / (t1 - t0)) * plotH;

    // Grid: bearing ticks every 1, 2, 5 or 10 degrees; time ticks every minute or five.
    ctx.strokeStyle = ui.gridLine;
    ctx.lineWidth = 1;
    const step = span > 40 ? 10 : span > 16 ? 5 : span > 8 ? 2 : 1;
    for (let d = -Math.floor(span / step) * step; d <= span; d += step) {
      const x = xOf(d);
      ctx.beginPath();
      ctx.moveTo(x, top);
      ctx.lineTo(x, top + plotH);
      ctx.stroke();
      ctx.fillText(pad3(last.bearingDeg + d), x - 14, height - 6);
    }
    const tStep = t1 - t0 > 1200 ? 300 : 60;
    for (let t = Math.ceil(t0 / tStep) * tStep; t <= t1; t += tStep) {
      const y = yOf(t);
      ctx.beginPath();
      ctx.moveTo(left, y);
      ctx.lineTo(left + plotW, y);
      ctx.stroke();
      ctx.fillText(`${Math.floor(t / 60)}m`, 4, y + 4);
    }

    // Recorded bearings.
    ctx.fillStyle = rgba(ui.teal, 0.9);
    // With a long record, draw only some of the dots: more than 600 would sit on top of each other.
    const every = Math.max(1, Math.floor(recs.length / 600));
    for (let i = 0; i < recs.length; i += every) ctx.fillRect(xOf(rel[i]) - 1.5, yOf(recs[i].timeSeconds) - 1.5, 3, 3);

    // The working solution's bearings.
    if (predicted.length) {
      ctx.strokeStyle = rgba(ui.lime, 0.95);
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      // Lift the pen where the line runs off the side of the plot.
      let pen = false;
      for (let i = 0; i < recs.length; i += every) {
        const d = predicted[i];
        if (Math.abs(d) > span) {
          pen = false;
          continue;
        }
        const [x, y] = [xOf(d), yOf(recs[i].timeSeconds)];
        if (pen) ctx.lineTo(x, y);
        else ctx.moveTo(x, y);
        pen = true;
      }
      ctx.stroke();
    }
    ctx.fillStyle = ui.gridLabel;
    ctx.fillText(`${c.label}: dots = bearings heard, line = your solution. Newest at top.`, left, 11);
  }
}
