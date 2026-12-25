/**
 * readable-script.mjs — joins the game's source files into one script that people can read.
 *
 * Plain-language summary:
 *   The game is written in about 75 separate files, in TypeScript. Browsers
 *   run JavaScript, and players download one file, so the code has to be
 *   translated and joined. The usual way (esbuild, used for the Lite build)
 *   throws away every explanatory note and shortens the names, which makes a
 *   small file that nobody can read. This script is the other way: it keeps
 *   every note and every name, so anyone who opens the Standard font
 *   download in a text editor can learn how the game works.
 *
 *   What it does to each file, in order:
 *     1. Turns type descriptions into notes. TypeScript has lines that only
 *        describe the shape of data ("a Position has an x, a y and a
 *        depth"). JavaScript has no such thing, so the translator would
 *        delete them along with the notes attached to them. They are useful
 *        to a reader, so they are kept as "//" notes (typesToNotes).
 *     2. Translates the TypeScript into JavaScript with TypeScript's own
 *        translator, told to keep all notes.
 *     3. Puts a "FILE: src/..." banner above it, so a reader can search for
 *        any file by name.
 *   Then a tool called Rollup puts the files in working order (a file comes
 *   after the files it relies on) and joins them. If two files use the same
 *   private name, Rollup adds "$1" to one of them so they don't collide.
 *
 *   Nothing is left out of the joined script, not even code the game never
 *   calls ("treeshake: false" below), so it matches the source on GitHub.
 *
 *   It also makes the "START HERE" guide placed at the top of the page:
 *   scripts/start-here.txt, with the list of files filled in from the first
 *   sentence of each file's own introduction. And it can take the notes out
 *   of a page layout (withoutLayoutNotes), which the Lite build uses.
 *
 *   tests/readable-build.test.ts checks that no note goes missing.
 */

import { readFile } from "node:fs/promises";
import { dirname, relative, resolve } from "node:path";
import { rollup } from "rollup";
import ts from "typescript";
import { fileSummary } from "./test-list.mjs";

/** How each file is translated: same JavaScript version as the Lite build (ES2020), notes kept. */
const TRANSLATE_OPTIONS = {
  target: ts.ScriptTarget.ES2020,
  module: ts.ModuleKind.ESNext,
  removeComments: false,
  // Write "this.speed = 0" in the constructor rather than a longer, harder-to-read equivalent.
  useDefineForClassFields: false,
};

/** Read TypeScript text into a tree of its parts (functions, types, fields...), so parts can be found reliably. */
const parse = (source) => ts.createSourceFile("file.ts", source, ts.ScriptTarget.Latest, true);

/**
 * Is this part of the code only a description, which the translator would
 * delete? That means an interface, a type, or a class field that is named
 * and described but not given a value on the same line.
 */
function isOnlyDescription(node) {
  return (
    ts.isInterfaceDeclaration(node) ||
    ts.isTypeAliasDeclaration(node) ||
    (ts.isPropertyDeclaration(node) && !node.initializer)
  );
}

/**
 * Rewrite every type description in a TypeScript file as "//" notes, keeping
 * its wording and its own notes. An empty statement (";") follows each one:
 * the translator ties a note to the code after it, and without something to
 * hold on to, a note at the end of a file or class could be dropped.
 */
export function typesToNotes(source) {
  let out = "";
  let copiedTo = 0;
  const visit = (node) => {
    if (!isOnlyDescription(node)) {
      ts.forEachChild(node, visit);
      return;
    }
    // getFullStart includes the notes written above the description.
    const asNotes = source
      .slice(node.getFullStart(), node.getEnd())
      .trim()
      .split("\n")
      .map((line) => `// ${line}`)
      .join("\n");
    out += `${source.slice(copiedTo, node.getFullStart())}\n${asNotes}\n;`;
    copiedTo = node.getEnd();
  };
  visit(parse(source));
  return out + source.slice(copiedTo);
}

/** Every note in a TypeScript file, word for word, in order. Used to check that none go missing. */
export function notesIn(source) {
  const tree = parse(source);
  const found = new Map(); // where the note starts -> its text, so a note reached twice is counted once
  const visit = (node) => {
    const ranges = [
      ...(ts.getLeadingCommentRanges(source, node.getFullStart()) ?? []),
      ...(ts.getTrailingCommentRanges(source, node.getEnd()) ?? []),
    ];
    for (const { pos, end } of ranges) found.set(pos, source.slice(pos, end));
    node.getChildren(tree).forEach(visit);
  };
  visit(tree);
  return [...found.entries()].sort(([a], [b]) => a - b).map(([, text]) => text);
}

/**
 * Join a program into one readable script.
 *   entry: the file that starts the program, e.g. "src/game/main.ts".
 *   Returns the script, and the source files in the order they appear in it.
 */
