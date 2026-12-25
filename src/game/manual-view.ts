/**
 * manual-view.ts — opens, closes and searches the in-game Manual.
 *
 * Plain-language summary:
 *   The Manual's text is already in the page (the build pastes it in from
 *   src/manual/manual.md). Each topic is an HTML <details> element, so the
 *   browser itself opens and closes topics on a click. This file adds:
 *     - opening and closing the Manual (Manual button, the Esc menu, Esc, Close)
 *     - the search box: hides topics that don't contain the words typed,
 *       opens the ones that do, and highlights the matches
 *     - Expand all / Collapse all
 *     - the section tabs (How to Play, Running a Sub and a Mission, The Real
 *       Science, Sources): one section shows at a time;
 *       while searching, matches from every section show together
 *     - pictures: when a topic opens, its live pictures are drawn
 *       (manual-figures.ts), once each
 *     - jumps: footnote numbers, "Science:" buttons and "Cited in" /
 *       "Linked from" buttons (data-goto, made by src/manual/markdown.ts)
 *       switch to the right tab, open the topic and scroll to it; Back
 *       returns to where you were, step by step. openAt() lets the contact
 *       database open the Manual straight at a source.
 *   main.ts asks isOpen() to pause the game while the Manual is open.
 *   The Proofing and testing suite's Manual tab (src/manual-tab/) uses this
 *   same class with { embedded: true }: the Manual is the whole page there,
 *   so there is no Manual button, Close button or dark area to click.
 */

import { renderFigures } from "./manual-figures.ts";
import { fillSourceDetails } from "../manual/source-details.ts";

/** The Manual window and its controls. */
export class ManualView {
  /** The Manual window. */
  private readonly overlay: HTMLElement;
  /** The part of it that scrolls, holding all the topics. */
  private readonly scroll: HTMLElement;
  /** The search box. */
  private readonly search: HTMLInputElement;
  /** The line under it that says how many topics match. */
  private readonly status: HTMLElement;
  /** Every topic, from every section. */
  private readonly topics: HTMLDetailsElement[];
  /** The sections (How to Play and so on). */
  private readonly sections: HTMLElement[];
  /** The buttons that pick a section. */
  private readonly tabs: HTMLButtonElement[];
  /** The section tab picked (its element id, e.g. "m-how-to-play"). */
  private currentSection = "";
  /** Each topic's original HTML, so search highlights can be removed again. */
  private readonly originalHtml = new Map<HTMLDetailsElement, string>();
  /** The element that had focus before the Manual opened, to return focus to it. */
  private returnFocus: HTMLElement | null = null;
  /** Where the player was before each jump, newest last, for Back. */
  private readonly history: { section: string; scrollTop: number; from: string }[] = [];
  /** The Back button (#manual-back); optional, so a page without one still gets working jumps. */
  private readonly back: HTMLButtonElement | null;

