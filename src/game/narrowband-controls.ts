/**
 * narrowband-controls.ts — the row of buttons above each narrowband display:
 * Raw / Evened (LOFAR only), Gain, Contrast and Reset.
 *
 * Plain-language summary:
 *   buildNarrowbandControls() fills an empty row on the page with the
 *   buttons for one display and connects them to it. The game and the audio
 *   bench both use it, so the two pages can't drift apart.
 *   Everything is a plain button (no sliders), so each control works the
 *   same with the mouse, Tab and Space, or the keyboard pointer.
 *   The settings last until the page is closed or Reset is pressed; nothing
 *   is saved. What they do is explained in display-scale.ts (Gain, Contrast)
 *   and ../sensors/normalizer.ts (Evened).
 */

import { CONTRAST_STEPS, GAIN, NORMAL_SCALE, stepContrast, stepGain } from "./display-scale.ts";
import type { NarrowbandView } from "./narrowband-view.ts";

/** "+3 dB", "0 dB", "−6 dB" (with a true minus sign). */
const gainText = (db: number) => `${db > 0 ? "+" : db < 0 ? "−" : ""}${Math.abs(db)} dB`;

/**
 * Fill `row` with the controls for `view`.
 * @param name the display's name for screen readers ("LOFAR", "DEMON")
 */
export function buildNarrowbandControls(row: HTMLElement, view: NarrowbandView, name: string): void {
  // Three small helpers: make a button, make a named group, and make a minus / value / plus set.
  const button = (parent: HTMLElement, text: string, title: string, onClick: () => void): HTMLButtonElement => {
    const b = document.createElement("button");
    b.type = "button";
    b.textContent = text;
    b.title = title;
    b.addEventListener("click", () => {
      onClick();
      refresh();
    });
    parent.append(b);
    return b;
  };
  const group = (label: string): HTMLElement => {
    const g = document.createElement("span");
    g.className = "nbgroup";
    g.setAttribute("role", "group");
    g.setAttribute("aria-label", `${name} ${label}`);
    row.append(g);
    return g;
  };
  /** "Gain  −  0 dB  +": a label, two step buttons and the value between them. */
  const stepper = (label: string, title: string, step: (direction: -1 | 1) => void) => {
    const g = group(label);
    const text = document.createElement("span");
    text.textContent = label;
    text.title = title;
    g.append(text);
    const down = button(g, "−", `${name} ${label} down`, () => step(-1));
    down.setAttribute("aria-label", `${name} ${label} down`);
    const value = document.createElement("b");
    value.setAttribute("aria-live", "polite");
    g.append(value);
    const up = button(g, "+", `${name} ${label} up`, () => step(1));
    up.setAttribute("aria-label", `${name} ${label} up`);
    return { down, value, up };
  };

  // Raw and Evened: only LOFAR has this choice.
  let raw: HTMLButtonElement | null = null;
  let evened: HTMLButtonElement | null = null;
  if (view.canEven) {
    const g = group("background");
    raw = button(g, "Raw", "Show the sound as received: a loud ship brightens the whole display", () => {
      view.evened = false;
    });
    evened = button(
      g,
      "Evened",
      "Compare each pitch with the pitches around it, so machinery lines stand out even near a loud ship",
      () => {
        view.evened = true;
      },
    );
  }
  const gain = stepper("Gain", "Darken or brighten the picture. It doesn't change what the sonar hears.", (d) => {
    view.scale = { ...view.scale, gainDb: stepGain(view.scale.gainDb, d) };
  });
  const contrast = stepper(
    "Contrast",
    "How quickly colours go from dark to bright. It doesn't change what the sonar hears.",
    (d) => {
      view.scale = { ...view.scale, contrast: stepContrast(view.scale.contrast, d) };
    },
  );
  const reset = button(row, "Reset", `Put the ${name} picture settings back to normal`, () => {
    view.scale = { ...NORMAL_SCALE };
    view.evened = view.canEven;
  });

  /** Make the buttons and values match the display's present settings. */
  function refresh(): void {
    const { gainDb, contrast: c } = view.scale;
    raw?.setAttribute("aria-pressed", String(!view.evened));
    evened?.setAttribute("aria-pressed", String(view.evened));
    gain.value.textContent = gainText(gainDb);
    contrast.value.textContent = `${c}×`;
    // aria-disabled, not disabled: a disabled button would drop the keyboard's place on the page.
    const atLimit = (b: HTMLButtonElement, limit: boolean) => b.setAttribute("aria-disabled", String(limit));
    atLimit(gain.down, gainDb <= GAIN.minDb);
    atLimit(gain.up, gainDb >= GAIN.maxDb);
    atLimit(contrast.down, c <= CONTRAST_STEPS[0]);
    atLimit(contrast.up, c >= CONTRAST_STEPS[CONTRAST_STEPS.length - 1]);
    atLimit(reset, gainDb === NORMAL_SCALE.gainDb && c === NORMAL_SCALE.contrast && view.evened === view.canEven);
  }
  refresh();
}
