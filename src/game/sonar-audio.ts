/**
 * sonar-audio.ts — the sound engine: turns the audio picture from
 * sensors/sonar-audio-model.ts into real sound with the browser's Web Audio
 * system. Everything is generated live; there are no recordings.
 *
 * Plain-language summary:
 *   - Background: a steady hiss (filtered random noise, 300-3,000 Hz, the
 *     passive sonar's band). It gets louder as your own sub gets noisier.
 *   - Each contact gets its own "voice": a hiss of its own, filtered to sound
 *     muffled when far away or behind a ridge, pulsing at its propeller blade
 *     rate, plus a pure tone for each machinery hum. The voice is placed
 *     left or right by the contact's bearing relative to your bow.
 *   - Sea life has no steady hiss: whales are only notes, and fish and shrimp
 *     are played as separate clicks, as many a second as sea-life.ts says, made fresh
 *     every few seconds so they never repeat (pops.ts).
 *   - Rain overhead raises the background hiss.
 *   - Pings: your own ping is a short loud tone; its echoes follow at their
 *     real travel time (sped up along with the game clock when time is
 *     compressed), each as a fainter copy of the ping.
 *
 *   A whale's notes are high enough to hear, so they keep their real pitch.
 *   Pitches: many machinery hums are too low for laptop speakers (50-200 Hz),
 *   so tones are played SOUND_ENGINE.toneShift times higher (two octaves). Multiplying
 *   keeps their ratios, so harmonics still line up and a Doppler shift is
 *   still the same percentage. The hiss is already in hearing range and is
 *   played at its real pitch. The high-pitched 25 kHz ping is far above
 *   hearing; it is shifted down to a whistle, the way real sonar sets
 *   "heterodyne" (mix down) high-frequency signals so operators can hear them.
 *   Headphones are recommended.
 *
 *   Browsers only allow sound after the player clicks something, so the
 *   engine starts when the player presses the Sound button.
 */

import type { AudioScene, ContactSound, EchoTrace } from "../sensors/sonar-audio-model.ts";
import { SONAR_AUDIO } from "../sensors/sonar-audio-model.ts";
import type { PingBand } from "../sensors/active-sonar.ts";
import type { PopSound } from "../world/index.ts";
import { makePops } from "./pops.ts";

/**
 * The sound engine's own settings (how the audio picture is turned into
 * sound). Not frozen: the audio test bench (src/bench/) changes them live
 * while a developer tunes the sound by ear. The game never changes them.
 */
export const SOUND_ENGINE = {
  /** Tones are played this many times higher than their real pitch (4 = 2 octaves). */
  toneShift: 4,
  /**
   * Loudness (RMS, on the 0-1 scale) of the background hiss when your own sub
   * adds nothing to it. Every other level is set relative to this.
   */
  referenceAmplitude: 0.03,
  /** Pitch at which a low-band ping is heard, hertz (its real pitch). */
  pingLowHeardHz: 3_500,
  /** Pitch at which a high-band ping is heard, hertz (mixed down from 25 kHz). */
  pingHighHeardHz: 6_000,
  /**
   * Echo levels from the active sonar are measured after the scope's full
   * processing (the whole array and the matched pulse), which the ear doesn't
   * get; they are also so strong near the seafloor that they would drown the
   * ping itself. They are played this many dB quieter, so the seafloor's echo
   * is clear but your own outgoing ping stays the loudest thing you hear.
   */
  echoAttenuationDb: 30,
  /** Most your own noise can raise the background hiss, dB (protects ears). */
  selfDeafeningCapDb: 25,
};
/** How quickly levels glide to new values, seconds (avoids clicks). */
const GLIDE_SECONDS = 0.15;
/** The same for a whale's notes: quicker, so one note ends before the next begins. */
const NOTE_GLIDE_SECONDS = 0.03;
/** Length of each new stretch of a crowd's pops, seconds. */
const POP_STRETCH_SECONDS = 4;

/** dB above the background -> RMS loudness on the 0-1 scale. */
const amplitude = (db: number) => SOUND_ENGINE.referenceAmplitude * 10 ** (db / 20);
/** A sine wave's peak is √2 times its RMS: tones use this so they match the hiss in power. */
const SINE_PEAK = Math.SQRT2;

/**
 * How many times higher than real a contact's tones are played: machinery hums
 * are raised so small speakers can play them, a whale's notes are not.
 */
