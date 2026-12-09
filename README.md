# Submarine simulator: the hidden ocean (step 2)

A browser submarine game played only through instruments. Under the hood there
is a real, simulated 3D ocean. Players never see it; sensors read from it. This
folder holds that hidden world and a **developer-only debug map** that shows it,
so we can check that everything is real before building the sonar (step 3).

The design doc is the source of truth for what the game should become.

## What's in the world

| Part | What it does | File |
|---|---|---|
| Seafloor | 24 × 24 km depth grid (one point every 100 m): a slope, random bumps, a ridge with a saddle, a seamount and a canyon. Each spot is rock, sand or mud. | `src/world/terrain.ts` |
| Water | Temperature, salinity, pressure and sound speed at every depth. Three bands: mixed layer, thermocline, deep water. Sound speed uses the Mackenzie (1981) formula. One steady current. | `src/world/water.ts` |
| Surface | Sea state 0–6 with wave height, wind and the background sea noise it makes (Knudsen curves). | `src/world/surface.ts` |
| Submarines | True position, depth, heading, speed; realistic turn, dive and speed-change rates; drift with the current; running aground. Each makes noise: broadband hiss rising with speed, cavitation (louder above an onset speed that rises with depth), and steady hums ("tonals"). | `src/world/vessel.ts`, `src/world/hulls.ts` |
| Who drives | Your sub holds its orders (developer helm for now). The enemy drives a fixed circle, steering against the current. | `src/world/controllers.ts` |
| The world | Ticks everything forward in fixed 0.1-second steps, keeps track history and an event log, and answers sensor questions such as "is the seafloor between these two points?". | `src/world/world.ts` |
| The map recipe | All the numbers for the prototype map: feature positions, water layers, start positions. | `src/world/scenario.ts` |

Coordinates: metres east (x) and north (y) of the map's south-west corner, depth
in metres below the surface, compass degrees (0 = north).

### Built to grow

- **Screens never drive the world.** The world has no drawing code. In step 3
  the instruments will ask sensor code, which asks the world. That is what lets
  the world move to a shared server later for multiplayer.
- **Repeatable.** The same seed always builds the same seafloor, and time runs
  in fixed steps, so two computers (or a replay) agree on what happened.
- **Plain-data snapshots.** `world.snapshot()` returns positions as plain data
  that can be saved or sent over a network.

## The debug map

`src/debug/` draws the hidden truth: top-down depth chart with contour lines,
both subs and their trails, the enemy's planned circle, and the straight line
between the subs (teal = clear, coral dashed = seafloor in the way). Below it: a
side-on slice between the subs with the water layers, and charts of temperature,
salinity and sound speed by depth. The side panels show the true numbers sonar
will later have to work out. Time can run at 1×, 10×, 60× or 300×.

It is a developer tool. Players never see it.

## How to work on it

You need [Node.js](https://nodejs.org) 22 or newer. In a terminal, in this folder:

| Command | What it does |
|---|---|
| `npm install` | Downloads the build tools (once). |
| `npm test` | Runs the automatic checks of the world's physics and behaviour. |
| `npm run check` | Checks the code for type mistakes. |
| `npm run build` | Makes `dist/index.html`, the self-contained debug page. Open it in any browser. |
| `npm run bench` | Measures how much computer time the simulation needs. |
| `npm run format` | Tidies code layout. |

## Measured cost (step 2)

The design doc promised to measure, not assume, that this is light enough for a
browser. Results from `npm run bench` and the debug page in headless Chrome on
the development machine:

| Measurement | Result |
|---|---|
| Building the world at load | about 50–60 ms, once |
| One simulated hour | about 32 ms of computer time |
| Simulation per screen frame (at 10× speed) | about 0.015 ms (budget per frame at 60 fps: 16.7 ms) |
| One sound-path check across 7 km including terrain | about 8 microseconds |
| Drawing the debug map per frame | about 1 ms |

## Not built yet

Sonar (listening and pinging), the player's control panel, sound bending
through layers, sea life, wrecks, and torpedoes. See the design doc's plan.
