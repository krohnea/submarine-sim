/**
 * tuning.ts — the audio test bench's tuning knobs, A/B setting sets and
 * "Save settings" report.
 *
 * Plain-language summary:
 *   The sound depends on a handful of settings: some in the listening model
 *   (src/sensors/sonar-audio-model.ts, SONAR_AUDIO: WHAT is heard) and some
 *   in the sound engine (src/game/sonar-audio.ts, SOUND_ENGINE: HOW it is
 *   played). Each knob below is one of those settings, with a sensible
 *   range and a plain explanation. Moving a knob changes the live setting at
 *   once, so you hear the difference straight away.
 *
 *   A/B: the bench keeps two complete sets of settings, A and B. Only the
 *   active set is live; flipping between them lets you compare by ear.
 *
 *   Save settings: produces a short text report listing every setting that
 *   differs from the game's current values, for both sets, which can be
 *   handed back to be built into the game. The game itself is never
 *   changed by the bench.
 *
 *   These knobs change the SOUND only. The waterfall and narrowband
 *   displays have their own settings and are not affected.
 */

import { SONAR_AUDIO } from "../sensors/sonar-audio-model.ts";
import { SOUND_ENGINE } from "../game/sonar-audio.ts";

/** One complete set of knob values, by knob id. */
export type TuningSet = Record<string, number>;

export interface TuningKnob {
  /** "model.<name>" or "engine.<name>": which settings object and which setting. */
  id: string;
  label: string;
  unit: string;
  min: number;
  max: number;
  step: number;
  /** What it does, in plain words (shown as a tooltip and under the knob). */
  help: string;
}

export const TUNING_KNOBS: TuningKnob[] = [
  {
    id: "engine.referenceAmplitude",
    label: "Background hiss loudness",
    unit: "",
    min: 0.005,
    max: 0.1,
    step: 0.005,
    help: "Loudness of the plain sea hiss. Everything else is set relative to it.",
  },
  {
    id: "model.earPenaltyDb",
    label: "Ear penalty",
    unit: "dB",
    min: 0,
    max: 30,
    step: 1,
    help: "How much quieter a contact sounds than it looks on the waterfall (the ear can't average as long). Lower = contacts louder.",
  },
  {
    id: "model.toneAdvantageDb",
    label: "Hum advantage",
    unit: "dB",
    min: 0,
    max: 30,
    step: 1,
    help: "How much easier a steady hum is to hear than the hiss around it. Higher = hums stand out more.",
  },
  {
    id: "engine.toneShift",
    label: "Hum pitch shift",
    unit: "×",
    min: 1,
    max: 8,
    step: 1,
    help: "Hums are played this many times higher than real so laptop speakers can play them (4 = two octaves, 2 = one).",
  },
  {
    id: "model.beatDepth",
    label: "Propeller beat strength",
    unit: "",
    min: 0,
    max: 1,
    step: 0.05,
    help: "How strongly a contact's hiss pulses at its blade rate (0 = steady, 1 = full on-off).",
  },
  {
    id: "model.beatDepthCavitating",
    label: "Beat strength, cavitating",
    unit: "",
    min: 0,
    max: 1,
    step: 0.05,
    help: "The same, while its propeller cavitates (flank speed): should be clearly harsher.",
  },
  {
    id: "model.terrainMuffleHz",
    label: "Behind-terrain muffle",
    unit: "Hz",
    min: 200,
    max: 3_000,
    step: 50,
    help: "Highest pitch left in a contact's hiss when the seafloor blocks the path. Lower = more muffled.",
  },
  {
    id: "model.maxBeamLossDb",
    label: "Off-beam fade",
    unit: "dB",
    min: 10,
    max: 60,
    step: 1,
    help: "Most a contact fades when the listening beam points well away from it.",
  },
  {
    id: "model.maxAboveNoiseDb",
    label: "Loudest contact",
    unit: "dB",
    min: 10,
    max: 50,
    step: 1,
    help: "Cap on how far a contact may rise above the hiss (protects ears from close merchants).",
  },
  {
    id: "model.silentBelowDb",
    label: "Silent below",
    unit: "dB",
    min: -50,
    max: 0,
    step: 1,
    help: "A contact this far below the hiss is switched off entirely.",
  },
  {
    id: "engine.selfDeafeningCapDb",
    label: "Most self-noise",
    unit: "dB",
    min: 5,
    max: 40,
    step: 1,
    help: "Most your own speed can raise the background hiss.",
  },
  {
    id: "engine.echoAttenuationDb",
    label: "Echo quietening",
    unit: "dB",
    min: 0,
    max: 60,
    step: 1,
    help: "Echoes are played this much quieter than the scope measures them. Lower = louder echoes.",
  },
  {
    id: "engine.pingLowHeardHz",
    label: "Low-band ping pitch",
    unit: "Hz",
    min: 1_000,
    max: 8_000,
    step: 100,
    help: "Pitch you hear for the 3.5 kHz ping (its real pitch by default).",
  },
  {
    id: "engine.pingHighHeardHz",
    label: "High-band ping pitch",
    unit: "Hz",
    min: 1_000,
    max: 10_000,
    step: 100,
    help: "Pitch you hear for the 25 kHz ping, which is mixed down into hearing range.",
  },
];

