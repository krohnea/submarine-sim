# Proof: the sensors read the real simulation

Dec 10, 2026

_Snapshot of the project's working document, published with the code. Kept in step by hand, so the working copy may be newer._

## Short answer

Yes. Every sensor in the game takes its readings from the hidden simulated ocean, and none of them is faked or scripted. I proved this by moving things around inside that hidden ocean and watching the sensors follow, every time.

- **40 of 40 automatic checks passed**, and the type check found no mistakes.
- **9 live experiments** all behaved as the real-world physics says they should. When I moved the enemy sub, its waterfall trace moved to the new bearing. When I silenced it, the trace vanished. When I moved the wreck, its sonar echo moved to the new spot. The fathometer matched the true seafloor to the decimetre.
- **Two small problems found**, both reported below and not fixed (you asked for proof, not changes). One gauge, "Chart depth here", secretly reads the true seafloor instead of the chart, which gives away the hidden rocks in Mission 1. And your sub can drive off the edge of the map without anything stopping it.
- **Some physics is simplified**, as planned for this stage. The biggest simplification: sound travels in straight lines, and the thermocline costs a fixed amount of loudness instead of bending the sound. The full list is near the end.

## How the game is built

The program has three layers, and information only flows one way: **hidden world → sensors → your screens**.

1. **The hidden world.** A 24 × 24 km patch of ocean: a seafloor with a ridge, a seamount, a canyon, rocks and a wreck; water whose temperature, saltiness and sound speed change with depth; a current; and the submarines, each with a true position and its own noise. It moves forward in steps of a tenth of a second. It has no drawing code at all.
2. **The sensors.** Small programs that ask the world physics questions, such as "how loud is that sub by the time its sound reaches my hydrophones?" or "what does this ping bounce off, and how hard?"
3. **Your screens.** They draw only what the sensors report, plus your own ship's gauges. They never look up where the enemy or the wreck really is. The one deliberate exception is the debrief map after you win, which reveals the truth.

The developer **debug map** is a separate page that draws the hidden truth. Players never see it. I used it, and the same truth data, as the answer key for the experiments below.

| Sensor or screen | What it reads from the hidden world | Code file |
| --- | --- | --- |
| Passive sonar waterfall | Every other sub's true position, depth and noise; the seafloor in between; the water layers; sea noise; your own noise and heading | `src/sensors/passive-sonar.ts`, `acoustics.ts` |
| Active sonar scope | The true seafloor shape and material (mud, sand, rock), the wreck's hull, other subs, the water layers | `src/sensors/active-sonar.ts` |
| Fathometer | The true seafloor (or wreck) directly under you | `src/sensors/fathometer.ts` |
| Compass, depth, speed, rudder | Your own sub's true heading, depth, speed and rudder angle, as real ship's instruments would | `src/game/main.ts` |
| Hull pressure | Water pressure at your true depth, from the water model | `src/world/water.ts` |
| Chart and estimated position | An old survey of the seafloor that leaves out the uncharted rocks and wreck, plus a dead-reckoning position worked out from your own speed and heading only | `src/sensors/navigation.ts` |

## Automatic checks: 40 of 40 passed

The project has 40 automatic checks ("tests"): small programs that set up a situation, run the simulation, and fail loudly if the result breaks a real-world rule. I ran all of them on the latest code (commit `ea6fc30`) on 10 December 2026. All 40 passed, in about 5 seconds. The separate type check, which catches certain programming mistakes, also passed with no errors.

| Group | Checks | Passed | Examples of what they prove |
| --- | --- | --- | --- |
| Hidden world | 18 | 18 | Sound speed matches the published Mackenzie (1981) check value; pressure rises about 1 bar per 10 m; the enemy keeps its circle for 2 hours; ridges and seamounts block straight lines; driving into the seamount runs you aground; the same map seed always builds the same seafloor |
| Passive sonar and navigation | 11 | 11 | A contact gets about 6 dB quieter each time range doubles; the layer hides a deep contact from a shallow listener; terrain cuts the signal; going fast deafens your sonar; the baffles behind you are nearly deaf; the brightest waterfall slice points at the contact; dead reckoning drifts with the current |
| Active sonar and fathometer | 7 | 7 | Metal echoes far brighter than mud; high pitch fades faster than low pitch; a narrow beam only looks where it is aimed; every ping is recorded as a sound in the world; the chart really leaves out the rocks |
| Full playthroughs | 4 | 4 | A robot "player" that sees only the sonar, chart and its own estimated position wins Mission 2, and wins Mission 1 on three different random seeds |

The playthroughs matter most for your question. The robot player is never told where the target is. It wins only because the sensor readings carry real information about the hidden world.

## Live experiments: change the world, watch the sensors follow

