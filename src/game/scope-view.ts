/**
 * scope-view.ts — the active sonar display (a "PPI" scope: plan position indicator).
 *
 * Plain-language summary:
 *   Your sub is at the centre, north is up (true bearing, like the chart).
 *   After a ping, echoes appear as the sound comes back: a faint ring sweeps
 *   outward at the speed the echoes arrive, painting what it finds. Distance
 *   from the centre is range (how far the echo travelled), direction is
 *   bearing, and brightness is echo strength.
 *     - a broad grainy glow is seafloor clutter ("reverberation")
 *     - a bright patch with a dark streak behind it is something standing up
 *       off the bottom (the dark streak is its acoustic shadow)
 *     - straight, sharp edges are rarely natural
 *   Older pings fade out over the next few pings.
 *   Clicking the scope puts the cursor on an echo (bearing and range).
 */

import { ACTIVE_SONAR, type PingResult } from "../sensors/active-sonar.ts";
import { degToRad, normalizeHeading } from "../world/index.ts";
import { trackCanvasSize, type SizedCanvas } from "../ui/canvas.ts";
import { sonar, rgba } from "../ui/theme.ts";
import type { Game } from "./game.ts";

/** Resolution of the echo picture (it is scaled to the canvas). */
const IMAGE_SIZE = 420;
/** Each older ping is drawn this much dimmer. */
const AGE_FADE = 0.45;

/** Echo level above noise (dB) to display colour, through the palette's scope map (Standard: dark → teal → white). */
function shade(levelDb: number): readonly [number, number, number] {
  return sonar.scope(Math.min(1, Math.max(0, (levelDb - 3) / 42)) ** 0.75);
}

/** The active sonar's round scope. You are in the middle, north is up, and distance from the middle is range. */
export class ScopeView {
  /** The session it reads. Swapped when a new mission starts. */
  game: Game;
  /** Cursor position as true bearing and range (metres), or null. */
  cursor: { bearingDeg: number; rangeMetres: number } | null = null;
  /** Called when a click moves the cursor. */
  onCursor: (cursor: { bearingDeg: number; rangeMetres: number }) => void = () => {};
  /**
   * Anything extra to draw on top. The game leaves it empty; the Manual's island picture uses it to trace the true
   * coast. `place` turns metres east and north of your sub into a point on the canvas.
   */
  overlay: (ctx: CanvasRenderingContext2D, place: (east: number, north: number) => [number, number]) => void = () => {};
  /** The canvas it draws on, with its present size and drawing tools. */
  private readonly surface: SizedCanvas;
  /** Off-screen picture of the echoes. It has a fixed size and is stretched to fit the scope. */
  private readonly image = document.createElement("canvas");
  /** The drawing tools for that picture. */
  private readonly imageCtx: CanvasRenderingContext2D;
  /** The picture's raw pixels, filled in one at a time. */
  private readonly pixels: ImageData;
  /** Simulated time the picture was last rebuilt, or -1 for never. */
  private lastPaint = -1;

  /** Attach the scope to its canvas and listen for clicks on it. */
  constructor(canvas: HTMLCanvasElement, game: Game) {
    this.game = game;
    this.image.width = IMAGE_SIZE;
    this.image.height = IMAGE_SIZE;
    this.imageCtx = this.image.getContext("2d")!;
    this.pixels = this.imageCtx.createImageData(IMAGE_SIZE, IMAGE_SIZE);
    this.surface = trackCanvasSize(canvas, () => this.draw());
    canvas.addEventListener("pointerdown", (e) => this.pressAt(e.offsetX, e.offsetY));
  }

  /** A click at a point on the scope (canvas pixels) puts the cursor there. Mouse and keyboard pointer both use it. */
  pressAt(x: number, y: number): void {
    const { cx, cy, radius } = this.geometry();
    const dx = x - cx;
    const dy = cy - y;
    const range = (Math.hypot(dx, dy) / radius) * this.displayRange();
    if (range > this.displayRange()) return;
    this.cursor = { bearingDeg: normalizeHeading((Math.atan2(dx, dy) * 180) / Math.PI), rangeMetres: range };
    this.onCursor(this.cursor);
  }

