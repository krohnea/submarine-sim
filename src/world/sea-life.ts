/**
 * sea-life.ts — animals that make sound: singing whales, calling fish and
 * snapping shrimp.
 *
 * Plain-language summary:
 *   The sea is full of living sounds, and a sonar operator has to tell them
 *   from ships. Each animal (or crowd of animals) here is a sound source the
 *   sonar hears by the same rules as a vessel: same bent sound paths, same
 *   noise to beat. What differs is the sound itself:
 *
 *     - Humpback whale: a song. Separate notes 0.8-1.3 s long that slide in
 *       pitch, in a phrase that repeats about every 11 s. Loud and broad, so
 *       it shows on the waterfall as a steady bright streak, like a loud ship's
 *       (each waterfall line adds up 2 seconds, longer than the gaps between notes).
 *     - Fin whale: one very deep pulse (about 20 Hz) every 14.5 s. Far below
 *       the waterfall's band, so there is NO streak: only a row of dashes at
 *       the bottom of LOFAR. So loud that it carries for tens of kilometres.
 *     - Fish chorus: a large school near the surface at night, all calling at
 *       once around 2 kHz. It swells after sunset, peaks about 2 hours later
 *       and fades. A wide smudge on the waterfall, not a line.
 *     - Snapping shrimp: a bed of them on a warm, shallow bottom crackles
 *       without a pause, day and night. A wide band, always there.
 *
 *   None of them has a propeller, so none ever gives a DEMON line, and none
 *   hums at one steady pitch. That is how the player tells them apart.
 *
 *   A school or a bed is spread over an area, so nearby it fills many
 *   bearings (all of them, if you are inside it). It is treated as one source
 *   at its middle whose sound is shared over the angle it fills.
 *
 *   Everything is worked out from the clock and the scenario seed, so the
 *   same mission always sounds the same. Which animals a map has is scenario
 *   data (Scenario.seaLife); a map without any is unchanged.
 *
 *   Sources (ids from src/sources/sources.ts, details there):
 *     humpback: guazzo-2020 (level), mercado-2016 (note length, repeat, depth)
 *     fin whale: garcia-2018
 *     fish chorus: mccauley-cato-2016
 *     snapping shrimp: bohnenstiehl-2016, dosits-marine-life
 *   Our own choices: the order of the notes, how strong a note's overtones
 *   are, how fast the whales swim, and the size of the school and the bed.
 *   Echoes: whales and fish also send a ping back (SeaLifeEcho; worked out in
 *   sensors/active-sonar.ts). Sources: geoffroy-2016 (whales); irigoien-2014
 *   (one small fish) and gong-2010 (fish in each square metre of a shoal).
 *   Simplified: whales swim in a slow circle and never stop for breath, their
 *   echo doesn't weaken as they dive, and animals don't drift with the current.
 */

import { createRandom } from "./random.ts";
import { clamp, knotsToMps, normalizeHeading, type Position } from "./units.ts";
import type { NoiseSignature, PopSound, SoundSource, Tonal } from "./vessel.ts";

/** How a kind of animal sounds. Levels are dB re 1 µPa (at 1 m for source levels). */
export type SeaLifeSound =
  /** Notes that slide in pitch, in repeating phrases. */
  | { kind: "song"; levelDb: number; spreadDb: [number, number]; phraseSeconds: number; noteHz: [number, number] }
  /** One short deep pulse at a steady interval. */
  | { kind: "pulse"; levelDb: number; seconds: number; everySeconds: number; lowHz: number; highHz: number }
  /**
   * A crowd spread over an area. `insideDb`: how loud it is in the listening
   * band for someone in the middle of a very large one, `heightMetres` away.
   */
  | {
      kind: "crowd";
      insideDb: number;
      heightMetres: number;
      /** What it sounds like by ear: separate pops. */
      pops: PopSound;
      /** For a chorus: hours after sunset it peaks, and hours from the peak to 3 dB weaker. Without it: always on. */
      evening?: { peakHoursAfterSunset: number; halfPowerHours: number };
    };

/** How a kind of animal echoes a ping, dB (target strength). */
export type SeaLifeEcho =
  /** A single body: weakest from the head or tail, strongest from the side. */
  | { kind: "body"; endOnDb: number; broadsideDb: number }
  /** A school: the echo of each square metre of it seen from above, all its fish added up. */
  | { kind: "school"; perSquareMetreDb: number };