A faked sensor would not notice if I secretly changed the world. A real one must. So for each sensor I changed something in the hidden world and compared the sensor's answer with the truth. I did this with a separate test program that drives the real game code, without changing any game code. Angles are true compass bearings; ranges are metres. In the sonar experiments both subs sit at 250 m depth in open water, 9 km north and 19 km east of the map's south-west corner, unless noted.

### 1. Passive sonar: move the enemy, the trace moves with it

I placed the enemy in four different spots and averaged 20 waterfall lines (40 simulated seconds) for each. "Loudness" is how far the brightest slice stands above the background, in decibels (dB).

| Where I put the enemy | True bearing | Waterfall's brightest bearing | Error | Loudness |
| --- | --- | --- | --- | --- |
| 3 km north-east | 045.0° | 045.5° | 0.5° | 15.1 dB |
| 3 km west-north-west | 292.5° | 291.5° | 1.0° | 14.9 dB |
| 5 km north | 000.0° | 359.5° | 0.5° | 10.3 dB |
| 3 km south (directly behind me) | 180.0° | 177.5° | 2.5° | 2.5 dB |

The trace followed the enemy every time, within the 5° width of one listening beam. The last row is a bonus check: my sub was pointing north, so the enemy was in the "baffles", the deaf zone behind every sub where its own propeller drowns everything. The enemy dropped from about 15 dB to 2.5 dB, barely above the background, just as on a real submarine.

### 2. Passive sonar: silence the enemy, the trace disappears

| What I did to the enemy | Waterfall at the enemy's bearing | Brightest spot anywhere else |
| --- | --- | --- |
| Left it running normally | 15.1 dB | 2.5 dB |
| Turned its noise down to almost nothing | −0.1 dB | 2.5 dB |
| Deleted it from the world | 0.8 dB | 2.5 dB |

With the enemy quiet or gone, its bearing looks like any other patch of background noise (which flickers by a few dB). Nothing is painted onto the waterfall on a schedule: the trace exists only because the sub is making noise.

### 3. Passive sonar: real acoustics change what you hear

"Signal excess" is how far the enemy stands above the noise on the beam pointed straight at it. Above 0 dB you can see it; below 0 it is buried.

| Situation | Signal excess | What the real-world rule says |
| --- | --- | --- |
| Enemy 1 km away | 24.1 dB | Sound spreads out: about 6 dB quieter every time the range doubles |
| Enemy 2 km away | 18.0 dB | (6.1 dB quieter) |
| Enemy 4 km away | 11.9 dB | (6.1 dB quieter) |
| Enemy 8 km away | 5.6 dB | (6.3 dB quieter; seawater absorbs a little more over distance) |
| 4 km, but I'm at 40 m, above the layer | 1.9 dB | The thermocline separates shallow and deep water: 10 dB lost |
| 6 km apart in open water | 8.2 dB |  |
| 6 km apart with the seamount in between | −11.8 dB | Terrain blocks the sound: 20 dB lost, enemy disappears |
| 4 km, my sub at 4 knots | 11.9 dB | My own noise is negligible |
| 4 km, my sub at 12 knots | 7.0 dB | My own flow noise deafens my sonar by 4.9 dB |
| 4 km, my sub at 25 knots | −27.3 dB | Cavitation: my sonar is deafened by 39 dB and the enemy vanishes |

### 4. Active sonar: ping the enemy sub, the echo lands where it really is

To isolate the enemy's echo from the seafloor's, I pinged twice from the same spot, once with the enemy and once with it deleted, and looked for the spot that changed. I switched off the random echo fading for this experiment only, so the two pings could be compared exactly.

| True bearing | Echo bearing | True range | Echo range | Echo stood out by |
| --- | --- | --- | --- | --- |
| 045.0° | 045.5° | 3,000 m | 2,985 m | 31 dB |
| 180.0° | 180.5° | 3,000 m | 3,015 m | 37 dB |
| 281.3° | 281.5° | 2,550 m | 2,535 m | 26 dB |

Every echo landed within one display cell (30 m) and one bearing slice (1°) of the true position.

**Echo timing.** The scope reveals echoes as they would come back, out and back at 1,500 m/s. For the 3,000 m target that is 2 × 3,000 ÷ 1,500 = 4.0 seconds. The true sound speed at 250 m in this water is about 1,484 m/s, which gives 4.04 seconds. The 1% difference is a real effect (real sonars also assume a standard speed), but here it doesn't shift the echo on the screen; see the simplifications list.

### 5. Active sonar: move the wreck, the echo moves with it

Mission 1's map, pinging from 1 km south of where the wreck normally lies. I moved the wreck to three spots, and pinged on both pitches. Same with-and-without method as above.

