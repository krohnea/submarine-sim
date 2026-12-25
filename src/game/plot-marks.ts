/**
 * plot-marks.ts — the marks a player plots on the chart by hand, and how
 * they are drawn.
 *
 * Plain-language summary:
 *   Real navigators keep a working plot with standard symbols (Bowditch,
 *   The American Practical Navigator, ch. 9, "Dead Reckoning":
 *   https://thenauticalalmanac.com/2019_Bowditch-_American_Practical_Navigator/Volume-_1/04-%20Part%202-%20Piloting/Chapter%209-%20Dead%20Reckoning.pdf):
 *     - a FIX (a position you are sure of): small circle, time beside it
 *     - a DR (dead-reckoning) position: half circle, time beside it
 *     - an EP (estimated position): small square, time beside it
 *   We add two working marks of our own:
 *     - a SUSPECTED OBJECT: a cross with a short note, for an echo or a
 *       sound to come back to
 *     - a SEARCH AREA: a shape the player draws from the brief and works
 *       through
 *   Water probes are marked too (P1, P2...), by the game: a small diamond
 *   where you thought you were when you launched each one.
 *   Marks are kept only in the open tab (never saved) and carry over into
 *   the Debrief at the end of the mission.
 */

import type { ProbeReading } from "../sensors/water-probe.ts";
import { rgba, ui } from "../ui/theme.ts";

/** The kinds of mark: a fix, a dead reckoning position, an estimated position, or a suspected object. */
export type PlotMarkKind = "fix" | "dr" | "ep" | "object";

/** One mark on the chart. x and y are metres east and north of the map's south-west corner. */
export interface PlotMark {
  kind: PlotMarkKind;
  x: number;
  y: number;
  /** Mission time when it was plotted (shown as HHMM, as navigators write it). */
  timeSeconds: number;
  /** Short note (suspected objects). */
  note: string;
}

/** A player-drawn search area: the corners, in order. */
export interface SearchArea {
  points: { x: number; y: number }[];
}

/** What a click on the chart does. */
export type ChartTool = "pin" | PlotMarkKind | "area" | "move" | "erase";

/** Everything the player has drawn on the chart by hand. */
export interface PlotState {
  marks: PlotMark[];
  areas: SearchArea[];
  /** A search area being drawn (corners so far), or null. */
  draftArea: SearchArea | null;
  /** In the Move tool: the mark picked up, waiting for its new place. */
  moving: PlotMark | null;
  tool: ChartTool;
  /** The note given to the next suspected-object mark. */
  nextNote: string;
}

/** A clean chart with nothing drawn on it, for the start of a mission. */
export function emptyPlotState(): PlotState {
  return { marks: [], areas: [], draftArea: null, moving: null, tool: "pin", nextNote: "" };
}

/** Mission time written the navigator's way: four digits, hours then minutes ("0412" = 4 h 12 min). */
export function plotTime(seconds: number): string {
  const m = Math.floor(seconds / 60);
  return `${String(Math.floor(m / 60)).padStart(2, "0")}${String(m % 60).padStart(2, "0")}`;
}

/** The mark nearest a map point, within `withinMetres`, or null. */
export function nearestMark(state: PlotState, x: number, y: number, withinMetres: number): PlotMark | null {
  let best: PlotMark | null = null;
  let bestD = withinMetres;
  for (const m of state.marks) {
    const d = Math.hypot(m.x - x, m.y - y);
    if (d <= bestD) {
      best = m;
      bestD = d;
    }
  }
  return best;
}

/** The search area with a corner nearest a map point, within `withinMetres`, or null. */
export function nearestArea(state: PlotState, x: number, y: number, withinMetres: number): SearchArea | null {
  let best: SearchArea | null = null;
  let bestD = withinMetres;
  for (const a of state.areas) {
    for (const p of a.points) {
      const d = Math.hypot(p.x - x, p.y - y);
      if (d <= bestD) {
        best = a;
        bestD = d;
      }
    }
  }
  return best;
}

/**
 * Apply a click at map point (x, y) with the current tool. Returns true if
 * the click was used (the "pin" tool is handled by the chart itself).
 */
export function applyTool(state: PlotState, x: number, y: number, now: number, pickMetres: number): boolean {
  switch (state.tool) {
    case "pin":
      return false;
    case "fix":
    case "dr":
    case "ep":
      state.marks.push({ kind: state.tool, x, y, timeSeconds: now, note: "" });
      return true;
    case "object":
      state.marks.push({ kind: "object", x, y, timeSeconds: now, note: state.nextNote.trim() });
      return true;
    // Each click adds one corner. finishArea() closes the shape.
    case "area":
      if (!state.draftArea) state.draftArea = { points: [] };
      state.draftArea.points.push({ x, y });
      return true;
    // First click picks a mark up, second click puts it down.
    case "move":
      if (state.moving) {
        state.moving.x = x;
        state.moving.y = y;
        state.moving = null;
      } else {
        state.moving = nearestMark(state, x, y, pickMetres);
      }
      return true;
    // Take away the nearest mark, or the nearest search area if no mark is close.
    case "erase": {
      const mark = nearestMark(state, x, y, pickMetres);
      if (mark) state.marks.splice(state.marks.indexOf(mark), 1);
      else {
        const area = nearestArea(state, x, y, pickMetres);
        if (area) state.areas.splice(state.areas.indexOf(area), 1);
      }
      return true;
    }
  }
}

