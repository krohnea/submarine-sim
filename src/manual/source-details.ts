/**
 * source-details.ts — the details table for each source in the Manual's
 * Sources tab.
 *
 * Plain-language summary:
 *   Every source in the Manual opens to a two-column table with one
 *   labelled row per detail: Title, Author(s), Year, Type, Published in,
 *   Where to find it, How the game uses it, Changes made for gameplay and
 *   Status. A row is left out when the source has nothing for it (a web
 *   page with no year, say). Under the table, "Cite as" gives the same
 *   details as one written-out reference.
 *
 *   To keep the game file small, the tables are not stored ready-made.
 *   At build time, src/manual/markdown.ts writes the sources once as a
 *   compact list (sourceDataScript(): one short row of values per source,
 *   in a <script type="application/json"> block that the browser never
 *   runs) and leaves an empty box in each source topic. When the Manual
 *   starts in the browser, src/game/manual-view.ts calls
 *   fillSourceDetails(), which turns each box into its table. The
 *   player sees exactly the same tables, and the Manual's search finds
 *   their words, because they are in place before anyone opens the Manual.
 *   Storing the labels and the reference once per source as finished HTML
 *   would add about 40 KB to each game file.
 *
 *   This file imports only the Source *type*, never the source list
 *   itself, so the browser code stays small.
 *
 *   The detailed checking notes (a source's `checked` field) are working
 *   notes for the project. They are never part of the list; they live in
 *   docs/sources-and-proofs.md.
 */

import type { Source } from "../sources/sources.ts";

/** The parts of a source the Manual shows. */
export type SourceShown = Pick<
  Source,
  "title" | "authors" | "year" | "type" | "publishedIn" | "link" | "howGameUses" | "changesForGameplay" | "verdict"
>;

/**
 * One source in the compact list, as values in a fixed order (no field
 * names, to save space): title, authors, year, type, published in, link,
 * how the game uses it, changes for gameplay, verdict. A missing value is 0.
 */
type SourceRow = [string, string[], number | 0, string, string | 0, string | 0, string, string | 0, Source["verdict"]];

/** The id of the compact list's <script> block. */
export const SOURCE_DATA_ID = "m-src-data";

/** Make text safe to put inside HTML. */
function escapeHtml(text: string): string {
  return text.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;");
}

/** "Surname, I." -> "Surname"; an organization's name stays whole. */
const surname = (author: string): string => author.split(",")[0];

