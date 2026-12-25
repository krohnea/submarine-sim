/**
 * plain-text.ts — writes the Manual out as plain, readable text.
 *
 * Plain-language summary:
 *   The front page's "Read the Manual" box offers the Manual's words as a
 *   plain .txt file, for reading in any text editor (Notepad, TextEdit) or
 *   keeping as notes. It is made at build time from the very same HTML the
 *   game's Manual uses (manualToHtml in markdown.ts, with the source tables
 *   filled in by expandSourceDetails), so its words, footnote numbers and
 *   sources always match the game's Manual.
 *
 *   How each part of the Manual is written as text:
 *     - section names (How to Play ...) in capitals between rules of "=";
 *     - topic names underlined with "-";
 *     - bullet points as "- ", numbered steps as "1. ", nested ones indented;
 *     - footnotes as [12], and claims with no source yet as [?];
 *     - "Why it works" buttons as the name of the science topic to look up;
 *     - live pictures, which only the game can draw, as their caption in
 *       [Picture: ...] (each caption already says it is drawn live);
 *     - tables as one line per row, cells split by " | ";
 *     - each source's details as "Label: value" lines.
 *   No lines are wrapped by hand: text editors wrap long lines themselves.
 *
 *   It only understands the small, fixed set of tags that markdown.ts and
 *   source-details.ts write. tests/standalone-manual.test.ts checks that no
 *   tag is left over, so a new kind of tag there shows up as a failing test.
 */

/** One piece of the parsed Manual: a tag with its children, or plain text. */
type Node = { tag: string; attrs: Record<string, string>; children: Node[] } | { text: string };

/** Turn the HTML character codes the Manual uses back into characters. */
function decode(text: string): string {
  return text.replace(/&(#\d+|#x[0-9a-f]+|amp|lt|gt|quot|apos|nbsp);/gi, (_, code: string) => {
    const c = code.toLowerCase();
    if (c === "amp") return "&";
    if (c === "lt") return "<";
    if (c === "gt") return ">";
    if (c === "quot") return '"';
    if (c === "apos") return "'";
    if (c === "nbsp") return " ";
    return String.fromCodePoint(c.startsWith("#x") ? parseInt(c.slice(2), 16) : parseInt(c.slice(1), 10));
  });
}

/** Read the Manual's HTML into a tree of tags and text (it is always well formed). */
function parse(html: string): Node[] {
  const root: Node[] = [];
  const stack: { tag: string; attrs: Record<string, string>; children: Node[] }[] = [];
  const add = (n: Node) => (stack.length ? stack[stack.length - 1].children : root).push(n);
  const tagRe = /<(\/?)([a-z0-9]+)([^>]*)>/gi;
  let last = 0;
  for (let m = tagRe.exec(html); m; m = tagRe.exec(html)) {
    if (m.index > last) add({ text: decode(html.slice(last, m.index)) });
    last = tagRe.lastIndex;
    const [, closing, tag, rest] = m;
    if (closing) {
      // Close back to the matching tag.
      while (stack.length && stack.pop()!.tag !== tag.toLowerCase());
      continue;
    }
    const attrs: Record<string, string> = {};
    for (const a of rest.matchAll(/([a-z-]+)="([^"]*)"/gi)) attrs[a[1].toLowerCase()] = decode(a[2]);
    const node = { tag: tag.toLowerCase(), attrs, children: [] as Node[] };
    add(node);
    if (!/^(br|hr|img|input|meta|link)$/.test(node.tag) && !rest.trim().endsWith("/")) stack.push(node);
  }
  if (last < html.length) add({ text: decode(html.slice(last)) });
  return root;
}

/** Does this part of the page carry the style name `c`? (A part can carry several, separated by spaces.) */
const hasClass = (n: Node, c: string) => "tag" in n && (n.attrs.class ?? "").split(/\s+/).includes(c);

/** The words inside a part of the Manual, on one line (footnotes and buttons written as text). */
function inline(nodes: Node[]): string {
  let out = "";
  for (const n of nodes) {
    if ("text" in n) {
      out += n.text;
      continue;
    }
    if (n.tag === "button" && hasClass(n, "m-fn")) out += `[${inline(n.children).trim()}]`;
    else if (n.tag === "button" && hasClass(n, "m-sci"))
      out += `"${inline(n.children)
        .replace(/^Science:\s*/, "")
        .trim()}" (The Real Science)`;
    else if (n.tag === "br") out += " ";
    else out += inline(n.children);
  }
  return out;
}

