/**
 * game.ts — one play session: the hidden world plus everything the player's
 * sub knows about it.
 *
 * Plain-language summary:
 *   Bundles together the world (the hidden truth), your sonar, your dead
 *   reckoning navigation, the mission score, and the history of sonar sweeps
 *   the waterfall shows. Starting a new game builds a fresh one of these.
 *
 *   The player's screens get information only through this object's sensors
 *   (sonar, navigation, own-ship instruments), never by peeking at the enemy.
 */

import { DeadReckoning } from "../sensors/navigation.ts";
import { PassiveSonar, type SonarSweep } from "../sensors/passive-sonar.ts";
import { CIRCLING_SUB_SCENARIO, World, type Vessel } from "../world/index.ts";
import { Mission } from "./mission.ts";

/** Simulated seconds between waterfall lines. */
export const SWEEP_INTERVAL_SECONDS = 2;
/** How many waterfall lines to keep (at 2 s each: 16 simulated minutes). */
export const SWEEP_HISTORY = 480;

export class Game {
  readonly world: World;
  readonly own: Vessel;
  readonly sonar: PassiveSonar;
  readonly navigation: DeadReckoning;
  readonly mission: Mission;
  /** Newest sweep first. */
  readonly sweeps: SonarSweep[] = [];
  /** Called whenever a new sweep is added (the waterfall listens for this). */
  onSweep: (sweep: SonarSweep) => void = () => {};
  private sinceSweep = 0;

  /** @param random source of sonar noise flicker; tests pass a repeatable one. */
  constructor(random: () => number = Math.random) {
    this.world = new World(CIRCLING_SUB_SCENARIO);
    this.own = this.world.getVessel("player");
    this.sonar = new PassiveSonar(this.world, "player", random);
    // The mission starts with an accurate position fix, as if just surveyed.
    this.navigation = new DeadReckoning({ x: this.own.x, y: this.own.y });
    this.mission = new Mission(this.world);
    this.world.tickListeners.push((_world, dt) => {
      this.navigation.update(dt, this.own);
      this.sinceSweep += dt;
      if (this.sinceSweep >= SWEEP_INTERVAL_SECONDS - 1e-9) {
        this.sinceSweep = 0;
        const sweep = this.sonar.sweep();
        this.sweeps.unshift(sweep);
        if (this.sweeps.length > SWEEP_HISTORY) this.sweeps.pop();
        this.onSweep(sweep);
      }
    });
  }
}
