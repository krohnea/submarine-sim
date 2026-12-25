/**
 * keyboard.ts — turns key presses into game actions, and runs the keyboard pointer.
 *
 * Plain-language summary:
 *   The keys themselves are listed in keymap.ts. This file listens for key
 *   presses and decides what each one should do right now:
 *
 *   - Typing in a box (the Manual search, a bearing box, a slider) is left
 *     alone, so keys type or move the slider as normal.
 *   - A button picked with Tab keeps its normal web keys: Space or Enter
 *     presses it. (A button last clicked with the mouse does not, so Space
 *     still pauses after you click Ping.)
 *   - Ctrl, Alt, Shift and Command combinations are always left to the
 *     browser: no game action needs two keys at once.
 *   - While a window covers the game (Briefing, Missions, Manual,
 *     Database, Settings, the Esc menu, Debrief), the direction keys move between its
 *     buttons and the Mark key (T, P or Num 0) presses the one picked, so it
 *     can be worked from either hand or the number pad alone.
 *   - Otherwise the key's game action runs.
 *
 *   The KEYBOARD POINTER (X, comma or Num /) is a crosshair you move with
 *   the direction keys and "click" with the Mark key. It can click anything
 *   on the page: buttons, the waterfall, the scope, the chart, the rudder
 *   dial. That is how players with no mouse place chart marks and pick
 *   echoes. Holding a direction key speeds it up; Esc or the pointer key
 *   puts it away. Displays that react to clicks register here
 *   (registerCanvas) with what a click at a point should do.
 *
 *   Two switches (shown in the Settings window, settings-view.ts), both
 *   lasting only for this visit (the game saves nothing):
 *   - shortcutsOn: turns every game key off except Esc, for players whose
 *     speech-control software might "type" letters by accident
 *     (WCAG 2.2 success criterion 2.1.4, Character Key Shortcuts).
 *   - ignoreRepeats: ignores the repeats a held key sends, for players with
 *     tremors (Game Accessibility Guidelines: "Include an option to adjust
 *     the sensitivity of controls").
 */

import { actionForCode, type ActionId } from "./keymap.ts";

/** What the game must tell the keyboard, and the actions it runs. */
export interface KeyboardHooks {
  /** Run a game action (only called when no window covers the game). */
  run(action: ActionId): void;
  /** Esc (or Num −): close whatever is open, or open the menu. */
  escape(): void;
  /** The window covering the game right now, if any (its buttons are walked with the direction keys). */
  openDialog(): HTMLElement | null;
  /** Where the pointer should start when switched on (usually the open display). */
  pointerHome(): HTMLElement;
  /** Something to tell the player (shown in the pointer's label and read out by screen readers). */
  announce(text: string): void;
}

/** What a display does when the pointer clicks or rests on a point (canvas pixels). */
export interface CanvasTarget {
  press(x: number, y: number): void;
  hover?(x: number, y: number): void;
}

/** Direction of each movement action: [across, down]. */
const DIRECTIONS: Partial<Record<ActionId, [number, number]>> = {
  speedUp: [0, -1],
  speedDown: [0, 1],
  courseLeft: [-1, 0],
  courseRight: [1, 0],
};

/** Pointer step in screen pixels: small for one press, growing while a key is held. */
const POINTER_STEP_PX = 6;
/** The biggest step it grows to while the key is held, pixels. */
const POINTER_MAX_STEP_PX = 40;

/** Things on the page that can be picked when walking a window with the direction keys. */
const FOCUSABLE =
  'button:not([disabled]), a[href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), summary, [tabindex]:not([tabindex="-1"])';

/** True for a box the player types or slides in (keys belong to it, not the game). */
function isTypingTarget(el: EventTarget | null): boolean {
  if (!(el instanceof HTMLElement)) return false;
  if (el.isContentEditable || el instanceof HTMLTextAreaElement || el instanceof HTMLSelectElement) return true;
  if (el instanceof HTMLInputElement) return !["checkbox", "radio", "button", "submit"].includes(el.type);
  return false;
}