| Wreck position | Pitch | True bearing | Echo bearing | Distance to wreck centre | Echo range |
| --- | --- | --- | --- | --- | --- |
| Normal spot | Low (3.5 kHz) | 000.0° | 359.5° | 1,005 m | 945 m |
| Normal spot | High (25 kHz) | 000.0° | 359.8° | 1,005 m | 958 m |
| Moved 600 m east | Low | 031.0° | 030.5° | 1,170 m | 1,125 m |
| Moved 600 m east | High | 031.0° | 030.8° | 1,170 m | 1,118 m |
| Moved 500 m west, 300 m north | Low | 339.0° | 338.5° | 1,396 m | 1,365 m |
| Moved 500 m west, 300 m north | High | 339.0° | 338.8° | 1,396 m | 1,363 m |

The echo follows the wreck to every new spot, within 0.5°. The echo always comes in 30 to 60 m short of the wreck's centre. That is correct: the 110 m ship lies at an angle, and the strongest echo comes off its near side, which is closer than its middle. High pitch is sharper (closer bearings), as on real sonars.

### 6. Fathometer: matches the true seafloor, and catches what the chart misses

I parked the sub at 30 m depth over six spots on Mission 1's map and took a sounding at each.

| Spot | Fathometer: bottom depth | True seafloor | Chart says |
| --- | --- | --- | --- |
| Open seafloor, start area | 318.5 m | 318.5 m | 318.5 m |
| Flank of the seamount | 475.0 m | 475.0 m | 475.0 m |
| Deep water, north-east | 626.5 m | 626.5 m | 626.5 m |
| Uncharted rock A | 305.8 m | 305.8 m | 335.8 m |
| Uncharted rock B | 318.7 m | 318.7 m | 358.7 m |
| On top of the wreck | 350.7 m (hull top) | 362.7 m (sea floor under it) | 362.7 m |

The fathometer matched the true bottom exactly everywhere. Over the uncharted rocks it reads 30 to 40 m shallower than the chart, and over the wreck it reads the top of the 12 m tall hull. That is exactly the clue a real crew uses to "feel" their way past an old chart.

### 7. Compass, depth, speed, pressure and navigation

I ordered Mission 2's sub to turn to 090°, speed up to 8 knots and dive to 150 m, then let it run for an hour.

| Time | Compass | Depth | Speed | Hull pressure | Pressure by hand | True position vs estimated position |
| --- | --- | --- | --- | --- | --- | --- |
| Start | 000° | 50 m | 4.0 kn | 6.05 bar | 6.04 bar | 0 m apart |
| 10 min | 090° | 150 m | 8.0 kn | 16.12 bar | 16.10 bar | 93 m apart |
| 30 min | 090° | 150 m | 8.0 kn | 16.12 bar | 16.10 bar | 278 m apart |
| 60 min | 090° | 150 m | 8.0 kn | 16.12 bar | 16.10 bar | 556 m apart |

The gauges reached the ordered values and held them. Pressure matches the hand formula (1 atmosphere plus seawater weight) within 0.02 bar. The estimated position on the chart drifted 556 m in an hour, which is exactly what a 0.3 knot current carries a sub in an hour (0.3 × 1,852 m). The navigator can't feel the current, just like a real dead-reckoning plot.

### 8. The water itself

Sound speed comes from the published Mackenzie formula applied to the water's temperature and saltiness at each depth: 1,511 m/s at the bottom of the mixed layer (60 m), falling through the thermocline to 1,485 m/s at 180 m. That sharp change is the "layer" that hides a deep sub from a shallow listener in experiment 3.

## Seeing it on the real screens

The tables above came from the game's code run directly. To show the same thing on the screens you play with, I ran the real game page in a browser, moved things in the hidden world, and put each player screen next to the debug map's view of the truth at the same moment. To move things by hand I used a throwaway copy of the game with one extra line that lets a test script reach inside; the copy has been deleted and the real game was not changed. Straight lines in the subs' trails on the truth maps are the jumps where I moved them by hand.

### Passive sonar: the trace follows the enemy, then vanishes

The enemy started 3 km north-east (bottom of the waterfall: bright trace near 050°). After 2 minutes I moved it west-north-west (middle: the trace jumps to about 285°). After 2 more minutes I turned its noise down to near silence (top: nothing but background). The coral strip at 150–210° is my own baffles, the deaf zone behind me. The trace drifts a few degrees within each phase because the enemy keeps driving its circle.

