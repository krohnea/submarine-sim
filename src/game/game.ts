/**
 * game.ts — one play session: the hidden world plus everything the player's
 * sub knows about it.
 *
 * Plain-language summary:
 *   Bundles together the world (the hidden truth) for the chosen mission,
 *   your sensors (passive sonar with its hull and towed arrays, active sonar,
 *   narrowband, fathometer, the pressure depth gauge, the water probes), your dead
 *   reckoning navigation, the mission score, and the recent sensor history
 *   the screens show. Starting a new game builds a fresh one of these.
 *
 *   The player's screens get information only through this object's sensors
 *   and own-ship instruments, never by peeking at the target.
 *
 *   Timing: every simulation tick, this object
 *     - updates dead reckoning
 *     - takes a passive sonar sweep every 2 simulated seconds, and at the
 *       same moment a narrowband line on the trained bearing or sector, if any
 *     - takes a fathometer sounding every 2 seconds, if switched on
 *     - moves on the water probe, if one is in the water
 *     - moves the towed array along, and once it is all out takes its sweep
 *       at the same moment as the hull array's. The waterfall, narrowband and
 *       sound use whichever array you chose to listen with; contact trackers
 *       keep following the array they were started on
 *     - sends an active ping when asked, or automatically if auto-ping is on
 *       (every autoPingIntervalSeconds, never more often than once per
 *       2 real seconds, and never before the last echoes are back)
 */

import { ACOUSTICS } from "../sensors/acoustics.ts";
import { ActiveSonar, type PingResult, type PingSettings } from "../sensors/active-sonar.ts";
import { FATHOMETER, Fathometer } from "../sensors/fathometer.ts";
import { DepthGauge } from "../sensors/depth-gauge.ts";
import { DeadReckoning } from "../sensors/navigation.ts";
import { NarrowbandSonar, type NarrowbandLine } from "../sensors/narrowband.ts";
import { PassiveSonar } from "../sensors/passive-sonar.ts";
import type { ArrayName, SonarArray, SonarSweep } from "../sensors/sonar-array.ts";
import { TowedArray } from "../sensors/towed-array.ts";
import { WaterProbes, type ProbeKind, type ProbeReading } from "../sensors/water-probe.ts";
import { World, type Vessel } from "../world/index.ts";
import { ContactLog } from "./contacts.ts";
import { Mission } from "./mission.ts";
import { MISSIONS, type MissionDefinition } from "./missions.ts";

/** Simulated seconds between waterfall lines. */
export const SWEEP_INTERVAL_SECONDS = 2;
/** How many waterfall lines to keep (at 2 s each: 16 simulated minutes). */
export const SWEEP_HISTORY = 480;
/** How many narrowband lines to keep (at 2 s each: 10 simulated minutes). */
export const NARROWBAND_HISTORY = 300;
/** Auto ping: least real (wall-clock) time between pings, seconds. */
export const MIN_REAL_SECONDS_BETWEEN_AUTO_PINGS = 2;
/** How many recent pings to keep for the scope's fading picture. */
const PING_HISTORY = 4;

/** One play session. The screens hold one of these and ask it for everything they show. */
export class Game {
  /** The mission being played: its name, briefing and scenario. */
  readonly definition: MissionDefinition;
  /**
   * The hidden truth: water, seafloor and every vessel. The screens must not read other vessels from it
   * during play.
   */
  readonly world: World;
  /** Your own sub. */
  readonly own: Vessel;
  /** The hull array, listening all the time. */
  readonly sonar: PassiveSonar;
  /** The sonar that sends pings and works out their echoes. */
  readonly activeSonar: ActiveSonar;
  /** The echo sounder that measures the water under you. */
  readonly fathometer: Fathometer;
  /** The pressure depth gauge: what the crew reads as "depth". */
  readonly depthGauge: DepthGauge;
  /** The towed array (aboard until you stream it). */
  readonly towed: TowedArray;
  /** One narrowband processor for each array, so either can be listened to closely. */
  private readonly narrowbands: Record<ArrayName, NarrowbandSonar>;
  /** The expendable water probes aboard and what they have measured. */
  readonly probes: WaterProbes;
  /** Newest narrowband line first; cleared whenever the trained bearing changes. */
  readonly narrowbandLines: NarrowbandLine[] = [];
  /** Called whenever a new narrowband line is added (the narrowband displays listen for this). */
  onNarrowband: (line: NarrowbandLine) => void = () => {};
  /** Your estimated position and track. The chart draws this, not the truth. */
  readonly navigation: DeadReckoning;
  /** The goal, your marks and reports, and whether you have won. */
  readonly mission: Mission;
  /** The contact log: trackers, Sierra numbers, solutions (lives only in this tab). */
  readonly contacts = new ContactLog();
  /** Each array's sweeps, newest first. */
  readonly arraySweeps: Record<ArrayName, SonarSweep[]> = { hull: [], towed: [] };
  /** Newest ping first. */
  readonly pings: PingResult[] = [];
  /** Called with each new sweep of the array you listen with (the waterfall listens for this). */
  onSweep: (sweep: SonarSweep) => void = () => {};