export const toneShiftFor = (contact: Pick<ContactSound, "texture">): number =>
  contact.texture === "tones only" ? 1 : SOUND_ENGINE.toneShift;

/** One contact's set of sound nodes. */
interface Voice {
  /** Where its hiss (or a crowd's pops) goes in. */
  input: AudioNode;
  /** A crowd's pops are lined up until this moment on the sound clock, seconds. */
  popsUntil: number;
  lowpass: BiquadFilterNode;
  /** Carries the blade beat: its gain wobbles at the blade rate. */
  beat: GainNode;
  beatLfo: OscillatorNode;
  beatDepth: GainNode;
  level: GainNode;
  pan: StereoPannerNode;
  tones: Map<string, { osc: OscillatorNode; gain: GainNode; sounding: boolean }>;
}

/**
 * The sound engine. It turns the audio picture into sound with the browser's own sound tools. Those are small
 * parts called nodes (noise, filter, volume, left-right) that are wired together, one set for each contact.
 */
export class SonarAudio {
  /** The browser's sound system, made the first time sound is switched on. */
  private ctx: AudioContext | null = null;
  /** Overall volume. Every sound passes through it. */
  private master!: GainNode;
  /** Two seconds of noise that every hiss is made from. */
  private noiseBuffer!: AudioBuffer;
  /** Volume of the background hiss. */
  private backgroundGain!: GainNode;
  /** The set of nodes for each contact, by its key. */
  private readonly voices = new Map<string, Voice>();
  /** The volume the player chose, 0 to 1. */
  private volume = 0.7;
  /** True while sound is switched on by the player. */
  enabled = false;

  /** Switch sound on (must be called from a click, a browser rule). */
  async enable(): Promise<void> {
    if (!this.ctx) this.build();
    this.enabled = true;
    await this.ctx!.resume();
  }

  /** Switch sound off (everything stops; it can be switched on again). */
  async disable(): Promise<void> {
    this.enabled = false;
    await this.ctx?.suspend();
  }

  /** Set the master volume, 0-1. */
  setVolume(volume: number): void {
    this.volume = volume;
    if (this.ctx) this.master.gain.setTargetAtTime(volume, this.ctx.currentTime, GLIDE_SECONDS);
  }

  /** Hold all sound while the game is paused or a menu is open. */
  setPaused(paused: boolean): void {
    if (!this.ctx || !this.enabled) return;
    if (paused && this.ctx.state === "running") void this.ctx.suspend();
    if (!paused && this.ctx.state === "suspended") void this.ctx.resume();
  }

  /** Bring every voice up to date with the latest audio picture. */
  update(scene: AudioScene): void {
    const ctx = this.ctx;
    if (!ctx || !this.enabled) return;
    const now = ctx.currentTime;
    this.backgroundGain.gain.setTargetAtTime(
      amplitude(Math.min(SOUND_ENGINE.selfDeafeningCapDb, scene.selfDeafeningDb)),
      now,
      GLIDE_SECONDS,
    );
    const seen = new Set<string>();
    for (const contact of scene.contacts) {
      seen.add(contact.key);
      this.updateVoice(this.voices.get(contact.key) ?? this.addVoice(contact), contact, scene, now);
    }
    // A contact that left the world: fade it out.
    for (const [key, voice] of this.voices) {
      if (!seen.has(key)) voice.level.gain.setTargetAtTime(0, now, GLIDE_SECONDS);
    }
  }

