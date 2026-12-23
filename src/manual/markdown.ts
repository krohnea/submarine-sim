/**
 * markdown.ts — turns the Manual's text (manual.md) into the Manual's HTML.
 *
 * Plain-language summary:
 *   The Manual is written in a simple text format (Markdown) so it is easy
 *   to read and edit. At build time, scripts/build.mjs calls manualToHtml()
 *   and pastes the result into the game file. Nothing here runs in the
 *   player's browser.
 *
 *   How the text becomes the Manual:
 *     "# Title"      -> ignored (the Manual window has its own title)
 *     text before the first "##" -> the introduction at the top
 *     "## Section"   -> a section (How to Play, Sources...) with a heading
 *     "### Topic"    -> a topic that opens and closes with a click
 *                       (an HTML <details> element: no code needed, and it
 *                       works in every modern browser)
 *     A "##" section with no "###" topics becomes one clickable topic itself.
 *
 *   Only the small part of Markdown the Manual uses is understood:
 *   paragraphs, "- " bullets, "1. " numbered lists (indent 2 spaces for a
 *   list inside a list), tables, **bold**, a whole-bold paragraph (a
 *   topic's one-line takeaway, styled to stand out),
 *   *italic* or _italic_, `code` and [text](url). Links are shown as plain text with
 *   the address after them, never as clickable links, so the offline game
 *   never connects to the internet. <!-- comments --> are dropped.
 *
 *   A line "[[figure: id | caption]]" becomes a picture box with that
 *   caption. The box is empty in the file: when the player opens the topic,
 *   the game draws the picture live with its own display code (see
 *   src/game/manual-figures.ts, which lists the ids).
 *
 *   Sources and cross-links (two levels, so every claim leads to a source):
 *     "[^id]"                  -> a numbered footnote: a small button that
 *                                 jumps to that source in the Sources tab.
 *                                 The id is a source id from
 *                                 src/sources/sources.ts. Numbers count up
 *                                 in the order sources are first cited.
 *     "[[science: Topic]]"     -> a "Science: Topic" button that jumps to
 *                                 that topic in The Real Science (used in
 *                                 How to Play and Running a Sub, which
 *                                 cite science rather than sources).
 *     "[?]"                    -> a "?" mark on a claim that has no source
 *                                 yet (a game choice, or a source used by
 *                                 analogy). It jumps to the "Not Sourced
 *                                 Yet" topic at the end of the Sources tab,
 *                                 which lists every topic that has one.
 *                                 Allowed in any section.
 *     a line "[[sources]]"     -> the whole source list, one topic per
 *                                 source: full citation, address, what the
 *                                 game uses it for, any change made for
 *                                 gameplay, a one-line status (the verdict
 *                                 only; the detailed checking notes live in
 *                                 docs/sources-and-proofs.md), and buttons
 *                                 back to every topic that cites it; then
 *                                 "Not Sourced Yet".
 *   A Real Science topic that other topics point to gets a line of buttons
 *   back to them. All jumps are <button>s handled by
 *   src/game/manual-view.ts, never web links. An unknown source id or
 *   topic name stops the build with an error, so a broken link can't ship.
 */

import { SOURCES, type Source } from "../sources/sources.ts";

/** Make text safe to put inside HTML. */
function escapeHtml(text: string): string {
  return text.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;");
}

/**
 * What inline() needs to turn "[^id]" and "[[science: ...]]" into jump
 * buttons. Set by manualToHtml() while it renders; without it those stay as
 * typed.
 */
interface CrossRefs {
  /** Footnote number of each cited source id. */
  footnote: Map<string, number>;
  /** Element id of each Real Science topic, by its title in lower case. */
  science: Map<string, string>;
}
let refs: CrossRefs | null = null;

/** Element id of the "Not Sourced Yet" topic that every "[?]" mark jumps to. */
export const UNSOURCED_ID = "m-src-unsourced";

/**
 * A button that jumps to another place in the Manual (handled by
 * manual-view.ts). Kept short on purpose: there are about 160 of them. No
 * type attribute is needed (the Manual has no form for a button to submit).
 */
