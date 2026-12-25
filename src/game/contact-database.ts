/**
 * contact-database.ts — the in-game contact database: a reference book of
 * vessel classes and the ranges their sounds fall in.
 *
 * Plain-language summary:
 *   Real sonar crews identify a contact by comparing what they measure
 *   with a reference library of known ship types. This window does the
 *   same with the game's vessel classes (src/world/vessel-classes.ts). For
 *   each class it lists RANGES, not single numbers, because every ship in a
 *   class is a little different:
 *     - LOFAR lines: machinery hums (generators, pumps, engines), in hertz
 *     - DEMON: shaft rate and blade rate at the class's usual speeds, and
 *       the blade count (blade rate / shaft rate)
 *     - whether the class has one shaft or two, and fixed or variable pitch
 *     - whether it can run quiet (some lines can disappear)
 *   The player checks which class all their measurements fit.
 *
 *   Some values are the game's own choice, with no published source yet.
 *   Those carry a small dashed "?", the same mark the Manual uses. Clicking
 *   it opens the Manual's Not Sourced Yet topic. Which values get one is
 *   listed with the class itself (`assumed` in vessel-classes.ts and
 *   `assumedSigns` in sea-life.ts), never here, so a mark and its number
 *   stay together. A rate worked out from an assumed value is marked too.
 *
 *   The window has two pages, picked with the buttons at its top: Ships
 *   (submarines too) and Sea Life, the animals that make sound
 *   (src/world/sea-life.ts). It opens on the page last looked at. Animals have no fixed pitches or blade counts to list, so each card says
 *   what the animal looks like on every display instead.
 *
 *   `describeClass` builds the rows as plain text (tested without a
 *   browser); `DatabaseView` shows them in a window opened with the
 *   Database button or the Esc menu. The game pauses while it is open, like
 *   the Manual. Each card's sources are short numbered buttons, the same
 *   numbers as the Manual's Sources tab; a click opens the Manual at that
 *   source (full citation and address there). They are buttons, never web
 *   links, so the offline game never connects to the internet.
 */

import { SEA_LIFE_CLASSES, VESSEL_CLASSES, type AssumedValue, type Range, type SeaLifeClass, type VesselClass } from "../world/index.ts";

/** Written after an assumed value in a row's text, as in manual.md; shown on the card as a dashed "?" button. */
export const ASSUMED_MARK = "[?]";

/** Element id of the Manual's "Not Sourced Yet" topic, which a "?" opens (UNSOURCED_ID in src/manual/markdown.ts). */
const UNSOURCED_TOPIC = "m-src-unsourced";

/** One line of the database card: a label and its value, as text. */
export interface DatabaseRow {
  label: string;
  value: string;
  /** For the Sources row: the source ids (src/sources/sources.ts), shown as buttons. */
  sourceIds?: string[];
}

/**
 * A source's number in the Manual's Sources tab, and its short name for a
 * tooltip. In the game these are read from the Manual already in the page.
 */
export type SourceLookup = (id: string) => { n: string; name: string } | undefined;

/** Read a source's number and name from the Manual's Sources tab in the page. */
export function sourceFromManual(root: Document = document): SourceLookup {
  return (id) => {
    const el = root.getElementById(`m-src-${id}`);
    if (!el?.dataset.n) return undefined;
    return { n: el.dataset.n, name: el.querySelector("summary")?.textContent ?? "" };
  };
}

/** Format a range: "60 Hz" if fixed, "204-216 Hz" otherwise. */
function rangeText(r: Range, digits: number, unit: string): string {
  const a = r.min.toFixed(digits);
  const b = r.max.toFixed(digits);
  return a === b ? `${a} ${unit}` : `${a}-${b} ${unit}`;
}

/** Format a range of fractions as a percentage: "1-2%" for 0.01 to 0.02. */
function percentText(r: Range): string {
  const a = (r.min * 100).toFixed(0);
  const b = (r.max * 100).toFixed(0);
  return a === b ? `${a}%` : `${a}-${b}%`;
}

/** Shaft turns per second over the class's usual speeds (with the second shaft's offset). */
export function shaftRateRangeHz(cls: VesselClass): Range {
  const s = cls.shaftSpeed;
  const base =
    s.kind === "constant"
      ? { min: s.rpm.min / 60, max: s.rpm.max / 60 }
      : {
          min: (s.rpmPerKnot.min * cls.typicalSpeedKnots.min) / 60,
          max: (s.rpmPerKnot.max * cls.typicalSpeedKnots.max) / 60,
        };
  const extra = cls.shafts === 2 ? (cls.secondShaftOffset?.max ?? 0) : 0;
  return { min: base.min, max: base.max * (1 + extra) };
}