/** Close the search area being drawn (needs at least 3 corners). */
export function finishArea(state: PlotState): boolean {
  const d = state.draftArea;
  state.draftArea = null;
  if (!d || d.points.length < 3) return false;
  state.areas.push(d);
  return true;
}

/** Draw a small diamond where each water probe was launched (your estimated position), with its label. */
export function drawProbeMarks(
  ctx: CanvasRenderingContext2D,
  probes: readonly ProbeReading[],
  toScreen: (x: number, y: number) => [number, number],
): void {
  ctx.save();
  ctx.strokeStyle = ctx.fillStyle = rgba(ui.teal, 0.95);
  ctx.lineWidth = 1.5;
  ctx.font = "11px 'IBM Plex Sans', system-ui, sans-serif";
  for (const p of probes) {
    const [sx, sy] = toScreen(p.estimatedX, p.estimatedY);
    ctx.beginPath();
    ctx.moveTo(sx, sy - 5);
    ctx.lineTo(sx + 5, sy);
    ctx.lineTo(sx, sy + 5);
    ctx.lineTo(sx - 5, sy);
    ctx.closePath();
    ctx.stroke();
    ctx.fillText(p.label, sx + 8, sy + 12);
  }
  ctx.restore();
}

/**
 * Draw every plot mark and search area. `toScreen` turns map metres into
 * canvas pixels; `labels` adds the time and notes (the detailed chart).
 */
export function drawPlotMarks(
  ctx: CanvasRenderingContext2D,
  state: PlotState,
  toScreen: (x: number, y: number) => [number, number],
  labels: boolean,
): void {
  // Colours follow dark/light mode (theme.ts); read at draw time.
  const LIME = rgba(ui.lime, 0.95);
  const SAND = rgba(ui.sand, 0.95);
  ctx.save();
  ctx.lineWidth = 1.5;
  ctx.font = "11px 'IBM Plex Sans', system-ui, sans-serif";

  // Search areas: dashed sand outline, light fill.
  const shape = (a: SearchArea, closed: boolean) => {
    ctx.beginPath();
    a.points.forEach((p, i) => {
      const [sx, sy] = toScreen(p.x, p.y);
      if (i === 0) ctx.moveTo(sx, sy);
      else ctx.lineTo(sx, sy);
    });
    if (closed) ctx.closePath();
  };
  ctx.setLineDash([5, 4]);
  ctx.strokeStyle = SAND;
  ctx.fillStyle = rgba(ui.sand, 0.08);
  for (const a of state.areas) {
    shape(a, true);
    ctx.fill();
    ctx.stroke();
  }
  if (state.draftArea) {
    shape(state.draftArea, false);
    ctx.stroke();
    for (const p of state.draftArea.points) {
      const [sx, sy] = toScreen(p.x, p.y);
      ctx.fillStyle = SAND;
      ctx.fillRect(sx - 2, sy - 2, 4, 4);
    }
  }
  ctx.setLineDash([]);

  // Each kind of mark has its own shape, so they can be told apart without colour.
  for (const m of state.marks) {
    const [sx, sy] = toScreen(m.x, m.y);
    ctx.strokeStyle = m === state.moving ? rgba(ui.moving) : m.kind === "object" ? SAND : LIME;
    ctx.beginPath();
    if (m.kind === "fix") ctx.arc(sx, sy, 6, 0, Math.PI * 2);
    else if (m.kind === "dr") {
      // Half circle open at the bottom, with the position dot on its flat side.
      ctx.arc(sx, sy, 6, Math.PI, 0);
      ctx.moveTo(sx - 6, sy);
      ctx.lineTo(sx + 6, sy);
    } else if (m.kind === "ep") ctx.rect(sx - 5, sy - 5, 10, 10);
    else {
      ctx.moveTo(sx - 5, sy - 5);
      ctx.lineTo(sx + 5, sy + 5);
      ctx.moveTo(sx + 5, sy - 5);
      ctx.lineTo(sx - 5, sy + 5);
    }
    ctx.stroke();
    ctx.fillStyle = ctx.strokeStyle;
    ctx.beginPath();
    ctx.arc(sx, sy, 1.5, 0, Math.PI * 2);
    ctx.fill();
    if (labels) {
      const text =
        m.kind === "object"
          ? m.note
            ? `${m.note} ${plotTime(m.timeSeconds)}`
            : plotTime(m.timeSeconds)
          : plotTime(m.timeSeconds);
      ctx.fillText(text, sx + 8, sy - 6);
    }
  }
  ctx.restore();
}