  /** Current active sonar settings (the ping panel edits these). */
  pingSettings: PingSettings = { band: "low", power: "medium", beam: "wide", steerDeg: 0, rangeMetres: 4_000 };
  /** True while the sonar pings by itself at the interval below. */
  autoPing = false;
  /**
   * Auto ping: simulated seconds from one ping to the next, or 0 for "as
   * soon as the echoes are back". Real operators choose how often to ping
   * (the ping interval): pinging no faster than needed is quieter and keeps
   * the scope readable, and at high time compression it keeps the game calm.
   */
  autoPingIntervalSeconds = 30;
  /**
   * The game clock's speed-up (set by the screen code). Auto ping never
   * comes faster than once every MIN_REAL_SECONDS_BETWEEN_AUTO_PINGS on the
   * player's own clock, however fast the game runs, so 16x stays playable.
   */
  timeScale = 1;
  /** How many pings have been sent this mission (shown in the debrief). */
  pingCount = 0;
  /** True while the echo sounder is switched on. */
  fathometerOn = false;
  /** True bearing the narrowband sonar is trained on, or null for none yet. */
  private trainedBearing: number | null = null;
  /** The true bearing the narrowband sonar is trained on, or null. */
  get trainedBearingDeg(): number | null {
    return this.trainedBearing;
  }
  /** Width of the trained beam or sector, degrees (one beam unless a sector is dragged). */
  private trainedWidth: number = ACOUSTICS.beamWidthDeg;

  /** Which array the waterfall, narrowband and sound use. */
  private chosenArray: ArrayName = "hull";
  /** Simulated seconds since the last waterfall line. */
  private sinceSweep = 0;
  /** Simulated seconds since the last sounding. */
  private sinceSounding = 0;
  /** True when the player has pressed Ping and the ping has not gone out yet. */
  private pingRequested = false;
  /** When the last ping went out, simulated seconds. Minus infinity means never. */
  private lastPingTime = -Infinity;

  /** @param random source of sensor noise flicker; tests pass a repeatable one. */
  constructor(definition: MissionDefinition = MISSIONS.circling, random: () => number = Math.random) {
    this.definition = definition;
    this.world = new World(definition.scenario);
    this.own = this.world.getVessel("player");
    this.sonar = new PassiveSonar(this.world, "player", random);
    this.activeSonar = new ActiveSonar(this.world, "player", random);
    this.fathometer = new Fathometer(this.world, "player");
    this.depthGauge = new DepthGauge(this.world, this.own);
    this.towed = new TowedArray(this.world, this.own, random);
    this.narrowbands = {
      hull: new NarrowbandSonar(this.world, this.own, this.sonar, random),
      towed: new NarrowbandSonar(this.world, this.own, this.towed, random),
    };
    this.probes = new WaterProbes(this.world, this.own, random);
    // The mission starts with an accurate position fix, as if just surveyed.
    this.navigation = new DeadReckoning({ x: this.own.x, y: this.own.y }, this.world.terrain.sizeMetres);
    this.mission = new Mission(this.world, definition);
    // From now on the world calls tick() after each step it takes. That is what keeps the sensors in step
    // with it.
    this.world.tickListeners.push((_world, dt) => this.tick(dt));
  }

  /** Seconds the echoes of a ping with these settings take to come back from full range. */
  static listenSeconds(settings: PingSettings): number {
    // Out and back is twice the range; sound covers about 1,500 metres in a second.
    return (2 * settings.rangeMetres) / 1_500;
  }

  /** The bearing the narrowband sonar is trained on (null = none yet). */
  get narrowbandBearing(): number | null {
    return this.trainedBearing;
  }

  /** Train the narrowband sonar on a new true bearing (one beam wide); its history starts afresh. */
  set narrowbandBearing(bearing: number | null) {
    this.trainNarrowband(bearing, ACOUSTICS.beamWidthDeg);
  }

  /** Width (degrees) of the beam or sector the narrowband sonar listens on. */
  get narrowbandWidth(): number {
    return this.trainedWidth;
  }

  /**
   * Train the narrowband sonar on a sector `widthDeg` wide centred on
   * `bearing` (a single beam when widthDeg is the beam width). A change
   * starts its history afresh.
   */
  trainNarrowband(bearing: number | null, widthDeg: number): void {
    const width = Math.max(ACOUSTICS.beamWidthDeg, widthDeg);
    if (bearing === this.trainedBearing && width === this.trainedWidth) return;
    this.trainedBearing = bearing;
    this.trainedWidth = width;
    this.narrowbandLines.length = 0;
  }

  /** Which array you are listening with. */
  get listeningWith(): ArrayName {
    return this.chosenArray;
  }

