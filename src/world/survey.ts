/**
 * survey.ts — makes the player's chart the way real ones are made: from
 * depth measurements ("soundings") taken along a survey ship's lines.
 *
 * Plain-language summary:
 *   Before sonar that sweeps a wide strip, a survey ship ran parallel lines
 *   and measured the depth straight below it every so often. Everything
 *   between the lines was a guess. This file does the same to the hidden
 *   seafloor: it measures the depth at points along parallel lines, each
 *   with a small error in place and depth, then joins them up smoothly.
 *   A rock, a peak or a wreck that no line crossed is simply not there.
 *
 *   The usual spacings and errors come from the international survey
 *   standard, IHO S-44 (4th edition, 1998), for ocean areas ("Order 3"):
 *   lines up to 4 times the water depth apart, positions good to 150 m plus
 *   5% of the depth, and depths good to about 2.3% (the map generator picks
 *   the numbers; see src/generator/region.ts).
 */

import { createRandom } from "./random.ts";
import type { SurveySpec } from "./scenario.ts";
import { clamp, degToRad } from "./units.ts";

/** One depth printed on the chart: where the surveyors thought they were, and what they measured. */
export interface ChartSounding {
  x: number;
  y: number;
  depth: number;
}

/** What the pretend survey ship brought home: its measurements, and the chart drawn from them. */
export interface SurveyResult {
  /** The soundings that lie on the map. */
  soundings: ChartSounding[];
  /** Charted depth anywhere: the soundings joined up smoothly. */
  depthAt(x: number, y: number): number;
}

/** Smooth curve through b and c, guided by their neighbours a and d (a Catmull-Rom curve). */
function curve(a: number, b: number, c: number, d: number, t: number): number {
  return b + 0.5 * t * (c - a + t * (2 * a - 5 * b + 4 * c - d + t * (3 * (b - c) + d - a)));
}

/** Survey a square area whose real depth is `trueDepth`, and draw the chart from the result. */
export function surveySoundings(
  survey: SurveySpec,
  sizeMetres: number,
  trueDepth: (x: number, y: number) => number,
): SurveyResult {
  const random = createRandom(survey.seed);
  const spread = () => random() * 2 - 1;
  const middle = sizeMetres / 2;
  const a = degToRad(survey.lineHeadingDeg);
  const [sin, cos] = [Math.sin(a), Math.cos(a)];
  // Lines run "along" the heading and are stacked "across" it, reaching past the map's corners.
  const reach = middle * Math.SQRT2;
  const lines = Math.ceil(reach / survey.lineSpacingMetres) + 2;
  const stops = Math.ceil(reach / survey.soundingSpacingMetres) + 2;
  const perLine = 2 * stops + 1;
  const depths = new Float64Array((2 * lines + 1) * perLine);
  const soundings: ChartSounding[] = [];
  for (let line = -lines; line <= lines; line++) {
    for (let stop = -stops; stop <= stops; stop++) {
      // Where the ship thinks it is: so far along its line, and so far across from the middle one.
      const across = line * survey.lineSpacingMetres;
      const along = stop * survey.soundingSpacingMetres;
      const x = middle + along * sin + across * cos;
      const y = middle + along * cos - across * sin;
      // It is really a little off that place, and its depth reading is a little off too.
      const real = trueDepth(x + spread() * survey.positionErrorMetres, y + spread() * survey.positionErrorMetres);
      const depth = real * (1 + spread() * survey.depthErrorFraction);
      depths[(line + lines) * perLine + stop + stops] = depth;
      if (x >= 0 && y >= 0 && x <= sizeMetres && y <= sizeMetres) soundings.push({ x, y, depth });
    }
  }

  const depthAt = (x: number, y: number): number => {
    // Turn a map position into "which line, and which stop along it", with fractions in between.
    const [dx, dy] = [x - middle, y - middle];
    const u = (dx * cos - dy * sin) / survey.lineSpacingMetres + lines;
    const v = (dx * sin + dy * cos) / survey.soundingSpacingMetres + stops;
    const line = clamp(Math.floor(u), 1, 2 * lines - 2);
    const stop = clamp(Math.floor(v), 1, 2 * stops - 2);
    // Take the 4 by 4 soundings around the point. Curve along each of the 4 lines, then across the 4 results.
    const rows: number[] = [];
    let [least, most] = [Infinity, -Infinity];
    for (let i = -1; i <= 2; i++) {
      const at = (line + i) * perLine + stop;
      const four = [depths[at - 1], depths[at], depths[at + 1], depths[at + 2]] as const;
      least = Math.min(least, ...four);
      most = Math.max(most, ...four);
      rows.push(curve(...four, v - stop));
    }
    // Never deeper or shallower than the soundings around it: a chart doesn't invent peaks.
    return clamp(curve(rows[0], rows[1], rows[2], rows[3], u - line), least, most);
  };
  return { soundings, depthAt };
}
