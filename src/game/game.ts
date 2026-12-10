/**
 * game.ts — one play session: the hidden world plus everything the player's
 * sub knows about it.
 *
 * Plain-language summary:
 *   Bundles together the world (the hidden truth) for the chosen mission,
 *   your sensors (passive sonar, active sonar, fathometer), your dead
 *   reckoning navigation, the mission score, and the recent sensor history
 *   the screens show. Starting a new game builds a fresh one of these.
 *
 *   The player's screens get information only through this object's sensors
 *   and own-ship instruments, never by peeking at the target.
 *
 *   Timing: every simulation tick, this object
 *     - updates dead reckoning
 *     - takes a passive sonar sweep every 2 simulated seconds
 *     - takes a fathometer sounding every 2 seconds, if switched on
 *     - sends an active ping when asked, or automatically if auto-ping is on
 */

import { ActiveSonar, type PingResult, type PingSettings } from "../sensors/active-sonar.ts";
import { FATHOMETER, Fathometer } from "../sensors/fathometer.ts";
import { DeadReckoning } from "../sensors/navigation.ts";
import { PassiveSonar, type SonarSweep } from "../sensors/passive-sonar.ts";
import { World, type Vessel } from "../world/index.ts";
import { Mission } from "./mission.ts";
import { MISSIONS, type MissionDefinition } from "./missions.ts";

/** Simulated seconds between waterfall lines. */
export const SWEEP_INTERVAL_SECONDS = 2;
/** How many waterfall lines to keep (at 2 s each: 16 simulated minutes). */
export const SWEEP_HISTORY = 480;
/** How many recent pings to keep for the scope's fading picture. */
const PING_HISTORY = 4;

export class Game {
  readonly definition: MissionDefinition;
  readonly world: World;
  readonly own: Vessel;
  readonly sonar: PassiveSonar;
  readonly activeSonar: ActiveSonar;
  readonly fathometer: Fathometer;
  readonly navigation: DeadReckoning;
  readonly mission: Mission;
  /** Newest sweep first. */
  readonly sweeps: SonarSweep[] = [];
  /** Newest ping first. */
  readonly pings: PingResult[] = [];
  /** Called whenever a new sweep is added (the waterfall listens for this). */
  onSweep: (sweep: SonarSweep) => void = () => {};

  /** Current active sonar settings (the ping panel edits these). */
  pingSettings: PingSettings = { band: "low", power: "medium", beam: "wide", steerDeg: 0, rangeMetres: 4_000 };
  autoPing = false;
  /** How many pings have been sent this mission (shown in the debrief). */
  pingCount = 0;
  fathometerOn = false;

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
    // The mission starts with an accurate position fix, as if just surveyed.
    this.navigation = new DeadReckoning({ x: this.own.x, y: this.own.y });
    this.mission = new Mission(this.world, definition);
    this.world.tickListeners.push((_world, dt) => this.tick(dt));
  }

  /** Seconds the echoes of a ping with these settings take to come back from full range. */
  static listenSeconds(settings: PingSettings): number {
    return (2 * settings.rangeMetres) / 1_500;
  }

  /** Ask for a ping on the next tick (held until the last ping's echoes are all back). */
  requestPing(): void {
    this.pingRequested = true;
  }

  /** True while echoes from the last ping are still coming in. */
  get listening(): boolean {
    const last = this.pings[0];
    return !!last && this.world.timeSeconds - last.timeSeconds < Game.listenSeconds(last.settings);
  }

  private tick(dt: number): void {
    this.navigation.update(dt, this.own);

    this.sinceSweep += dt;
    if (this.sinceSweep >= SWEEP_INTERVAL_SECONDS - 1e-9) {
      this.sinceSweep = 0;
      const sweep = this.sonar.sweep();
      this.sweeps.unshift(sweep);
      if (this.sweeps.length > SWEEP_HISTORY) this.sweeps.pop();
      this.onSweep(sweep);
    }

    this.sinceSounding += dt;
    if (this.fathometerOn && this.sinceSounding >= FATHOMETER.intervalSeconds - 1e-9) {
      this.sinceSounding = 0;
      this.fathometer.sound();
    }

    // A new ping waits until the previous one's echoes have had time to return.
    const last = this.pings[0];
    const ready = !last || this.world.timeSeconds - this.lastPingTime >= Math.max(3, Game.listenSeconds(last.settings));
    if ((this.pingRequested || this.autoPing) && ready) {
      this.pingRequested = false;
      this.lastPingTime = this.world.timeSeconds;
      this.pingCount++;
      this.pings.unshift(this.activeSonar.ping(this.pingSettings));
      if (this.pings.length > PING_HISTORY) this.pings.pop();
    }
  }
}
