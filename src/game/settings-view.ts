/**
 * settings-view.ts — the Settings window: the player's display, keyboard and
 * sound choices in one place.
 *
 * Plain-language summary:
 *   Settings opens from the top bar, the Esc menu or the Briefing, and the
 *   game pauses while it is open (main.ts checks isOpen()). It has three parts:
 *     - Display: dark or light mode, the colour palette, and sonar display
 *       polarity (Bright Signals = "white hot", Dark Signals = "black hot").
 *       These go straight to src/ui/theme.ts, so the screen changes at once
 *       and the Briefing's own Light Mode box and Palette list follow.
 *     - Keyboard: Keyboard Shortcuts on/off and Ignore Held Keys (the
 *       switches live in keyboard.ts; they used to sit in the Esc menu).
 *     - Sound: the same controls as the top bar. Pressing one here presses
 *       the top-bar one, so the two always agree.
 *   Nothing is saved (design rule): every visit starts dark, on Standard,
 *   with Bright Signals, keys on and sound off.
 */

import {
  currentPaletteName,
  currentPolarity,
  currentTheme,
  onThemeChange,
  setLook,
  setPolarity,
  type PaletteName,
  type Polarity,
  type ThemeName,
} from "../ui/theme.ts";

/** The keyboard switches Settings shows (KeyboardControls in keyboard.ts has them). */
export interface KeyboardSwitches {
  shortcutsOn: boolean;
  ignoreRepeats: boolean;
}

/** Find a part of the page by its id. */
const byId = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;

/** The Settings window. It keeps no settings itself: it shows and changes the ones held elsewhere. */
export class SettingsView {
  /** The window. */
  private readonly root = byId("settings");
  /** The keyboard switches it shows. */
  private readonly keyboard: KeyboardSwitches;

  /**
   * @param keyboard the keyboard switches to show and flip
   * @param onKeyboardChange called after a keyboard switch flips (main.ts refreshes what shows it)
   */
  constructor(keyboard: KeyboardSwitches, onKeyboardChange: () => void) {
    this.keyboard = keyboard;
    byId("settings-done").addEventListener("click", () => this.close());
    this.root.addEventListener("click", (e) => {
      if (e.target === this.root) this.close(); // a click on the dark background
    });
    // Dark or light, palette, and which way round the sonar screens are shaded.
    for (const b of this.root.querySelectorAll<HTMLButtonElement>("[data-set-mode]")) {
      b.addEventListener("click", () => setLook(b.dataset.setMode as ThemeName, currentPaletteName()));
    }
    byId<HTMLSelectElement>("set-palette").addEventListener("change", (e) =>
      setLook(currentTheme(), (e.target as HTMLSelectElement).value as PaletteName),
    );
    for (const b of this.root.querySelectorAll<HTMLButtonElement>("[data-set-polarity]")) {
      b.addEventListener("click", () => setPolarity(b.dataset.setPolarity as Polarity));
    }
    // The two keyboard switches.
    byId("set-shortcuts").addEventListener("click", () => {
      keyboard.shortcutsOn = !keyboard.shortcutsOn;
      this.refresh();
      onKeyboardChange();
    });
    byId("set-repeats").addEventListener("click", () => {
      keyboard.ignoreRepeats = !keyboard.ignoreRepeats;
      this.refresh();
      onKeyboardChange();
    });
    // Sound: press the top bar's own controls, then copy their state back.
    const mirror = (from: string, to: string) =>
      byId(from).addEventListener("click", () => {
        byId(to).click();
        this.refresh();
      });
    mirror("set-sound", "sound-toggle");
    mirror("set-beam", "listen-beam");
    mirror("set-all", "listen-all");
    byId<HTMLInputElement>("set-volume").addEventListener("input", (e) => {
      const top = byId<HTMLInputElement>("volume");
      top.value = (e.target as HTMLInputElement).value;
      top.dispatchEvent(new Event("input"));
    });
    onThemeChange(() => this.refresh());
  }

  /** True while Settings is showing. */
  isOpen(): boolean {
    return !this.root.hidden;
  }

  /** Show Settings with every control up to date. */
  open(): void {
    this.refresh();
    this.root.hidden = false;
    byId("settings-done").focus();
  }

  /** Hide Settings. */
  close(): void {
    this.root.hidden = true;
  }

  /** Show the current state of every control (also called when the top bar's sound changes). */
  refresh(): void {
    const pressed = (b: HTMLElement, on: boolean) => b.setAttribute("aria-pressed", String(on));
    for (const b of this.root.querySelectorAll<HTMLButtonElement>("[data-set-mode]")) {
      pressed(b, b.dataset.setMode === currentTheme());
    }
    byId<HTMLSelectElement>("set-palette").value = currentPaletteName();
    for (const b of this.root.querySelectorAll<HTMLButtonElement>("[data-set-polarity]")) {
      pressed(b, b.dataset.setPolarity === currentPolarity());
    }
    // A switch says its own state in words, not only by how it looks.
    const sw = (id: string, on: boolean, name: string) => {
      pressed(byId(id), on);
      byId(id).textContent = `${name}: ${on ? "On" : "Off"}`;
    };
    sw("set-shortcuts", this.keyboard.shortcutsOn, "Keyboard Shortcuts");
    sw("set-repeats", this.keyboard.ignoreRepeats, "Ignore Held Keys");
    byId("set-sound").textContent = byId("sound-toggle").textContent?.trim() ?? "";
    pressed(byId("set-beam"), byId("listen-beam").getAttribute("aria-pressed") === "true");
    pressed(byId("set-all"), byId("listen-all").getAttribute("aria-pressed") === "true");
    byId<HTMLInputElement>("set-volume").value = byId<HTMLInputElement>("volume").value;
  }
}
