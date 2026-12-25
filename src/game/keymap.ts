/**
 * keymap.ts — the game's keyboard controls: every action and the keys that do it.
 *
 * Plain-language summary:
 *   This file is the ONE list of keyboard controls. The key handler
 *   (keyboard.ts), the hover text on buttons, the Controls card in the Esc
 *   menu and the tests all read it, so they can never disagree.
 *
 *   Every action has a key in three sets, all working at the same time:
 *     - left hand (mouse in the right hand): the WASD area of the keyboard
 *     - right hand (mouse in the left hand): the mirror image, around IJKL
 *     - number pad: a complete set on its own, for players with no mouse
 *       or one hand
 *   The arrow keys and Page Up / Page Down are extras that keep the jobs
 *   they had before. Space, Esc and the number keys 1 to 8 are shared.
 *
 *   The left half of the keyboard is the left-hand set and the right half
 *   its mirror, split down the T/Y, G/H, B/N line. A key on the left of a
 *   pair always means "left", "shallower" or "more", whichever hand you use.
 *
 *   Keys are named by WHERE THEY SIT on the keyboard (the browser's
 *   KeyboardEvent.code, e.g. "KeyW"), not by the letter printed on them,
 *   so a French or German keyboard gets the same shape under the fingers.
 *   The names shown to players are the US letters.
 *
 *   Accessibility rules this list keeps (sources in the Manual and docs):
 *   no action needs two keys at once, none needs a key held down, and no
 *   key the browser needs for itself (Tab, Ctrl/Alt combinations, F keys)
 *   is taken. tests/keymap.test.ts checks all of this.
 */

/** Everything a key can do. */
export type ActionId =
  | "speedUp"
  | "speedDown"
  | "courseLeft"
  | "courseRight"
  | "depthUp"
  | "depthDown"
  | "cursorLeft"
  | "cursorRight"
  | "rudderLeft"
  | "rudderRight"
  | "pointer"
  | "ping"
  | "mark"
  | "newContact"
  | "nextTab"
  | "tab1"
  | "tab2"
  | "tab3"
  | "tab4"
  | "tab5"
  | "tab6"
  | "tab7"
  | "tab8"
  | "pause"
  | "menu";

/** One action, its name for players, and its keys in each set (browser key codes). */
export interface KeyAction {
  id: ActionId;
  /** Name shown on the Controls card and in the Manual (Title Case). */
  label: string;
  /** What it does when the keyboard pointer is on (only for keys that change job). */
  pointerLabel?: string;
  left: string[];
  right: string[];
  pad: string[];
  /** Extra keys that do the same job (arrows, Page Up/Down) or keys shared by every set. */
  extra: string[];
}

/** The display tabs, in the order the number keys 1 to 8 open them. */
export const TAB_ORDER = ["passive", "active", "narrowband", "fathometer", "chart", "plot", "helm", "water"] as const;

/** The tabs' names for players, in the same order. */
const TAB_NAMES = ["Passive", "Active", "Narrowband", "Fathometer", "Chart", "Plot", "Helm", "Water"];

/** The full list. Order = the order of the Controls card. */
export const KEY_ACTIONS: readonly KeyAction[] = [
  {
    id: "speedUp",
    label: "Engine Order Up",
    pointerLabel: "Pointer Up",
    left: ["KeyW"],
    right: ["KeyI"],
    pad: ["Numpad8"],
    extra: ["ArrowUp"],
  },
  {
    id: "speedDown",
    label: "Engine Order Down",
    pointerLabel: "Pointer Down",
    left: ["KeyS"],
    right: ["KeyK"],
    pad: ["Numpad2"],
    extra: ["ArrowDown"],
  },
  {
    id: "courseLeft",
    label: "Course 5° Left",
    pointerLabel: "Pointer Left",
    left: ["KeyA"],
    right: ["KeyJ"],
    pad: ["Numpad4"],
    extra: ["ArrowLeft"],
  },
  {
    id: "courseRight",
    label: "Course 5° Right",
    pointerLabel: "Pointer Right",
    left: ["KeyD"],
    right: ["KeyL"],
    pad: ["Numpad6"],
    extra: ["ArrowRight"],
  },
  {
    id: "depthUp",
    label: "Depth Order 10 m Shallower",
    left: ["KeyR"],
    right: ["KeyY"],
    pad: ["Numpad9"],
    extra: ["PageUp"],
  },
  {
    id: "depthDown",
    label: "Depth Order 10 m Deeper",
    left: ["KeyF"],
    right: ["KeyH"],
    pad: ["Numpad3"],
    extra: ["PageDown"],
  },
  { id: "cursorLeft", label: "Sonar Cursor 1° Left", left: ["KeyQ"], right: ["KeyU"], pad: ["Numpad7"], extra: [] },
  { id: "cursorRight", label: "Sonar Cursor 1° Right", left: ["KeyE"], right: ["KeyO"], pad: ["Numpad1"], extra: [] },
  // Rudder by hand: an extra for the left and right sets. A course order hands steering back to the autopilot.
  { id: "rudderLeft", label: "Rudder 5° Left", left: ["KeyZ"], right: ["KeyM"], pad: [], extra: [] },
  { id: "rudderRight", label: "Rudder 5° Right", left: ["KeyC"], right: ["Period"], pad: [], extra: [] },
  {
    id: "pointer",
    label: "Keyboard Pointer On/Off",
    left: ["KeyX"],
    right: ["Comma"],
    pad: ["NumpadDivide"],
    extra: [],
  },
  { id: "ping", label: "Ping", left: ["KeyG"], right: ["Semicolon"], pad: ["Numpad5"], extra: [] },
  {
    id: "mark",
    label: "Mark Bearing",
    pointerLabel: "Click Under the Pointer",
    left: ["KeyT"],
    right: ["KeyP"],
    pad: ["Numpad0"],
    extra: [],
  },
  {
    id: "newContact",
    label: "New Contact on the Sonar Cursor",
    left: ["KeyB"],
    right: ["KeyN"],
    pad: ["NumpadEnter"],
    extra: [],
  },
  { id: "nextTab", label: "Next Display Tab", left: ["KeyV"], right: ["Slash"], pad: ["NumpadAdd"], extra: [] },
  ...TAB_ORDER.map(
    (_, i): KeyAction => ({
      id: `tab${i + 1}` as ActionId,
      label: `${TAB_NAMES[i]} Tab`,
      left: [],
      right: [],
      pad: [],
      extra: [`Digit${i + 1}`],
    }),
  ),
  { id: "pause", label: "Pause / Carry On", left: [], right: [], pad: ["NumpadDecimal"], extra: ["Space"] },
  {
    id: "menu",
    label: "Menu (Manual, Database, Controls and More)",
    left: [],
    right: [],
    pad: ["NumpadSubtract"],
    extra: ["Escape"],
  },
];