  /**
   * Play a ping going out and its echoes coming back.
   * @param timeScale game time compression: echoes arrive this many times sooner.
   */
  playPing(band: PingBand, trace: EchoTrace, timeScale: number): void {
    const ctx = this.ctx;
    if (!ctx || !this.enabled) return;
    const rate = ctx.sampleRate;
    const pitch = band === "low" ? SOUND_ENGINE.pingLowHeardHz : SOUND_ENGINE.pingHighHeardHz;
    const pulseSeconds = 0.12;
    const echoSeconds = (trace.levelsDb.length * trace.secondsPerBin) / timeScale;
    const length = Math.ceil((pulseSeconds + echoSeconds + 0.2) * rate);
    const buffer = ctx.createBuffer(1, length, rate);
    const data = buffer.getChannelData(0);
    // The outgoing ping: loud, with a soft start and end.
    const pulse = Math.floor(pulseSeconds * rate);
    for (let i = 0; i < pulse; i++) {
      const envelope = Math.sin((Math.PI * i) / pulse);
      data[i] = 0.4 * envelope * Math.sin((2 * Math.PI * pitch * i) / rate);
    }
    // Echoes: after the pulse, the ping's pitch keeps ringing at the strength
    // of whatever is coming back at that moment (the echo trace), smoothed
    // over a few milliseconds so it doesn't click. Range cell r returns at
    // r x secondsPerBin (sped up by the time compression).
    let envelope = 0;
    const smoothing = 1 - Math.exp(-1 / (0.008 * rate)); // 8 ms
    const echoSamples = Math.floor(echoSeconds * rate);
    for (let i = 0; i < echoSamples && pulse + i < length; i++) {
      const r = Math.floor(((i / rate) * timeScale) / trace.secondsPerBin);
      const db = trace.levelsDb[r];
      // Only echoes above the noise are heard.
      const target = db > 0 ? Math.min(0.2, SINE_PEAK * amplitude(db - SOUND_ENGINE.echoAttenuationDb)) : 0;
      envelope += (target - envelope) * smoothing;
      data[pulse + i] += envelope * Math.sin((2 * Math.PI * pitch * (pulse + i)) / rate);
    }
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.connect(this.master);
    source.start();
  }

  // ---- inside the engine ---------------------------------------------------------

  /** Make the sound system, the noise and the background hiss. Done once. */
  private build(): void {
    const ctx = new AudioContext();
    this.ctx = ctx;
    // Master volume, then a limiter so nothing can get painfully loud.
    this.master = ctx.createGain();
    this.master.gain.value = this.volume;
    const limiter = ctx.createDynamicsCompressor();
    limiter.threshold.value = -12;
    limiter.ratio.value = 12;
    this.master.connect(limiter).connect(ctx.destination);

    // Two seconds of random noise, reused (from different starting points) by
    // every voice. It is scaled so that, once filtered to the 300-3,000 Hz
    // band, its RMS loudness is about 1: then the gains below are true levels.
    // (Even noise from -1 to 1 has RMS 1/√3; keeping a 2,700 Hz slice of the
    // whole sampleRate/2 range keeps the square root of that share.)
    this.noiseBuffer = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const data = this.noiseBuffer.getChannelData(0);
    const bandShare = (SONAR_AUDIO.topHz - SONAR_AUDIO.bottomHz) / (ctx.sampleRate / 2);
    const scale = Math.sqrt(3 / bandShare);
    for (let i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1) * scale;

    // Background hiss, band-limited to the passive sonar band.
    this.backgroundGain = ctx.createGain();
    this.backgroundGain.gain.value = amplitude(0);
    this.bandLimitedNoise().connect(this.backgroundGain).connect(this.master);
  }

  /** A looping noise source filtered to the sonar band; returns the last node. */
  private bandLimitedNoise(): AudioNode {
    const ctx = this.ctx!;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    src.loop = true;
    const high = new BiquadFilterNode(ctx, { type: "highpass", frequency: SONAR_AUDIO.bottomHz });
    const low = new BiquadFilterNode(ctx, { type: "lowpass", frequency: SONAR_AUDIO.topHz });
    src.connect(high).connect(low);
    src.start(0, Math.random() * 2);
    return low;
  }

  /**
   * Keep a crowd's pops going: line up freshly made stretches, end to end, so
   * that the sound never repeats. Called on every update; a stretch is only
   * made when the last one is about to run out.
   */
  private feedPops(voice: Voice, pop: PopSound): void {
    const ctx = this.ctx!;
    if (voice.popsUntil > ctx.currentTime + 1) return;
    const samples = makePops(pop, POP_STRETCH_SECONDS, ctx.sampleRate, Math.random);
    // Scaled like the noise buffer, so the same gain gives the same loudness once filtered to the band.
    const bandShare = (SONAR_AUDIO.topHz - SONAR_AUDIO.bottomHz) / (ctx.sampleRate / 2);
    const scale = pop.ringHz ? 1 : 1 / Math.sqrt(bandShare);
    const buffer = ctx.createBuffer(1, samples.length, ctx.sampleRate);
    buffer.copyToChannel(
      samples.map((v) => v * scale),
      0,
    );
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.connect(voice.input);
    const start = Math.max(ctx.currentTime, voice.popsUntil);
    source.start(start);
    voice.popsUntil = start + POP_STRETCH_SECONDS;
  }