/** Tidy one line: single spaces, no space before a footnote, buttons joined with ";". */
function tidy(line: string): string {
  return line
    .replace(/\s+/g, " ")
    .replace(/ \[(\d+|\?)\]/g, "[$1]")
    .replace(/\(The Real Science\) "/g, '(The Real Science); "')
    .trim();
}

/** Write a list (bulleted or numbered), with nested lists indented two spaces per level. */
function list(n: Extract<Node, { tag: string }>, depth: number, out: string[]): void {
  let i = 1;
  for (const li of n.children) {
    if (!("tag" in li) || li.tag !== "li") continue;
    const own = li.children.filter((c) => !("tag" in c && (c.tag === "ul" || c.tag === "ol")));
    const marker = n.tag === "ol" ? `${i++}. ` : "- ";
    out.push("  ".repeat(depth) + marker + tidy(inline(own)));
    for (const c of li.children) if ("tag" in c && (c.tag === "ul" || c.tag === "ol")) list(c, depth + 1, out);
  }
}

/** All the rows of a table, header row first. */
function rows(n: Node): Node[][] {
  if (!("tag" in n)) return [];
  if (n.tag === "tr") return [n.children.filter((c) => "tag" in c && (c.tag === "th" || c.tag === "td"))];
  return n.children.flatMap(rows);
}

/** Write blocks (paragraphs, lists, tables, topics, sections) as lines of text. */
function blocks(nodes: Node[], out: string[]): void {
  for (const n of nodes) {
    if ("text" in n) {
      const t = tidy(n.text);
      if (t) out.push(t, "");
      continue;
    }
    switch (n.tag) {
      case "section":
        blocks(n.children, out);
        break;
      case "h3": {
        const title = tidy(inline(n.children)).toUpperCase();
        const rule = "=".repeat(Math.max(title.length, 20));
        out.push("", rule, title, rule, "");
        break;
      }
      case "details": {
        const summary = n.children.find((c) => "tag" in c && c.tag === "summary");
        const title = summary ? tidy(inline((summary as Extract<Node, { tag: string }>).children)) : "";
        out.push("", title, "-".repeat(title.length), "");
        blocks(
          n.children.filter((c) => c !== summary),
          out,
        );
        break;
      }
      case "ul":
      case "ol":
        list(n, 0, out);
        out.push("");
        break;
      case "figure": {
        const cap = n.children.find((c) => "tag" in c && c.tag === "figcaption");
        const text = cap ? tidy(inline((cap as Extract<Node, { tag: string }>).children)) : "";
        out.push(`[Picture: ${text}]`, "");
        break;
      }
      case "table": {
        const label = hasClass(n, "m-src-details");
        for (const cells of rows(n)) {
          const texts = cells.map((c) => tidy(inline("tag" in c ? c.children : [c])));
          out.push(label ? `${texts[0]}: ${texts.slice(1).join(" | ")}` : texts.join(" | "));
        }
        out.push("");
        break;
      }
      case "p":
        if (hasClass(n, "m-backrefs")) {
          const parts = n.children
            .filter((c) => "tag" in c && c.tag === "button")
            .map((c) => tidy(inline((c as Extract<Node, { tag: string }>).children)));
          const label = tidy(inline(n.children.filter((c) => !("tag" in c && c.tag === "button"))));
          out.push(`${label} ${parts.join("; ")}`.trim(), "");
        } else out.push(tidy(inline(n.children)), "");
        break;
      default:
        // div and any other wrapper: just its contents.
        blocks(n.children, out);
    }
  }
}

/**
 * The Manual as plain text: a short heading, then every section and topic.
 * @param html the Manual's HTML with the source tables filled in
 *   (expandSourceDetails(manualToHtml(text).html))
 * @param version the game version, e.g. "0.5.5"
 * @param releaseDate the release date, e.g. "2026-12-25"
 */
export function manualToPlainText(html: string, version: string, releaseDate: string): string {
  const out: string[] = [
    "SUBMARINE SONAR MISSIONS: MANUAL",
    `Version ${version}, released ${releaseDate}`,
    "",
    "This is the game's Manual as plain text, the same words as the Manual inside the game.",
    "Pictures are drawn live by the game, so only their captions are here. Numbers in",
    "square brackets, like [12], point to source 12 under SOURCES near the end; [?] marks",
    "a claim with no source found yet (listed under Not Sourced Yet).",
    "",
  ];
  blocks(parse(html), out);
  // No more than one blank line in a row, and one newline at the end.
  return (
    out
      .join("\n")
      .replace(/\n{3,}/g, "\n\n")
      .trim() + "\n"
  );
}