![Truth maps of two enemy positions beside the player's waterfall, whose trace moves from about 050 to about 285 degrees and then disappears](images/passive-sonar.png)

### Active sonar: the wreck's echo moves when the wreck moves

One low-pitch ping each time, from the same spot 1 km south of the wreck. Top: the bright arc at 000°, just inside the 1 km ring, is the wreck. Bottom: after I moved the wreck 600 m east, the echo is at about 030°, 1.1 km, and nothing is left at 000°. The fuzzy patches at about 255° and 130° are uncharted rocks A and D, which didn't move. The bright disc around the centre is the seafloor directly below, which every ping hears first.

![Two active sonar scopes beside truth maps: the wreck echo is due north at 1 km, then at about 030 degrees after the wreck is moved east](images/active-sonar.png)

### Fathometer and Problem 1, on screen

My sub at 200 m, crossing uncharted rock A heading north. The fathometer trace shows the bottom rising as the rock passes underneath, and reads 102 m under the keel. The "Chart depth here" gauge shows 306 m, the true depth over the rock. The chart itself says 336 m here, so this gauge is leaking the truth (Problem 1 below).

![Fathometer and ship's status panels beside a truth map showing the sub over uncharted rock A](images/fathometer.png)

## What is simplified or scripted

Nothing the sensors show is invented, but some of the physics underneath is simplified for this early stage. Each simplification below is deliberate, written down in the code, and could be made more realistic later.

| Area | How it works now | How the real ocean differs |
| --- | --- | --- |
| Enemy behaviour | **Scripted.** The enemy follows a fixed circle on autopilot. Its movement and noise are simulated physics; its decisions are not. | A real crew reacts, sprints, drifts, and listens back. |
| Sound paths | Sound travels in straight lines. | Real sound bends with the water layers, which creates shadow zones and long-range "convergence zones". |
| The thermocline (layer) | A fixed 10 dB loss when one sub is above it and the other below. | The real loss depends on angle and range, and sometimes sound gets trapped in a duct near the surface. |
| Terrain shadow | A fixed 20 dB loss when the seafloor blocks the straight line. | Some sound bends or bounces around obstacles, by varying amounts. |
| Sonar gains | Single tuned numbers for how well the arrays pick out one direction and dig signals from noise. | Real values depend on the exact array, pitch and processing. |
| Echo range | Each echo is placed at its true distance. The scope's reveal uses 1,500 m/s. | A real sonar converts echo time to range using an assumed sound speed, so ranges can be off by a percent or two. |
| Echo snapshot | Echoes are worked out at the moment of the ping, then revealed at the speed sound would return. | The target keeps moving for the few seconds the echo is in flight (a few metres at most here). |
| Fathometer | Reads the true depth exactly, with no error. | Real echo sounders have small errors and miss very narrow features. |
| Hearing pings | Every ping is recorded as a loud sound in the world, but nothing listens for it yet. | The enemy would hear your pings. Planned for later. |
| Machinery hums | The world already gives each sub its own hums (50 Hz vs 60 Hz electrics, pumps, blade rate), but no screen shows them yet. | That is the narrowband (LOFAR) display, planned as milestone 3. |
| Own-ship gauges | Read your sub's true heading, depth and speed directly. | This is realistic: a real sub's own instruments measure these accurately. Only position is uncertain, and that is simulated (dead reckoning drift). |

## Problems found, and what I couldn't check

I changed no game code. These are reported for you to decide on.

Decision (11 Dec 2026): both problems are on the list for a future update, not fixed now.

### Problem 1: "Chart depth here" gives away the hidden rocks

**Fixed in milestone 3:** the gauge now reads the chart (`world.chartTerrain`); `tests/fixes.test.ts` checks it over an uncharted rock.

The "Chart depth here" gauge (Ship's status panel) is supposed to show what the old chart says at your estimated position. It actually reads the **true** seafloor (`src/game/main.ts`, line 444, uses `world.terrain` where it should use `world.chartTerrain`). In Mission 2 the two are the same, so nobody would notice. In Mission 1 the gauge secretly reveals every uncharted rock:

| Uncharted rock | Gauge shows (true depth) | Chart actually says |
| --- | --- | --- |
| A (5.3 km E, 13.9 km N) | 306 m | 336 m |
| B (8.4 km E, 16.8 km N) | 319 m | 359 m |
| C (6.0 km E, 17.7 km N) | 280 m | 305 m |
| D (8.0 km E, 13.2 km N) | 351 m | 386 m |
| E (4.2 km E, 16.2 km N) | 250 m | 280 m |

The fix is a one-word change, plus a test so it can't come back.

### Problem 2: you can drive off the edge of the map

**Fixed in milestone 3:** the panel warns 2 km and 1 km before the edge, and the sub is held on the edge if it tries to cross (`tests/fixes.test.ts`).

In experiment 7 my sub, heading east, ended up 26.8 km east, past the 24 km edge of the map, with no warning. Beyond the edge, the seafloor simply repeats the depth at the edge. Options: a warning, an invisible wall, or a larger map.

### What I couldn't check

- **Whether it feels right to play.** Numbers can prove the sensors are honest; only you can judge if the game is fun and readable.
- **Real-world accuracy of the tuned numbers** (the 10 dB layer loss, the 20 dB terrain loss, the sonar gains). They give the right behaviour, but I didn't compare each against a published real sonar.
- **Sound you'd hear through speakers.** The game has no audio yet.