  /**
   * @param options.embedded true when the Manual is a whole page (the suite's
   *   Manual tab) rather than a pop-up window over the game: then it has no
   *   Manual or Close button and nothing closes it.
   */
  constructor(root: Document = document, options: { embedded?: boolean } = {}) {
    const byId = (id: string) => {
      const el = root.getElementById(id);
      if (!el) throw new Error(`Manual: missing #${id}`);
      return el;
    };
    this.overlay = byId("manual");
    this.scroll = byId("manual-scroll");
    this.search = byId("manual-search") as HTMLInputElement;
    this.status = byId("manual-status");
    // Draw each source's details table from the compact list first, so the
    // topics (and the search) start out with the finished text.
    fillSourceDetails(this.scroll);
    this.topics = [...this.scroll.querySelectorAll<HTMLDetailsElement>("details.m-topic")];
    for (const t of this.topics) {
      this.originalHtml.set(t, t.innerHTML);
      // Draw a topic's pictures the first time it opens (and after a search rebuilt it).
      t.addEventListener("toggle", () => {
        if (t.open) renderFigures(t);
      });
    }
    this.sections = [...this.scroll.querySelectorAll<HTMLElement>(".m-section")];
    this.tabs = [...this.overlay.querySelectorAll<HTMLButtonElement>("[data-manual-section]")];

    if (!options.embedded) {
      byId("manual-button").addEventListener("click", () => this.open());
      byId("manual-close").addEventListener("click", () => this.close());
      // Click on the dark area around the window closes it.
      this.overlay.addEventListener("click", (e) => {
        if (e.target === this.overlay) this.close();
      });
    }
    byId("manual-expand").addEventListener("click", () => this.setAllOpen(true));
    byId("manual-collapse").addEventListener("click", () => this.setAllOpen(false));
    this.back = root.getElementById("manual-back") as HTMLButtonElement | null;
    this.back?.addEventListener("click", () => this.goBack());
    // One listener for every jump button, so they keep working after a search rebuilds a topic.
    this.scroll.addEventListener("click", (e) => {
      const button = (e.target as HTMLElement).closest<HTMLElement>("[data-goto]");
      if (!button) return;
      e.preventDefault();
      this.history.push({
        section: this.currentSection,
        scrollTop: this.scroll.scrollTop,
        from: button.closest("details")?.id ?? "",
      });
      if (this.back) this.back.hidden = false;
      this.goTo(button.dataset.goto!);
    });
    this.search.addEventListener("input", () => this.filter(this.search.value));
    for (const b of this.tabs) {
      b.setAttribute("role", "tab");
      b.addEventListener("click", () => {
        // Picking a tab ends a search, so the whole section shows.
        if (this.search.value) {
          this.search.value = "";
          this.filter("");
        }
        this.showSection(b.dataset.manualSection!);
      });
    }
    this.showSection(this.tabs[0]?.dataset.manualSection ?? "");
    this.setStatus();
  }

  /** True while the Manual is showing. */
  isOpen(): boolean {
    return !this.overlay.hidden;
  }

  /** Show the Manual, ready to type a search. */
  open(): void {
    if (this.isOpen()) return;
    this.returnFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    this.overlay.hidden = false;
    // Open topics whose pictures were wiped by a palette or mode switch draw again now.
    for (const t of this.topics) if (t.open) renderFigures(t);
    this.search.focus();
  }

  /** Hide the Manual, forget the jumps made, and return to where the player was. */
  close(): void {
    if (!this.isOpen()) return;
    this.overlay.hidden = true;
    this.history.length = 0;
    if (this.back) this.back.hidden = true;
    this.returnFocus?.focus();
  }

  /** Open the Manual straight at one topic or source (an element id such as "m-src-thorp-1967"). */
  openAt(id: string): void {
    this.open();
    this.goTo(id);
  }

  /**
   * Show the topic or source with this element id: end any search, pick its
   * tab, open it, draw its pictures, scroll to it and briefly outline it.
   */
  private goTo(id: string): void {
    const target = this.scroll.querySelector<HTMLDetailsElement>(`#${CSS.escape(id)}`);
    if (!target) return;
    if (this.search.value) {
      this.search.value = "";
      this.filter("");
    }
    const section = target.closest<HTMLElement>(".m-section");
    if (section) this.showSection(section.id);
    target.open = true;
    renderFigures(target);
    this.flash(target);
  }

  /** Return to where the player was before the last jump. */
  private goBack(): void {
    const place = this.history.pop();
    if (this.back) this.back.hidden = this.history.length === 0;
    if (!place) return;
    if (this.search.value) {
      this.search.value = "";
      this.filter("");
    }
    this.showSection(place.section);
    this.scroll.scrollTop = place.scrollTop;
    const from = place.from ? this.scroll.querySelector<HTMLDetailsElement>(`#${CSS.escape(place.from)}`) : null;
    if (from) {
      from.open = true;
      this.flash(from, false);
    }
  }

