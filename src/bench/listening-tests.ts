/**
 * listening-tests.ts — the guided listening tests for the audio test bench.
 *
 * Plain-language summary:
 *   Each test is a short scene: a starting set-up, a few changes that happen
 *   on a timer (in game seconds), and a note on what you SHOULD hear if the
 *   sound is right. You listen, then mark it Pass or Fail with a comment.
 *   The results can be exported as a checklist and handed back.
 *
 *   The "should hear" notes describe what the game's physics predicts (see
 *   src/sensors/sonar-audio-model.ts and acoustics.ts), with the numbers,
 *   so a mismatch between ear and note points at something to fix. Where the
 *   real effect is small (the Doppler shift of a slow ship is under 1%), the
 *   note says so.
 *
 *   Real-world grounding for what each test listens for:
 *     - Self-noise rising with own speed, cavitation onset deepening with
 *       depth, and the blade-rate beat measured by DEMON processing: Urick,
 *       "Principles of Underwater Sound" (3rd ed., 1983), ch. 10 and 11.
 *     - Doppler shift of a passing source; loss across the layer; shadowing
 *       by terrain: DOSITS (dosits.org), "Sound movement" and "Sonar" pages.
 *     - Fixed-rate (generator, constant-speed engine) hums vs shaft-linked
 *       hums: how passive sonar operators classify ships by their tonals,
 *       e.g. Waite, "Sonar for Practising Engineers" (3rd ed., 2002).
 *
 *   Nothing here touches the page; main.ts runs the tests.
 */

import { DEFAULT_SETUP, copySetup, type BenchSetup } from "./bench-setup.ts";

/** One timed step of a test. */
export type TestStep =
  | { atSeconds: number; kind: "command"; command: string; value?: number }
  /**
   * Point the listening beam: a true bearing, "contact" (follow it), "all"
   * (all round), or { offset } = follow the contact this many degrees off it.
   */
  | { atSeconds: number; kind: "listen"; bearing: ListenAim };

/** Where the listening beam points (see TestStep). */
export type ListenAim = number | "contact" | "all" | { offset: number };

export interface ListeningTest {
  id: string;
  title: string;
  /** Starting set-up (made from the default with these changes). */
  setup: BenchSetup;
  /** Mute the contact for this test (to hear your own noise alone). */
  contactMuted?: boolean;
  /** Game-clock speed to run at (1 = real time). */
  timeScale: number;
  steps: TestStep[];
  /** What you should hear, in plain words. */
  shouldHear: string;
}

/** The default set-up with some changes. */
function setup(changes: {
  own?: Partial<BenchSetup["own"]>;
  contactType?: BenchSetup["contactType"];
  contact?: Partial<BenchSetup["contact"]>;
}): BenchSetup {
  const s = copySetup(DEFAULT_SETUP);
  Object.assign(s.own, changes.own);
  Object.assign(s.contact, changes.contact);
  if (changes.contactType) s.contactType = changes.contactType;
  return s;
}

