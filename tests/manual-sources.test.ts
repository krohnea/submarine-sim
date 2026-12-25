/**
 * manual-sources.test.ts — checks the Manual's footnotes, science links and
 * Sources tab.
 *
 * Plain-language summary:
 *   The Manual cites its science in two levels: How to Play and Running a
 *   Sub point to topics in The Real Science ("Science:" buttons), and The
 *   Real Science points to numbered sources (footnotes). The Sources tab is
 *   built from the shared list in src/sources/sources.ts. These tests make
 *   sure every jump lands somewhere real, every source is listed once with
 *   its number, a typo in a source id or topic name stops the build, and
 *   jumps are buttons, never web links (the offline game never goes online),
 *   and "?" marks on unsourced claims lead to the Not Sourced Yet list.
 *   Run with:  npm test
 */

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { fullCitation, manualToHtml, shortCitation } from "../src/manual/markdown.ts";
import { expandSourceDetails } from "../src/manual/source-details.ts";
import { SOURCES, type Source } from "../src/sources/sources.ts";

const text = readFileSync("src/manual/manual.md", "utf8");
const built = manualToHtml(text);
// The Manual as the player sees it: source tables drawn from the compact list.
const html = expandSourceDetails(built.html);
const { sourceNumbers } = built;

/** The markdown of one "## " section, comments removed. */
function sectionText(title: string): string {
  const body = text.replace(/<!--[\s\S]*?-->/g, "");
  const start = body.indexOf(`## ${title}\n`);
  assert.ok(start >= 0, `section ${title}`);
  const next = body.indexOf("\n## ", start + 3);
  return body.slice(start, next < 0 ? undefined : next);
}

test("every source in the shared list appears once in the Sources tab, numbered 1 to N", () => {
  for (const s of SOURCES) {
    const found = html.match(new RegExp(`<details class="m-topic m-src" id="m-src-${s.id}" data-n="(\\d+)"`, "g"));
    assert.equal(found?.length, 1, s.id);
  }
  const numbers = [...sourceNumbers.values()].sort((a, b) => a - b);
  assert.deepEqual(
    numbers,
    SOURCES.map((_, i) => i + 1),
  );
});

test("sources are numbered in the order The Real Science first cites them", () => {
  const order: string[] = [];
  for (const [, id] of text.replace(/<!--[\s\S]*?-->/g, "").matchAll(/\[\^([a-z0-9-]+)\]/g))
    if (!order.includes(id)) order.push(id);
  order.forEach((id, i) => assert.equal(sourceNumbers.get(id), i + 1, id));
});

