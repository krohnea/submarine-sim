/**
 * contacts-view.ts — the Contacts view of the side panel: the contact log
 * as a list, one row per contact.
 *
 * Plain-language summary:
 *   Each row shows the contact's label (S-1, S-2...), the player's
 *   classification (a drop-down), its latest bearing and which way the
 *   bearing is drawing (degrees per minute), whether the tracker still has
 *   it, and range, course and speed once the player has a solution. Click a
 *   row to pick that contact: it is drawn brighter on the charts and the
 *   Plot tab works on it. Each row also has buttons to open it on the Plot
 *   tab, stop or restart its tracker, and remove it.
 *
 *   The list is rebuilt only when the log's shape changes (a contact added,
 *   removed, lost, reclassified or solved), and its numbers are refreshed
 *   in place a few times a second, so drop-downs stay usable.
 */

import { keysText } from "./keymap.ts";
import {
  CLASSIFICATIONS,
  bearingRate,
  fitScore,
  legCount,
  ownAt,
  solutionPosition,
  type Classification,
  type Contact,
} from "./contacts.ts";
import type { Game } from "./game.ts";

/** A bearing as three digits, the way crews say it: 7 becomes "007°". */
const pad3 = (deg: number) => `${String(Math.round(((deg % 360) + 360) % 360) % 360).padStart(3, "0")}°`;
/** Make text safe to put into the page: characters that mean something in HTML are swapped for codes. */
const esc = (t: string) => t.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);

/** The contact log on the screen: a row for each contact, with its buttons. */
export class ContactsView {
  /** The session it reads. Swapped when a new mission starts. */
  game: Game;
  /** Label of the picked contact, or null. */
  selected: string | null = null;
  /** The player picked a contact (click on its row). */
  onSelect: (label: string | null) => void = () => {};
  /** The player asked to open a contact on the Plot tab. */
  onPlot: (label: string) => void = () => {};
  /** The player asked to put this contact's tracker back on the current cursor bearing. */
  onRetrack: (label: string) => void = () => {};
  /** The part of the page the rows go in. */
  private readonly list: HTMLElement;
  /** A short summary of what the rows show. When it changes, the rows are rebuilt. */
  private shape = "";

  /** Listen for clicks and choices anywhere in the list. One listener covers all rows, even ones added later. */
  constructor(list: HTMLElement, game: Game) {
    this.list = list;
    this.game = game;
    list.addEventListener("click", (e) => {
      const target = e.target as HTMLElement;
      // Which row was clicked, and which button in it, if any.
      const row = target.closest<HTMLElement>("[data-contact]");
      if (!row) return;
      const label = row.dataset.contact!;
      const action = target.closest<HTMLElement>("[data-action]")?.dataset.action;
      const contact = this.game.contacts.byLabel(label);
      if (!contact) return;
      if (action === "pick") this.select(label);
      else if (action === "plot") this.onPlot(label);
      else if (action === "stop") this.game.contacts.stop(contact);
      else if (action === "retrack") this.onRetrack(label);
      else if (action === "remove") {
        this.game.contacts.remove(contact);
        if (this.selected === label) this.select(null);
        // A click anywhere else on the row picks the contact.
      } else if (!target.closest("select")) this.select(label);
    });
    list.addEventListener("change", (e) => {
      const select = e.target as HTMLSelectElement;
      const row = select.closest<HTMLElement>("[data-contact]");
      const contact = row && this.game.contacts.byLabel(row.dataset.contact!);
      if (!contact) return;
      contact.classification = select.value as Classification;
      this.game.contacts.onChange();
    });
  }

  /** Pick a contact (or null for none) and tell the game. */
  select(label: string | null): void {
    this.selected = label;
    this.onSelect(label);
    this.render(true);
  }