  /** The array you are listening with, for the displays and the sound. */
  get array(): SonarArray {
    return this.chosenArray === "towed" ? this.towed : this.sonar;
  }

  /** The narrowband sonar of the array you are listening with. */
  get narrowband(): NarrowbandSonar {
    return this.narrowbands[this.chosenArray];
  }

  /** The sweeps of the array you are listening with, newest first. */
  get sweeps(): SonarSweep[] {
    return this.arraySweeps[this.chosenArray];
  }

  /** Listen with the other array. The towed one must be all the way out. False if it can't be used. */
  listenWith(array: ArrayName): boolean {
    if (array === "towed" && this.towed.state !== "out") return false;
    if (array !== this.chosenArray) this.narrowbandLines.length = 0;
    this.chosenArray = array;
    return true;
  }

  /** Reel the towed array in: its trackers stop, and you listen with the hull array again. */
  stowArray(): void {
    this.listenWith("hull");
    for (const c of this.contacts.contacts) if (c.array === "towed" && c.tracking) this.contacts.stop(c);
    this.towed.recover();
  }

  /**
   * Where you THINK an array is listening from (dead reckoning), and the way
   * it points. Bearings are drawn from here: the towed array is well astern.
   */
  arrayPosition(array: ArrayName = this.chosenArray): { x: number; y: number; headingDeg: number } {
    const { x, y } = this.navigation;
    if (array === "hull") return { x, y, headingDeg: this.own.headingDeg };
    const s = this.towed.shape;
    return { x: x + s.x, y: y + s.y, headingDeg: s.headingDeg };
  }

  /** Ask for a ping on the next tick (held until the last ping's echoes are all back). */
  requestPing(): void {
    this.pingRequested = true;
  }

  /** Launch a water probe from here (null if none is left, or one is still in the water). */
  launchProbe(kind: ProbeKind): ProbeReading | null {
    return this.probes.launch(kind, this.navigation);
  }

  /** True while echoes from the last ping are still coming in. */
  get listening(): boolean {
    const last = this.pings[0];
    return !!last && this.world.timeSeconds - last.timeSeconds < Game.listenSeconds(last.settings);
  }

  /** One waterfall line from one array: kept, given to its trackers, and shown if it's the one you listen with. */
  private takeSweep(name: ArrayName, array: SonarArray): void {
    const sweep = array.sweep();
    const kept = this.arraySweeps[name];
    kept.unshift(sweep);
    if (kept.length > SWEEP_HISTORY) kept.pop();
    this.contacts.update(sweep, this.arrayPosition(name), name);
    if (name === this.chosenArray) this.onSweep(sweep);
  }

  /**
   * Everything the sub's equipment does in one small step of time. The world calls this after it has moved
   * every vessel.
   */
  private tick(dt: number): void {
    this.navigation.update(dt, this.own);
    this.probes.update(dt);
    this.towed.update(dt);

    // A waterfall line every 2 seconds. The tiny 1e-9 allows for rounding when many small steps are added up.
    this.sinceSweep += dt;
    if (this.sinceSweep >= SWEEP_INTERVAL_SECONDS - 1e-9) {
      this.sinceSweep = 0;
      this.takeSweep("hull", this.sonar);
      if (this.towed.state === "out") this.takeSweep("towed", this.towed);
      // The narrowband line is taken at the same moment, so all the displays move down together.
      if (this.trainedBearing !== null) {
        const line = this.narrowband.sample(this.trainedBearing, this.trainedWidth);
        this.narrowbandLines.unshift(line);
        if (this.narrowbandLines.length > NARROWBAND_HISTORY) this.narrowbandLines.pop();
        this.onNarrowband(line);
      }
    }

    this.sinceSounding += dt;
    if (this.fathometerOn && this.sinceSounding >= FATHOMETER.intervalSeconds - 1e-9) {
      this.sinceSounding = 0;
      this.fathometer.sound();
    }

    // A new ping waits until the previous one's echoes have had time to return.
    const last = this.pings[0];
    const sinceLast = this.world.timeSeconds - this.lastPingTime;
    const echoesBack = !last || sinceLast >= Math.max(3, Game.listenSeconds(last.settings));
    // Auto ping also waits for the chosen interval; a ping by hand only waits for the echoes.
    const autoGap = Math.max(this.autoPingIntervalSeconds, MIN_REAL_SECONDS_BETWEEN_AUTO_PINGS * this.timeScale);
    const autoDue = this.autoPing && sinceLast >= autoGap;
    if ((this.pingRequested || autoDue) && echoesBack) {
      this.pingRequested = false;
      this.lastPingTime = this.world.timeSeconds;
      this.pingCount++;
      this.pings.unshift(this.activeSonar.ping(this.pingSettings));
      if (this.pings.length > PING_HISTORY) this.pings.pop();
    }
  }
}