  /** Make the set of nodes for a new contact and wire them in a chain. It starts silent. */
  private addVoice({ key, texture }: ContactSound): Voice {
    const ctx = this.ctx!;
    const high = new BiquadFilterNode(ctx, { type: "highpass", frequency: SONAR_AUDIO.bottomHz });
    const lowpass = new BiquadFilterNode(ctx, { type: "lowpass", frequency: SONAR_AUDIO.topHz });
    // Blade beat: gain = 1 - depth/2 + (depth/2) x sine(blade rate).
    const beat = new GainNode(ctx, { gain: 1 });
    const beatLfo = new OscillatorNode(ctx, { frequency: 1 });
    const beatDepth = new GainNode(ctx, { gain: 0 });
    beatLfo.connect(beatDepth).connect(beat.gain);
    const level = new GainNode(ctx, { gain: 0 });
    const pan = new StereoPannerNode(ctx);
    // Ships are hiss, so they get a looping noise source. Animals are made of notes or pops instead, added later.
    if (texture === undefined) {
      const noise = ctx.createBufferSource();
      noise.buffer = this.noiseBuffer;
      noise.loop = true;
      noise.connect(high);
      noise.start(0, Math.random() * 2);
    }
    high.connect(lowpass).connect(beat).connect(level).connect(pan).connect(this.master);
    beatLfo.start();
    const voice: Voice = { input: high, popsUntil: 0, lowpass, beat, beatLfo, beatDepth, level, pan, tones: new Map() };
    this.voices.set(key, voice);
    return voice;
  }

  /**
   * Set one contact's nodes to match what the sonar hears now: loudness, muffling, left-right place, blade
   * beat and tones. Each value glides to its new setting so nothing clicks.
   */
  private updateVoice(voice: Voice, c: ContactSound, scene: AudioScene, now: number): void {
    const ctx = this.ctx!;
    const audible = c.aboveNoiseDb > SONAR_AUDIO.silentBelowDb;
    // Contacts are heard relative to the background, which itself rises with your own noise.
    const relative = (db: number) =>
      db > SONAR_AUDIO.silentBelowDb
        ? amplitude(db + Math.min(SOUND_ENGINE.selfDeafeningCapDb, scene.selfDeafeningDb))
        : 0;
    const hiss = c.texture === "tones only" ? 0 : relative(c.aboveNoiseDb);
    voice.level.gain.setTargetAtTime(hiss, now, GLIDE_SECONDS);
    // A crowd of shrimp or fish: keep its pops coming.
    if (typeof c.texture === "object" && audible) this.feedPops(voice, c.texture);
    voice.lowpass.frequency.setTargetAtTime(c.lowpassHz, now, GLIDE_SECONDS);
    voice.pan.pan.setTargetAtTime(c.pan, now, GLIDE_SECONDS);
    const depth = c.bladeRateHz > 0 ? c.beatDepth : 0;
    voice.beat.gain.setTargetAtTime(1 - depth / 2, now, GLIDE_SECONDS);
    voice.beatDepth.gain.setTargetAtTime(depth / 2, now, GLIDE_SECONDS);
    if (c.bladeRateHz > 0) voice.beatLfo.frequency.setTargetAtTime(c.bladeRateHz, now, GLIDE_SECONDS);

    const shift = toneShiftFor(c);
    const glide = c.texture === "tones only" ? NOTE_GLIDE_SECONDS : GLIDE_SECONDS;
    // Tones (below 20 Hz they're heard as the beat instead, so they're left out).
    const wanted = new Set<string>();
    for (const tone of c.tones) {
      if (tone.hz < 20 || !audible) continue;
      wanted.add(tone.label);
      let t = voice.tones.get(tone.label);
      if (!t) {
        const osc = new OscillatorNode(ctx, { frequency: tone.hz * shift });
        const gain = new GainNode(ctx, { gain: 0 });
        osc.connect(gain).connect(voice.pan);
        osc.start();
        t = { osc, gain, sounding: false };
        voice.tones.set(tone.label, t);
      }
      // A new note starts at its own pitch instead of sliding there from the last one.
      if (!t.sounding) t.osc.frequency.setValueAtTime(tone.hz * shift, now);
      t.sounding = true;
      t.osc.frequency.setTargetAtTime(tone.hz * shift, now, 2 * glide);
      t.gain.gain.setTargetAtTime(SINE_PEAK * relative(tone.aboveNoiseDb), now, glide);
    }
    for (const [label, t] of voice.tones) {
      if (wanted.has(label)) continue;
      t.sounding = false;
      t.gain.gain.setTargetAtTime(0, now, glide);
    }
  }
}