  /** Redraw: rebuild rows if the log's shape changed, else just refresh the numbers. */
  render(force = false): void {
    const contacts = this.game.contacts.contacts;
    const shape =
      contacts.map((c) => `${c.label}|${c.tracking}|${c.classification}|${c.solution ? 1 : 0}`).join(",") +
      `#${this.selected}`;
    if (force || shape !== this.shape) {
      this.shape = shape;
      // Rebuilding the rows would drop keyboard focus: remember which button had it and give it back.
      const focused = document.activeElement as HTMLElement | null;
      const focusRow = this.list.contains(focused)
        ? focused?.closest<HTMLElement>("[data-contact]")?.dataset.contact
        : undefined;
      const focusAction = focused?.dataset.action;
      this.list.innerHTML = contacts.length
        ? contacts.map((c) => this.rowHtml(c)).join("")
        : `<p class="sub">No contacts yet. Click a trace on the waterfall (or train the narrowband on one) and press <b>New Contact</b> (keys: ${keysText("newContact")}): a tracker follows it and records its bearings.</p>`;
      if (focusRow && focusAction) {
        this.list.querySelector<HTMLElement>(`[data-contact="${focusRow}"] [data-action="${focusAction}"]`)?.focus();
      }
    }
    // Bearings change every couple of seconds, so only their text is refreshed.
    for (const c of contacts) {
      const el = this.list.querySelector<HTMLElement>(`[data-contact="${c.label}"] .c-now`);
      if (el) el.textContent = this.nowText(c);
    }
  }

  /** The page text for one contact's row. */
  private rowHtml(c: Contact): string {
    const options = CLASSIFICATIONS.map(
      (k) => `<option${k === c.classification ? " selected" : ""}>${esc(k)}</option>`,
    ).join("");
    return (
      // Top line: label, what you call it, and whether its tracker still has it. Then the numbers, then the buttons.
      `<div class="contact${c.label === this.selected ? " picked" : ""}" data-contact="${c.label}">` +
      `<div class="c-top"><button type="button" class="c-pick" data-action="pick" aria-pressed="${c.label === this.selected}" title="Pick ${c.label}: highlighted on the charts and ready on the Plot tab">${c.label}</button>` +
      `<select aria-label="Classification of ${c.label}">${options}</select>` +
      `<span class="c-state ${c.tracking ? "on" : "off"}">${c.tracking ? "tracking" : "lost"}</span></div>` +
      `<div class="c-now">${esc(this.nowText(c))}</div>` +
      `<div class="c-actions">` +
      `<button type="button" data-action="plot" title="Open ${c.label} on the Plot tab to work out its range, course and speed">Plot</button>` +
      (c.tracking
        ? `<button type="button" data-action="stop" title="Stop the tracker (the bearings so far are kept)">Stop</button>`
        : `<button type="button" data-action="retrack" title="Put this tracker on the waterfall cursor bearing">Track at cursor</button>`) +
      `<button type="button" data-action="remove" title="Remove ${c.label} from the log">Remove</button>` +
      `</div></div>`
    );
  }

  /** Bearing, its trend, and the solution, in one line. */
  private nowText(c: Contact): string {
    const last = c.bearings.at(-1);
    if (!last) return "";
    const rate = bearingRate(c);
    // Less than 0.05 degrees a minute counts as steady.
    const trend =
      rate === null
        ? ""
        : Math.abs(rate) < 0.05
          ? ", steady"
          : `, drawing ${rate > 0 ? "right" : "left"} ${Math.abs(rate).toFixed(1)}°/min`;
    let text = `${pad3(last.bearingDeg)}${trend}${c.array === "towed" ? " · towed array" : ""}`;
    if (c.solution) {
      // Run the solution forward to this moment, and measure its range from where you think you are.
      const now = this.game.world.timeSeconds;
      const own = this.game.navigation;
      const p = solutionPosition(c.solution, ownAt(c, c.solution.timeSeconds), now);
      const range = Math.hypot(p.x - own.x, p.y - own.y);
      text +=
        ` · solution: ${(range / 1000).toFixed(1)} km, course ${pad3(c.solution.courseDeg)}, ${c.solution.speedKnots.toFixed(1)} kn` +
        ` (fit ${fitScore(c, c.solution).toFixed(1)}°, ${legCount(c)} leg${legCount(c) === 1 ? "" : "s"})`;
    }
    return text;
  }
}