/** One kind of animal: how it sounds, and what the contact database says about it. */
export interface SeaLifeClass {
  id: string;
  name: string;
  description: string;
  /** What to look for on each display, for the contact database. */
  signs: { waterfall: string; lofar: string; demon: string; listening: string; ping: string; where: string };
  /** The signs above that rest on the game's own choice, with no source yet. The contact database marks each one "?". */
  assumedSigns?: (keyof SeaLifeClass["signs"])[];
  sound: SeaLifeSound;
  /** Its echo on active sonar. Without it (shrimp: far smaller than the bottom they sit on), none. */
  echo?: SeaLifeEcho;
  /** Source ids from src/sources/sources.ts. */
  sources: string[];
}

/**
 * A humpback about 14 m long at 10-20 kHz: 6-8 dB from the side, -4 dB head-on
 * (Love 1973, tabled in geoffroy-2016). Used at both of the sonar's pitches and
 * for the fin whale too, which has only been measured at much higher pitches.
 */
const WHALE_ECHO: SeaLifeEcho = { kind: "body", endOnDb: -4, broadsideDb: 7 };

/**
 * A singing humpback whale. Its song makes a waterfall streak like a ship's, so the player has to check
 * LOFAR, DEMON or their ears.
 */
export const HUMPBACK: SeaLifeClass = {
  id: "humpback",
  name: "Humpback whale (singing)",
  description: "A lone male singing for hours, 15 to 25 m down. Louder than a cargo ship, but made of separate notes.",
  signs: {
    waterfall: "A steady, bright streak, just like a loud ship's. Only LOFAR, DEMON and your ears tell them apart",
    lofar: "Short slanting marks at changing pitches, in a pattern that repeats about every 11 s. No steady line",
    demon: "Nothing: no propeller",
    listening: "Moans and cries that slide up and down, phrase after phrase",
    ping: "One blip at one range, much fainter than a submarine's, strongest from the side",
    where: "Near the surface; swims about 2 kn while singing",
  },
  sound: { kind: "song", levelDb: 173, spreadDb: [-4, 3], phraseSeconds: 11, noteHz: [80, 600] },
  echo: WHALE_ECHO,
  sources: ["guazzo-2020", "mercado-2016", "dosits-marine-life", "geoffroy-2016"],
};

/** A fin whale: one deep pulse, repeated. It never shows on the waterfall, only on LOFAR. */
export const FIN_WHALE: SeaLifeClass = {
  id: "fin-whale",
  name: "Fin whale",
  description: "Calls with one very deep pulse, over and over, heard across tens of kilometres.",
  signs: {
    waterfall: "Nothing: the call is far below the waterfall's band (300-3,000 Hz)",
    lofar: "A dash from about 15 to 29 Hz every 14.5 s, on almost any bearing because it is so loud",
    demon: "Nothing: no propeller",
    listening: "Nothing: at about 20 Hz it is at the very bottom of human hearing",
    ping: "One blip at one range, much fainter than a submarine's, strongest from the side",
    where: "Open water, often far outside the area",
  },
  sound: { kind: "pulse", levelDb: 190.5, seconds: 0.88, everySeconds: 14.5, lowHz: 14.7, highHz: 29.2 },
  echo: WHALE_ECHO,
  sources: ["garcia-2018", "dosits-marine-life", "geoffroy-2016"],
  // Its echo is borrowed from a humpback's: a fin whale's has only been measured at much higher pitches.
  assumedSigns: ["ping"],
};

/**
 * Lanternfish-like chorus. McCauley and Cato measured seasonal means near
 * 68 dB re 1 µPa²/Hz at 2 kHz on the seabed at 430-490 m, spanning about
 * 1-5 kHz. Taken as 1,000 Hz worth of sound inside our 300-3,000 Hz band:
 * 68 + 10 log10(1000) = 98 dB, heard about 330 m below the fish.
 */
export const FISH_CHORUS: SeaLifeClass = {
  id: "fish-chorus",
  name: "Fish chorus",
  description: "A large school that rises after dark, thousands of small fish calling at once.",
  signs: {
    waterfall: "A wide but dim smudge, wider as you get closer (a ship that dim is thin). It can hide a ship behind it",
    lofar: "Nothing: the calls are around 2,000 Hz",
    demon: "Nothing: no propeller",
    listening: "A steady patter",
    ping: "At most a faint, wide patch. In the evening the sea-life layer's haze usually hides it",
    where: "70 to 160 m down over deep water. Swells after sunset, peaks about 2 hours later, then fades",
  },
  sound: {
    kind: "crowd",
    insideDb: 98,
    heightMetres: 330,
    // Pops near 2,200 Hz; this fade puts 90% of a pop's energy in the measured 4.7 ms (mccauley-cato-2016).
    pops: { pulsesPerSecond: 200, fadeSeconds: 0.0032, ringHz: 2_200 },
    evening: { peakHoursAfterSunset: 2.1, halfPowerHours: 1.05 },
  },
  // A small fish with a swim bladder echoes -54.7 dB (middle of the measured kinds); 10 of them in each square metre.
  echo: { kind: "school", perSquareMetreDb: -54.7 + 10 * Math.log10(10) },
  sources: ["mccauley-cato-2016", "nrc-2003", "irigoien-2014", "gong-2010"],
};