/** True for a control the player reached with Tab (its own Space/Enter must still press it). */
function isKeyboardFocusedControl(el: EventTarget | null): boolean {
  if (!(el instanceof HTMLElement)) return false;
  if (!el.matches("button, a[href], summary, input[type=checkbox], input[type=radio], [role=tab]")) return false;
  // A button left focused inside a window that has since closed is not "picked" any more.
  if (el.getClientRects().length === 0) return false;
  try {
    return el.matches(":focus-visible");
  } catch {
    return false; // very old browser without :focus-visible: treat as mouse-focused
  }
}

/** Visible, enabled things inside a window that can be picked. */
function focusablesIn(root: HTMLElement): HTMLElement[] {
  return Array.from(root.querySelectorAll<HTMLElement>(FOCUSABLE)).filter(
    (el) => el.getClientRects().length > 0 && !el.closest("[hidden]"),
  );
}

/** Listens for key presses, decides what each one means just now, and runs it. Also owns the keyboard pointer. */
export class KeyboardControls {
  /** All game keys on (false = only Esc works). For this visit only. */
  shortcutsOn = true;
  /** Ignore the repeats a held-down key sends. For this visit only. */
  ignoreRepeats = false;
  /** Called after either switch or the pointer changes, so menus can show the new state. */
  onChange: () => void = () => {};

  /** How to reach the rest of the game. */
  private readonly hooks: KeyboardHooks;
  /** The displays the pointer can click, and what each does with a click. */
  private readonly canvases = new Map<HTMLCanvasElement, CanvasTarget>();
  /** The pointer's cross on the screen. */
  private readonly crosshair: HTMLElement;
  /** The few words beside it. */
  private readonly label: HTMLElement;
  /** Pointer position across the window, pixels. */
  private pointerX = 0;
  /** Pointer position down the window, pixels. */
  private pointerY = 0;
  /** How far the next press moves it, pixels. */
  private pointerStep = POINTER_STEP_PX;

  /** Make the pointer (hidden at first) and start listening for keys. */
  constructor(hooks: KeyboardHooks) {
    this.hooks = hooks;
    this.crosshair = document.createElement("div");
    // "console": keeps its bright lime and dark label in light mode too, so it shows over every screen.
    this.crosshair.className = "kb-pointer console";
    this.crosshair.hidden = true;
    this.crosshair.setAttribute("aria-hidden", "true");
    this.label = document.createElement("span");
    this.crosshair.append(this.label);
    document.body.append(this.crosshair);
    document.addEventListener("keydown", (e) => this.onKey(e));
    document.addEventListener("keyup", () => (this.pointerStep = POINTER_STEP_PX));
  }

  /** Let the pointer click and hover on a display. */
  registerCanvas(canvas: HTMLCanvasElement, target: CanvasTarget): void {
    this.canvases.set(canvas, target);
  }

  /** True while the pointer is showing. */
  get pointerOn(): boolean {
    return !this.crosshair.hidden;
  }

  /** Switch the keyboard pointer on (at the open display) or off. */
  setPointer(on: boolean): void {
    if (on === this.pointerOn) return;
    this.crosshair.hidden = !on;
    if (on) {
      const r = this.hooks.pointerHome().getBoundingClientRect();
      this.placePointer(r.left + r.width / 2, r.top + r.height / 2);
      this.hooks.announce("Keyboard pointer on: direction keys move it, T, P or Num 0 clicks, Esc puts it away.");
    } else {
      this.hooks.announce("Keyboard pointer off.");
    }
    this.onChange();
  }

  /** Move the pointer, keeping it inside the window, and describe what is under it. */
  private placePointer(x: number, y: number): void {
    this.pointerX = Math.min(window.innerWidth - 1, Math.max(0, x));
    this.pointerY = Math.min(window.innerHeight - 1, Math.max(0, y));
    this.crosshair.style.left = `${this.pointerX}px`;
    this.crosshair.style.top = `${this.pointerY}px`;
    // Keep the label inside the window.
    this.label.classList.toggle("flip", this.pointerX > window.innerWidth - 220);
    const hit = this.canvasAt(this.pointerX, this.pointerY);
    if (hit) hit.target.hover?.(hit.x, hit.y);
    this.label.textContent = this.describeUnderPointer();
  }

