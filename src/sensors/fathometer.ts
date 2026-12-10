/**
 * fathometer.ts — the echo sounder: how much water is under the keel.
 *
 * Plain-language summary:
 *   A small, narrow ping pointed straight down. The echo time gives the
 *   distance to whatever is directly below: seafloor, a rock, or a wreck.
 *   Crews use it to avoid running aground and to "feel" their way by
 *   comparing the depths they measure with the chart. It is quiet compared
 *   with the main sonar, but it is still a ping, so every sounding is
 *   recorded in the world as a (small) loud sound that others could hear.
 */

import type { Vessel, World } from "../world/index.ts";

/** Fathometer source level and pitch: small, high-pitched, aimed down. */
export const FATHOMETER = { levelDb: 190, frequencyHz: 12_000, intervalSeconds: 2 } as const;

export interface Sounding {
  timeSeconds: number;
  /** Water between the keel and whatever is below, metres. */
  underKeelMetres: number;
  /** Depth of the bottom below the surface (own depth + under keel), metres. */
  bottomDepthMetres: number;
}

export class Fathometer {
  private readonly world: World;
  private readonly own: Vessel;
  /** Recent soundings, oldest first (about 10 minutes at one per 2 s). */
  readonly history: Sounding[] = [];

  constructor(world: World, ownVesselId: string) {
    this.world = world;
    this.own = world.getVessel(ownVesselId);
  }

  /** Take one sounding. */
  sound(): Sounding {
    const { world, own } = this;
    const wreck = world.wrecks.find((w) => w.contains(own.x, own.y));
    const bottom = wreck ? wreck.topDepth : world.terrain.depthAt(own.x, own.y);
    world.addTransient({
      sourceId: own.id,
      kind: "fathometer",
      levelDb: FATHOMETER.levelDb,
      frequencyHz: FATHOMETER.frequencyHz,
    });
    const keel = own.depth + own.performance.keelOffsetMetres;
    const sounding = {
      timeSeconds: world.timeSeconds,
      underKeelMetres: Math.max(0, bottom - keel),
      bottomDepthMetres: bottom,
    };
    this.history.push(sounding);
    if (this.history.length > 300) this.history.shift();
    return sounding;
  }
}