/**
 * Snapping shrimp bed. Bohnenstiehl et al. measured about 105 dB (winter) to
 * 120 dB (summer) re 1 µPa between 1.5 and 20 kHz, 1 m above the bottom. We
 * take 110 dB for cool 15 °C water; the part between 1.5 and 3 kHz, if the
 * sound is spread evenly, is 10 log10(1.5 / 18.5) = 11 dB less: 99 dB.
 */
export const SNAPPING_SHRIMP: SeaLifeClass = {
  id: "snapping-shrimp",
  name: "Snapping shrimp",
  description: "A bed of thousands of finger-long shrimp, each snapping a claw shut hard enough to make a loud click.",
  signs: {
    waterfall:
      "A wide, even band over a shallow bank, as bright as a loud ship. It never fades and never moves from the bank",
    lofar: "Nothing: the crackle is far above LOFAR's pitches (strongest at 2,000 to 5,000 Hz)",
    demon: "Nothing: no propeller",
    listening: "Crackling, like something frying",
    ping: "Nothing: they are lost in the echo of the bottom they sit on",
    where: "On the bottom in warm water less than 60 m deep, day and night: check the chart for a bank",
  },
  sound: { kind: "crowd", insideDb: 99, heightMetres: 1, pops: { pulsesPerSecond: 30, fadeSeconds: 0.0004 } },
  sources: ["bohnenstiehl-2016", "dosits-marine-life", "nrc-2003"],
};

/** Every kind, in the order the contact database lists them. */
export const SEA_LIFE_CLASSES: readonly SeaLifeClass[] = [HUMPBACK, FIN_WHALE, FISH_CHORUS, SNAPPING_SHRIMP];

/** One animal or crowd on a map. */
export interface SeaLifeSpec {
  id: string;
  /** What the Debrief calls it. */
  name: string;
  kind: SeaLifeClass;
  /** Its place, or the middle of the circle it swims. */
  x: number;
  y: number;
  depth: number;
  /** Crowds: how far the school or bed reaches from its middle, metres. */
  radiusMetres?: number;
  /** Whales: swimming speed, and the radius of the slow circle they swim. */
  swimKnots?: number;
  swimRadiusMetres?: number;
}

/** Local time of sunset, hours. The sea-life layer's evening rise is centred on it too (scattering.ts). */
export const SUNSET_HOUR = 18.5;

/** The sonar's averaging time: a note shorter than this looks weaker by its share of it, seconds. */
const AVERAGE_SECONDS = 2;
/** The level given to an animal that is silent right now (nothing can hear it), dB. */
const SILENT_DB = 0;
/**
 * Notes in a phrase (our choice). Four leave clear rests between them, as in
 * real recordings; more would run together.
 */
const NOTES_PER_PHRASE = 4;
/** Overtones of a whale's note: how much weaker than the note itself (our choice), dB. */
const OVERTONES_DB = [0, -6, -12];

/**
 * One note of a humpback's song. `start` is seconds after its phrase began. The pitch slides from `fromHz` to
 * `toHz`.
 */
interface Note {
  start: number;
  seconds: number;
  fromHz: number;
  toHz: number;
  levelDb: number;
}

/** Total source level of a crowd: its loudness inside, spread back over every square metre. */
export function crowdSourceLevelDb(insideDb: number, heightMetres: number, radiusMetres: number): number {
  // A sheet of equal sources of strength D per square metre, `h` away, adds up to D x pi x ln(1 + (R/h)²).
  const sheet = 10 * Math.log10(Math.PI * Math.log(1 + (radiusMetres / heightMetres) ** 2));
  return insideDb - sheet + 10 * Math.log10(Math.PI * radiusMetres ** 2);
}

/**
 * One animal, or one crowd of animals, on the map. The sonar treats it exactly like a ship: something at a
 * place that makes a sound. That is why it answers the same questions as a Vessel (both are a SoundSource).
 */