/** Short form for a source's clickable title, e.g. "Chapman and Harris (1962)". */
export function shortCitation(s: Pick<Source, "title" | "authors" | "year">): string {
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
export function fullCitation(s: Pick<Source, "title" | "authors" | "year" | "type" | "publishedIn">): string {
  const a = s.authors;
  const who = a.length <= 1 ? (a[0] ?? "") : `${a.slice(0, -1).join("; ")} and ${a.at(-1)}`;
  const parts = [
    `${escapeHtml(who)}${s.year === undefined ? "" : ` (${s.year})`}`,
    `<i>${escapeHtml(s.title)}</i>`,
    s.publishedIn ? escapeHtml(s.publishedIn) : "",
    escapeHtml(capitalize(s.type)),
  ].filter(Boolean);
  // Join with ". ", but don't double a stop when a part already ends with one
  // (initials like "Collins, A. R.", or a title ending in "?").
  const endsWithStop = (text: string) => /[.?!](<\/i>)?$/.test(text);
  return parts.reduce((text, part) => (text ? `${text}${endsWithStop(text) ? " " : ". "}${part}` : part), "") + ".";
}

/** "web page" -> "Web page". */
const capitalize = (text: string): string => text.charAt(0).toUpperCase() + text.slice(1);

/** What each verdict means, in the player's words. */
const VERDICT_TEXT: Record<Source["verdict"], string> = {
  verified: "Checked: the source says what the game uses.",
  weak: "A weaker source (second-hand or unattributed), to be replaced with a stronger one.",
  fix: "Checked: the game or its citation differs from the source; a fix is planned.",
  "not-opened": "Not yet checked against the source itself.",
};

/**
 * One source's details table plus its "Cite as" line, as HTML.
 * Rows with nothing in them are left out.
 */
export function sourceDetailsHtml(s: SourceShown): string {
  const row = (label: string, value: string | undefined): string =>
    value ? `<tr><th scope="row">${label}</th><td>${value}</td></tr>` : "";
  const rows = [
    row("Title", escapeHtml(s.title)),
    row(s.authors.length === 1 ? "Author" : "Authors", s.authors.map(escapeHtml).join("; ")),
    row("Year", s.year === undefined ? undefined : String(s.year)),
    row("Type", escapeHtml(capitalize(s.type))),
    row("Published in", s.publishedIn && escapeHtml(s.publishedIn)),
    row("Where to find it", s.link && `<span class="m-url">${escapeHtml(s.link)}</span>`),
    row("How the game uses it", escapeHtml(s.howGameUses)),
    row("Changes made for gameplay", s.changesForGameplay && escapeHtml(s.changesForGameplay)),
    // One plain line: the verdict only, never the checking notes.
    row("Status", VERDICT_TEXT[s.verdict]),
  ].join("");
  return (
    `<table class="m-src-details"><tbody>${rows}</tbody></table>` +
    `<p class="m-cite"><b>Cite as:</b> ${fullCitation(s)}</p>`
  );
}

/**
 * Build time: the compact list of sources, in the order given (the same
 * order as the boxes' data-i numbers), as a <script> block the browser
 * keeps as data and never runs. "<" is written as \u003c so no text in a
 * source can end the block early.
 */
export function sourceDataScript(sources: readonly Source[]): string {
  const rows: SourceRow[] = sources.map((s) => [
    s.title,
    s.authors,
    s.year ?? 0,
    s.type,
    s.publishedIn ?? 0,
    s.link ?? 0,
    s.howGameUses,
    s.changesForGameplay ?? 0,
    s.verdict,
  ]);
  const json = JSON.stringify(rows).replaceAll("<", "\\u003c");
  return `<script type="application/json" id="${SOURCE_DATA_ID}">${json}</script>`;
}

/** Turn one compact row back into the parts of a source the Manual shows. */
function fromRow(r: SourceRow): SourceShown {
  const opt = <T>(v: T | 0): T | undefined => (v === 0 ? undefined : v);
  return {
    title: r[0],
    authors: r[1],
    year: opt(r[2]),
    type: r[3],
    publishedIn: opt(r[4]),
    link: opt(r[5]),
    howGameUses: r[6],
    changesForGameplay: opt(r[7]),
    verdict: r[8],
  };
}

/**
 * Turn Manual HTML text with empty source boxes into the finished HTML,
 * each box replaced by its details table and the compact list dropped.
 * Works on plain text, for the
 * tests; the browser does the same on the page with fillSourceDetails().
 * Both use fromRow() and sourceDetailsHtml(), so they draw the same table.
 * Text with no compact list is returned unchanged.
 */
export function expandSourceDetails(html: string): string {
  const data = html.match(new RegExp(`<script type="application/json" id="${SOURCE_DATA_ID}">([\\s\\S]*?)</script>`));
  if (!data) return html;
  const rows = JSON.parse(data[1]) as SourceRow[];
  return html
    .replace(data[0], "")
    .replace(/<div class="m-src-fill" data-i="(\d+)"><\/div>/g, (_, i: string) => sourceDetailsHtml(fromRow(rows[Number(i)])));
}

/**
 * In the browser: fill every source box under `root` with its details
 * table, then drop the compact list. Called once when the Manual starts.
 */
export function fillSourceDetails(root: HTMLElement): void {
  const data = root.querySelector(`#${SOURCE_DATA_ID}`);
  if (!data) return;
  const rows = JSON.parse(data.textContent ?? "[]") as SourceRow[];
  for (const box of root.querySelectorAll<HTMLElement>(".m-src-fill")) {
    box.outerHTML = sourceDetailsHtml(fromRow(rows[Number(box.dataset.i)]));
  }
  data.remove();
}