/** The database rows for one kind of sea life. */
export function describeSeaLife(kind: SeaLifeClass): DatabaseRow[] {
  // One sign's text, with the "?" mark if it rests on the game's own choice.
  const sign = (key: keyof SeaLifeClass["signs"]) =>
    kind.signs[key] + (kind.assumedSigns?.includes(key) ? ASSUMED_MARK : "");
  return [
    { label: "Waterfall", value: sign("waterfall") },
    { label: "LOFAR", value: sign("lofar") },
    { label: "DEMON", value: sign("demon") },
    { label: "By Ear", value: sign("listening") },
    { label: "On a Ping", value: sign("ping") },
    { label: "Where and When", value: sign("where") },
    { label: "Sources", value: kind.sources.join(", "), sourceIds: kind.sources },
  ];
}

/** The database rows for one class, in the order shown. */
export function describeClass(cls: VesselClass): DatabaseRow[] {
  // The blade rate is how often a propeller blade sweeps past: the shaft rate times the number of blades.
  const shaft = shaftRateRangeHz(cls);
  const blade = { min: shaft.min * cls.propellerBlades, max: shaft.max * cls.propellerBlades };
  // The "?" mark if any of these values is the game's own choice, otherwise nothing.
  const mark = (...values: AssumedValue[]) => (values.some((v) => cls.assumed.includes(v)) ? ASSUMED_MARK : "");
  const rows: DatabaseRow[] = [
    { label: "Usual Speed", value: rangeText(cls.typicalSpeedKnots, 0, "kn") + mark("speed") },
    {
      label: "Propellers",
      value:
        (cls.shafts === 2 ? "Two shafts" : "One shaft") +
        `, ${cls.propellerBlades} blades${mark("propellers")}, ` +
        (cls.shaftSpeed.kind === "constant"
          ? "variable pitch at a constant shaft rate (shaft line does not move with speed)"
          : "fixed pitch (shaft line moves with speed)"),
    },
    {
      label: "DEMON Shaft Rate",
      value:
        rangeText(shaft, 2, "Hz") +
        mark("shaftRate") +
        (cls.shafts === 2 && cls.secondShaftOffset
          ? ` (two close lines, ${percentText(cls.secondShaftOffset)} apart${mark("secondShaft")}; the gap is easiest to see at twice the blade rate)`
          : ""),
    },
    { label: "DEMON Blade Rate", value: rangeText(blade, 1, "Hz") + mark("shaftRate", "propellers") },
  ];
  // A diesel bolted straight to the shaft fires once per cylinder per turn, which makes its own line.
  if (cls.directDriveCylinders) {
    const { min, max } = cls.directDriveCylinders;
    const count = min === max ? `${min}` : `${min}${max === min + 1 ? " or " : " to "}${max}`;
    rows.push({
      label: "Engine Firing",
      value: `${rangeText({ min: shaft.min * min, max: shaft.max * max }, 1, "Hz")}${mark("shaftRate", "cylinders")} (diesel bolted to the shaft: ${count} x shaft rate)`,
    });
  }
  // One row for each machine that hums.
  for (const t of cls.machineryTonals) {
    rows.push({
      label: "LOFAR Line",
      value: `${rangeText(t.hz, 1, "Hz")}${t.assumed ? ASSUMED_MARK : ""}: ${t.label}${t.securable ? " (stops when running quiet)" : ""}`,
    });
  }
  rows.push({
    label: "Quiet State",
    value:
      cls.quietFloorReductionDb > 0
        ? `Yes: secures machinery, hiss about ${cls.quietFloorReductionDb} dB lower${mark("quietDrop")} when slow`
        : "No",
  });
  rows.push({ label: "Sources", value: cls.sources.join(", "), sourceIds: cls.sources });
  return rows;
}

/** Escape text for HTML. */
function esc(text: string): string {
  return text.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);
}

/** The "?" button beside an assumed value. It opens the Manual the same way a source number does. */
const ASSUMED_BUTTON =
  `<button type="button" class="db-src db-assumed" data-source="${UNSOURCED_TOPIC}" ` +
  `title="The game's own choice, no source yet (opens in the Manual)" aria-label="Assumed: no source yet">?</button>`;