  /** The registered display under a screen point, with the point in its own pixels. */
  private canvasAt(sx: number, sy: number): { target: CanvasTarget; x: number; y: number } | null {
    const el = document.elementFromPoint(sx, sy);
    if (!(el instanceof HTMLCanvasElement)) return null;
    const target = this.canvases.get(el);
    if (!target) return null;
    const r = el.getBoundingClientRect();
    return { target, x: sx - r.left, y: sy - r.top };
  }

  /** A few words on what a click would hit, shown beside the crosshair. */
  private describeUnderPointer(): string {
    const el = document.elementFromPoint(this.pointerX, this.pointerY);
    if (!el) return "";
    const control = el.closest<HTMLElement>("button, a[href], summary, label, input, select");
    if (control) return (control.getAttribute("aria-label") || control.textContent || "").trim().slice(0, 40);
    if (el instanceof HTMLCanvasElement) return el.getAttribute("aria-label")?.split(":")[0].slice(0, 40) ?? "";
    return "";
  }

  /** Click whatever is under the pointer, as a mouse click would. */
  private clickUnderPointer(): void {
    const hit = this.canvasAt(this.pointerX, this.pointerY);
    if (hit) {
      hit.target.press(hit.x, hit.y);
      return;
    }
    const el = document.elementFromPoint(this.pointerX, this.pointerY);
    if (!(el instanceof HTMLElement)) return;
    if (isTypingTarget(el)) {
      el.focus(); // a slider or box: its own keys work from here
      return;
    }
    el.click();
    this.label.textContent = this.describeUnderPointer();
  }

  /** Move to the next (+1) or previous (−1) button in an open window, wrapping round. */
  private walk(dialog: HTMLElement, step: number): void {
    const items = focusablesIn(dialog);
    if (!items.length) return;
    const here = items.indexOf(document.activeElement as HTMLElement);
    const next = here === -1 ? (step > 0 ? 0 : items.length - 1) : (here + step + items.length) % items.length;
    items[next].focus({ preventScroll: false });
    items[next].scrollIntoView({ block: "nearest" });
  }

  /**
   * Decide what a key press does. The order matters: keys with Ctrl, Alt, Shift or the system key are left
   * alone, then boxes you type in, then the pointer, then an open window, and only then the game.
   */
  private onKey(e: KeyboardEvent): void {
    // Combinations belong to the browser and assistive tools: no game action uses one.
    if (e.ctrlKey || e.altKey || e.metaKey || e.shiftKey) return;
    const action = actionForCode(e.code);
    if (!action) return;
    if (!this.shortcutsOn && action !== "menu") return;
    if (isTypingTarget(e.target)) {
      // Esc leaves the box (so the next keys reach the game again); everything else types.
      if (action === "menu" && e.target instanceof HTMLElement) e.target.blur();
      return;
    }
    if ((e.code === "Space" || e.code === "NumpadEnter") && isKeyboardFocusedControl(e.target)) return;
    e.preventDefault();
    if (this.ignoreRepeats && e.repeat) return;

    // With the pointer on, the direction keys move it, Mark clicks, and Menu puts it away.
    if (this.pointerOn) {
      const dir = DIRECTIONS[action];
      if (dir) {
        this.pointerStep = e.repeat ? Math.min(POINTER_MAX_STEP_PX, this.pointerStep * 1.25) : POINTER_STEP_PX;
        this.placePointer(this.pointerX + dir[0] * this.pointerStep, this.pointerY + dir[1] * this.pointerStep);
        return;
      }
      if (action === "mark") return this.clickUnderPointer();
      if (action === "menu" || action === "pointer") return this.setPointer(false);
    }
    // Menu and Pointer work the same whether or not a window is open.
    if (action === "menu") return this.hooks.escape();
    if (action === "pointer") return this.setPointer(true);

    // With a window open, the direction keys walk its buttons and Mark presses the picked one. The game's own keys do
    // nothing.
    const dialog = this.hooks.openDialog();
    if (dialog) {
      const dir = DIRECTIONS[action];
      if (dir) this.walk(dialog, dir[0] + dir[1]);
      else if (
        action === "mark" &&
        document.activeElement instanceof HTMLElement &&
        dialog.contains(document.activeElement)
      )
        document.activeElement.click();
      return;
    }
    this.hooks.run(action);
  }
}
