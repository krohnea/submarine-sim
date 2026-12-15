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
 *     "## Section"   -> a section (A, B, C, Sources) with a heading
 *     "### Topic"    -> a topic that opens and closes with a click
 *                       (an HTML <details> element: no code needed, and it
 *                       works in every modern browser)
 *     A "##" section with no "###" topics becomes one clickable topic itself.
 *
 *   Only the small part of Markdown the Manual uses is understood:
 *   paragraphs, "- " bullets, "1. " numbered lists, tables, **bold**,
 *   *italic* or _italic_, `code` and [text](url). Links are shown as plain text with
 *   the address after them, never as clickable links, so the offline game
 *   never connects to the internet. <!-- comments --> are dropped.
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

/** Turn plain blocks of Markdown (no headings) into HTML. */
export function blocksToHtml(lines: string[]): string {
  const out: string[] = [];
  let i = 0;
  while (i < lines.length) {
    const line = lines[i];
    if (line.trim() === "") {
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
      // List: bullets or numbers, judged by the first item.
      const ordered = /^\s*\d+\./.test(line);
      const items: string[] = [];
      while (i < lines.length && /^\s*([-*]|\d+\.)\s/.test(lines[i])) {
        items.push(`<li>${inline(lines[i].replace(/^\s*([-*]|\d+\.)\s+/, ""))}</li>`);
        i++;
      }
      const tag = ordered ? "ol" : "ul";
      out.push(`<${tag}>${items.join("")}</${tag}>`);
    } else {
      // Paragraph: consecutive non-empty lines that start nothing else.
      const words: string[] = [];
      while (i < lines.length && lines[i].trim() !== "" && !/^\s*(\||[-*]\s|\d+\.\s)/.test(lines[i])) {
        words.push(lines[i].trim());
        i++;
      }
      out.push(`<p>${inline(words.join(" "))}</p>`);
    }
  }
  return out.join("\n");
}

/** A heading's words as a short id, e.g. "A. How to play" -> "a-how-to-play". */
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
      parts.push(topic(`All ${s.title.toLowerCase()}`, s.lead, `${id}-all`));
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
