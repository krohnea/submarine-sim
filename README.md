# Submarine simulator

A browser submarine game played only through instruments. Under the hood there
is a real, simulated 3D ocean. Players never see it; sensors read from it.

**Play it in your browser:** https://krohnea.github.io/submarine-sim/ (the
front page always has the current version, a Play button and both
downloads). Version 0.4.5, released 2026-12-21. Two builds of the same
game, both a single file that never connects to the internet:

- **Standard font** (recommended; IBM Plex Sans built in, looks the same
  everywhere; the front page's Play Now button opens it):
  https://krohnea.github.io/submarine-sim/submarine-sonar-missions-v0.4.5-offline-standard-font.html
- **Lite** (smallest, uses your computer's own fonts):
  https://krohnea.github.io/submarine-sim/submarine-sonar-missions-v0.4.5-offline-lite.html

The front page offers each build two ways: **Download .html** (ready to play)
and **Download as Text** (the same file with a `.txt` ending, to keep or send
as plain text; rename it to end in `.html` to play it).

A future online (multiplayer) build will be named `...-online.html`.
(developer tools, with spoilers: the **Proofing and testing suite**,
https://krohnea.github.io/submarine-sim/proof-suite.html, holds the World map
of the hidden truth, the audio test bench and the list of automated tests.)

**Send feedback:** the front page has a "Send Feedback" button that opens an
anonymous Google Form in a new tab (no account, no sign-in, no name or email;
the page explains what is and isn't collected). It is only a link, so Google
is contacted only when someone clicks it. The game files never contain the
form or a link to it: the end of every mission briefing just tells players, in
plain text, how to find the front page.

**Read about it:** the [roadmap](docs/roadmap.md) (what gets built in each
milestone, M1 to M10), the [design doc](docs/design-doc.md) (what each feature
is), [physics and sources](docs/physics-and-sources.md) (the real-world science
behind each feature, with sources), the [in-game Manual's text](src/manual/manual.md) (how to play, the real science, and how to run the
submarine) and the [sensor proof](docs/sensor-proof.md) (experiments showing
the sensors read the real simulation, with screenshots).

This repository holds:

- **The playable game** (`src/game/`): a mission menu with two missions.
  - **Mission 1, "Sunken ship treasure hunt"**: ping with active sonar to
    find an uncharted wreck among uncharted rocks, and report its position.
  - **Mission 2, "Find the circling sub"**: find a hidden enemy sub by
    listening, marking bearings and reporting its position.

  Layout: a ship's-condition strip across the top (heading, rudder, speed,
  depth with under keel, planes, own noise, position), always in view, with
  small pictures (compass dial, rudder, speed, under-keel, planes and noise
  bars; on phones just heading, speed and depth with under keel as numbers); tabs
  for passive sonar (waterfall, true or relative bearing), active sonar
  (scope), narrowband (LOFAR and DEMON), fathometer (with keel depth, chart
  depth and tide), a detailed chart and the helm (compass, rudder dial,
  engine, depth orders and planes); and a small chart always on the right.
  On wide screens (1200 px and up) everything fits in the window without
  scrolling, down to windows about 520 px tall (e.g. a laptop with Windows
  display scaling at 150%); on narrower screens and phones the panels stack.
  The wide layout follows proportion rules rather than fixed sizes: the open
  tab's display gets first claim on the space; the small chart takes at most
  a third of the width; on the Active sonar tab the controls sit beside the
  scope when the tab is wider than tall; short windows get smaller gaps and
  buttons; each tab's "How to read ..." help line opens to the full
  explanation. Layout checks: 1280x560 up to 2560x1340, every tab, both
  builds, no page scroll.

- **The hidden world** (`src/world/`): the simulated ocean and submarines.
- **The sensors** (`src/sensors/`): the only way player screens learn anything
  about the world.
- **The Proofing and testing suite** (`src/suite/`, built to
  `dist/proof-suite.html`): one developer page with a tab per tool (see
  below). Players never see it.
  - **World map** tab (`src/debug/`): shows the hidden truth, so we can check
    the sensors tell the truth.
  - **Sound paths** tab (`src/paths/`): the bent sound paths seen from the
    side, and how loud a source is at every range and depth.
  - **Audio bench** tab (`src/bench/`): your sub and one contact in an empty
    ocean, to judge the sonar sound by ear.
  - **Tests** tab: every automated test in `tests/`, listed by the build
    (`scripts/test-list.mjs`), so it is always complete.
- **Shared drawing helpers** (`src/ui/`): colours (`palette.ts`, and
  `theme.ts` for dark and light mode), sharp canvases and the seafloor chart
  picture, used by both the game and the debug map.

The [design doc](docs/design-doc.md) is the source of truth for what the game
should become, and the [roadmap](docs/roadmap.md) for the order it is built in. The files in `docs/` are snapshots of the project's working
documents (copied by hand, so they may lag behind).

## How the code is organised

```
world  -->  sensors  -->  game screens        (players see only this side)
  +----------------------> World map tab      (proof suite, developers only)
  +--> sensors + game displays --> Audio bench tab (proof suite, developers only)
```

Screens never read the enemy's true position from the world. They get the
sonar's output, the dead-reckoning position, and their own sub's gauges. The
one exception is the debrief after a win, which deliberately reveals the truth.

The chart is a separate copy of the seafloor (`world.chartTerrain`) that leaves
out anything marked "not charted" in the map recipe, like a real chart made
from an old survey.

## What's in the world

| Part           | What it does                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               | File                                                   |
| -------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------ |
| Seafloor       | 24 × 24 km depth grid (one point every 100 m, or 50 m on Mission 1's map): a slope, random bumps, a ridge with a saddle, a seamount and a canyon, plus small rocky outcrops on Mission 1's map. Each spot is rock, sand or mud.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            | `src/world/terrain.ts`                                 |
| Water          | Temperature, salinity, pressure and sound speed at every depth. Three bands: mixed layer, thermocline, deep water. Sound speed uses the Mackenzie (1981) formula. The layers vary by place and time (mixed layer deeper on one side of the map, deepening with the wind, afternoon surface warming), all set by numbers in the map recipe. One steady current.                                                                                                                                                                                                                                                                                                                                                                             | `src/world/water.ts`                                   |
| Tide           | The sea surface rises and falls over 12.42 hours (the main lunar tide), 2 m range on both maps, missions starting 1 hour after high water. Chart depths are measured from low water (the "chart datum"), so real water depth = chart depth + tide; the seafloor and wrecks sit that much further below the surface. One tide everywhere, no tidal currents. Sources: NOAA "Tidal Datums", NOAA nautical chart tutorial.                                                                                                                                                                                                                                                                                                                    | `src/world/tide.ts`                                    |
| Surface        | Sea state 0–6 with wave height, wind and the background sea noise it makes (Hildebrand et al. 2021 wind-noise model, set by wind speed and listening depth). Waves also scatter sound bouncing off the surface (`src/world/boundaries.ts`).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                | `src/world/surface.ts`                                 |
| Sound paths    | Sound bends toward slower water (Snell's law), so the world traces a fan of bent paths between any two points (`rays.ts`) and adds up the energy that arrives (`propagation.ts`, the Gaussian-beam method of the research model BELLHOP). The surface duct, shadow zones, convergence zones and bent terrain shadows come out of the tracing. Seafloor bounces lose sound by material and angle (measured mud, sand and limestone properties, Rayleigh reflection formula with shear waves for rock); surface bounces lose more in rough seas. Ridges in the way let a little sound bend over the crest (knife-edge diffraction). Traces are kept and redone only when an end moves about 75 m or more, 5 m in depth, or every 30 s.       | `src/world/rays.ts`, `propagation.ts`, `boundaries.ts` |
| Sea life       | How strongly the water echoes a ping: a deep scattering layer (animals) a few hundred metres down by day, near the surface at night; values per map, with typical defaults.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                | `src/world/scattering.ts`                              |
| Deep test      | A 100 km, 5 km deep slice with the textbook Munk sound-speed profile, used only to prove convergence zones (the mission maps are too shallow for them).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    | `src/world/deep-ocean.ts`                              |
| Submarines     | True position, depth, heading, speed; steering by autopilot or fixed rudder, depth by autopilot or fixed diving planes; realistic turn, dive and speed-change rates; rudder and diving planes swing to new orders at 2.5°/s (just above the 2.3°/s minimum that ship steering-gear rules, SOLAS / 46 CFR 58.25-10, require), so the sub answers the helm a few seconds late; the course autopilot ignores rudder orders under 0.5° (a deadband, as real autopilots have) so it doesn't flick the rudder while holding course; drift with the current; running aground. Each makes noise: broadband hiss rising with speed, cavitation (louder above an onset speed that rises with depth), and steady hums ("tonals").                     | `src/world/vessel.ts`, `src/world/hulls.ts`            |
| Civilian ships | Built from vessel classes (`vessel-classes.ts`): a bulk carrier on a shipping lane that runs in and out of the map, a container ship on Mission 1's westbound lane, a twin-shaft ro-pax ferry on Mission 2's north-south route, and two fishing boats wandering their own patches at 3-8 kn. Never dive. Noise from published measurements: the RANDI ship-noise model tabled in the US National Research Council's _Ocean Noise and Marine Mammals_ (2003), Table 2-3, cross-checked against McKenna et al. (2012), with engine and propeller figures from engine-maker and ship studies (sources listed in the class file and the in-game Database).                                                                                     | `src/world/vessel-classes.ts`, `src/world/scenario.ts` |
| Map edge       | The map is a square operating area (like the assigned patrol areas real submarines get). The player's sub is held on the edge if it tries to cross; it can still turn and drive away. Other ships may sail beyond it.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      | `src/world/world.ts`                                   |
| Wrecks         | Sunken ships as metal boxes on the seafloor (position, heading, length, beam, height). Mission 1 has one cargo ship, not on the chart.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     | `src/world/wreck.ts`                                   |
| Vessel classes | Each kind of vessel (own sub, older attack sub, bulk carrier, container ship, ro-pax ferry, fishing boat) is a class with real ranges: loudness, shaft speed per knot (or a constant shaft speed for a controllable-pitch propeller), blade count, engine cylinders, generator hum, shafts. Every ship in a mission gets its own values inside those ranges from the mission seed and its name (`buildShip`, `shipSeed`), so the same seed gives the same ships. Twin-shaft ships turn their shafts at slightly different speeds (1-2%, an assumption), so DEMON shows two sets of lines. A submarine can go **quiet**: it switches off the machines marked `securable` (such as a pump) and its machinery hum drops 6 dB (an assumption). | `src/world/vessel-classes.ts`, `src/world/vessel.ts`   |
| Who drives     | Your sub holds its orders (developer helm for now). The enemy drives a fixed circle, steering against the current. The merchant sails its lane and turns back at the far end; fishing boats change course and speed every 3-10 minutes (seeded, so every run is the same).                                                                                                                                                                                                                                                                                                                                                                                                                                                                 | `src/world/controllers.ts`                             |
| The world      | Ticks everything forward in fixed 0.1-second steps, keeps track history, an event log and a list of short loud sounds (pings), and answers sensor questions such as "is the seafloor between these two points?".                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           | `src/world/world.ts`                                   |
| The map recipe | All the numbers for each mission's map: feature positions, outcrops, wrecks, what is charted, water layers, current, start positions.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      | `src/world/scenario.ts`                                |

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

| Part          | What it does                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       | File                               |
| ------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ---------------------------------- |
| Acoustics     | The passive sonar equation: source loudness minus transmission loss (traced along the bent sound paths, including absorption by Thorp's formula), minus sea noise and your own noise, plus the gains of the sonar. The gains live in `ACOUSTICS`; the physics is never tuned for difficulty (missions are balanced by realistic choices such as enemy speed).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      | `src/sensors/acoustics.ts`         |
| Passive sonar | Every 2 simulated seconds, listens in 360 one-degree slices and reports loudness above background, with random flicker, beam smearing and the deaf zone behind you (baffles).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      | `src/sensors/passive-sonar.ts`     |
| Active sonar  | A ping: the active sonar equation (ping loudness minus the traced transmission loss out and back, plus how strongly the target echoes). Each ping traces its sound along 24 compass sectors, so shadow zones and the duct show on the scope. Reverberation: seafloor echoes, surface echoes (Chapman-Harris) and sea-life haze from the deep scattering layer. Echo strength by material (metal > rock > sand > mud, Lambert's rule for slopes), a bright "glint" off a flat hull seen square-on, acoustic shadows behind anything standing up, random fading (speckle), and blur across bearing. Low pitch (3.5 kHz) reaches far but is blurry; high pitch (25 kHz) is sharp but fades within about 2 km. Power, wide or narrow (30°, 6 dB stronger) beam, and listening range are player settings. Every ping is recorded in the world as a loud sound others could hear. Tuning numbers live in `ACTIVE_SONAR`. | `src/sensors/active-sonar.ts`      |
| Sonar audio   | What the headphones carry, from the same sonar equation as the waterfall: each contact's level on the listening beam (or all round), muffling by absorption (Thorp) and behind ridges, propeller blade beat (stronger when cavitating), machinery tones with Doppler shift f' = f (c + v_listener)/(c + v_source), left/right by relative bearing, your own noise raising the background. Also turns a ping's echoes into an echo trace over time (echo delay = real travel time).                                                                                                                                                                                                                                                                                                                                                                                                                                 | `src/sensors/sonar-audio-model.ts` |
| Narrowband    | On the trained bearing (the waterfall cursor) or on a listening sector dragged across the waterfall, every 2 s: LOFAR, 0-250 Hz in 0.5 Hz slices (machinery hums as lines, Doppler-shifted), and DEMON, 0-30 Hz (how fast the hiss pulses: shaft rate, blade rate and twice blade rate, so blades can be counted). Same sonar equation as the waterfall, with sea noise per hertz from the Hildebrand et al. 2021 wind-noise model (flat below 400 Hz) plus Wenz "moderate shipping". Tuning numbers live in `NARROWBAND`. A wider sector hears every contact inside it, but its directional boost drops by 10 log10(sector width / 5° beam) dB (Urick, _Principles of Underwater Sound_, ch. 3), so lines stand out less.                                                                                                                                                                                                                          | `src/sensors/narrowband.ts`        |
| Fathometer    | Echo sounder: pings down in a 30° cone every 2 s and reports the nearest echo in the beam (seafloor, rock or wreck, even slightly to the side), as real single-beam sounders do. Also recorded as a sound in the world.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            | `src/sensors/fathometer.ts`        |
| Depth gauge   | Depth from sea pressure, with the standard oceanographers' formula (UNESCO 1983, Fofonoff and Millard; checked against NOAA's published value). Reads the middle of the hull; keel depth = hull centre + 6 m. Our sea isn't the formula's "standard ocean", so the gauge is a little off (about 0.4 m shallow at 250 m), like a real one. Depth orders are held on the gauge.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      | `src/sensors/depth-gauge.ts`       |
| Navigation    | Dead reckoning from your own speed and heading. It can't sense the current, so it drifts from the truth. Kept on the chart at the map edge.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        | `src/sensors/navigation.ts`        |

## The game

| Part                | What it does                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              | File                                                                            |
| ------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------- | ------------------ |
| Missions            | The mission list: which map, what to find (a sub or a wreck), how close a report must be (Mission 1: 500 m, Mission 2: 1 km), the search box, which sonar screen shows first.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |                                                                                 | `src/game/game.ts` |
| Game                | One play session: world, passive, narrowband and active sonar, fathometer, navigation, mission, waterfall, narrowband and ping history. Holds the ping settings and waits for echoes before the next ping. Auto ping keeps to the chosen ping interval (echo time, 15, 30 or 60 s of game time; 30 s default) and never comes more often than once per 2 real seconds, so 16x stays calm.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| Mission             | Bearing marks and reports. A report within the mission's distance of the target wins.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     | `src/game/mission.ts`                                                           |
| Waterfall           | Bearing across, time down, brightness = loudness. Click to set the bearing cursor (dashed lime line); drag sideways to shade a listening sector (see-through amber band, up to 120°, Clear sector removes it) for the narrowband displays and the sound. In true bearing (the default) the player picks which bearing sits in the middle (type it, 000/090/180/270, the cursor, or own heading). Optional relative-bearing mode (bow at the centre).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      | `src/game/waterfall-view.ts`                                                    |
| Narrowband displays | LOFAR and DEMON as scrolling pitch-time pictures, with a frequency cursor. Third sonar tab, "Narrowband (identify)".                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      | `src/game/narrowband-view.ts`                                                   |
| Active scope        | Round range-and-bearing display (a "PPI"), north up, you at the centre. Echoes paint in as they return; older pings fade. Click to set a cursor, then pin it on the chart or aim the narrow beam at it.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| Fathometer trace    | Strip chart of the seafloor under you, with your keel as a dashed line.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| Chart               | Charted seafloor (depths at the low-water chart datum), your estimated position and track, bearing lines, contacts (latest bearing, plus position and course once solved), report pin (with Clear pin). A small chart sits in the side panel; the Chart tab shows a bigger one with a 1 km grid, each bearing line labelled with its bearing and time, and plotting tools. Both share the pin and the marks.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              | `src/game/chart-view.ts`                                                        |
| Chart marks         | Real navigator's plotting symbols, each labelled with the mission time in four digits: fix (circle), dead reckoning (half circle), estimated position (square), suspected object (cross, with a note), plus the player's own search area (corners, then Finish area). Move picks a mark up and puts it down; Erase removes it. Kept only in the tab's memory.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             | `src/game/plot-marks.ts`                                                        |
| Contact log         | Named contacts (S-1, S-2...). A tracker follows each contact's trace on the waterfall: it averages 5 sweeps, looks within ±4° of the last bearing, needs the trace 3 dB above the local background (median of ±15° around it), and calls the contact lost after 60 s without it. Each contact has a classification, a bearing history and an optional solution. Shown in the side panel's Contacts view.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  | `src/game/contacts.ts`, `src/game/contacts-view.ts`                             |
| Plot tab            | Time-bearing plot for the picked contact and a hand-set target motion analysis solution (range now, course, speed). Shows how far the solution misses the bearings (average, in degrees) and how many legs (steady own courses at least 20° apart) the bearings cover; with one leg range can't be solved. A good solution (within 1.5°, two legs) is drawn solid on the charts.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          | `src/game/plot-view.ts`, `src/game/contacts.ts`                                 |
| Contact database    | The Database button (or the Esc menu) lists every vessel class with its ranges and the LOFAR and DEMON lines to expect, and its sources (as plain text). The game pauses while it is open.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                | `src/game/contact-database.ts`                                                  |
| Compass             | Heading card and ordered-course marker.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   | `src/game/compass-view.ts`                                                      |
| Rudder dial         | Graduated rudder angle indicator (every 5°, left and right alike) that is also the rudder control: click or drag to order an angle. Shows ordered (lime mark: solid = by hand, ring = autopilot) and actual (white needle) side by side, plus an "Ordered … · Actual …" line.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             | `src/game/rudder-view.ts`                                                       |
| Planes indicator    | Small vertical scale beside the diving-planes lever, rise at top, dive at bottom: ordered angle (lime mark) and actual angle (white pointer), plus an "ordered … · actual …" line.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        | `src/game/planes-view.ts`                                                       |
| Sound engine        | Plays the audio picture live with the browser's Web Audio: filtered noise for hiss, pulsing at the blade rate, sine tones for hums (played 4 times higher, two octaves, so laptop speakers can reproduce them; ratios and Doppler percentages are kept), stereo panning, and pings followed by their echoes and seafloor reverberation (the 25 kHz high ping is mixed down to 6 kHz, as real sonar sets do). Sound on/off (a lamp shows whether sound is on; the button says what pressing it will do, the same pattern as Auto ping and the fathometer), volume, Beam (on the listening sector, or else the waterfall cursor) or All round. Pauses with the game. A limiter stops it ever getting painfully loud.                                                                                                                                                                                                                                                                                                                                                                                                                        | `src/game/sonar-audio.ts`                                                       |
| Dark and light mode | Every visit starts dark. "Start in Light Mode" under Take command in the briefing (mid-mission: "Light Mode" in the Briefing) switches the panels, buttons, charts, Plot and Debrief to a paper-chart look (shallow water blue, deep water white, as printed nautical charts do). Sonar screens and instrument faces stay dark in both modes (class `console`). Never saved; never reads the computer's own setting. Colours in one place; `tests/theme.test.ts` checks WCAG 2.2 AA contrast for both modes. Adds about 5 KB to each game file.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           | `src/ui/theme.ts`, `src/game/index.html`                                        |
| Edge warning        | Warns 2 km and 1 km before the edge of the operating area, using the estimated position, and suggests a course back.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      | `src/game/map-edge.ts`                                                          |
| Page and controls   | Layout (ship's-condition strip on top, tabs for each sensor plus Fathometer, Chart and Helm, small chart on the right; wide screens fill the window, narrower ones stack), mission menu, per-mission briefing (Briefing button) and debrief, sonar tabs, ping controls, keyboard (see Keyboard controls below). Helm: engine orders; course orders (autopilot) or manual rudder; depth orders (autopilot) or manual diving planes, the sub's "elevator".                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  | `src/game/index.html`, `src/game/main.ts`                                       |
| Manual              | The in-game Manual: Manual button or the Esc menu, any time (the game pauses while it's open); Esc or Close shuts it. The same in every mission (each mission's own instructions stay in its Briefing). Four tabs (How to Play, Running a Sub and a Mission, The Real Science, Sources); 56 topics that open and close with a click (HTML `<details>`), each starting with a bold one-line takeaway; Expand all / Collapse all, and a search box that shows only matching topics and highlights the words. Eleven pictures (waterfall, scope, LOFAR, DEMON, fathometer, water layers, shadow zone, convergence zones, absorption, sonar budget, baffles) are drawn live when their topic opens: small made-up seas (`src/manual/figure-scenes.ts`) run through the real simulation and drawn by the game's own display code (`src/game/manual-figures.ts`), so no images are stored. Text written in `src/manual/manual.md` and turned into HTML at build time by `src/manual/markdown.ts`; built into the file, so it works offline. Links show as text with their address, never clickable, so the game never connects to the internet. | `src/manual/`, `src/game/manual-view.ts`, `src/game/manual-figures.ts`          |
| Keyboard controls   | Every action has a key for each hand and on the number pad, all live at once: left hand around W A S D (mouse in the right), its mirror around I J K L (mouse in the left), and a complete number-pad set for players with no mouse or one hand; arrows and Page Up/Down still work. Keys go by position (`KeyboardEvent.code`), so other keyboard layouts get the same shape. Esc (or Num −) closes the top window or opens the Esc menu: Manual, Database, Briefing, Missions, time, side panel, keyboard pointer, Keyboard Shortcuts on/off (WCAG 2.1.4), Ignore Held Keys, and the Controls card. The keyboard pointer (X, comma, Num /) is a crosshair that clicks anything, so chart marks, scope echoes and the narrowband cursor need no mouse. In windows, direction keys move between buttons and T, P or Num 0 presses. No chords, holds or timed presses. Button hover text lists keys, built from the same list. Switches last for the visit only (nothing is saved).                                                                                                                                                        | `src/game/keymap.ts` (the one list), `src/game/keyboard.ts`, `src/game/main.ts` |

How a player wins Mission 1: drive into the search box on the chart, ping on
low pitch, ignore the seafloor ring close around the sub, find the brightest
compact echo (rocks are rounder and dimmer; the ship flashes when seen
side-on), close in, ping on high pitch for a sharp fix, pin it and report.
`tests/treasure-hunt.test.ts` plays exactly this using only sensor data.

How a player wins Mission 2: dive below the layer (about 60 m) so the enemy
becomes audible, mark its bearing, drive a few kilometres across that line, mark
again, and report where the lines cross. `tests/playthrough.test.ts` plays
exactly this (on a copy of the map without the civilian ships, because the
script can only pick "the loudest bearing" and the merchant is far louder;
a real player tells them apart by ear and by movement). Both missions are
therefore proven winnable.

"Chart depth here" reads the chart (`world.chartTerrain`), so it can't reveal
uncharted rocks; only the fathometer measures the real seafloor.

Navigation drift matters: Mission 1 has a gentler current (0.15 kn, about
280 m of drift an hour) than Mission 2 (0.3 kn), because its target is smaller.

## The Proofing and testing suite

`dist/proof-suite.html` (published at
https://krohnea.github.io/submarine-sim/proof-suite.html, linked from the
front page) puts the developer tools on one page, one tab each. The web
address can name a tab: `proof-suite.html#world-map`, `#sound-paths`, `#vessels`, `#fathometer`, `#audio-bench` or
`#tests`. The page is only a frame (`src/suite/index.html` and `main.ts`):
each tool is still its own page, built by `scripts/build.mjs` and held inside
the suite file, so the tools can't upset each other and the suite is still one
self-contained file with no network connections. A tool starts only when its
tab is first opened; switching away turns the Audio bench's sound off.

The [sensor proof](docs/sensor-proof.md) document says, for each feature, how
to check it yourself in these tabs, and explains every automated test in plain
language. It is kept up to date with each build.

### Vessels tab

Pick a mission and a seed to see every ship that seed builds: its class, its
own values with a tick showing where each sits inside the class range, and
what its machinery sounds like now. A **Quiet** box puts a submarine into its
quiet state so you can see the pump line go and the hum drop.

### Fathometer tab

`src/sounder/` shows the echo sounder's 30° beam at a chosen spot: the true
seafloor from above with the beam's footprint circle (about 0.54 x the water
under the keel across), a side view through the nearest echo, and the depth
straight down next to what the sounder reads. Presets put the sub beside (not
over) the wreck, on the flank of an uncharted rock, on the steepest slope and
on the flattest bottom; click the top-down view to move.

### Sound paths tab

`src/paths/` shows the bent sound paths from the side: a colour map of how
much sound is lost at every range and depth from a source, the paths
themselves, the seafloor coloured by material and the sonic layer depth.
Pick Mission 1's or Mission 2's map (a line from the enemy to your start, or
any bearing and length from your start) or the deep-ocean test, which shows
the shadow zone and a convergence zone about 60 km out. Source depth, pitch,
mission time (to watch the layers change) and sea state can be set; click the
picture to read the loss, the strongest path and the travel time at a
listener. It uses exactly the same tracer as the game.

**Adding a tool tab**: write the tool as its own page in a folder under `src/` (an
`index.html` with the `FONT_FACE` and `APP_SCRIPT` markers, and a `main.ts`),
then add one entry to `SUITE_TOOLS` in `scripts/build.mjs`. New tests in
`tests/` show up in the Tests tab by themselves.

### World map tab (the debug map)

`src/debug/` draws the hidden truth: top-down depth chart with contour lines,
both subs and their trails, wrecks (yellow), rocks missing from the player's
chart (dashed yellow rings), the enemy's planned circle, and the straight line
between the subs (teal = clear, coral dashed = seafloor in the way). Below it: a
side-on slice between the subs with the water layers, and charts of temperature,
salinity and sound speed by depth. The side panels show the true numbers, including how loud the enemy
is on your sonar right now, and the tide. Hovering over the map gives the true
depth next to what the player's chart says plus the tide. The **Map** menu
switches between Mission 1's world (wreck, uncharted rocks, no enemy) and
Mission 2's (circling sub). Time can run at 1×, 10×, 60× or 300×.

It is a developer tool and a spoiler; the game itself never shows it.

### Audio bench tab (the audio test bench)

`src/bench/` is a page for judging the sonar sound by ear. It runs the game's own sensors,
waterfall, LOFAR/DEMON displays and sound engine on an otherwise empty ocean
(same seafloor and water as the missions, no traffic) with just your sub and
one contact:

- **Set-up** (`bench-setup.ts`): position, depth, course and speed for both,
  and the contact's type from `src/world/hulls.ts` (your class of sub, the
  enemy sub, merchant ship, fishing boat). The map can also be clicked to move
  either one.
- **Listening**: follow the contact, a fixed bearing (or click the waterfall),
  or all round; switch the contact's sound off and on (M key) to compare. A
  numbers panel shows what the sound is made of: range and bearing, whether
  terrain, the layer or your baffles are in the way, how far the hiss and each
  hum are above the background, the blade beat, cavitation and Doppler.
- **Changes** (`commands.ts`): orders carried out at the vessels' real rates
  (speed, flank, stop, turn, head toward/away, cross the layer, set depth;
  your own speed, course, depth and pings), plus two set-up shortcuts that
  jump the contact: "drive past you" at a chosen closest distance (for the
  Doppler drop) and "hide behind terrain" / "back into clear water".
- **Tuning** (`tuning.ts`): 14 knobs for the settings behind the sound
  (`SONAR_AUDIO` in `src/sensors/sonar-audio-model.ts`, `SOUND_ENGINE` in
  `src/game/sonar-audio.ts`), changed live. Two complete sets, A and B, can
  be flipped between (X key); hovering over A or B says how many knobs differ
  from the game. The knobs affect the sound only, never the displays, and the game
  itself is never changed by the bench.
- **Tests** (`listening-tests.ts`): 11 guided listening tests (own noise,
  steady sub, ship passing, cavitation, the layer, terrain, fishing boat and
  merchant speed changes, the listening beam, baffles, ping and echo). Each
  sets up a scene, runs it at its own speed, makes timed changes, and says
  what you should hear, with the numbers the simulation predicts. Mark each
  Pass or Fail with a comment while you listen.

The bench remembers nothing: the tuning sets and test marks live only in
memory while the page is open, and nothing is written to your computer (no
browser storage, no cookies, no downloads). There is no save or export
anywhere: a scene is reproduced from its set-up or listening test instead.
`tests/writes-nothing.test.ts` checks that no page uses browser storage,
cookies, downloads or the clipboard. Like every page here, it makes no
network connections.
`tests/audio-bench.test.ts` checks the bench, including that each test's
promised effect really happens in the simulation.

## How to work on it

You need [Node.js](https://nodejs.org) 22 or newer. In a terminal, in this folder:

| Command          | What it does                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| ---------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `npm install`    | Downloads the build tools (once).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| `npm test`       | Runs the automatic checks of the world's physics and behaviour.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| `npm run check`  | Checks the code for type mistakes.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| `npm run build`  | Makes `dist/submarine-sonar-missions-v<version>-offline-standard-font.html` (the main game file, with IBM Plex Sans built in; SIL Open Font License notice included), `...-offline-lite.html` (the game with your computer's fonts), a `.txt` copy of each of those two (same contents, for the front page's "Download as Text"), `dist/proof-suite.html` (the Proofing and testing suite: World map, Sound paths, Vessels, Fathometer, Audio bench and Tests tabs) and `dist/index.html` (the website's front page). Version, release date and the feedback form link come from `package.json`. Each is one self-contained, minified file that makes no network connections (the front page's feedback button contacts Google only when clicked): open it in any browser, or share it. The game files include the Manual, built from `src/manual/manual.md`. |
| `npm run bench`  | Measures how much computer time the simulation needs.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| `npm run format` | Tidies code layout.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |

## How the website updates (publishing)

The game is published free with GitHub Pages at
https://krohnea.github.io/submarine-sim/submarine-sonar-missions-v0.4.5-offline-standard-font.html
and ...-offline-lite.html (the file name carries the version, so those addresses change with each
release). The front page, https://krohnea.github.io/submarine-sim/, is
built from `src/site/index.html` and always points to the current files,
with their sizes and who each one is for, plus the "Send Feedback" button. The game's menu shows
the version and download links for both builds.

The feedback form's address is `"feedbackFormUrl"` in `package.json`. The
form itself lives in the project owner's Google account (Collect email
addresses: Do not collect; Limit to 1 response: off, because it forces a
sign-in; no file-upload questions, same reason). If the address contains
`{version}`, the build replaces it with the game version, so a Google
"pre-filled link" fills in the Game version answer for the player.

To make a new release: change `"version"` and `"releaseDate"` in
`package.json`, update the play link at the top of this README, and push.

Publishing is automatic. Every push to the `main` branch starts the
"Deploy game to GitHub Pages" workflow (`.github/workflows/deploy-pages.yml`),
which runs on GitHub's computers:

1. installs the build tools,
2. runs `npm run check` and `npm test`; if anything fails, it stops and the
   live game stays as it was,
3. runs `npm run build`,
4. publishes the front page (`dist/index.html`), both game builds (`dist/submarine-sonar-missions-v<version>-offline-*.html`, plus their `.txt` copies) and `dist/proof-suite.html` (the Proofing and testing suite, at
   `/proof-suite.html`) as the website. This takes about 1–2 minutes.

To see whether a publish worked: on GitHub open the repository's **Actions**
tab. A green tick means the new version is live; a red cross means it failed
and the old version is still showing (click it to see which step failed).
To re-publish without changing code: **Actions** > **Deploy game to GitHub
Pages** > **Run workflow**.

## Measured cost

The design doc promised to measure, not assume, that this is light enough for a
browser. Results from `npm run bench` and the debug page in headless Chrome on
the development machine:

| Measurement                                  | Result                                                                              |
| -------------------------------------------- | ----------------------------------------------------------------------------------- |
| Building the world at load                   | about 50–60 ms, once                                                                |
| One simulated hour                           | about 32 ms of computer time                                                        |
| Simulation per screen frame (at 10× speed)   | about 0.015 ms (budget per frame at 60 fps: 16.7 ms)                                |
| Sound-path check, reusing a kept trace       | about 13 microseconds                                                               |
| Tracing the bent sound paths afresh (5.5 km) | about 4 ms; for each contact about once every 30 simulated seconds                  |
| One passive sonar sweep (360 bearings)       | about 0.1 ms; at 16× time compression that is 8 sweeps, about 1 ms, per real second |
| One active ping, low pitch, 4 km / 8 km      | about 90 / 130 ms, once per ping (traces 24 sectors and reverberation)              |
| One active ping, high pitch, 2 km / 4 km     | about 150–175 ms, once per ping (may cause a brief stutter)                         |
| Drawing the debug map per frame              | about 1 ms                                                                          |

## Not built yet

An enemy that
reacts to your noise (or hears your pings), position fixes at periscope depth,
own-ship cavitation sounds, an enemy that listens back, sea life and torpedoes. See
the [design doc](docs/design-doc.md)'s plan.