export async function readableScript(entry) {
  const nameOf = (path) => relative(process.cwd(), path).replaceAll("\\", "/");
  const bundle = await rollup({
    input: resolve(entry),
    treeshake: false,
    // Two of the sonar files refer to each other. That is safe here (each
    // only uses the other once the game is running), so that one message is
    // skipped. Anything else Rollup warns about stops the build.
    onwarn: (warning) => {
      if (warning.code !== "CIRCULAR_DEPENDENCY") throw new Error(warning.message);
    },
    plugins: [
      {
        name: "readable-typescript",
        resolveId: (path, from) => (from ? resolve(dirname(from), path) : path),
        load: (path) => readFile(path, "utf8"),
        transform(source, path) {
          const translated = ts.transpileModule(typesToNotes(source), { compilerOptions: TRANSLATE_OPTIONS });
          const line = "=".repeat(74);
          return { code: `// ${line}\n// FILE: ${nameOf(path)}\n// ${line}\n${translated.outputText}`, map: null };
        },
      },
    ],
  });
  const { output } = await bundle.generate({ format: "iife" });
  await bundle.close();
  // The empty statements added by typesToNotes have done their job, so take away each ";" alone on a line under a note.
  const script = output[0].code.replace(/^([ \t]*\/\/.*\n)[ \t]*;[ \t]*\n/gm, "$1");
  return { script, files: Object.keys(output[0].modules).map(nameOf) };
}

/** Wrap text to lines of at most `width` letters, each starting with `indent`. */
function wrap(text, indent, width = 90) {
  const lines = [indent];
  for (const word of text.split(" ")) {
    const last = lines[lines.length - 1];
    if (last.trim() && last.length + 1 + word.length > width) lines.push(indent + word);
    else lines[lines.length - 1] = last.trim() ? `${last} ${word}` : indent + word;
  }
  return lines.join("\n");
}

/**
 * The "START HERE" guide as an HTML comment. The list of files replaces the
 * {FILE_LIST} marker in scripts/start-here.txt. "--" is written "- -"
 * because two dashes in a row could end an HTML comment early.
 */
export async function startHereGuide(files) {
  const entries = [];
  for (const file of files) {
    const summary = fileSummary(await readFile(file, "utf8"));
    entries.push(`  ${file}\n${wrap(summary, "      ")}`);
  }
  const text = (await readFile("scripts/start-here.txt", "utf8")).replace("{FILE_LIST}", () => entries.join("\n"));
  return `<!--\n${text.trimEnd().replaceAll("--", "- -")}\n-->`;
}

/** Build markers look like notes but are places the build fills in, so they must stay. */
const MARKER = /^<!-- (FONT_FACE|MANUAL_SECTIONS|MANUAL_TEXT|GAME_STYLE|SUITE_TABS|SUITE_PANELS|APP_SCRIPT)\b/;

/**
 * A page layout with its notes taken out (for the Lite build): HTML notes
 * everywhere, and the notes inside the style section. Only the notes and the
 * line they stood on go, so the page looks exactly the same.
 */
export function withoutLayoutNotes(html) {
  return html
    .replace(/<style>[\s\S]*?<\/style>/g, (style) =>
      style.replace(/\n[ \t]*\/\*[\s\S]*?\*\/(?=\n)|\/\*[\s\S]*?\*\//g, ""),
    )
    .replace(/\n[ \t]*(<!--[\s\S]*?-->)(?=\n)|<!--[\s\S]*?-->/g, (whole) => (MARKER.test(whole.trim()) ? whole : ""));
}

/**
 * Put a note near the top of a page, just after the line that tells the
 * browser how the letters are stored (<meta charset>). Browsers only look
 * for that line in about the first 1,000 letters of a file, so a long note
 * must come after it, or symbols such as "°" could show up as gibberish. The
 * page's own introduction note is moved below it for the same reason.
 */
export function withTopNote(html, note) {
  const charset = '<meta charset="utf-8" />';
  if (!html.includes(charset)) throw new Error(`the page has no ${charset} line`);
  const intro = html.match(/^(<!doctype html>\n)(<!--[\s\S]*?-->)\n/);
  const body = intro ? intro[1] + html.slice(intro[0].length) : html;
  return body.replace(charset, () => [charset, note, ...(intro ? [intro[2]] : [])].join("\n"));
}

/**
 * Make a script safe to sit inside a page. A browser ends the script at the
 * first "</script" and treats "<!--" specially, even inside a note or a
 * piece of text. A backslash stops both and changes nothing when the code runs.
 */
export const safeInPage = (script) => script.replaceAll("</script", "<\\/script").replaceAll("<!--", "<\\!--");