/**
 * Actions deliberately missing from a set, and why. Everything else must have
 * a key in every set (tests/keymap.test.ts).
 */
export const SET_EXCEPTIONS: Readonly<Partial<Record<ActionId, string>>> = {
  rudderLeft: "number pad: no key left; course orders steer instead",
  rudderRight: "number pad: no key left; course orders steer instead",
  tab1: "number keys are shared; the number pad cycles tabs with Num +",
  tab2: "number keys are shared; the number pad cycles tabs with Num +",
  tab3: "number keys are shared; the number pad cycles tabs with Num +",
  tab4: "number keys are shared; the number pad cycles tabs with Num +",
  tab5: "number keys are shared; the number pad cycles tabs with Num +",
  tab6: "number keys are shared; the number pad cycles tabs with Num +",
  tab7: "number keys are shared; the number pad cycles tabs with Num +",
  tab8: "number keys are shared; the number pad cycles tabs with Num +",
  pause: "Space is shared by both hands",
  menu: "Esc is shared by both hands",
};

/** Keys the game never takes, because the browser or assistive tools need them. */
export const RESERVED_CODES: readonly string[] = [
  "Tab",
  "Enter",
  "NumLock",
  "CapsLock",
  "ShiftLeft",
  "ShiftRight",
  "ControlLeft",
  "ControlRight",
  "AltLeft",
  "AltRight",
  "MetaLeft",
  "MetaRight",
  "ContextMenu",
  "Quote", // Firefox: quick find (links only)
  ...Array.from({ length: 12 }, (_, i) => `F${i + 1}`),
];

/** Every key of an action, in display order: left, right, number pad, extras. */
export const allKeys = (a: KeyAction): string[] => [...a.left, ...a.right, ...a.pad, ...a.extra];

/** Each key's action, for a quick look-up when a key is pressed. Built once from the list above. */
const BY_CODE = new Map<string, ActionId>();
for (const a of KEY_ACTIONS) for (const code of allKeys(a)) BY_CODE.set(code, a.id);

/** The action a physical key does, or null if it does nothing in the game. */
export function actionForCode(code: string): ActionId | null {
  return BY_CODE.get(code) ?? null;
}

/** The action record for an id. */
export function keyAction(id: ActionId): KeyAction {
  const a = KEY_ACTIONS.find((k) => k.id === id);
  if (!a) throw new Error(`No key action "${id}"`);
  return a;
}

/** Names for keys whose code doesn't already say it. */
const SPECIAL_NAMES: Record<string, string> = {
  ArrowUp: "↑",
  ArrowDown: "↓",
  ArrowLeft: "←",
  ArrowRight: "→",
  PageUp: "Page Up",
  PageDown: "Page Down",
  Space: "Space",
  Escape: "Esc",
  Period: ".",
  Comma: ",",
  Semicolon: ";",
  Slash: "/",
  NumpadEnter: "Num Enter",
  NumpadAdd: "Num +",
  NumpadSubtract: "Num −",
  NumpadDivide: "Num /",
  NumpadMultiply: "Num *",
  NumpadDecimal: "Num .",
};

/** A key's name for players: "W", "Num 8", "↑", "Esc". US layout letters. */
export function keyName(code: string): string {
  if (SPECIAL_NAMES[code]) return SPECIAL_NAMES[code];
  if (code.startsWith("Key")) return code.slice(3);
  if (code.startsWith("Digit")) return code.slice(5);
  if (code.startsWith("Numpad")) return `Num ${code.slice(6)}`;
  return code;
}

/** All keys of an action as one line for hover text and the Controls card: "W, I, Num 8, ↑". */
export function keysText(id: ActionId): string {
  return allKeys(keyAction(id)).map(keyName).join(", ");
}

/**
 * Hover text for a button: its own description followed by its keys, e.g.
 * "Send one ping now (keys: G, ;, Num 5)". With several actions each is
 * named: "(keys: Engine Order Up: W, I, Num 8, ↑; Engine Order Down: S, K, …)".
 * Any earlier "(keys: …)" is replaced, so calling it twice is harmless.
 */
export function withKeys(title: string, ids: readonly ActionId[]): string {
  const base = title.replace(/\s*\(keys: [^)]*\)$/, "").trim();
  const keys =
    ids.length === 1 ? keysText(ids[0]) : ids.map((id) => `${keyAction(id).label}: ${keysText(id)}`).join("; ");
  return base ? `${base} (keys: ${keys})` : `(keys: ${keys})`;
}