/** The settings object and setting name behind a knob id. */
function target(id: string): { obj: Record<string, number>; key: string } {
  const [where, key] = id.split(".");
  const obj = (where === "model" ? SONAR_AUDIO : SOUND_ENGINE) as unknown as Record<string, number>;
  if (!(key in obj)) throw new Error(`Unknown tuning setting ${id}`);
  return { obj, key };
}

/** The live values of every knob right now. */
export function readLive(): TuningSet {
  const set: TuningSet = {};
  for (const knob of TUNING_KNOBS) {
    const { obj, key } = target(knob.id);
    set[knob.id] = obj[key];
  }
  return set;
}

/** Make a set the live one (the sound changes at the next update). */
export function applyLive(set: TuningSet): void {
  for (const knob of TUNING_KNOBS) {
    const { obj, key } = target(knob.id);
    if (set[knob.id] !== undefined) obj[key] = set[knob.id];
  }
}

/** The game's own values, captured when the page loads (before any knob moves). */
export const GAME_DEFAULTS: Readonly<TuningSet> = Object.freeze(readLive());

/** Knobs in `set` whose values differ from the game's own. */
export function changedKnobs(set: TuningSet): TuningKnob[] {
  return TUNING_KNOBS.filter((k) => Math.abs(set[k.id] - GAME_DEFAULTS[k.id]) > 1e-9);
}

const show = (knob: TuningKnob, value: number) =>
  `${Number(value.toFixed(4))}${knob.unit && knob.unit !== "×" ? " " + knob.unit : knob.unit}`;

/**
 * The "Save settings" report: plain text listing, for set A and set B,
 * every setting that differs from the game, with the code name to change.
 */
export function settingsReport(sets: { A: TuningSet; B: TuningSet }, active: "A" | "B", note = ""): string {
  const lines = ["Audio test bench: tuning settings", `Live set when saved: ${active}`];
  if (note.trim()) lines.push(`Note: ${note.trim()}`);
  for (const name of ["A", "B"] as const) {
    const changed = changedKnobs(sets[name]);
    lines.push("", `Set ${name}: ${changed.length ? `${changed.length} change(s) from the game` : "same as the game"}`);
    for (const k of changed) {
      const [where, key] = k.id.split(".");
      const code = `${where === "model" ? "SONAR_AUDIO" : "SOUND_ENGINE"}.${key}`;
      lines.push(`  - ${k.label}: ${show(k, GAME_DEFAULTS[k.id])} -> ${show(k, sets[name][k.id])}   (${code})`);
    }
  }
  lines.push("", "Machine-readable copy:", JSON.stringify({ active, A: sets.A, B: sets.B }));
  return lines.join("\n");
}