export class SeaLife implements SoundSource {
  /** Short unique name used inside the code. */
  readonly id: string;
  /** What the Debrief calls it. */
  readonly name: string;
  /** What kind of animal it is, and so how it sounds. */
  readonly kind: SeaLifeClass;
  /** How far a school or bed reaches from its middle, metres. 0 for a single whale. */
  readonly radiusMetres: number;
  /** No propeller. */
  readonly noise = { propellerBlades: 0 };
  /** Where it is now, metres east of the map's corner. */
  x: number;
  /** Where it is now, metres north of the map's corner. */
  y: number;
  /** How deep it is, metres. It stays at this depth. */
  readonly depth: number;
  /** Which way it is swimming, compass degrees. */
  headingDeg = 0;
  /** How fast it swims, metres per second. */
  readonly speedMps: number;
  /** The animal as the map's recipe describes it. */
  private readonly spec: SeaLifeSpec;
  /** Mission time at the last update, seconds. Where it is in its song comes from this. */
  private timeSeconds = 0;
  /** Local time of day at the last update, hours. The evening chorus depends on it. */
  private hourOfDay = 12;
  /** Where on its circle a whale starts, radians. */
  private readonly startAngle: number;
  /** Humpback: the phrases of its song, each sung a few times before the next. */
  private readonly themes: { notes: Note[]; repeats: number }[] = [];
  /** Number of phrases before the whole song starts again. */
  private readonly songPhrases: number = 0;

  /**
   * Make the animal. For a humpback this also composes its song: four different phrases of four notes, with
   * pitches, lengths and loudness drawn from the measured ranges. The seed makes it the same song every time
   * the mission is played.
   */
  constructor(spec: SeaLifeSpec, seed: number) {
    this.spec = spec;
    this.id = spec.id;
    this.name = spec.name;
    this.kind = spec.kind;
    this.x = spec.x;
    this.y = spec.y;
    this.depth = spec.depth;
    this.radiusMetres = spec.radiusMetres ?? 0;
    this.speedMps = spec.swimRadiusMetres ? knotsToMps(spec.swimKnots ?? 0) : 0;
    const random = createRandom(seed);
    this.startAngle = random() * 2 * Math.PI;
    const sound = spec.kind.sound;
    if (sound.kind === "song") {
      const [low, high] = sound.noteHz;
      // Pitches are drawn evenly by ratio, not by hertz, because that is how the ear judges pitch.
      const pitch = () => low * (high / low) ** random();
      for (let t = 0; t < 4; t++) {
        const notes: Note[] = [];
        // Notes of 0.8-1.3 s, the shorter half of the published 0.8-1.8 s, with rests between them.
        for (let i = 0; i < NOTES_PER_PHRASE; i++) {
          const fromHz = pitch();
          notes.push({
            start: (i * sound.phraseSeconds) / NOTES_PER_PHRASE,
            seconds: 0.8 + 0.5 * random(),
            fromHz,
            toHz: clamp(fromHz * 2 ** (random() * 1.6 - 0.8), low, high),
            levelDb: sound.levelDb + sound.spreadDb[0] + (sound.spreadDb[1] - sound.spreadDb[0]) * random(),
          });
        }
        this.themes.push({ notes, repeats: 6 + Math.floor(random() * 5) });
      }
      this.songPhrases = this.themes.reduce((n, t) => n + t.repeats, 0);
    }
  }

  /** How fast it swims, knots. */
  get speedKnots(): number {
    return this.speedMps / knotsToMps(1);
  }

  /** No propeller shaft, ever. */
  shaftRatesHz(): number[] {
    return [];
  }

  /** Move to where it is at a mission time (hourOfDay: local time, for the evening chorus). */
  update(timeSeconds: number, hourOfDay: number): void {
    this.timeSeconds = timeSeconds;
    this.hourOfDay = hourOfDay;
    const r = this.spec.swimRadiusMetres;
    if (!r) return;
    const angle = this.startAngle + (this.speedMps * timeSeconds) / r;
    this.x = this.spec.x + r * Math.sin(angle);
    this.y = this.spec.y + r * Math.cos(angle);
    this.headingDeg = normalizeHeading((angle * 180) / Math.PI + 90);
  }

  /** Half the angle it fills as seen from a listener, degrees (0 for a single animal, 180 all round). */
  halfAngleDeg(listener: Position): number {
    const r = this.radiusMetres;
    if (r <= 0) return 0;
    const d = Math.hypot(this.x - listener.x, this.y - listener.y);
    return d >= r ? (Math.asin(r / d) * 180) / Math.PI : 180 - 90 * (d / r);
  }

