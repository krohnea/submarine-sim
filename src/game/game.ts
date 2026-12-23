/**
 * game.ts — one play session: the hidden world plus everything the player's
 * sub knows about it.
 *
 * Plain-language summary:
 *   Bundles together the world (the hidden truth) for the chosen mission,
 *   your sensors (passive sonar, active sonar, narrowband, fathometer, the
 *   pressure depth gauge, the water probes), your dead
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
import { PassiveSonar, type SonarSweep } from "../sensors/passive-sonar.ts";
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

export class Game {
  readonly definition: MissionDefinition;
  readonly world: World;
  readonly own: Vessel;
  readonly sonar: PassiveSonar;
  readonly activeSonar: ActiveSonar;
  readonly fathometer: Fathometer;
  /** The pressure depth gauge: what the crew reads as "depth". */
  readonly depthGauge: DepthGauge;
  readonly narrowband: NarrowbandSonar;
  /** The expendable water probes aboard and what they have measured. */
  readonly probes: WaterProbes;
  /** Newest narrowband line first; cleared whenever the trained bearing changes. */
  readonly narrowbandLines: NarrowbandLine[] = [];
  /** Called whenever a new narrowband line is added (the narrowband displays listen for this). */
  onNarrowband: (line: NarrowbandLine) => void = () => {};
  readonly navigation: DeadReckoning;
  readonly mission: Mission;
  /** The contact log: trackers, Sierra numbers, solutions (lives only in this tab). */
  readonly contacts = new ContactLog();
  /** Newest sweep first. */
  readonly sweeps: SonarSweep[] = [];
  /** Newest ping first. */
  readonly pings: PingResult[] = [];
  /** Called whenever a new sweep is added (the waterfall listens for this). */
  onSweep: (sweep: SonarSweep) => void = () => {};

  /** Current active sonar settings (the ping panel edits these). */
  pingSettings: PingSettings = { band: "low", power: "medium", beam: "wide", steerDeg: 0, rangeMetres: 4_000 };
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
  fathometerOn = false;
  /** True bearing the narrowband sonar is trained on, or null for none yet. */
  private trainedBearing: number | null = null;
  /** The true bearing the narrowband sonar is trained on, or null. */
  get trainedBearingDeg(): number | null {
    return this.trainedBearing;
  }
  /** Width of the trained beam or sector, degrees (one beam unless a sector is dragged). */
  private trainedWidth: number = ACOUSTICS.beamWidthDeg;

  private sinceSweep = 0;
  private sinceSounding = 0;
  private pingRequested = false;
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
    this.narrowband = new NarrowbandSonar(this.world, this.own, this.sonar, random);
    this.probes = new WaterProbes(this.world, this.own, random);
    // The mission starts with an accurate position fix, as if just surveyed.
    this.navigation = new DeadReckoning({ x: this.own.x, y: this.own.y }, this.world.terrain.sizeMetres);
    this.mission = new Mission(this.world, definition);
    this.world.tickListeners.push((_world, dt) => this.tick(dt));
  }

  /** Seconds the echoes of a ping with these settings take to come back from full range. */
  static listenSeconds(settings: PingSettings): number {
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

  private tick(dt: number): void {
    this.navigation.update(dt, this.own);
    this.probes.update(dt);

    this.sinceSweep += dt;
    if (this.sinceSweep >= SWEEP_INTERVAL_SECONDS - 1e-9) {
      this.sinceSweep = 0;
      const sweep = this.sonar.sweep();
      this.sweeps.unshift(sweep);
      if (this.sweeps.length > SWEEP_HISTORY) this.sweeps.pop();
      this.contacts.update(sweep, { x: this.navigation.x, y: this.navigation.y, headingDeg: this.own.headingDeg });
      this.onSweep(sweep);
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