  /** Forget the old picture (new game). */
  reset(): void {
    this.cursor = null;
    this.lastPaint = -1;
  }

  /** Range from the middle to the edge, metres: the last ping's setting, or the chosen one before any ping. */
  private displayRange(): number {
    return this.game.pings[0]?.settings.rangeMetres ?? this.game.pingSettings.rangeMetres;
  }

  /** The scope's middle and radius on the canvas, pixels, with room left round it for bearing numbers. */
  private geometry() {
    const { width, height } = this.surface;
    const size = Math.min(width, height);
    return { cx: width / 2, cy: height / 2, radius: size / 2 - 22, size };
  }

  /** Rebuild the echo picture from the recent pings (about 10 times a second). */
  private paintEchoes(): void {
    const now = this.game.world.timeSeconds;
    if (this.lastPaint >= 0 && now - this.lastPaint < 0.25 && !this.game.listening) return;
    this.lastPaint = now;
    const data = this.pixels.data;
    data.fill(0);
    const range = this.displayRange();
    const half = IMAGE_SIZE / 2;
    // Oldest first, so newer pings paint over older ones.
    const pings = this.game.pings
      .filter((p) => p.settings.rangeMetres === range)
      .slice()
      .reverse();
    pings.forEach((ping, index) => {
      const age = pings.length - 1 - index;
      const fade = AGE_FADE ** age;
      // An echo from range r has travelled 2r, so only the picture out to (time x speed / 2) is known yet.
      const revealed = ((now - ping.timeSeconds) * ACTIVE_SONAR.soundSpeed) / 2;
      this.paintPing(ping, data, half, range, Math.min(revealed, range), fade);
    });
    this.imageCtx.putImageData(this.pixels, 0, 0);
  }

  /**
   * Paint one ping into the picture. For each pixel: find its bearing and range, look up the echo there, and
   * colour it. Pixels the echoes have not reached are left as they were.
   */
  private paintPing(
    ping: PingResult,
    data: Uint8ClampedArray,
    half: number,
    range: number,
    revealed: number,
    fade: number,
  ): void {
    // Work from the pixels back to the echoes, so no pixel is left empty: how far away is this pixel, and on what
    // bearing?
    const metresPerPixel = range / half;
    for (let py = 0; py < IMAGE_SIZE; py++) {
      const dy = half - py - 0.5;
      for (let px = 0; px < IMAGE_SIZE; px++) {
        const dx = px + 0.5 - half;
        const r = Math.hypot(dx, dy) * metresPerPixel;
        if (r > revealed) continue;
        const bearing = normalizeHeading((Math.atan2(dx, dy) * 180) / Math.PI);
        const bin = Math.floor((bearing / 360) * ping.bearingBins) % ping.bearingBins;
        const cell = Math.floor(r / ping.cellMetres);
        if (cell >= ping.rangeBins) continue;
        const level = ping.levels[bin * ping.rangeBins + cell];
        // "Not a number" marks bearings the ping didn't look at.
        if (Number.isNaN(level)) continue;
        const [red, green, blue] = shade(level);
        const i = (py * IMAGE_SIZE + px) * 4;
        data[i] = red * fade;
        data[i + 1] = green * fade;
        data[i + 2] = blue * fade;
        data[i + 3] = 255;
      }
    }
  }

  /** Draw the scope: echoes first, then rings, bearing marks, heading, beam, echo front and cursor on top. */
  draw(): void {
    const { ctx, width, height } = this.surface;
    const { cx, cy, radius } = this.geometry();
    const range = this.displayRange();
    ctx.clearRect(0, 0, width, height);
    if (radius < 20) return; // not laid out yet (its tab was hidden): nothing to draw

    // With Dark Signals the bearing numbers are dark: give them a light backing.
    if (sonar.surround) {
      ctx.fillStyle = rgba(sonar.surround);
      ctx.fillRect(0, 0, width, height);
    }
    // Scope face.
    ctx.fillStyle = rgba(sonar.face);
    ctx.beginPath();
    ctx.arc(cx, cy, radius, 0, Math.PI * 2);
    ctx.fill();
    this.paintEchoes();
    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, radius, 0, Math.PI * 2);
    ctx.clip();
    ctx.imageSmoothingEnabled = true;
    ctx.drawImage(this.image, cx - radius, cy - radius, radius * 2, radius * 2);
    ctx.restore();

