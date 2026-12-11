# Submarine simulator

A browser submarine game played only through instruments. Under the hood there
is a real, simulated 3D ocean. Players never see it; sensors read from it.

**Play it in your browser:** https://krohnea.github.io/submarine-sim/
(debug map with the hidden truth, a spoiler: https://krohnea.github.io/submarine-sim/debug.html)

**Read about it:** the [design doc](docs/design-doc.md), the
[simulation plan](docs/simulation-plan.md) (the real-world science behind each
feature, with sources), the [field guide](docs/field-guide.md) (how to run the
submarine) and the [sensor proof](docs/sensor-proof.md) (experiments showing
the sensors read the real simulation, with screenshots).

This repository holds:

- **The playable game** (`src/game/`): a mission menu with two missions.
  - **Mission 1, "Sunken ship treasure hunt"**: ping with active sonar to
    find an uncharted wreck among uncharted rocks, and report its position.
  - **Mission 2, "Find the circling sub"**: find a hidden enemy sub by
    listening, marking bearings and reporting its position.

  Screens: passive sonar waterfall (true or relative bearing), active sonar
  scope, fathometer trace, navigation chart, compass, rudder dial, planes
  indicator, helm and gauges. On wide screens (1200 px and up) everything
  fits in the window without scrolling; on narrower screens and phones the
  panels stack.

- **The hidden world** (`src/world/`): the simulated ocean and submarines.
- **The sensors** (`src/sensors/`): the only way player screens learn anything
  about the world.
- **A developer-only debug map** (`src/debug/`): shows the hidden truth, so we
  can check the sensors tell the truth. Players never see it.
- **Shared drawing helpers** (`src/ui/`): colours, sharp canvases and the
  seafloor chart picture, used by both the game and the debug map.

The [design doc](docs/design-doc.md) is the source of truth for what the game
should become. The files in `docs/` are snapshots of the project's working
documents (copied by hand, so they may lag behind).

## How the code is organised

```
world  -->  sensors  -->  game screens        (players see only this side)
  +----------------------> debug map          (developers only)
```

Screens never read the enemy's true position from the world. They get the
sonar's output, the dead-reckoning position, and their own sub's gauges. The
one exception is the debrief after a win, which deliberately reveals the truth.

The chart is a separate copy of the seafloor (`world.chartTerrain`) that leaves
out anything marked "not charted" in the map recipe, like a real chart made
from an old survey.

## What's in the world

| Part           | What it does                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          | File                                        |
| -------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------- |
| Seafloor       | 24 × 24 km depth grid (one point every 100 m, or 50 m on Mission 1's map): a slope, random bumps, a ridge with a saddle, a seamount and a canyon, plus small rocky outcrops on Mission 1's map. Each spot is rock, sand or mud.                                                                                                                                                                                                                                                                                                                                       | `src/world/terrain.ts`                      |
| Water          | Temperature, salinity, pressure and sound speed at every depth. Three bands: mixed layer, thermocline, deep water. Sound speed uses the Mackenzie (1981) formula. One steady current.                                                                                                                                                                                                                                                                                                                                                                                 | `src/world/water.ts`                        |
| Surface        | Sea state 0–6 with wave height, wind and the background sea noise it makes (Knudsen curves).                                                                                                                                                                                                                                                                                                                                                                                                                                                                          | `src/world/surface.ts`                      |
| Submarines     | True position, depth, heading, speed; steering by autopilot or fixed rudder, depth by autopilot or fixed diving planes; realistic turn, dive and speed-change rates; rudder and diving planes swing to new orders at 2.5°/s (just above the 2.3°/s minimum that ship steering-gear rules, SOLAS / 46 CFR 58.25-10, require), so the sub answers the helm a few seconds late; drift with the current; running aground. Each makes noise: broadband hiss rising with speed, cavitation (louder above an onset speed that rises with depth), and steady hums ("tonals"). | `src/world/vessel.ts`, `src/world/hulls.ts` |
| Wrecks         | Sunken ships as metal boxes on the seafloor (position, heading, length, beam, height). Mission 1 has one cargo ship, not on the chart.                                                                                                                                                                                                                                                                                                                                                                                                                                | `src/world/wreck.ts`                        |
| Who drives     | Your sub holds its orders (developer helm for now). The enemy drives a fixed circle, steering against the current.                                                                                                                                                                                                                                                                                                                                                                                                                                                    | `src/world/controllers.ts`                  |
| The world      | Ticks everything forward in fixed 0.1-second steps, keeps track history, an event log and a list of short loud sounds (pings), and answers sensor questions such as "is the seafloor between these two points?".                                                                                                                                                                                                                                                                                                                                                      | `src/world/world.ts`                        |
| The map recipe | All the numbers for each mission's map: feature positions, outcrops, wrecks, what is charted, water layers, current, start positions.                                                                                                                                                                                                                                                                                                                                                                                                                                 | `src/world/scenario.ts`                     |

Coordinates: metres east (x) and north (y) of the map's south-west corner, depth
in metres below the surface, compass degrees (0 = north).

### Built to grow

- **Screens never drive the world.** The world has no drawing code. The
  instruments ask sensor code, which asks the world. That is what lets
  the world move to a shared server later for multiplayer.
- **Repeatable.** The same seed always builds the same seafloor, and time runs
  in fixed steps, so two computers (or a replay) agree on what happened.
- **Plain-data snapshots.** `world.snapshot()` returns positions as plain data
  that can be saved or sent over a network.

## The sensors

| Part          | What it does                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            | File                           |
| ------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------ |
| Acoustics     | The passive sonar equation: source loudness minus spreading loss (20 log r), sea absorption (Thorp), the layer and terrain losses, minus sea noise and your own noise, plus the gains of the sonar. Textbook formulas; the single-number losses and gains are tuned for pace and live in `ACOUSTICS`.                                                                                                                                                                                                                                                                                                                                                                                   | `src/sensors/acoustics.ts`     |
| Passive sonar | Every 2 simulated seconds, listens in 360 one-degree slices and reports loudness above background, with random flicker, beam smearing and the deaf zone behind you (baffles).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           | `src/sensors/passive-sonar.ts` |
| Active sonar  | A ping: the active sonar equation (ping loudness minus spreading and absorption out and back, plus how strongly the target echoes). Echo strength by material (metal > rock > sand > mud, Lambert's rule for slopes), a bright "glint" off a flat hull seen square-on, acoustic shadows behind anything standing up, random fading (speckle), and blur across bearing. Low pitch (3.5 kHz) reaches far but is blurry; high pitch (25 kHz) is sharp but fades within about 2 km. Power, wide or narrow (30°, 6 dB stronger) beam, and listening range are player settings. Every ping is recorded in the world as a loud sound others could hear. Tuning numbers live in `ACTIVE_SONAR`. | `src/sensors/active-sonar.ts`  |
| Fathometer    | Echo sounder: pings straight down every 2 s and reports water under the keel (including over a wreck). Also recorded as a sound in the world.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           | `src/sensors/fathometer.ts`    |
| Navigation    | Dead reckoning from your own speed and heading. It can't sense the current, so it drifts from the truth.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                | `src/sensors/navigation.ts`    |

## The game

| Part              | What it does                                                                                                                                                                                                                                                                                                                         | File                                      |
| ----------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ----------------------------------------- | ------------------ |
| Missions          | The mission list: which map, what to find (a sub or a wreck), how close a report must be (Mission 1: 500 m, Mission 2: 1 km), the search box, which sonar screen shows first.                                                                                                                                                        |                                           | `src/game/game.ts` |
| Game              | One play session: world, passive and active sonar, fathometer, navigation, mission, waterfall and ping history. Holds the ping settings and waits for echoes before the next ping.                                                                                                                                                   |
| Mission           | Bearing marks and reports. A report within the mission's distance of the target wins.                                                                                                                                                                                                                                                | `src/game/mission.ts`                     |
| Waterfall         | Bearing across, time down, brightness = loudness. Click to set the bearing cursor. In true bearing (the default) the player picks which bearing sits in the middle (type it, 000/090/180/270, the cursor, or own heading). Optional relative-bearing mode (bow at the centre).                                                       | `src/game/waterfall-view.ts`              |
| Active scope      | Round range-and-bearing display (a "PPI"), north up, you at the centre. Echoes paint in as they return; older pings fade. Click to set a cursor, then pin it on the chart or aim the narrow beam at it.                                                                                                                              |
| Fathometer trace  | Strip chart of the seafloor under you, with your keel as a dashed line.                                                                                                                                                                                                                                                              |
| Chart             | Charted seafloor, your estimated position and track, bearing lines, report pin (with Clear pin).                                                                                                                                                                                                                                     | `src/game/chart-view.ts`                  |
| Compass           | Heading card and ordered-course marker.                                                                                                                                                                                                                                                                                              | `src/game/compass-view.ts`                |
| Rudder dial       | Graduated rudder angle indicator (every 5°, left and right alike) that is also the rudder control: click or drag to order an angle. Shows ordered (lime mark: solid = by hand, ring = autopilot) and actual (white needle) side by side, plus an "Ordered … · Actual …" line.                                                        | `src/game/rudder-view.ts`                 |
| Planes indicator  | Small vertical scale beside the diving-planes lever, rise at top, dive at bottom: ordered angle (lime mark) and actual angle (white pointer), plus an "ordered … · actual …" line.                                                                                                                                                   | `src/game/planes-view.ts`                 |
| Page and controls | Layout (wide screens: chart, sonar and two helm columns fill the window; narrower: stacked), mission menu, per-mission briefing and debrief, sonar tabs, ping controls, keyboard (P pings). Helm: engine orders; course orders (autopilot) or manual rudder; depth orders (autopilot) or manual diving planes, the sub's "elevator". | `src/game/index.html`, `src/game/main.ts` |

How a player wins Mission 1: drive into the search box on the chart, ping on
low pitch, ignore the seafloor ring close around the sub, find the brightest
compact echo (rocks are rounder and dimmer; the ship flashes when seen
side-on), close in, ping on high pitch for a sharp fix, pin it and report.
`tests/treasure-hunt.test.ts` plays exactly this using only sensor data.

How a player wins Mission 2: dive below the layer (about 60 m) so the enemy
becomes audible, mark its bearing, drive a few kilometres across that line, mark
again, and report where the lines cross. `tests/playthrough.test.ts` plays
exactly this. Both missions are therefore proven winnable.

Navigation drift matters: Mission 1 has a gentler current (0.15 kn, about
280 m of drift an hour) than Mission 2 (0.3 kn), because its target is smaller.

## The debug map

`src/debug/` draws the hidden truth: top-down depth chart with contour lines,
both subs and their trails, wrecks (yellow), the enemy's planned circle, and the straight line
between the subs (teal = clear, coral dashed = seafloor in the way). Below it: a
side-on slice between the subs with the water layers, and charts of temperature,
salinity and sound speed by depth. The side panels show the true numbers, including how loud the enemy
is on your sonar right now. Time can run at 1×, 10×, 60× or 300×.

It is a developer tool and a spoiler; the game itself never shows it. It is
published at https://krohnea.github.io/submarine-sim/debug.html for the curious.

## How to work on it

You need [Node.js](https://nodejs.org) 22 or newer. In a terminal, in this folder:

| Command          | What it does                                                                                                                       |
| ---------------- | ---------------------------------------------------------------------------------------------------------------------------------- |
| `npm install`    | Downloads the build tools (once).                                                                                                  |
| `npm test`       | Runs the automatic checks of the world's physics and behaviour.                                                                    |
| `npm run check`  | Checks the code for type mistakes.                                                                                                 |
| `npm run build`  | Makes `dist/index.html` (the game) and `dist/debug.html` (the debug map). Each is one self-contained file; open it in any browser. |
| `npm run bench`  | Measures how much computer time the simulation needs.                                                                              |
| `npm run format` | Tidies code layout.                                                                                                                |

## How the website updates (publishing)

The game is published free with GitHub Pages at
https://krohnea.github.io/submarine-sim/.

Publishing is automatic. Every push to the `main` branch starts the
"Deploy game to GitHub Pages" workflow (`.github/workflows/deploy-pages.yml`),
which runs on GitHub's computers:

1. installs the build tools,
2. runs `npm run check` and `npm test`; if anything fails, it stops and the
   live game stays as it was,
3. runs `npm run build`,
4. publishes `dist/index.html` (the game) and `dist/debug.html` (the debug
   map, at `/debug.html`) as the website. This takes about 1–2 minutes.

To see whether a publish worked: on GitHub open the repository's **Actions**
tab. A green tick means the new version is live; a red cross means it failed
and the old version is still showing (click it to see which step failed).
To re-publish without changing code: **Actions** > **Deploy game to GitHub
Pages** > **Run workflow**.

## Measured cost

The design doc promised to measure, not assume, that this is light enough for a
browser. Results from `npm run bench` and the debug page in headless Chrome on
the development machine:

| Measurement                                        | Result                                                                              |
| -------------------------------------------------- | ----------------------------------------------------------------------------------- |
| Building the world at load                         | about 50–60 ms, once                                                                |
| One simulated hour                                 | about 32 ms of computer time                                                        |
| Simulation per screen frame (at 10× speed)         | about 0.015 ms (budget per frame at 60 fps: 16.7 ms)                                |
| One sound-path check across 7 km including terrain | about 8 microseconds                                                                |
| One passive sonar sweep (360 bearings)             | about 0.1 ms; at 16× time compression that is 8 sweeps, about 1 ms, per real second |
| One active ping, low pitch, 4 km / 8 km            | about 30 / 40 ms, once per ping                                                     |
| One active ping, high pitch, 2 km / 4 km           | about 120–140 ms, once per ping (may cause a brief stutter)                         |
| Drawing the debug map per frame                    | about 1 ms                                                                          |

## Not built yet

Hearing the sonar as sound, true sound bending through layers, an enemy that
reacts to your noise (or hears your pings), position fixes at periscope depth,
narrowband/target motion analysis, sea life and torpedoes. See
the [design doc](docs/design-doc.md)'s plan.