/** A row's value cell: text (with a "?" button after each assumed value), or for Sources one numbered button per source. */
function cellHtml(r: DatabaseRow, lookup: SourceLookup): string {
  if (!r.sourceIds) return esc(r.value).replaceAll(ASSUMED_MARK, ASSUMED_BUTTON);
  const buttons = r.sourceIds.map((id) => {
    const s = lookup(id);
    if (!s) throw new Error(`Database: source "${id}" is not in the Manual's Sources`);
    return `<button type="button" class="db-src" data-source="m-src-${esc(id)}" title="${esc(s.name)} (opens in the Manual)">${esc(s.n)}</button>`;
  });
  return `${buttons.join(" ")} <span class="m-url">in the Manual's Sources</span>`;
}

/** The two pages of the database. */
export type DatabasePage = "ships" | "sea-life";

/** The sentence that explains the "?" mark, at the end of both pages' introductions. */
const MARK_NOTE = " A ? marks a value the game assumes: it has no source yet.";

/** What the top of the window says on each page. */
export const PAGE_INTRO: Record<DatabasePage, string> = {
  ships:
    "Every ship of a class is a little different, so each class lists ranges. A contact belongs to a class when everything you measure fits: LOFAR lines, DEMON shaft and blade rates, blade count and speed." +
    MARK_NOTE,
  "sea-life":
    "Animals make sound and can echo a ping, so they can look like a ship at first. None has a propeller, so none ever gives a DEMON line." +
    MARK_NOTE,
};

/** One page as HTML: a card per vessel class, or a card per kind of sea life. */
export function databaseHtml(page: DatabasePage, lookup: SourceLookup): string {
  const card = (c: { id: string; name: string; description: string }, rows: DatabaseRow[]) =>
    `<section class="db-class" data-class="${esc(c.id)}"><h3>${esc(c.name)}</h3>` +
    `<p class="sub">${esc(c.description)}</p><table><tbody>` +
    rows.map((r) => `<tr><th scope="row">${esc(r.label)}</th><td>${cellHtml(r, lookup)}</td></tr>`).join("") +
    `</tbody></table></section>`;
  return page === "ships"
    ? VESSEL_CLASSES.map((c) => card(c, describeClass(c))).join("")
    : SEA_LIFE_CLASSES.map((k) => card(k, describeSeaLife(k))).join("");
}

/** The database window: open, close, and switch between its two pages. */
export class DatabaseView {
  /** The window itself. */
  private readonly overlay: HTMLElement;
  /** What had the keyboard's attention before the window opened, so it can be given back. */
  private returnFocus: HTMLElement | null = null;

  /**
   * `openSource` is called with a source's element id in the Manual
   * (e.g. "m-src-mckenna-2012") when the player clicks a source number.
   */
  constructor(openSource: (id: string) => void, root: Document = document) {
    const byId = (id: string) => {
      const el = root.getElementById(id);
      if (!el) throw new Error(`Database: missing #${id}`);
      return el;
    };
    this.overlay = byId("database");
    const body = byId("database-body");
    // Fill the window with one of its two pages and show which button is picked.
    const lookup = sourceFromManual(root);
    const show = (page: DatabasePage) => {
      body.innerHTML = databaseHtml(page, lookup);
      body.scrollTop = 0;
      byId("database-intro").textContent = PAGE_INTRO[page];
      byId("database-ships").setAttribute("aria-pressed", String(page === "ships"));
      byId("database-sea-life").setAttribute("aria-pressed", String(page === "sea-life"));
    };
    byId("database-ships").addEventListener("click", () => show("ships"));
    byId("database-sea-life").addEventListener("click", () => show("sea-life"));
    show("ships");
    // A click on a source number closes this window and opens the Manual at that source.
    body.addEventListener("click", (e) => {
      const b = (e.target as HTMLElement).closest<HTMLElement>("[data-source]");
      if (!b) return;
      this.close();
      openSource(b.dataset.source!);
    });
    byId("database-button").addEventListener("click", () => this.open());
    byId("database-close").addEventListener("click", () => this.close());
    // A click on the dark area outside the window closes it.
    this.overlay.addEventListener("click", (e) => {
      if (e.target === this.overlay) this.close();
    });
  }

  /** True while the window is showing. */
  isOpen(): boolean {
    return !this.overlay.hidden;
  }

  /** Show the window (the game pauses while it is open). */
  open(): void {
    this.returnFocus = document.activeElement as HTMLElement | null;
    this.overlay.hidden = false;
    (this.overlay.querySelector("#database-close") as HTMLElement | null)?.focus();
  }

  /** Hide the window and return to where the player was. */
  close(): void {
    this.overlay.hidden = true;
    this.returnFocus?.focus();
  }

  /** Open it if closed, close it if open. */
  toggle(): void {
    if (this.isOpen()) this.close();
    else this.open();
  }
}
