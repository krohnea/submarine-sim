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
 *   main.ts asks isOpen() to pause the game while the Manual is open.
 */

import { renderFigures } from "./manual-figures.ts";

/** The Manual window and its controls. */
export class ManualView {
  private readonly overlay: HTMLElement;
  private readonly scroll: HTMLElement;
  private readonly search: HTMLInputElement;
  private readonly status: HTMLElement;
  private readonly topics: HTMLDetailsElement[];
  private readonly sections: HTMLElement[];
  private readonly tabs: HTMLButtonElement[];
  /** The section tab picked (its element id, e.g. "m-how-to-play"). */
  private currentSection = "";
  /** Each topic's original HTML, so search highlights can be removed again. */
  private readonly originalHtml = new Map<HTMLDetailsElement, string>();
  /** The element that had focus before the Manual opened, to return focus to it. */
  private returnFocus: HTMLElement | null = null;

  constructor(root: Document = document) {
    const byId = (id: string) => {
      const el = root.getElementById(id);
      if (!el) throw new Error(`Manual: missing #${id}`);
      return el;
    };
    this.overlay = byId("manual");
    this.scroll = byId("manual-scroll");
    this.search = byId("manual-search") as HTMLInputElement;
    this.status = byId("manual-status");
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

    byId("manual-button").addEventListener("click", () => this.open());
    byId("manual-close").addEventListener("click", () => this.close());
    byId("manual-expand").addEventListener("click", () => this.setAllOpen(true));
    byId("manual-collapse").addEventListener("click", () => this.setAllOpen(false));
    this.search.addEventListener("input", () => this.filter(this.search.value));
    // Click on the dark area around the window closes it.
    this.overlay.addEventListener("click", (e) => {
      if (e.target === this.overlay) this.close();
    });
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

  isOpen(): boolean {
    return !this.overlay.hidden;
  }

  open(): void {
    if (this.isOpen()) return;
    this.returnFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    this.overlay.hidden = false;
    this.search.focus();
  }

  close(): void {
    if (!this.isOpen()) return;
    this.overlay.hidden = true;
    this.returnFocus?.focus();
  }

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
  const walker = document.createTreeWalker(topic, NodeFilter.SHOW_TEXT);
  const textNodes: Text[] = [];
  while (walker.nextNode()) textNodes.push(walker.currentNode as Text);
  const pattern = new RegExp(`(${words.map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|")})`, "gi");
  for (const node of textNodes) {
    const text = node.data;
    if (!pattern.test(text)) continue;
    pattern.lastIndex = 0;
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