test("every footnote and science button jumps to something that exists", () => {
  const ids = new Set([...html.matchAll(/ id="([^"]+)"/g)].map((m) => m[1]));
  const targets = [...html.matchAll(/data-goto="([^"]+)"/g)].map((m) => m[1]);
  assert.ok(targets.length > 50, "the Manual has plenty of jumps");
  for (const t of targets) assert.ok(ids.has(t), `jump to missing ${t}`);
});

test("How to Play and Running a Sub link to The Real Science; only The Real Science cites sources", () => {
  for (const title of ["How to Play", "Running a Sub and a Mission"]) {
    const body = sectionText(title);
    assert.ok(!/\[\^/.test(body), `${title} has no source footnotes`);
    assert.ok(/\[\[science:/.test(body), `${title} links to The Real Science`);
  }
});

test("every Real Science topic about the game today cites at least one source", () => {
  const body = sectionText("The Real Science");
  for (const m of body.matchAll(/^### (.+)\n([\s\S]*?)(?=^### |$(?![\s\S]))/gm)) {
    if (m[1].includes("(not in the game yet)")) continue;
    assert.match(m[2], /\[\^[a-z0-9-]+\]/, `"${m[1]}" cites no source`);
  }
});

test("cited sources and linked science topics get buttons back to where they were cited", () => {
  const cited = html.match(/<details class="m-topic m-src" id="m-src-thorp-1967"[\s\S]*?<\/details>/)![0];
  assert.match(cited, /Cited in:/);
  assert.match(cited, /data-goto="m-the-real-science-spreading-and-absorption"/);
  const science = html.match(/<details class="m-topic" id="m-the-real-science-doppler"[\s\S]*?<\/details>/)![0];
  assert.match(science, /Linked from:/);
  assert.match(science, /data-goto="m-how-to-play-narrowband-identifying-a-contact"/);
});

test("an unknown source id or science topic stops the build", () => {
  assert.throws(() => manualToHtml("## The Real Science\n\n### A\n\nClaim.[^no-such-source]\n"), /no-such-source/);
  assert.throws(() => manualToHtml("## How to Play\n\n### A\n\n[[science: Nowhere]]\n"), /Nowhere/);
});

test("jumps are buttons and source addresses are plain text, never web links", () => {
  assert.ok(!/<a\s/i.test(html), "no <a> elements");
  assert.ok(!/(href|src)=/i.test(html), "no href or src attributes");
  assert.match(html, /<button class="m-fn" data-goto="m-src-/);
  for (const s of SOURCES)
    if (s.link) assert.ok(html.includes(`<span class="m-url">${s.link.replaceAll("&", "&amp;")}</span>`), s.id);
});

test("citations are written out in full and in short", () => {
  const paper: Source = {
    id: "x",
    title: "Surface backscattering",
    authors: ["Chapman, R. P.", "Harris, J. H."],
    year: 1962,
    type: "paper",
    publishedIn: "JASA, vol. 34",
    howGameUses: "u",
    verdict: "verified",
  };
  assert.equal(shortCitation(paper), "Chapman and Harris (1962): Surface backscattering");
  assert.equal(
    fullCitation(paper),
    "Chapman, R. P. and Harris, J. H. (1962). <i>Surface backscattering</i>. JASA, vol. 34. Paper.",
  );
  const page: Source = { ...paper, authors: [], year: undefined, publishedIn: undefined, type: "web page" };
  assert.equal(shortCitation(page), "Surface backscattering");
  assert.equal(fullCitation(page), "<i>Surface backscattering</i>. Web page.");
  const many: Source = { ...paper, authors: ["A, B.", "C, D.", "E, F."] };
  assert.equal(shortCitation(many), "A et al. (1962): Surface backscattering");
  // No doubled stop after initials with no year, or after a title ending in "?".
  const noYear: Source = { ...page, authors: ["Collins, A. R."] };
  assert.equal(fullCitation(noYear), "Collins, A. R. <i>Surface backscattering</i>. Web page.");
  const question: Source = { ...page, title: "How deep?" };
  assert.equal(fullCitation(question), "<i>How deep?</i> Web page.");
});

test("a [?] mark on an unsourced claim jumps to Not Sourced Yet, which lists every topic with one", () => {
  const md = [
    "## How to Play",
    "### Helm",
    "**Steer.**",
    "- Rudder rate is a guess.[?]",
    "## The Real Science",
    "### Sound",
    "**Sound.**",
    "- Fast.[^a-1] Also a guess.[?]",
    "## Sources",
    "[[sources]]",
  ].join("\n");
  const one: Source = { id: "a-1", title: "T", authors: [], type: "paper", howGameUses: "u", verdict: "verified" };
  const { html, topicCount } = manualToHtml(md, [one]);
  assert.equal((html.match(/class="m-fn m-unsourced" data-goto="m-src-unsourced"/g) ?? []).length, 2);
  assert.match(html, /<details class="m-topic m-src" id="m-src-unsourced"><summary>Not Sourced Yet<\/summary>/);
  // Back buttons to both marked topics.
  assert.match(html, /Marked in:.*data-goto="m-how-to-play-helm".*data-goto="m-the-real-science-sound"/s);
  assert.equal(topicCount, 2 + 1 + 1);
  // Without marks there is no such topic.
  assert.doesNotMatch(manualToHtml(md.replaceAll("[?]", ""), [one]).html, /Not Sourced Yet/);
});

test("the Sources tab shows a one-line status, never the working notes", () => {
  const md = ["## The Real Science", "### Sound", "**Sound.**", "- Fast.[^a-1]", "## Sources", "[[sources]]"].join("\n");
  const one: Source = {
    id: "a-1", title: "T", authors: [], type: "paper", howGameUses: "u", verdict: "weak",
    checked: "2026-12-22: working note for the project",
  };
  const html = expandSourceDetails(manualToHtml(md, [one]).html);
  assert.match(html, /<tr><th scope="row">Status<\/th><td>A weaker source \(second-hand or unattributed\), to be replaced with a stronger one\.<\/td><\/tr>/);
  assert.doesNotMatch(html, /working note/);
});

test("each source's details sit in a table, one labelled row each, empty ones left out", () => {
  const md = ["## The Real Science", "### Sound", "**Sound.**", "- Fast.[^a-1] Slow.[^b-2]", "## Sources", "[[sources]]"].join("\n");
  const full: Source = {
    id: "a-1", title: "Surface backscattering", authors: ["Chapman, R. P.", "Harris, J. H."], year: 1962,
    type: "paper", publishedIn: "JASA 34(10)", link: "https://doi.org/10.1121/1.1909094",
    howGameUses: "u", changesForGameplay: "c", verdict: "verified",
  };
  const bare: Source = { id: "b-2", title: "Sea sounds", authors: ["NOAA"], type: "web page", howGameUses: "v", verdict: "not-opened" };
  const stored = manualToHtml(md, [full, bare]).html;
  // The file stores no ready-made tables (they're drawn from the compact list)...
  assert.doesNotMatch(stored, /<th/);
  const html = expandSourceDetails(stored);
  assert.doesNotMatch(html, /m-src-fill|m-src-data/);
  const tableOf = (id: string) => html.match(new RegExp(`id="m-src-${id}"[\\s\\S]*?<table class="m-src-details"><tbody>([\\s\\S]*?)</tbody>`))![1];
  const labels = (rows: string) => [...rows.matchAll(/<th scope="row">([^<]+)<\/th>/g)].map((m) => m[1]);
  assert.deepEqual(labels(tableOf("a-1")), [
    "Title", "Authors", "Year", "Type", "Published in", "Where to find it",
    "How the game uses it", "Changes made for gameplay", "Status",
  ]);
  assert.match(tableOf("a-1"), /<th scope="row">Authors<\/th><td>Chapman, R\. P\.; Harris, J\. H\.<\/td>/);
  assert.match(tableOf("a-1"), /<th scope="row">Type<\/th><td>Paper<\/td>/);
  // No year, place, link or gameplay change: those rows are left out, and one author says "Author".
  assert.deepEqual(labels(tableOf("b-2")), ["Title", "Author", "Type", "How the game uses it", "Status"]);
  // A "<" in a source can't end the compact list early, and shows as text.
  const odd: Source = { ...bare, id: "b-2", title: "a </script> b" };
  assert.match(expandSourceDetails(manualToHtml(md, [full, odd]).html), /<td>a &lt;\/script&gt; b<\/td>/);
  // The written-out reference stays under the table.
  assert.match(html, /<p class="m-cite"><b>Cite as:<\/b> Chapman, R\. P\. and Harris, J\. H\. \(1962\)\. <i>Surface backscattering<\/i>/);
});