  /**
   * The point its sound is worked out from. For a listener inside or close to
   * a crowd that is 0.7 of its radius away, where half the crowd is nearer
   * and half farther, instead of the middle.
   */
  heardAt(listener: Position): Position {
    const dx = this.x - listener.x;
    const dy = this.y - listener.y;
    const d = Math.hypot(dx, dy);
    const least = 0.7 * this.radiusMetres;
    if (d >= least) return this;
    const [ux, uy] = d > 1 ? [dx / d, dy / d] : [0, 1];
    const near = { x: listener.x + ux * least, y: listener.y + uy * least, depth: this.depth };
    // The name lets the sound-path tracer keep its work from one moment to the next.
    return Object.assign(near, { id: this.id });
  }

  /**
   * The sound it is making. `averageSeconds`: over how long the listener
   * averages (the sonar displays 2 s; the ear, much less), because a note
   * shorter than that comes out weaker.
   */
  noiseSignature(_water?: unknown, averageSeconds: number = AVERAGE_SECONDS): NoiseSignature {
    const s = this.kind.sound;
    const window = Math.max(0.1, averageSeconds);
    let power = 10 ** (SILENT_DB / 10);
    const tonals: Tonal[] = [];
    if (s.kind === "song") {
      // Phrases overlap the window at most by the one before.
      for (const phrase of [0, 1]) {
        const n = Math.floor(this.timeSeconds / s.phraseSeconds) - phrase;
        if (n < 0) continue;
        const into = this.timeSeconds - n * s.phraseSeconds;
        // `share` is the part of the averaging time this note fills. A one-second note averaged over two
        // seconds counts for half its power.
        for (const note of this.themeOf(n)) {
          const share = overlap(into - window, into, note.start, note.start + note.seconds) / window;
          if (share <= 0) continue;
          power += share * 10 ** (note.levelDb / 10);
          // The note's pitch at the middle of the part heard.
          const middle = (Math.max(into - window, note.start) + Math.min(into, note.start + note.seconds)) / 2;
          const hz = note.fromHz + (note.toHz - note.fromHz) * ((middle - note.start) / note.seconds);
          OVERTONES_DB.forEach((db, i) =>
            tonals.push({
              hz: hz * (i + 1),
              levelDb: note.levelDb + db + 10 * Math.log10(share),
              label: `song ${i + 1}`,
            }),
          );
        }
      }
    } else if (s.kind === "pulse") {
      const into = this.timeSeconds % s.everySeconds;
      const share = overlap(into - window, into, 0, s.seconds) / window;
      if (share > 0) {
        // The pulse sweeps over its pitches: its power is shared among half-hertz steps, strongest in the middle.
        const steps: { hz: number; weight: number }[] = [];
        const middle = (s.lowHz + s.highHz) / 2;
        const width = (s.highHz - s.lowHz) / 4;
        for (let hz = s.lowHz; hz <= s.highHz; hz += 0.5)
          steps.push({ hz, weight: Math.exp(-0.5 * ((hz - middle) / width) ** 2) });
        const total = steps.reduce((sum, p) => sum + p.weight, 0);
        for (const p of steps)
          tonals.push({
            hz: p.hz,
            levelDb: s.levelDb + 10 * Math.log10((share * p.weight) / total),
            label: `pulse ${p.hz.toFixed(1)}`,
          });
      }
    } else {
      let level = crowdSourceLevelDb(s.insideDb, s.heightMetres, this.radiusMetres);
      if (s.evening) {
        // A fish chorus swells in the evening and fades either side of its peak.
        const peak = SUNSET_HOUR + s.evening.peakHoursAfterSunset;
        // Hours from the peak, the short way round the clock.
        const away = ((this.hourOfDay - peak + 36) % 24) - 12;
        level -= 3 * (away / s.evening.halfPowerHours) ** 2;
      }
      power += 10 ** (level / 10);
    }
    return {
      broadbandDb: 10 * Math.log10(power),
      cavitating: false,
      cavitationOnsetKnots: Infinity,
      tonals,
      lowHissPerHzDb: -Infinity,
      texture: s.kind === "crowd" ? s.pops : "tones only",
    };
  }

  /** The notes sung in the n-th phrase since the start. */
  private themeOf(n: number): Note[] {
    // Work out which phrase of the song this is, counting through the repeats.
    let k = n % this.songPhrases;
    for (const t of this.themes) {
      if (k < t.repeats) return t.notes;
      k -= t.repeats;
    }
    return this.themes[0].notes;
  }
}

/** How much two stretches of time overlap, seconds. */
function overlap(a0: number, a1: number, b0: number, b1: number): number {
  return Math.max(0, Math.min(a1, b1) - Math.max(a0, b0));
}
