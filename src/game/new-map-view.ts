/**
 * new-map-view.ts — the New Map screen: roll random maps until you like one,
 * or type a code to get a particular map again.
 *
 * Plain-language summary:
 *   Pick a goal (find the wreck, find the submarine, identify every contact,
 *   or freeplay with no goal) and a size (Standard, 24 km across, or Large,
 *   48 km). The screen rolls a map and shows its chart, what you would be told before sailing, and its
 *   code. "New Map" rolls another one, as often as you like. "Play This Map"
 *   starts it. Typing a code and pressing "Get Map" brings back exactly the
 *   map that code stands for, so two players can share one by reading the
 *   code out loud.
 *
 *   The chart shown is the player's own imperfect chart, never the true
 *   seafloor: the preview gives nothing away that the mission wouldn't.
 *
 *   Nothing is saved or sent anywhere. The code is only shown on the screen;
 *   to keep a map, write its code (and the game's version) down.
 */

import {
  formatCode,
  freshSeed,
  generateMap,
  parseCode,
  type GeneratedMap,
  type Goal,
  type MapCode,
  type MapSize,
} from "../generator/index.ts";
import { renderBathymetry } from "../ui/bathymetry.ts";
import { onThemeChange, rgba, ui } from "../ui/theme.ts";
import { Terrain } from "../world/index.ts";
import { missionFor } from "./random-map.ts";
import type { MissionDefinition } from "./missions.ts";

/** Finds an element of the page by its id. */
const byId = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;

/** Sharpness of the preview picture, pixels along each side. */
const PREVIEW_PIXELS = 480;

/** The New Map screen: makes maps, shows them, reads typed codes and hands the chosen one to the game. */
export class NewMapView {
  /** The map on show, or null before the first one is made. */
  private map: GeneratedMap | null = null;
  /** Its chart. Kept so that a change of colours can redraw it without surveying again. */
  private chart: Terrain | null = null;
  /** What to do when the player presses Play This Map. */
  private readonly onPlay: (definition: MissionDefinition) => void;

  /** @param onPlay called with the finished mission when the player presses Play This Map. */
  constructor(onPlay: (definition: MissionDefinition) => void) {
    this.onPlay = onPlay;
    byId("map-new").addEventListener("click", () => this.roll());
    byId("map-play").addEventListener("click", () => {
      if (this.map) this.onPlay(missionFor(this.map));
    });
    // A form, so that Enter in the code box works like the button. It never leaves the page.
    byId<HTMLFormElement>("map-code-form").addEventListener("submit", (e) => {
      e.preventDefault();
      this.useTypedCode();
    });
    for (const radio of [...this.goalButtons(), ...this.sizeButtons()])
      radio.addEventListener("change", () => this.roll());
    onThemeChange(() => this.drawPreview());
  }

  /** Called each time the screen opens: the first time there is no map yet, so roll one. */
  opened(): void {
    if (!this.map) this.roll();
  }

  /** The goal buttons ("Find the wreck", "Find the submarine", "Identify every contact", "Freeplay"). */
  private goalButtons(): HTMLInputElement[] {
    return Array.from(document.querySelectorAll<HTMLInputElement>('input[name="map-goal"]'));
  }

  /** The goal the player has picked. */
  private get goal(): Goal {
    return this.goalButtons().find((b) => b.checked)!.value as Goal;
  }

  /** The size buttons ("Standard" and "Large"). */
  private sizeButtons(): HTMLInputElement[] {
    return Array.from(document.querySelectorAll<HTMLInputElement>('input[name="map-size"]'));
  }

  /** The size the player has picked. */
  private get size(): MapSize {
    return this.sizeButtons().find((b) => b.checked)!.value as MapSize;
  }

  /** Make a brand-new map for the chosen goal and size. */
  private roll(): void {
    byId<HTMLInputElement>("map-code").value = "";
    this.make({ goal: this.goal, size: this.size, seed: freshSeed() });
  }

  /** Make the map whose code was typed, or say what a code looks like. */
  private useTypedCode(): void {
    const code = parseCode(byId<HTMLInputElement>("map-code").value, this.goal, this.size);
    if (!code) {
      byId("map-status").textContent =
        "That isn't a map code. Codes look like SUB-482913, or SUB-L-482913 for a Large map.";
      return;
    }
    for (const b of this.goalButtons()) b.checked = b.value === code.goal;
    for (const b of this.sizeButtons()) b.checked = b.value === code.size;
    this.make(code);
  }

  /**
   * Generate and show a map. It takes a fraction of a second, so the "Making
   * a map" note is shown first: the browser needs one moment to paint it
   * before the work begins, which is what the short timer gives it.
   */
  private make(code: MapCode): void {
    const play = byId<HTMLButtonElement>("map-play");
    play.disabled = true;
    byId("map-status").textContent = "Making a map…";
    setTimeout(() => {
      this.map = generateMap(code);
      this.chart = new Terrain(this.map.scenario, { chartedOnly: true });
      byId("map-shown-code").textContent = formatCode(this.map);
      const mission = missionFor(this.map).randomMap!;
      byId("map-orders").textContent = mission.orders;
      fillFacts(byId("map-facts"), mission.facts);
      this.drawPreview();
      byId("map-status").textContent = "";
      play.disabled = false;
    }, 30);
  }

  /** Paint the chart with the search box and the starting position on it. */
  private drawPreview(): void {
    if (!this.map || !this.chart) return;
    const canvas = byId<HTMLCanvasElement>("map-preview");
    renderBathymetry(canvas, this.chart, {
      resolution: PREVIEW_PIXELS,
      brightness: ui.chartBrightness,
      depthStops: ui.depthStops,
      land: ui.land,
      coast: ui.coast,
    });
    const ctx = canvas.getContext("2d")!;
    const scale = PREVIEW_PIXELS / this.map.scenario.sizeMetres;
    // North is up on the chart, but a canvas counts downward from the top, so y is turned over.
    const at = (x: number, y: number): [number, number] => [x * scale, PREVIEW_PIXELS - y * scale];
    const box = this.map.searchArea;
    if (box) {
      const [left, top] = at(box.x0, box.y1);
      ctx.strokeStyle = rgba(ui.peach);
      ctx.lineWidth = 2;
      ctx.setLineDash([8, 5]);
      ctx.strokeRect(left, top, (box.x1 - box.x0) * scale, (box.y1 - box.y0) * scale);
      ctx.setLineDash([]);
    }
    const own = this.map.scenario.vessels.find((v) => v.id === "player")!;
    const [x, y] = at(own.x, own.y);
    ctx.fillStyle = rgba(ui.own);
    ctx.strokeStyle = rgba(ui.halo, 0.9);
    ctx.beginPath();
    ctx.arc(x, y, 6, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    // The label goes on whichever side of the dot has room for it.
    ctx.font = "bold 14px 'IBM Plex Sans', system-ui, sans-serif";
    ctx.textAlign = x > PREVIEW_PIXELS - 90 ? "right" : "left";
    ctx.lineWidth = 3;
    const labelX = x + (ctx.textAlign === "right" ? -11 : 11);
    ctx.strokeText("You start", labelX, y + 5);
    ctx.fillText("You start", labelX, y + 5);
  }
}

/** Fill a definition list with facts. Text is set as plain text, so nothing in it can act as page code. */
export function fillFacts(list: HTMLElement, facts: readonly { label: string; text: string }[]): void {
  list.replaceChildren(
    ...facts.flatMap(({ label, text }) => {
      const term = document.createElement("dt");
      term.textContent = label;
      const detail = document.createElement("dd");
      detail.textContent = text;
      return [term, detail];
    }),
  );
}