  /** Scroll a topic into view (unless told not to) and outline it for a moment so the eye finds it. */
  private flash(topic: HTMLDetailsElement, scroll = true): void {
    if (scroll) topic.scrollIntoView({ block: "start" });
    topic.querySelector("summary")?.focus({ preventScroll: true });
    topic.classList.add("m-flash");
    setTimeout(() => topic.classList.remove("m-flash"), 1500);
  }

  /** Open it if closed, close it if open. */
  toggle(): void {
    if (this.isOpen()) this.close();
    else this.open();
  }

  /** Show one section (by element id) and mark its tab as picked. */
  showSection(id: string): void {
    this.currentSection = id;
    for (const s of this.sections) s.classList.toggle("m-off", s.id !== id);
    for (const b of this.tabs) b.setAttribute("aria-selected", String(b.dataset.manualSection === id));
    this.scroll.scrollTop = 0;
  }

  /** Open or close every topic that the search is showing. */
  private setAllOpen(open: boolean): void {
    for (const t of this.topics) {
      if (t.classList.contains("m-hidden") || t.closest(".m-off")) continue;
      t.open = open;
    }
  }

  /**
   * Show only topics containing every word typed (any order, any case),
   * open them, and highlight the words. An empty search shows everything
   * closed again.
   */
  filter(query: string): void {
    const words = query.toLowerCase().split(/\s+/).filter(Boolean);
    let shown = 0;
    for (const t of this.topics) {
      t.innerHTML = this.originalHtml.get(t)!;
      const text = (t.textContent ?? "").toLowerCase();
      const match = words.every((w) => text.includes(w));
      t.classList.toggle("m-hidden", !match);
      if (match) shown++;
      if (words.length) {
        t.open = match;
        if (match) highlight(t, words);
      } else {
        t.open = false;
      }
    }
    // A search rebuilds each topic, emptying its pictures: draw them again in open topics.
    for (const t of this.topics) if (t.open) renderFigures(t);
    // While searching, every section shows its matches; with no search, only the picked tab.
    for (const s of this.sections) s.classList.toggle("m-off", words.length === 0 && s.id !== this.currentSection);
    // Hide section headings whose topics are all hidden.
    for (const s of this.scroll.querySelectorAll<HTMLElement>(".m-section")) {
      const any = s.querySelector("details.m-topic:not(.m-hidden)");
      s.classList.toggle("m-hidden", !any);
    }
    this.setStatus(words.length ? shown : undefined);
  }

  /** Say how many topics there are, or how many match the search. */
  private setStatus(shown?: number): void {
    this.status.textContent =
      shown === undefined
        ? `${this.topics.length} topics. Click a topic to open it.`
        : shown === 0
          ? "No topic contains all those words."
          : `${shown} of ${this.topics.length} topics contain those words.`;
  }
}

/** Wrap each occurrence of the words in the topic's text with <mark>. */
function highlight(topic: HTMLElement, words: string[]): void {
  // Collect the pieces of plain text first, because marking a match changes the page while we walk through it.
  const walker = document.createTreeWalker(topic, NodeFilter.SHOW_TEXT);
  const textNodes: Text[] = [];
  while (walker.nextNode()) textNodes.push(walker.currentNode as Text);
  // One search pattern for all the words. Characters with a special meaning in patterns are made ordinary.
  const pattern = new RegExp(`(${words.map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|")})`, "gi");
  for (const node of textNodes) {
    const text = node.data;
    if (!pattern.test(text)) continue;
    pattern.lastIndex = 0;
    // Rebuild the text piece by piece: the part before each match, then the match with its mark.
    const frag = document.createDocumentFragment();
    let last = 0;
    for (const m of text.matchAll(pattern)) {
      frag.append(text.slice(last, m.index));
      const mark = document.createElement("mark");
      mark.className = "m-hit";
      mark.textContent = m[0];
      frag.append(mark);
      last = m.index! + m[0].length;
    }
    frag.append(text.slice(last));
    node.replaceWith(frag);
  }
}