    // Range rings and labels.
    ctx.strokeStyle = rgba(sonar.ink, 0.16);
    ctx.fillStyle = rgba(sonar.muted);
    ctx.font = "11px 'IBM Plex Sans', system-ui, sans-serif";
    for (let i = 1; i <= 4; i++) {
      const r = (radius * i) / 4;
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillText(`${((range * i) / 4 / 1000).toFixed(range < 4000 ? 1 : 0)} km`, cx + 3, cy - r + 12);
    }
    // Bearing ticks.
    ctx.textAlign = "center";
    for (let b = 0; b < 360; b += 10) {
      const a = degToRad(b);
      const inner = b % 30 === 0 ? radius - 8 : radius - 4;
      ctx.beginPath();
      ctx.moveTo(cx + Math.sin(a) * inner, cy - Math.cos(a) * inner);
      ctx.lineTo(cx + Math.sin(a) * radius, cy - Math.cos(a) * radius);
      ctx.stroke();
      if (b % 30 === 0) {
        ctx.fillText(
          String(b).padStart(3, "0"),
          cx + Math.sin(a) * (radius + 12),
          cy - Math.cos(a) * (radius + 12) + 4,
        );
      }
    }
    ctx.textAlign = "start";

    // Own heading line.
    const heading = degToRad(this.game.own.headingDeg);
    ctx.strokeStyle = rgba(sonar.player, 0.5);
    ctx.setLineDash([2, 4]);
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(cx + Math.sin(heading) * radius, cy - Math.cos(heading) * radius);
    ctx.stroke();
    ctx.setLineDash([]);

    // Narrow beam sector (where the next ping will go).
    const settings = this.game.pingSettings;
    if (settings.beam === "narrow") {
      const half = degToRad(ACTIVE_SONAR.narrowBeamWidthDeg / 2);
      const steer = degToRad(settings.steerDeg) - Math.PI / 2;
      ctx.strokeStyle = rgba(sonar.lime, 0.6);
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.arc(cx, cy, radius, steer - half, steer + half);
      ctx.closePath();
      ctx.stroke();
    }

    // Echo front: how far the returning echoes of the latest ping have got.
    const last = this.game.pings[0];
    if (last && this.game.listening && last.settings.rangeMetres === range) {
      const revealed = ((this.game.world.timeSeconds - last.timeSeconds) * ACTIVE_SONAR.soundSpeed) / 2;
      ctx.strokeStyle = rgba(sonar.teal, 0.5);
      ctx.beginPath();
      ctx.arc(cx, cy, Math.min(1, revealed / range) * radius, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Own ship.
    ctx.fillStyle = rgba(sonar.player);
    ctx.beginPath();
    ctx.arc(cx, cy, 3, 0, Math.PI * 2);
    ctx.fill();

    // Cursor.
    if (this.cursor && this.cursor.rangeMetres <= range) {
      const a = degToRad(this.cursor.bearingDeg);
      const r = (this.cursor.rangeMetres / range) * radius;
      const x = cx + Math.sin(a) * r;
      const y = cy - Math.cos(a) * r;
      ctx.strokeStyle = rgba(sonar.lime);
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(x, y, 7, 0, Math.PI * 2);
      ctx.moveTo(x - 12, y);
      ctx.lineTo(x - 4, y);
      ctx.moveTo(x + 4, y);
      ctx.lineTo(x + 12, y);
      ctx.stroke();
      ctx.lineWidth = 1;
    }

    const pixelsPerMetre = radius / range;
    this.overlay(ctx, (east, north) => [cx + east * pixelsPerMetre, cy - north * pixelsPerMetre]);
  }
}