export const LISTENING_TESTS: ListeningTest[] = [
  {
    id: "self-noise",
    title: "Your own noise: speed up, then stop",
    setup: setup({ own: { speedKnots: 4 } }),
    contactMuted: true,
    timeScale: 4,
    steps: [
      { atSeconds: 20, kind: "command", command: "own-flank" },
      { atSeconds: 320, kind: "command", command: "own-stop" },
    ],
    shouldHear:
      "Contact muted: only the sea hiss and your own sub. As you work up to flank the hiss grows steadily louder " +
      "(you deafen yourself, by up to the 'Most self-noise' limit), then falls back as you slow to a stop. " +
      "Watch 'Your noise raises the hiss by' in the numbers panel.",
  },
  {
    id: "steady-sub",
    title: "Enemy sub on your beam, steady",
    setup: setup({ contact: { x: 20_000, y: 9_000, courseDeg: 0, speedKnots: 5 }, own: { speedKnots: 5 } }),
    timeScale: 1,
    steps: [{ atSeconds: 0, kind: "listen", bearing: "contact" }],
    shouldHear:
      "1 km off your right side. A faint hiss (about 2 dB over the background) pulsing about 3.75 times a second " +
      "(5 blades), a clear 60 Hz generator hum (about 11 dB over) and a fainter 210 Hz pump hum, both played 4 times " +
      "higher (240 Hz and 840 Hz). No change in pitch: you're on the same course at the same speed.",
  },
  {
    id: "pass-by",
    title: "Merchant ship passes ahead at 800 m",
    setup: setup({
      own: { speedKnots: 0 },
      contactType: "merchant",
      contact: { courseDeg: 270, speedKnots: 12 },
    }),
    timeScale: 2,
    steps: [{ atSeconds: 0, kind: "command", command: "contact-drive-past", value: 800 }],
    shouldHear:
      "It comes in from your right, is loudest as it crosses ahead, and leaves to your left. Its hums are a " +
      "touch higher while it closes and drop as it passes closest. The drop is small (about 0.8%, a seventh of a " +
      "semitone at 12 knots), so listen closely; the LOFAR display shows it clearly.",
  },
  {
    id: "cavitation",
    title: "Enemy sub goes to flank and cavitates",
    setup: setup({ contact: { x: 21_000, y: 9_000, speedKnots: 3, courseDeg: 0 } }),
    timeScale: 2,
    steps: [{ atSeconds: 5, kind: "command", command: "contact-flank" }],
    shouldHear:
      "2 km away, at 3 knots it is below the background (only its 60 Hz hum is heard). It gets louder as it speeds " +
      "up (about 7 dB over by 8 knots), then at about 10 knots (the cavitation speed at 50 m) it jumps to the " +
      "loudest allowed and the beat turns strong and harsh. 'Cavitating' turns to yes in the numbers panel.",
  },
  {
    id: "layer",
    title: "Contact dives below the layer",
    setup: setup({
      own: { depth: 40, speedKnots: 6, courseDeg: 0 },
      contact: { x: 20_000, y: 9_000, depth: 40, speedKnots: 6, courseDeg: 0 },
    }),
    timeScale: 2,
    steps: [{ atSeconds: 10, kind: "command", command: "contact-deep" }],
    shouldHear:
      "1 km away, side by side. Steady at first (hiss about 6 dB over the background, 60 Hz hum about 11 dB over). " +
      "Once it passes below the thermocline (180 m), about 2 minutes in, while you stay above the layer, it drops " +
      "by 10 dB in one step: the hiss falls below the background and the hum gets faint. (The game uses a fixed " +
      "layer loss for now; gradual bending of sound through the layer is planned.)",
  },
  {
    id: "terrain",
    title: "Contact hides behind the ridge",
    setup: setup({
      own: { x: 12_800, y: 12_000, depth: 150, speedKnots: 0, courseDeg: 0 },
      contact: { x: 12_800, y: 14_000, depth: 150, courseDeg: 90, speedKnots: 10 },
    }),
    timeScale: 1,
    steps: [
      { atSeconds: 15, kind: "command", command: "contact-hide" },
      { atSeconds: 45, kind: "command", command: "contact-clear" },
    ],
    shouldHear:
      "2 km away in clear water: hiss about 11 dB over the background, quick beat (7.5 a second). At 15 s it jumps " +
      "behind the ridge, about 4 km away: about 26 dB quieter (20 dB for the ridge, 6 for the extra distance), below " +
      "the background, and muffled, losing everything above about 800 Hz. At 45 s it jumps back into clear water at " +
      "the same distance: the bright hiss returns (about 5 dB over).",
  },
  {
    id: "fishing-speed",
    title: "Fishing boat speeds up: engine hum stays put",
    setup: setup({ contactType: "fishing", contact: { x: 21_000, y: 9_000, speedKnots: 3, courseDeg: 0 } }),
    timeScale: 2,
    steps: [{ atSeconds: 10, kind: "command", command: "contact-speed", value: 9 }],
    shouldHear:
      "2 km away. At 3 knots the hiss is below the background; its 75 Hz engine hum (heard at 300 Hz) is faint " +
      "but there. As it speeds up the hiss comes up (about 5 dB over at 9 knots) and the beat quickens from about 7 " +
      "to 21 pulses a second (almost a buzz), but the engine hum keeps the same pitch: the engine runs at a fixed " +
      "speed through a gearbox.",
  },
  {
    id: "merchant-slows",
    title: "Merchant ship slows down",
    setup: setup({ contactType: "merchant", contact: { speedKnots: 12, courseDeg: 0 } }),
    timeScale: 4,
    steps: [{ atSeconds: 10, kind: "command", command: "contact-speed", value: 6 }],
    shouldHear:
      "3 km away, loud (about 18 dB over the background). Over about 3 minutes it gets quieter (about 3 dB over) " +
      "and its slow propeller beat (7.5 a second) halves to about 3.75 a second; its 60 Hz " +
      "generator hum (heard at 240 Hz) keeps its pitch. Its engine firing hum is below 20 Hz, so it is felt in the beat, not heard as a hum.",
  },
  {
    id: "beam",
    title: "Listening beam on, off and all round",
    setup: setup({
      contactType: "merchant",
      contact: { x: 22_000, y: 9_000, courseDeg: 0, speedKnots: 12 },
      own: { speedKnots: 0 },
    }),
    timeScale: 1,
    steps: [
      { atSeconds: 0, kind: "listen", bearing: "contact" },
      { atSeconds: 10, kind: "listen", bearing: { offset: 3 } },
      { atSeconds: 20, kind: "listen", bearing: { offset: 5 } },
      { atSeconds: 30, kind: "listen", bearing: { offset: 10 } },
      { atSeconds: 40, kind: "listen", bearing: "all" },
      { atSeconds: 50, kind: "listen", bearing: "contact" },
    ],
    shouldHear:
      "Beam dead on the merchant, 3 km: loud (about 18 dB over the background). 3° off: a little quieter (about " +
      "4 dB). 5° off: clearly quieter (12 dB). 10° off: gone. All round: back, but much weaker, below the " +
      "background (no beam boost: 23 dB less). Back on it: loud again.",
  },
  {
    id: "baffles",
    title: "You turn away: contact goes into your baffles",
    setup: setup({
      own: { speedKnots: 6, courseDeg: 0 },
      contactType: "merchant",
      contact: { x: 19_000, y: 12_000, speedKnots: 6, courseDeg: 0 },
    }),
    timeScale: 2,
    steps: [{ atSeconds: 5, kind: "command", command: "own-course", value: 180 }],
    shouldHear:
      "A merchant 3 km dead ahead, faint (about 3 dB over the background), in both ears. As you turn it swings " +
      "into one ear, then, about 2 minutes in, once it is within 30° of dead astern, it drops out (25 dB): your " +
      "own propeller drowns it.",
  },
  {
    id: "ping",
    title: "Ping and echo from the contact at 2 km",
    setup: setup({
      own: { depth: 100, speedKnots: 0 },
      contact: { x: 21_000, y: 9_000, depth: 100, speedKnots: 0 },
    }),
    timeScale: 1,
    steps: [
      { atSeconds: 3, kind: "listen", bearing: "contact" },
      { atSeconds: 3, kind: "command", command: "own-ping-low" },
      { atSeconds: 15, kind: "command", command: "own-ping-high" },
    ],
    shouldHear:
      "A loud ping tone, then from about 0.6 s a fading wash of seafloor echoes (the bottom is about 500 m below), " +
      "then a sharp, clearly louder echo from the contact about 2.7 s after the ping: 2 x 2,000 m / 1,500 m/s. The " +
      "high-band ping at 15 s is a higher whistle, with a shorter wash. Echo timing is only true at 1x game speed.",
  },
];

/** A Pass/Fail mark and comment for one test. */
export interface TestResult {
  verdict: "pass" | "fail" | "";
  comment: string;
}

/** The results as a plain-text checklist, for "Export results". */
export function resultsChecklist(results: Record<string, TestResult>, version: string): string {
  const lines = [`Audio test bench: listening test results (game ${version})`, ""];
  for (const t of LISTENING_TESTS) {
    const r = results[t.id] ?? { verdict: "", comment: "" };
    const box = r.verdict === "pass" ? "[x] PASS" : r.verdict === "fail" ? "[!] FAIL" : "[ ] not marked";
    lines.push(`${box}  ${t.title}`);
    if (r.comment.trim()) lines.push(`      Comment: ${r.comment.trim()}`);
  }
  const passed = LISTENING_TESTS.filter((t) => results[t.id]?.verdict === "pass").length;
  const failed = LISTENING_TESTS.filter((t) => results[t.id]?.verdict === "fail").length;
  lines.push("", `${passed} passed, ${failed} failed, ${LISTENING_TESTS.length - passed - failed} not marked.`);
  return lines.join("\n");
}