function jumpButton(target: string, label: string, cls: string, title = ""): string {
  const tip = title ? ` title="${escapeHtml(title)}"` : "";
  return `<button class="${cls}" data-goto="${target}"${tip}>${label}</button>`;
}

/** Bold, italic, code and links inside one line of text. */
export function inline(text: string): string {
  let html = escapeHtml(text);
  if (refs) {
    const r = refs;
    html = html.replace(/\[\^([a-z0-9-]+)\]/g, (_m, id: string) => {
      const n = r.footnote.get(id);
      if (n === undefined) throw new Error(`Manual: footnote [^${id}] names no source in src/sources/sources.ts`);
      return `<sup>${jumpButton(`m-src-${id}`, String(n), "m-fn", `Source ${n}`)}</sup>`;
    });
    html = html.replaceAll(
      "[?]",
      `<sup>${jumpButton(UNSOURCED_ID, "?", "m-fn m-unsourced", "No source yet: see Not Sourced Yet")}</sup>`,
    );
    html = html.replace(/\[\[science:\s*([^\]]+?)\s*\]\]/g, (_m, name: string) => {
      const target = r.science.get(name.toLowerCase());
      if (!target) throw new Error(`Manual: [[science: ${name}]] names no topic in The Real Science`);
      return jumpButton(target, `Science: ${name}`, "m-sci");
    });
  }
  // Links: show the words, then the address in small type. Not clickable on purpose.
  html = html.replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (_m, words: string, url: string) => {
    return `${words} <span class="m-url">${url}</span>`;
  });
  html = html.replace(/`([^`]+)`/g, "<code>$1</code>");
  html = html.replace(/\*\*([^*]+)\*\*/g, "<b>$1</b>");
  html = html.replace(/(^|[^*])\*([^*\s][^*]*)\*/g, "$1<i>$2</i>");
  // _italic_ too (the code formatter, Prettier, writes italics this way).
  html = html.replace(/(^|[\s(])_([^_\s][^_]*)_(?=[\s.,;:)!?]|$)/g, "$1<i>$2</i>");
  return html;
}

/** Split a table row "| a | b |" into its cells. */
function tableCells(line: string): string[] {
  return line
    .trim()
    .replace(/^\|/, "")
    .replace(/\|$/, "")
    .split("|")
    .map((c) => c.trim());
}

/** How far a line is indented, in spaces. */
const indentOf = (line: string): number => line.length - line.trimStart().length;

/**
 * One list, with lists inside it for deeper-indented lines.
 * Bullets or numbers are judged by the list's first item.
 */
function listToHtml(lines: string[]): string {
  const base = indentOf(lines[0]);
  const tag = /^\s*\d+\./.test(lines[0]) ? "ol" : "ul";
  const items: string[] = [];
  let i = 0;
  while (i < lines.length) {
    let item = inline(lines[i].replace(/^\s*([-*]|\d+\.)\s+/, ""));
    i++;
    const inner: string[] = [];
    while (i < lines.length && indentOf(lines[i]) >= base + 2) inner.push(lines[i++]);
    if (inner.length) item += listToHtml(inner);
    items.push(`<li>${item}</li>`);
  }
  return `<${tag}>${items.join("")}</${tag}>`;
}

/** A picture line: "[[figure: id | caption]]". */
export const FIGURE_LINE = /^\[\[figure:\s*([a-z0-9-]+)\s*\|\s*(.+?)\s*\]\]$/;

/** Turn plain blocks of Markdown (no headings) into HTML. */
export function blocksToHtml(lines: string[]): string {
  const out: string[] = [];
  let i = 0;
  while (i < lines.length) {
    const line = lines[i];
    const figure = FIGURE_LINE.exec(line.trim());
    if (line.trim() === "") {
      i++;
    } else if (figure) {
      // A live picture: an empty box that the game fills when the topic opens.
      out.push(
        `<figure class="m-fig" data-fig="${figure[1]}"><div class="m-fig-art"></div><figcaption>${inline(figure[2])}</figcaption></figure>`,
      );
      i++;
    } else if (/^\s*\|/.test(line)) {
      // Table: first row is the header, second is the "| --- |" divider.
      const rows: string[] = [];
      while (i < lines.length && /^\s*\|/.test(lines[i])) rows.push(lines[i++]);
      const [head, , ...body] = rows;
      const th = tableCells(head)
        .map((c) => `<th>${inline(c)}</th>`)
        .join("");
      const trs = body
        .map(
          (r) =>
            `<tr>${tableCells(r)
              .map((c) => `<td>${inline(c)}</td>`)
              .join("")}</tr>`,
        )
        .join("");
      out.push(`<table><thead><tr>${th}</tr></thead><tbody>${trs}</tbody></table>`);
    } else if (/^\s*([-*]|\d+\.)\s/.test(line)) {
      // List: bullets or numbers. Lines indented 2 or more spaces deeper
      // than the list's first item become a list inside the item above them.
      const listLines: string[] = [];
      while (i < lines.length && /^\s*([-*]|\d+\.)\s/.test(lines[i])) listLines.push(lines[i++]);
      out.push(listToHtml(listLines));
    } else {
      // Paragraph: consecutive non-empty lines that start nothing else.
      const words: string[] = [];
      while (i < lines.length && lines[i].trim() !== "" && !/^\s*(\||[-*]\s|\d+\.\s)/.test(lines[i])) {
        words.push(lines[i].trim());
        i++;
      }
      const text = words.join(" ");
      // A paragraph that is all bold is a topic's one-line takeaway.
      const takeaway = /^\*\*[^*]+\*\*$/.test(text);
      out.push(takeaway ? `<p class="m-takeaway">${inline(text)}</p>` : `<p>${inline(text)}</p>`);
    }
  }
  return out.join("\n");
}

/** A heading's words as a short id, e.g. "How to Play" -> "how-to-play". */
export function slug(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

/** One clickable topic. `extra` is HTML added at the end of its body. */
function topic(title: string, body: string[], id: string, extra = ""): string {
  return `<details class="m-topic" id="m-${id}"><summary>${inline(title)}</summary><div class="m-body">${blocksToHtml(body)}${extra}</div></details>`;
}

/** The section headings, for the Manual's "jump to" buttons. */
export interface ManualSection {
  id: string;
  title: string;
}

/** The section that holds the science topics that "[[science: ...]]" points to. */
const SCIENCE_SECTION = "The Real Science";

/** "Surname, I." -> "Surname"; an organization's name stays whole. */
const surname = (author: string): string => author.split(",")[0];

/** Short form for a source's clickable title, e.g. "Chapman and Harris (1962)". */
export function shortCitation(s: Source): string {
  const a = s.authors;
  const who =
    a.length === 0
      ? ""
      : a.length === 1
        ? surname(a[0])
        : a.length === 2
          ? `${surname(a[0])} and ${surname(a[1])}`
          : `${surname(a[0])} et al.`;
  const year = s.year === undefined ? "" : ` (${s.year})`;
  return who ? `${who}${year}: ${s.title}` : `${s.title}${year}`;
}

/** Full citation, e.g. "Chapman, R. P. and Harris, J. H. (1962). <i>Title</i>. Journal, vol. 34. Paper." */
export function fullCitation(s: Source): string {
  const a = s.authors;
  const who = a.length <= 1 ? (a[0] ?? "") : `${a.slice(0, -1).join("; ")} and ${a.at(-1)}`;
  const parts = [
    `${escapeHtml(who)}${s.year === undefined ? "" : ` (${s.year})`}`,
    `<i>${escapeHtml(s.title)}</i>`,
    s.publishedIn ? escapeHtml(s.publishedIn) : "",
    escapeHtml(s.type.charAt(0).toUpperCase() + s.type.slice(1)),
  ].filter(Boolean);
  // Join with ". ", but don't double a stop when a part already ends with one
  // (initials like "Collins, A. R.", or a title ending in "?").
  const endsWithStop = (text: string) => /[.?!](<\/i>)?$/.test(text);
  return parts.reduce((text, part) => (text ? `${text}${endsWithStop(text) ? " " : ". "}${part}` : part), "") + ".";
}

/** What each verdict means, in the player's words. */
const VERDICT_TEXT: Record<Source["verdict"], string> = {
  verified: "Checked: the source says what the game uses.",
  weak: "A weaker source (second-hand or unattributed), to be replaced with a stronger one.",
  fix: "Checked: the game or its citation differs from the source; a fix is planned.",
  "not-opened": "Not yet checked against the source itself.",
};

/** A place in the Manual that cites or points to something, for "back" buttons. */
interface Place {
  id: string;
  title: string;
}

/** One source as a topic in the Sources tab. */
function sourceTopic(s: Source, n: number, citedIn: Place[]): string {
  const rows = [
    `<p>${fullCitation(s)}</p>`,
    s.link ? `<p><b>Where to find it:</b> <span class="m-url">${escapeHtml(s.link)}</span></p>` : "",
    `<p><b>How the game uses it:</b> ${escapeHtml(s.howGameUses)}</p>`,
    s.changesForGameplay ? `<p><b>Changes made for gameplay:</b> ${escapeHtml(s.changesForGameplay)}</p>` : "",
    // One plain line: the checking notes (s.checked) are working notes for
    // the project, kept in docs/sources-and-proofs.md, not shown to players.
    `<p><b>Status:</b> ${VERDICT_TEXT[s.verdict]}</p>`,
    backButtons("Cited in", citedIn),
  ];
  return `<details class="m-topic m-src" id="m-src-${s.id}" data-n="${n}"><summary>${n}. ${escapeHtml(shortCitation(s))}</summary><div class="m-body">${rows.join("")}</div></details>`;
}

/** The "Not Sourced Yet" topic: what a "?" mark means, and buttons back to every topic that has one. */
function unsourcedTopic(markedIn: Place[]): string {
  const body =
    "<p><b>A ? mark means no source backs that claim yet.</b></p>" +
    "<p>It is the game's own choice, or a source used by analogy (for example, a rule for ships applied to a submarine). " +
    "The game still works this way; the mark says the number isn't proven yet. As sources are found, these marks become numbered footnotes.</p>" +
    backButtons("Marked in", markedIn);
  return `<details class="m-topic m-src" id="${UNSOURCED_ID}"><summary>Not Sourced Yet</summary><div class="m-body">${body}</div></details>`;
}

/** A line of buttons back to the places that cite or point here (empty if none). */
function backButtons(label: string, places: Place[]): string {
  if (!places.length) return "";
  const buttons = places.map((p) => jumpButton(p.id, escapeHtml(p.title), "m-back-ref"));
  return `<p class="m-backrefs"><b>${label}:</b> ${buttons.join(" ")}</p>`;
}

/**
 * Turn the whole Manual text into HTML.
 * `sources` is the shared source list that "[^id]" footnotes and the
 * "[[sources]]" line read from (tests may pass their own).
 * Returns the HTML, the list of sections, how many topics there are, and
 * the footnote number given to each source id.
 */
export function manualToHtml(
  markdown: string,
  sources: readonly Source[] = SOURCES,
): { html: string; sections: ManualSection[]; topicCount: number; sourceNumbers: Map<string, number> } {
  const lines = markdown.replace(/<!--[\s\S]*?-->/g, "").split(/\r?\n/);
  const intro: string[] = [];
  const sections: { title: string; lead: string[]; topics: { title: string; body: string[] }[] }[] = [];
  for (const line of lines) {
    const current = sections.at(-1);
    if (/^#\s/.test(line)) continue;
    if (/^##\s/.test(line)) {
      sections.push({ title: line.replace(/^##\s+/, "").trim(), lead: [], topics: [] });
    } else if (/^###\s/.test(line)) {
      if (!current) throw new Error(`Manual topic outside a section: ${line}`);
      current.topics.push({ title: line.replace(/^###\s+/, "").trim(), body: [] });
    } else if (!current) {
      intro.push(line);
    } else if (current.topics.length) {
      current.topics.at(-1)!.body.push(line);
    } else {
      current.lead.push(line);
    }
  }

  // First pass: number the sources in the order they are first cited, note
  // which topics cite each one and which topics point to each science topic.
  const byId = new Map(sources.map((s) => [s.id, s]));
  const footnote = new Map<string, number>();
  const citedIn = new Map<string, Place[]>();
  const science = new Map<string, string>();
  const pointedFrom = new Map<string, Place[]>();
  const unsourcedIn: Place[] = [];
  const sci = sections.find((s) => s.title === SCIENCE_SECTION);
  for (const t of sci?.topics ?? []) science.set(t.title.toLowerCase(), `m-${slug(SCIENCE_SECTION)}-${slug(t.title)}`);
  const addPlace = (map: Map<string, Place[]>, key: string, place: Place) => {
    const list = map.get(key) ?? [];
    if (!list.some((p) => p.id === place.id)) list.push(place);
    map.set(key, list);
  };
  for (const s of sections) {
    for (const t of s.topics) {
      const place = { id: `m-${slug(s.title)}-${slug(t.title)}`, title: `${s.title}: ${t.title}` };
      const text = t.body.join("\n");
      for (const [, id] of text.matchAll(/\[\^([a-z0-9-]+)\]/g)) {
        if (!byId.has(id))
          throw new Error(`Manual: footnote [^${id}] in "${t.title}" names no source in src/sources/sources.ts`);
        if (!footnote.has(id)) footnote.set(id, footnote.size + 1);
        addPlace(citedIn, id, place);
      }
      for (const [, name] of text.matchAll(/\[\[science:\s*([^\]]+?)\s*\]\]/g)) {
        const target = science.get(name.toLowerCase());
        if (!target)
          throw new Error(`Manual: [[science: ${name}]] in "${t.title}" names no topic in ${SCIENCE_SECTION}`);
        addPlace(pointedFrom, target, place);
      }
      if (text.includes("[?]") && !unsourcedIn.some((p) => p.id === place.id)) unsourcedIn.push(place);
    }
  }
  // Sources nobody cites yet still get a number, after the cited ones.
  for (const s of sources) if (!footnote.has(s.id)) footnote.set(s.id, footnote.size + 1);

  refs = { footnote, science };
  try {
    let topicCount = 0;
    const parts = [`<div class="m-intro">${blocksToHtml(intro)}</div>`];
    for (const s of sections) {
      const id = slug(s.title);
      parts.push(`<section class="m-section" id="m-${id}"><h3>${inline(s.title)}</h3>`);
      const listHere = s.lead.some((l) => l.trim() === "[[sources]]");
      if (listHere) {
        // The source list: one topic per source, in footnote order.
        const lead = s.lead.filter((l) => l.trim() !== "[[sources]]");
        if (lead.some((l) => l.trim())) parts.push(`<div class="m-lead">${blocksToHtml(lead)}</div>`);
        const ordered = [...sources].sort((a, b) => footnote.get(a.id)! - footnote.get(b.id)!);
        for (const src of ordered) parts.push(sourceTopic(src, footnote.get(src.id)!, citedIn.get(src.id) ?? []));
        topicCount += ordered.length;
        if (unsourcedIn.length) {
          parts.push(unsourcedTopic(unsourcedIn));
          topicCount += 1;
        }
      } else if (s.topics.length) {
        if (s.lead.some((l) => l.trim())) parts.push(`<div class="m-lead">${blocksToHtml(s.lead)}</div>`);
        for (const t of s.topics) {
          const tid = `${id}-${slug(t.title)}`;
          parts.push(topic(t.title, t.body, tid, backButtons("Linked from", pointedFrom.get(`m-${tid}`) ?? [])));
        }
        topicCount += s.topics.length;
      } else {
        // A section with no topics folds up as a single topic.
        parts.push(topic(`All ${s.title}`, s.lead, `${id}-all`));
        topicCount += 1;
      }
      parts.push(`</section>`);
    }
    return {
      html: parts.join("\n"),
      sections: sections.map((s) => ({ id: `m-${slug(s.title)}`, title: s.title })),
      topicCount,
      sourceNumbers: footnote,
    };
  } finally {
    refs = null;
  }
}
