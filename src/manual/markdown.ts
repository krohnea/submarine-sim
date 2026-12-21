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
 */

/** Make text safe to put inside HTML. */
function escapeHtml(text: string): string {
  return text.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;");
}

/** Bold, italic, code and links inside one line of text. */
export function inline(text: string): string {
  let html = escapeHtml(text);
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

/** One clickable topic. */
function topic(title: string, body: string[], id: string): string {
  return `<details class="m-topic" id="m-${id}"><summary>${inline(title)}</summary><div class="m-body">${blocksToHtml(body)}</div></details>`;
}

/** The section headings, for the Manual's "jump to" buttons. */
export interface ManualSection {
  id: string;
  title: string;
}

/**
 * Turn the whole Manual text into HTML.
 * Returns the HTML, the list of sections, and how many topics there are.
 */
export function manualToHtml(markdown: string): { html: string; sections: ManualSection[]; topicCount: number } {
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

  let topicCount = 0;
  const parts = [`<div class="m-intro">${blocksToHtml(intro)}</div>`];
  for (const s of sections) {
    const id = slug(s.title);
    parts.push(`<section class="m-section" id="m-${id}"><h3>${inline(s.title)}</h3>`);
    if (s.topics.length) {
      if (s.lead.some((l) => l.trim())) parts.push(`<div class="m-lead">${blocksToHtml(s.lead)}</div>`);
      for (const t of s.topics) parts.push(topic(t.title, t.body, `${id}-${slug(t.title)}`));
      topicCount += s.topics.length;
    } else {
      // A section with no topics (e.g. Sources) folds up as a single topic.
      parts.push(topic(`All ${s.title}`, s.lead, `${id}-all`));
      topicCount += 1;
    }
    parts.push(`</section>`);
  }
  return {
    html: parts.join("\n"),
    sections: sections.map((s) => ({ id: `m-${slug(s.title)}`, title: s.title })),
    topicCount,
  };
}
