# Proof: the sensors read the real simulation

Dec 17, 2026 · first written 10 Dec 2026, kept up to date with each build

_Snapshot of the project's working document, published with the code. Kept in step by hand, so the working copy may be newer._

## Short answer

Yes. Every sensor in the game takes its readings from the hidden simulated ocean, and none of them is faked or scripted. I proved this by moving things around inside that hidden ocean and watching the sensors follow, every time.

**History: the four points below describe the game on 10 December 2026.** Both problems have since been fixed (proofs 15 and 16), and since v0.4.0 sound bends through the water layers instead of travelling in straight lines (proofs 19 to 26). The dated updates under them bring the story up to today.

- **40 of 40 automatic checks passed**, and the type check found no mistakes.
- **9 live experiments** all behaved as the real-world physics says they should. When I moved the enemy sub, its waterfall trace moved to the new bearing. When I silenced it, the trace vanished. When I moved the wreck, its sonar echo moved to the new spot. The fathometer matched the true seafloor to the decimetre.
- **Two small problems found**, both reported below and not fixed (you asked for proof, not changes). One gauge, "Chart depth here", secretly reads the true seafloor instead of the chart, which gives away the hidden rocks in Mission 1. And your sub can drive off the edge of the map without anything stopping it.
- **Some physics is simplified**, as planned for this stage. The biggest simplification: sound travels in straight lines, and the thermocline costs a fixed amount of loudness instead of bending the sound. The full list is near the end.

**Update, 17 Dec 2026 (version 0.3.3):** all **86 of 86** automated tests pass. Both problems found on 10 December are fixed and tested. Everything built since (narrowband, sound, civilian ships, the pressure depth gauge, tides, the listening sector, the map edge) has its own proof below, with steps to check it yourself in the **Proofing and testing suite**. Every test is explained in plain language at the bottom. The sections from 10 December are kept as they were written.

**Update, 17 Dec 2026 (version 0.4.0):** all **97 of 97** automated tests pass. Sound now bends, bounces and scatters through the water instead of travelling in straight lines (proofs 19 to 26), and the suite has a new **Sound paths** tab to see it.

**Update, 18 Dec 2026 (version 0.4.1):** all **120 of 120** automated tests pass. Milestone 4’s gameplay is built: vessel classes with per-ship variation and a quiet state (proofs 27 and 28), contact trackers (proof 29), target motion analysis on the Plot tab (proof 30), the Debrief (proof 31) and a realistic fathometer beam (proof 32). The suite has new **Vessels** and **Fathometer** tabs.

**Update, 18 Dec 2026 (v0.4.2, keyboard controls):** all **129 of 129** automated tests pass, 9 of them new for the keyboard. Proof 33 shows both missions played with keys only, from the number pad alone.

**Update, 18 Dec 2026 (v0.4.3, dark and light mode):** all **134 of 134** automated tests pass, 5 of them new. Proof 34 measures the colour contrast of both modes.

**Update, 18 Dec 2026 (v0.4.4):** all **146 of 146** automated tests pass. The in-game Manual now draws 11 pictures live with the game’s own display code and simulation (proof 35).

**Update, 21 Dec 2026 (v0.4.5, source audit fixes):** all **150 of 150** automated tests pass, 4 of them new. Two noise models now follow their published sources: ship noise rises with speed by the standard 60 dB per tenfold speed, and sea noise comes from a 2021 measured model instead of the 1948 Knudsen table (proof 36).

**Update, 21 Dec 2026 (v0.4.6, LOFAR display):** all **155 of 155** automated tests pass, 5 of them new. LOFAR now evens out its background so a loud ship’s machinery lines stand out, with a Raw / Evened switch, and LOFAR and DEMON have Gain and Contrast (proof 37).

**Update, 22 Dec 2026 (shared source list):** all **159 of 159** automated tests pass, 4 of them new. They check the shared source list (`src/sources/sources.ts`) that the Manual's footnotes cite.

**Update, 22 Dec 2026 (v0.4.7, Manual sources):** all **168 of 168** automated tests pass, 9 of them new. The Manual’s Real Science topics now cite numbered sources, How to Play and Running a Sub link to the science behind them, the Sources tab lists all 42 sources in full, and the contact Database shows its sources as numbers that open the Manual (proof 38).

**Update, 22 Dec 2026 (v0.4.8, LOFAR gain):** all **171 of 171** automated tests pass: 1 is new for this change and 2 cover the suite’s Manual tab and front-page downloads. LOFAR’s tones now gain the 3 dB their published source supports instead of a tuned 10 dB, and a ship’s hiss gains nothing (proof 39).

**Update, 22 Dec 2026 (v0.4.10, sources read-through):** all **175 of 175** automated tests pass, 1 of them new. Every source was read again (or an open copy giving the same formula), and each entry now says exactly what was checked; 8 open sources added (52 in all). Game behaviour unchanged.

**Update, 22 Dec 2026 (v0.4.9, DEMON formula):** all **174 of 174** automated tests pass, 3 of them new. The strength of a DEMON line now follows a published analysis instead of a tuned 10 dB gain (proof 41).

**Update, 22 Dec 2026 (v0.4.11, colour palettes):** all **184 of 184** automated tests pass, 9 of them new. The player can pick a palette (Standard, Grayscale, Cool Blue, High Contrast) in dark or light mode; sonar screens and the Manual's pictures follow it. Proof 42 measures all 8 looks.

**Update, 23 Dec 2026 (v0.4.12, Manual seafloor picture and unsourced marks):** all **186 of 186** automated tests pass, 2 of them new. The Manual’s seafloor bounce topic now draws the same sea over sand and over mud, and claims with no source yet carry a **?** mark that opens a Not Sourced Yet list (proof 43).

**Update, 23 Dec 2026 (v0.4.13, readable labels on the sound-path pictures):** all **186 of 186** automated tests pass (test 56 gained a check). Labels beside a source dot in the Manual's sound-path pictures and the suite's Sound paths tool are now light text on a dark plate, readable on every palette (proof 43).

## How the game is built

The program has three layers, and information only flows one way: **hidden world → sensors → your screens**.

1. **The hidden world.** A 24 × 24 km patch of ocean: a seafloor with a ridge, a seamount, a canyon, rocks and a wreck; water whose temperature, saltiness and sound speed change with depth; a current; and the submarines, each with a true position and its own noise. It moves forward in steps of a tenth of a second. It has no drawing code at all.
2. **The sensors.** Small programs that ask the world physics questions, such as "how loud is that sub by the time its sound reaches my hydrophones?" or "what does this ping bounce off, and how hard?"
3. **Your screens.** They draw only what the sensors report, plus your own ship's gauges. They never look up where the enemy or the wreck really is. The one deliberate exception is the debrief map after you win, which reveals the truth.

The developer **debug map** now lives in the World map tab of the Proofing and testing suite (proof-suite.html), a separate developer page that draws the hidden truth. Players never see it. I used it, and the same truth data, as the answer key for the experiments below.

| Sensor or screen | What it reads from the hidden world | Code file |
| --- | --- | --- |
| Passive sonar waterfall | Every other sub's true position, depth and noise; the seafloor in between; the water layers; sea noise; your own noise and heading | `src/sensors/passive-sonar.ts`, `acoustics.ts` |
| Active sonar scope | The true seafloor shape and material (mud, sand, rock), the wreck's hull, other subs, the water layers | `src/sensors/active-sonar.ts` |
| Fathometer | The nearest seafloor, rock or wreck inside its 30° beam | `src/sensors/fathometer.ts` |
| Compass, depth, speed, rudder | Your own sub's true heading, depth, speed and rudder angle, as real ship's instruments would | `src/game/main.ts` |
| Hull pressure | Water pressure at your true depth, from the water model | `src/world/water.ts` |
| Chart and estimated position | An old survey of the seafloor that leaves out the uncharted rocks and wreck, plus a dead-reckoning position worked out from your own speed and heading only | `src/sensors/navigation.ts` |

## Automatic checks on 10 December: 40 of 40 passed

The project has 40 automatic checks ("tests"): small programs that set up a situation, run the simulation, and fail loudly if the result breaks a real-world rule. I ran all of them on the latest code (commit `ea6fc30`) on 10 December 2026. All 40 passed, in about 5 seconds. The separate type check, which catches certain programming mistakes, also passed with no errors.

| Group | Checks | Passed | Examples of what they prove |
| --- | --- | --- | --- |
| Hidden world | 18 | 18 | Sound speed matches the published Mackenzie (1981) check value; pressure rises about 1 bar per 10 m; the enemy keeps its circle for 2 hours; ridges and seamounts block straight lines; driving into the seamount runs you aground; the same map seed always builds the same seafloor |
| Passive sonar and navigation | 11 | 11 | A contact gets about 6 dB quieter each time range doubles; the layer hides a deep contact from a shallow listener; terrain cuts the signal; going fast deafens your sonar; the baffles behind you are nearly deaf; the brightest waterfall slice points at the contact; dead reckoning drifts with the current |
| Active sonar and fathometer | 7 | 7 | Metal echoes far brighter than mud; high pitch fades faster than low pitch; a narrow beam only looks where it is aimed; every ping is recorded as a sound in the world; the chart really leaves out the rocks |
| Full playthroughs | 4 | 4 | A robot "player" that sees only the sonar, chart and its own estimated position wins Mission 2, and wins Mission 1 on three different random seeds |

The playthroughs matter most for your question. The robot player is never told where the target is. It wins only because the sensor readings carry real information about the hidden world.

Since then the tests have grown to 86. The full current list, with what each one checks, is under “Automated tests” at the bottom.

## Live experiments: change the world, watch the sensors follow

A faked sensor would not notice if I secretly changed the world. A real one must. So for each sensor I changed something in the hidden world and compared the sensor's answer with the truth. I did this with a separate test program that drives the real game code, without changing any game code. Angles are true compass bearings; ranges are metres. In the sonar experiments both subs sit at 250 m depth in open water, 9 km north and 19 km east of the map's south-west corner, unless noted.

**History: experiments 1 to 8 were measured on 10 December 2026**, before sound could bend (v0.4.0), before the fathometer’s 30° beam (v0.4.1) and before the new noise models (v0.4.5). They prove the sensors follow the world, but some decibel and depth numbers would differ today. Proofs 19 to 26, 32 and 36 give the newer figures.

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

## The Proofing and testing suite

The suite is one developer page that holds every proofing tool as a tab. Players never see it, and it shows spoilers. It is published at krohnea.github.io/submarine-sim/proof-suite.html and linked from the front page’s “See How It Works” box. Like the game, it is one file that never connects to the internet, so a downloaded copy works offline too.

| Tab | What it shows | Use it to check |
| --- | --- | --- |
| World map | The hidden truth from above and side-on: seafloor, every vessel and its trail, wrecks, rocks missing from the chart (dashed yellow rings), the sound line between the subs, the water layers, and true numbers for everything. A **Map** menu switches between Mission 1 (wreck and rocks, no enemy) and Mission 2 (circling sub). Hovering gives the true depth beside the chart depth plus the tide. | Where things really are, true depths, tide, map edge, traffic movement |
| Sound paths | A side-on slice of the ocean along any line: how sound energy spreads from a source, the bent sound paths, the seafloor coloured by material, the layer, and the sound-speed profiles. Controls for map (Mission 1, Mission 2, Deep test), line, source depth, pitch, mission time and sea state. Click to read the loss, strongest path and travel time. | Bending, ducts, shadow and convergence zones, bounces, varying layers |
| Vessels | Every ship a map and seed builds: its class, its own values with a tick inside each class range, and what its machinery sounds like now. A Quiet box puts a submarine into its quiet state. | Vessel classes, per-ship variation, twin shafts, quiet state |
| Audio bench | Your sub and one contact (your class of sub, the enemy sub, a merchant ship or a fishing boat) in an otherwise empty ocean, with the game’s own waterfall, LOFAR and DEMON displays and sound. Buttons give the contact or your sub orders; 11 guided listening tests set up scenes for you. It remembers nothing and has no save or export: tuning and test marks are gone when the page closes. | Narrowband hums, propeller beat, Doppler, sound, layer and terrain effects |
| Tests | Every automated test, grouped by file. The list is read from the test files each time the game is built, so it is always complete. | Which checks exist for this version |

A web address can open a tab directly: add #world-map, #sound-paths, #audio-bench or #tests to the end. Switching away from the Audio bench turns its sound off.

## Proofs for features built since 10 December

Each feature below reads the same hidden world as the sensors above. I measured the numbers on 17 Dec 2026 (version 0.3.3) with a test program that drives the real game code, then checked the suite by hand in a browser. Each proof ends with steps to see it yourself.

### 9. Narrowband (LOFAR): each machine’s hum, at the right bearing

Real sonar operators find a submarine by its machinery hums: steady tones from generators and pumps. The enemy sub’s generator runs at 60 Hz (older electrics) and its pump at 210 Hz; your class uses 50 Hz. With my sub at 200 m and the enemy 11.9 km away:

| Trained on | 60 Hz line | 210 Hz line | Strongest anything else |
| --- | --- | --- | --- |
| The enemy’s true bearing (025°) | 60 Hz, 8.2 dB above background | 210.5 Hz, 4.4 dB above | (lines found) |
| 90° away from it | none | none | −1.8 dB (nothing) |
| Enemy moved to 115°, 4 km out | 19.3 dB above at 115° |  | old bearing now −1.7 dB (nothing) |

The lines appear only where the enemy really is, follow it when it moves, and grow stronger when it is closer.

**Check it yourself (Audio bench tab):**

1. Leave the default set-up: an enemy sub 3 km east of you, both at 50 m.
2. In the LOFAR display, look for bright lines at 60 Hz and 210 Hz.
3. In Listening, press **Fixed bearing** and type a bearing 90° away (for example 180). The lines fade.
4. In the Set-up tab, change the contact to **Attack sub, your class** and press **Start from this set-up**. The 60 Hz line becomes 50 Hz.

### 10. DEMON: counting propeller blades from the beat

A propeller makes noise that pulses once per blade per turn. DEMON processing measures that pulse rate. The merchant ship turns its shaft at 1.5 turns per second (90 rpm at 12 knots); its 5 blades give 7.5 beats per second. Measured from 7.1 km: **blade rate 7.5 Hz, shaft rate 1.5 Hz, ratio 5.00**, the true blade count.

**Check it yourself (Audio bench tab):** in Set-up, pick **Merchant ship**, set its speed to 12 kn and press **Start from this set-up**. After a few seconds DEMON shows a line at 7.5 per second (blade rate), and often fainter ones at 1.5 (shaft) and 15 (twice the blade rate). In Changes, give the contact **Set speed** 6 kn: as it slows, the lines move down to half, because shaft speed follows ship speed. (At the default 5 kn the lines sit at about 0.6, 3.1 and 6.3.)

### 11. Doppler: a closing ship sounds higher

A source coming toward you squeezes its sound waves; one going away stretches them. The shift is the speed divided by the speed of sound (about 1,500 m/s). The merchant ship 3 km away at 12 knots (6.2 m/s):

| Merchant’s course | Its 60 Hz hum heard at | Physics says |
| --- | --- | --- |
| Straight toward you | 60.248 Hz | 60 × 1500 / (1500 − 6.2) = 60.248 Hz |
| Straight away | 59.754 Hz | 60 × 1500 / (1500 + 6.2) = 59.752 Hz |
| Crossing | 60.000 Hz | no shift |

**Check it yourself (Audio bench tab):** in Changes, press **Drive past you** (closest 500 m) and run at 10× (it passes about 7 game minutes later). The numbers panel’s **Doppler** row shows a plus percentage marked “closing”, which flips to minus and “opening” as the contact passes its closest point; with sound on, the pitch drops at that moment. The shift is too small to see on the LOFAR display (under 1 Hz on a 250 Hz-wide screen). Listening test **Merchant ship passes ahead at 800 m** sets this up for you.

### 12. Generated sonar sound follows the simulation

The sound is made live from the same numbers as the displays: hiss for broadband noise, tones for the hums, pulsing at the blade rate, and Doppler. With the merchant at 288°:

| Situation | Merchant above background | Real-world reason |
| --- | --- | --- |
| Listening beam on it | +6.9 dB, beating at 7.53 Hz | The array’s beam gain |
| Beam 90° away | −33.1 dB (silent) | Off the beam, the array rejects it |
| Your own hiss at 4 kn vs 19 kn | 0 dB vs 33.7 dB above background | Flow noise deafens a fast sub |

**Check it yourself (Audio bench tab):** turn sound on (headphones help) and open the Tests tab inside the bench. Its 11 listening tests (own noise, the layer, hiding behind the ridge, baffles, ping and echo and more) each say what you should hear and the numbers behind it. Mark each Pass or Fail as you listen; the marks are not saved.

### 13. Civilian ships move by real rules and show at their true bearing

A merchant ship sails a shipping lane at 12 knots and turns back at its end; fishing boats wander their fishing ground at up to 8 knots, changing course often. Their noise uses published figures: the merchant measured 161.0 dB in the sonar band (NRC 2003, Table 2-3). On the waterfall, the merchant’s loudest slice was 289.5° against a true bearing of 290.3°.

**Check it yourself (World map tab):** press **300×** and watch the merchant ship run straight along its lane and turn back at the end, while the fishing boats zig-zag inside their patches. Mission 1’s map has a fishing boat working the wreck’s area, because fish gather at wrecks.

### 14. Pressure depth gauge and the tide

The depth gauge works like a real one: it measures water pressure and converts it to depth with the UNESCO formula (Fofonoff and Millard 1983), which a test checks against its published value. It reads within 0.2% of the true depth (350 m reads 349.43 m). The tide raises and lowers the sea surface by 2 m over 12.42 hours, the main lunar tide. Charts give depths at low water (“chart datum”), so true depth = chart depth + tide.

| Mission 1 | Tide | Wreck’s seafloor | Chart + tide vs true depth (open seafloor) |
| --- | --- | --- | --- |
| Start | 1.87 m, falling | 364.6 m | 318.52 + 1.87 = 320.40 m, matches |
| 3 hours later | 0.56 m, falling | 363.3 m | matches to 0.01 m |

**Check it yourself (World map tab):** pick **Mission 1** in the Map menu. Sea and weather shows the tide. Hover over open seafloor: “seafloor” equals “chart says” plus the tide. Press 300× for a minute and watch the tide fall and the numbers follow.

### 15. The chart-depth fix: the chart no longer gives away the rocks

The “Chart depth here” gauge now reads the chart (Problem 1 below). At the five uncharted rocks, true depth and chart depth now differ, as they should:

| Rock | True depth (tide 1.87 m) | Chart says |
| --- | --- | --- |
| A (5.3 km E, 13.9 km N) | 308 m | 336 m |
| B (8.4 km E, 16.8 km N) | 321 m | 359 m |
| C (6.0 km E, 17.7 km N) | 282 m | 305 m |
| D (8.0 km E, 13.2 km N) | 353 m | 386 m |
| E (4.2 km E, 16.2 km N) | 252 m | 280 m |

**Check it yourself (World map tab):** pick **Mission 1**. Hover over a dashed yellow “uncharted rock” ring: the true depth is 25 to 40 m shallower than “chart says”. Then in the game, Mission 1, the Chart depth gauge matches “chart says”, and only the fathometer finds the rock.

### 16. The edge of the operating area

The map is 24 km square. I drove my sub east at 15 knots from 23 km out: it stopped at exactly 24.000 km, flagged as at the edge, and the world logged “Your sub reached the edge of the operating area”. Turning back west frees it. In the game the panel warns 2 km and 1 km before the edge.

**Check it yourself (World map tab):** click the map near the east edge to steer there, set Speed to 25 kn and press 300×. Your sub stops at the edge and “Events” shows the message. Click back toward the middle and it moves away.

### 17. Listening sector

The narrowband display can listen across a sector instead of one 5° beam. A wider sector hears everything inside it, but loses some of the beam’s advantage: a 40° sector costs 10 × log10(40 ÷ 5) = 9 dB, the standard array-gain rule. Two tests check this. The sector is only in the game (Passive tab), not in the suite yet.

### 18. The screen layout fits the window (v0.3.5)

This is a layout check, not a sensor proof. In version 0.3.5 the open tab’s display gets the most space, and from 1280×560 up to 2560×1340 nothing scrolls. I measured the Mission 1 page in Chromium at 10 window sizes, on all 6 tabs, in both builds. At each size I recorded the display’s size in screen points and how far the page could scroll. Both builds made zero network requests.

| Window | Active scope before → after | Small chart before → after | Page scroll before → after |
| --- | --- | --- | --- |
| 1280×560 (laptop at 150% display scaling) | 160 → 350 | 371 → 256 | 167 → 0 |
| 1366×650 | 160 → 440 | 371 → 346 | 77 → 0 |
| 1366×768 | 183 → 503 | 439 → 411 | 0 → 0 |
| 1920×950 | 407 → 708 | 632 → 586 | 0 → 0 |
| 2560×915 (ultrawide) | 372 → 673 | 597 → 563 | 0 → 0 |

**Check it yourself:** open the game, start Mission 1 and open the Active sonar tab. Make the browser window narrower and shorter. When the tab is wider than it is tall, the ping controls stay beside the scope, and the page never gets a scroll bar. Firefox has not been tested yet.

### 19. Sound bends through the water layers (milestone 4, v0.4.0)

Sound no longer travels in straight lines. The game now traces a fan of 241 sound paths from each source, and each path bends by Snell’s law as the sound speed changes with depth. This is the standard ray method used by real sonar prediction programs (Jensen and others, *Computational Ocean Acoustics*; Porter and Bucker’s Gaussian beams). It replaces the old fixed 10 dB layer loss and fixed 20 dB terrain loss. Every passive sensor, the sound you hear and the active sonar all use these traced paths.

| Check | Result | Real-world rule |
| --- | --- | --- |
| Uniform water, 1, 3 and 10 km | Within 1 dB of the textbook answer | Spreading plus the surface echo (direct path and its mirror image) |
| A bending path, 30 km long | cos(angle) ÷ sound speed stays the same within 0.02 % | Snell’s law |
| Mission 2 start (you at 50 m, enemy at 250 m) | 88.8 dB lost, mostly by bouncing off the seafloor; a straight line would lose 82.9 dB | In shallow water the layer bends sound away, and the seafloor carries some back |

**Check it yourself:** open the suite’s **Sound paths** tab. Pick Mission 2 and the line “From the enemy toward your sub”. The coloured picture is sound energy from the enemy, side-on. The thin lines are individual sound paths: they curve at the layer (the dashed lime line) instead of running straight. Click anywhere to read the loss there, the strongest path and the travel time.

### 20. Shadow zones and convergence zones, on a deep-ocean test

Real deep water has a quiet “shadow zone” near the surface a few kilometres out, then a loud “convergence zone” where sound that went deep comes back up, about 55 to 70 km away. The current game maps are at most about 1,000 m deep, so this can’t happen in them. It is proven on a 5,000 m deep test slice using the standard deep-ocean sound-speed profile (Munk, 1974). Numbers are for a source and listener both at 100 m, at 300 Hz.

| Range | Loss along bent paths that never touch the seafloor | Straight-line spreading |
| --- | --- | --- |
| 5 km | 103.8 dB | 74.0 dB |
| 12 km | no path at all (shadow zone) | 81.6 dB |
| 40 km | no path at all | 92.0 dB |
| 60 km | 83.7 dB (convergence zone) | 95.6 dB |
| 65 km | 82.5 dB (convergence zone) | 96.3 dB |
| 70 km | 95.2 dB | 96.9 dB |

At 60 to 65 km the sound is about 12 dB louder than straight spreading would give. Sound that bounces off the deep seafloor partly fills the shadow, as it does in the real ocean.

**Check it yourself:** in the Sound paths tab pick **Deep ocean test**. The bright band dives from the source, curves back up and reaches the surface again around 60 km. The listener starts there: the readout shows the convergence zone.

### 21. The surface duct and the layer

When the top of the water is well mixed, sound bends back toward the surface and gets trapped there: a surface duct. A sub below the layer is then hard to hear from inside it, and the other way round. Mission 2, source at 30 m, listener 8 km away, 950 Hz:

| Listener depth | Loss |
| --- | --- |
| 30 m (in the duct) | 71.2 dB |
| 60 m | 72.2 dB |
| 100 m | 75.7 dB |
| 250 m (well below the layer) | 78.1 dB |

**Check it yourself:** in the Sound paths tab, pick Mission 2, a custom line, and source depth 30 m. Paths launched nearly flat curve back up under the dashed lime line. Click above and below the line to compare.

### 22. Seafloor bounce depends on what the seafloor is made of

Each bounce off the seafloor loses sound by the Rayleigh reflection formula, using real values for each material: mud (clayey silt) and fine sand from Hamilton’s measurements, and limestone rock including its shear waves. Loss in dB for one bounce, by grazing angle (how steeply the sound hits):

| Material | 2° | 10° | 20° | 45° | 80° |
| --- | --- | --- | --- | --- | --- |
| Mud | 0.8 | 7.6 | 12.7 | 14.1 | 14.3 |
| Sand | 0.1 | 0.4 | 0.6 | 6.9 | 8.5 |
| Rock | 1.6 | 8.7 | 16.6 | 9.4 | 4.1 |

Sand reflects almost everything below about 30° (its critical angle). Rock loses most at moderate angles, where it turns sound into shear waves. Passive listening uses these bounces too, which is why contacts in shallow water carry further than in open water.

**Check it yourself:** in the Sound paths tab the seafloor is coloured by material. On Mission 1, compare the energy picture where paths bounce off sand with where they bounce off mud: less sound carries on after the mud.

### 23. Surface bounce depends on the sea state

A rough sea scatters sound away at each surface bounce, more for high pitches (Kirchhoff’s rough-surface rule, using wave height). Loss in dB for one bounce at 10° grazing:

| Pitch | Calm | Wave height 0.4 m | 0.9 m (the missions) | 1.9 m |
| --- | --- | --- | --- | --- |
| 950 Hz | 0 | 0.08 | 0.42 | 1.87 |
| 3,500 Hz (active, low band) | 0 | 1.13 | 5.70 | 10.72 |
| 25 kHz (active, high band) | 0 | 10.72 | 10.72 | 10.72 |

The loss stops growing at 10.7 dB because a very rough surface already scatters as much as it can.

**Check it yourself:** in the Sound paths tab raise **Sea state** and watch the energy that travels by surface bounces dim, most at the higher pitches.

### 24. Terrain shadow on bent paths

A seamount in the way no longer costs a fixed 20 dB. Sound now goes around it however it can: over the crest, bouncing off the surface, or bending over the top, with a diffraction loss over the crest (the knife-edge rule, ITU-R P.526). Mission 2, two subs at 150 m, 6 km apart, 950 Hz:

| Line | Loss | Strongest path |
| --- | --- | --- |
| Through the seamount | 88.7 dB | bounces off the surface over the crest |
| Same distance, clear water | 73.4 dB | bounces off the seafloor |

The seamount costs 15.3 dB here. Behind a tall obstacle it can cost much more.

**Check it yourself:** on the suite’s **World map** tab, put the seamount between the subs. The new **Sound path** row shows the strongest path and the loss. The Audio bench’s “terrain” listening test plays the same effect.

### 25. The water changes with place and time

The water layers now come from the map’s data instead of being one fixed column, so a later map generator can fill them in. On Mission 2:

| What changes | Value |
| --- | --- |
| Mixed layer depth, west / middle / east of the map at the start | 51 / 60 / 69 m |
| Mixed layer in the middle at the start / 1 hour / 3 hours (wind mixing) | 60 / 64 / 72 m |
| Surface warming at 19:00 / 14:00 next day (afternoon effect) | 0 / 0.8 °C |
| Sound speed at the surface vs 10 m down, 14:00 | 1,512.5 vs 1,511.0 m/s: sound bends down, so the surface duct breaks up |

The afternoon effect is a real sonar problem that crews plan around (Urick, *Principles of Underwater Sound*).

**Check it yourself:** in the Sound paths tab, move the **Mission time** slider from evening to afternoon. The sound-speed profiles picture changes and the duct near the surface weakens.

### 26. Reverberation on pings

A ping now comes back from more than targets and the seafloor. Waves (Chapman and Harris’s surface scattering rule), sea life and the seafloor scatter some of it back, so the scope shows a haze that is strongest close in and fades with range. The sea life sits in the deep scattering layer, which rises at night and sinks by day, as in the real ocean: 80 m at midnight, about 290 m at dawn and dusk, 400 m at noon. In the automatic test, cells close to the sub are more than 3 dB brighter with reverberation than without it.

**Check it yourself:** in the game, ping on Mission 1 and look at the scope near the centre: it now has a speckled haze that version 0.3.5 didn’t show. Switch to the high band and narrow beam to cut it down.

### Speed of the new physics (measured 17 Dec 2026)

The traced paths are kept and only traced again when a vessel moves more than 75 m or 2 % of the range, or after 30 game seconds. Measured in headless Chromium, 16× speed, window 1366×768, auto ping on:

| Mission | Before (v0.3.5): average / worst frame | After (v0.4.0): average / worst frame |
| --- | --- | --- |
| Mission 1 (pinging) | 66.9 / 99.9 ms | 73.0 / 150 ms |
| Mission 2 | 16.7 / 16.8 ms | 16.7 / 16.8 ms |

Mission 1 already ran at about 15 frames a second before this change, because of pinging at 16×. Each ping now takes about 90 to 175 ms to work out (it was 26 to 117 ms). Firefox has not been measured yet.

### 27. Every ship is built from its class, within real ranges (milestone 4, v0.4.1)

Each kind of vessel is now a class with published ranges: loudness, shaft speed per knot (or a constant shaft speed for a controllable-pitch propeller), blade count, engine cylinders, generator hum. Each ship in a mission gets its own values inside those ranges, picked from the mission seed and its name, so the same seed always gives the same ships. Sources (McKenna et al. 2012; the US National Research Council’s *Ocean Noise and Marine Mammals*, 2003; engine-maker and ship studies) are listed in the in-game **Database**. Measured on Mission 2 with three seeds:

| Seed | Enemy sub loudness at 5 kn | Enemy pump hum | Ferry’s two shaft rates |
| --- | --- | --- | --- |
| 1 | 134.3 dB | 210.2 Hz | 2.000 and 2.039 Hz |
| 2 | 135.2 dB | 212.5 Hz | 1.905 and 1.931 Hz |
| 3 | 134.4 dB | 205.4 Hz | 1.843 and 1.862 Hz |

The new twin-shaft ro-pax ferry (Mission 2) turns its two shafts 1 to 2 % apart, so DEMON shows two sets of propeller lines. The 1 to 2 % gap is an assumption: real twin-shaft ships are never perfectly matched, but I found no published figure. A container ship now sails Mission 1’s westbound lane.

**Check it yourself:** open the suite’s **Vessels** tab, pick a map and change the seed. Each card shows the ship’s own values with a tick inside the class range. In the game, press **Database** (or I) to see every class and its sources.

### 28. A submarine can go quiet

A real submarine rigged for quiet switches off machinery it can do without. A class marks which hums can be switched off. In the quiet state the enemy’s pump hum disappears, its generator hum stays, and its machinery noise floor drops by exactly 6 dB (the 6 dB is an assumption). The game’s Mission 2 enemy never goes quiet yet: that comes with enemy behaviour in later missions.

**Check it yourself:** in the **Vessels** tab, tick **Quiet** on the enemy sub and press **Sound now**: the pump line goes and the floor drops.

### 29. Contact trackers follow the real trace

**New contact** (or T) puts a tracker on the waterfall cursor. Each sweep it averages the last 5 sweeps, looks within ±4° of the last bearing, and needs the trace 3 dB above the local background (the median of ±15° around it). It calls the contact lost after 60 s without it. On the faint Mission 2 enemy, below the layer, the tracker followed it for 18 minutes through a 90° turn, recording 541 bearings, never more than 0.14° from the true bearing. A tracker started on empty water gives up and says lost.

**Check it yourself:** in Mission 2, click a trace on the waterfall and press **New contact**. Open the side panel’s **Contacts** view: the bearing updates as the trace moves. Compare with the enemy’s true bearing on the suite’s **World map**.

### 30. Target motion analysis: why you must turn

Passive sonar gives only bearings. On one steady leg, a target at half the range moving at half the relative speed gives exactly the same bearings, so range can’t be known. After you turn, that wrong answer stops fitting. The automatic test proves it with exact bearings: on one leg both answers fit within 0.01°; after a turn the wrong one misses by more than 3°. On the real game enemy after two legs, the true track fits within 2° and the half-range answer misses by more than 4°. The **Plot** tab shows the bearings over time, your solution’s line, the average miss and the number of legs. A solution is drawn solid on the chart once it fits within 1.5° over two legs.

**Check it yourself:** track the enemy, open **Plot**, and set range, course and speed until the line runs through the dots. Then check your answer on the suite’s **World map**, or in the Debrief.

### 31. The Debrief shows the truth beside your chart

After a mission the Debrief switches between **Your chart** (the chart, where you thought you were, your bearing lines, contacts, plotting marks and reports) and **True map** (the real seafloor, optionally by bottom type, rocks missing from your chart, wrecks and every vessel’s real track, with your plot drawn faintly on top). A timeline replays the mission from the world’s own records (every vessel every 10 s, and your estimated position every 10 s). For each contact it says which vessel it really was, by comparing the tracker’s bearings with the true bearing to every vessel at the same moments: a match needs a typical miss of 3° or less. In a test run, a contact on the ferry was named “Ferry (bearings within 0.4°)”; a made-up contact pointing 100° away from anything was named as nothing. Ships beyond the operating area show at its edge with their distance off the map. Nothing is saved.

**Check it yourself:** finish a mission. Switch between the two maps, drag the timeline, and read **Your contacts**.

### 32. The fathometer hears a 30° beam, like a real echo sounder

The fathometer used to read one point straight under the keel. A real single-beam echo sounder spreads its ping in a cone and shows the distance to the **nearest** echo anywhere in it. Ours now does the same, with a 30° beam (real navigation sounders use 6° to 35°; a Furuno FE-700 is 35° at 50 kHz and 6° at 200 kHz, and a 0.25 m transducer at our 12 kHz gives about 30° by the IHO rule beam width ≈ 60 × wavelength ÷ diameter). The beam hears a circle of seafloor about 0.54 × the water under the keel across (`src/sensors/fathometer.ts`).

Measured with the suite’s new **Fathometer** tab on Mission 1’s map:

| Where the sub is | Straight down | Fathometer reads | Nearest echo |
| --- | --- | --- | --- |
| Beside the wreck, 25 m off its side, 150 m of water | 149.8 m | 140.0 m | the wreck, 26 m to the side |
| On the flank of an uncharted rock | 149.6 m | 148.5 m | the rock’s up-slope side, 20 m away |
| On the steepest slope | 257.9 m | 227.4 m | the shallow side, 52 m away |
| On the flattest bottom | 30.9 m | 30.9 m | straight down |

So the sounder warns of the wreck or a shoal before you are over it, and on a slope it reads the shallow side, as real ones do. It still reads only the true seafloor, never the chart. One sounding costs about 0.03 ms of computer time.

**Check it yourself (Fathometer tab):** pick a preset; the top view shows the footprint circle and the lime dot where the nearest echo came from, and the numbers compare straight down with the reading. Click the top view to move the sub.

### Speed with the new gameplay (measured 17 Dec 2026)

Two more ships and the trackers added no measurable cost. Headless Chromium, 16× speed, window 1366×768, 20 seconds each, two runs:

| Mission | v0.4.0: average / worst frame | v0.4.1: average / worst frame |
| --- | --- | --- |
| Mission 2 (listening) | 16.7 / 16.8 ms | 16.7 / 33.4 ms (one late frame in 20 s) |
| Mission 1 (auto ping) | 91 / 233 ms | 85 to 91 / 183 to 233 ms |

This machine was busier than on the earlier measurement, so the Mission 1 numbers are higher than in the table above for both versions. Game file size: Lite 217 → 272 KB, Standard font 315 → 370 KB.

### 33. Keyboard controls: every action from either hand or the number pad alone (v0.4.2)

The keys are one list in the code (`src/game/keymap.ts`), so the key handler, the hover text, the Esc menu’s Controls card and the tests all read the same thing. On 18 Dec 2026 I played both missions in a test browser (Chromium, 1366×768) pressing only keys, never the mouse. 26 of 26 checks passed:

| What I did, keys only | Result |
| --- | --- |
| Number pad only: picked Mission 1, started it, Num 8 engine, Num 6 course, Num 3 depth, Num 5 ping | All worked; ping counter showed 1 sent |
| Keyboard pointer (Num /) onto the scope, Num 0 to click an echo, then Pin echo and Report | Scope cursor “050°, 0.83 km”; report made (“nothing confirmed there”) |
| Num − opened the Esc menu | Game clock stood still while it was open (paused) |
| Esc menu → Missions → Mission 2, using Num 2 to move and Num 0 to press | Mission 2 briefing opened (it asks twice, as designed) |
| Num 7 / Num 1 moved the sonar cursor; Num 0 marked; Num Enter made contact S-1 | All worked |
| Listening sector without dragging: Start Sector at Cursor, move cursor, press again | “354° to 000° (6° wide)” |
| Pointer on the LOFAR display, Num 0 | Frequency cursor “133.8 Hz” |
| Left-hand set (W A R Q G T V, 7, Z) and right-hand set (I J Y U ; P /, 1) | Every key did its job |
| Keyboard Shortcuts: Off, then S S | Engine order unchanged; Esc still opened the menu |
| Tab to Ping, then Space | Space pressed Ping (normal web behaviour), it did not pause |

No errors in the browser console. The game file grew by 21 KB (Lite 278 → 299 KB, Standard font 376 → 397 KB), mostly the new Manual text. The key handler only runs on a key press, so it adds nothing to the frame time.

**Not checked by me:** Firefox (only Chromium is available here). In Firefox, check that **/** (right-hand Next Display Tab) changes tab instead of opening Firefox’s quick-find bar, and that the number pad works with Num Lock on and off.

**Check it yourself (in the game, not the suite):** press **Esc** and open **Controls: every key**. Put the mouse aside and play with only the number pad: Num − menu, Num / pointer, Num 0 clicks.

### 34. Dark and light mode: every colour measured (v0.4.3)

Every visit starts dark. **Start in Light Mode**, under **Take command** in the briefing, switches the panels, buttons, charts, Plot and Debrief to a paper-chart look: shallow water tinted blue, deep water white, as on printed nautical charts. The sonar screens and instrument faces stay dark in both modes, as real consoles do. The choice is never saved, and the game doesn’t read the computer’s own dark/light setting.

Contrast is measured the way WCAG 2.2 does it (1:1 = no difference, 21:1 = black on white). Level AA needs 4.5:1 for text and 3:1 for lines and symbols. Measured 18 Dec 2026 from the colours in the code:

| What | Needed | Dark mode | Light mode |
| --- | --- | --- | --- |
| Dimmest page text (worst of ink, muted, lime, coral, teal, amber on any panel) | 4.5:1 | 6.2:1 | 5.3:1 |
| Text on a lime button / a coral warning | 4.5:1 | 12.7 / 7.4:1 | 7.0 / 6.2:1 |
| Weakest chart symbol on the palest water | 3:1 | 1.0 to 2.3:1 (unchanged from before) | 3.2:1 |
| Network requests while playing | 0 | 0 | 0 |

Dark mode looks as before: comparing screenshots of the Chart and Helm tabs before and after, 61 and 22 pixels changed out of 1.8 million (slightly brighter grid labels). The game file grew by 4.7 KB.

**Colour blindness.** I simulated the three main kinds (Machado, Oliveira and Fernandes, 2009). For red-green colour blindness, lime and coral look almost alike, and so do sand and coral. Every chart symbol is also told apart by shape or label (bearing lines with a dot, a ringed cross for the report pin, a shape for each plot mark, S-1 labels, ship names), so nothing relies on colour alone (WCAG 1.4.1).

**Known, not changed yet:** in dark mode, lines over the palest shallow water on the chart are below 3:1. That was already so before this update; it is to be discussed.

**Not checked by me:** Firefox (only Chromium is available here).

**Check it yourself (in the game):** start a mission, tick **Start in Light Mode** under **Take command**, and look at the Chart, Plot and Helm tabs. Open **Briefing** and clear **Light Mode** to switch back.

### 35. The Manual’s pictures are drawn by the real simulation (v0.4.4)

The Manual now has 11 pictures, and none is a stored image. When a player opens a topic, the game builds a small made-up sea (`src/manual/figure-scenes.ts`), runs the real simulation for a few seconds to 5 minutes of game time, and draws it with the same display code the game screens use (`src/game/manual-figures.ts`): waterfall, LOFAR, DEMON, scope and fathometer, plus the suite’s water-layer chart and Sound paths painting (now shared as `src/ui/sound-field.ts`). The absorption chart, sonar budget and baffles sketch are drawn from the game’s own formulas and numbers. The made-up seas never use a mission map, so no picture gives away a target.

Measured in Chromium (18 Dec 2026):

| Picture | What the simulation gave | Caption says |
| --- | --- | --- |
| Waterfall | Carrier bearing 040 → 090 → 130 over 5 min; boat holds 315° | Streak leans fastest at closest approach; boat’s stays straight |
| LOFAR / DEMON (fishing boat, 3 km) | Lines near 16, 50 and 76 Hz; DEMON 3.9 and 15.6 Hz | 4-bladed propeller (15.6 ÷ 3.9) |
| Layer (3.5 kHz, source 30 m) | 70 dB lost at 6 km in the duct, 83 dB at 200 m | Shadow zone 10-15 dB quieter |
| Deep ocean (300 Hz) | Loudest near-surface point about 57 km out | Convergence zone 55-60 km |
| Sonar budget (boat, 4 km) | Source 127 − loss 70 + gains 41 − noise 90 = +8 dB | Shows on the waterfall |

Each picture takes 0.3 to 1 second to draw the first time its topic opens, then stays. The pictures add about 17 KB to each game file. Eight tests (manual-figures, 50-57) re-run each scene and fail if a caption’s facts stop being true.

**Fixed in v0.4.6 (21 Dec 2026):** a big ship no longer floods the LOFAR display; see proof 37.

**History (18 Dec 2026, v0.4.4). Found while doing this, not changed then:** a big ship within about 15 km makes the whole LOFAR display glow, hiding its own lines; the Manual’s LOFAR picture uses a lone fishing boat for that reason.

**Not checked:** Firefox (not available here).

**Check it yourself:** open the Manual (Manual button), pick The Real Science, open How Sound Bends: two side views draw. Compare the shadow-zone picture with the suite’s Sound paths tab.

### 36. Ship and sea noise follow their published sources (v0.4.5)

A source audit (now the Sources tab of the working doc “Sources and Proofs”) checked every number behind the game. Two noise models were changed, approved on 21 Dec 2026:

| What | Before | After | Source now |
| --- | --- | --- | --- |
| How ship noise grows with speed | +50 dB per tenfold speed (no source) | +60 dB per tenfold speed | JOMOPANS-ECHO model, MacGillivray & de Jong (2021), J. Mar. Sci. Eng. 9(4):369, from Ross (1976) |
| Civilian ships at 5 kn reference | Bulk 142, container 130, ferry 130, fishing 131 dB | 138.2, 123.6, 124.1, 128.8 dB | Same measured levels at measured speeds (NRC 2003, McKenna 2012); machinery floors unchanged |
| Sea noise at 1 kHz, sea state 3 | 61.5 dB (Knudsen 1948, any depth) | 62.6 dB at 100 m, 60.7 dB at 1,000 m | Hildebrand et al. (2021), J. Acoust. Soc. Am. 149(6):4516, Table IV |
| Sea noise across pitch | −17 dB per tenfold pitch down to 500 Hz | −15 dB above 1 kHz, flat below 400 Hz | Hildebrand et al. (2021) |

Measured on a scripted route (same 1 h 50 min path in each mission, seed 42, a reading every 20 s; “heard” = signal excess above 0 dB):

| Contact | Before | After |
| --- | --- | --- |
| Mission 2 opposing sub: heard / farthest / average excess | 31% / 13.9 km / −4.8 dB | 23% / 13.7 km / −6.6 dB |
| Mission 2 merchant / ferry heard | 84% / 51% | 84% / 51% |
| Mission 1 container ship: heard / farthest | 89% / 24.0 km | 67% / 20.5 km |
| Sea noise across the passive band (average) | 95.7 dB | 96.2 dB |
| Own noise raising the background (average) | 5.8 dB | 6.7 dB |

The opposing sub is about 1.8 dB harder to hear on average: about 0.5 dB from louder sea noise at the sub’s usual 50-150 m depth, the rest from your own boat being louder at 8 and 12 kn. The Mission 2 playthrough test still wins.

**Simplified:** the 2021 model’s exact shape between 400 Hz and 1 kHz and above 10 kHz needs coefficients the paper does not print in readable form, so those stretches use the straight −15 dB slope. Listening depth is held between 100 m and 1,000 m, the model’s two table depths.

**Check it yourself:** in the suite’s World map tab, the environment read-out shows the sea noise at 1 kHz. In the game, speed up from 4 to 12 kn and watch “Sonar deafened by” rise.

### 37. A loud ship no longer floods LOFAR (v0.4.6)

A big ship’s hiss covers every pitch, so it used to light up the whole LOFAR display. The game now compares each pitch with those up to 12 Hz either side and removes that background (`src/sensors/normalizer.ts`). The method is the two-pass split window, described in [Lampert 2010](https://bmva-archive.org.uk/theses/2010/2010-lampert.pdf) and used on military sonar recordings by [Fernandes et al. 2022](https://mdpi.com/2072-4292/14/11/2648/htm). The 12 Hz width and 1 Hz gap are our own choice.

Measured on 21 Dec 2026 with the beam on each ship (random seed 5, average of 20 lines). “Before” is v0.4.5. “Bright” is the share of the display at least half bright:

| Ship and range | Background before → Evened | Bright before → Evened | 60 Hz line above background, before → Evened |
| --- | --- | --- | --- |
| Mission 1 merchant, 4.6 km | 21.5 → −0.3 dB | 100% → 1.2% | 11.4 → 11.5 dB |
| Mission 1 container ship, 8.9 km | 8.6 → −0.2 dB | 100% → 1.2% | 12.0 → 12.1 dB |
| Mission 2 merchant, 7.1 km | 8.5 → −0.3 dB | 100% → 1.2% | 10.7 → 10.9 dB |
| Mission 2 merchant, 3.4 km | 12.3 → −0.3 dB | 100% → 1.2% | 11.8 → 11.8 dB |
| Mission 2 opposing sub, 12.3 km | 0.1 → −0.1 dB | 1% → 0.7% | 12.8 → 12.7 dB |

- **What the sonar hears is the same.** Ship loudness, sound paths and sea noise did not change. The opposing sub’s lines are within 0.2 dB of before.
- **A small cost:** a big ship’s two strong lines below 11 Hz (blade rate and engine firing) sit close together, so each dims the other by up to about 3 dB. They are still more than 15 dB above the background.
- **One change to the Raw view:** a ship’s hiss now flickers like the random noise it is. Before, a loud ship’s hiss was drawn perfectly smooth.
- **Gain and Contrast** change only the colours. Gain runs from −30 to +12 dB and Contrast from 0.5× to 3×. They go back to normal when the page closes; nothing is saved.

**Closed in v0.4.8 (proof 39):** the game also added a 10 dB averaging gain to a ship’s hiss and tones, with no source behind it.

**Not checked:** Firefox (not available here).

**Check it yourself:** in the suite’s Audio bench tab, set the contact to **Merchant ship** at 12 kn, start, and switch LOFAR between **Raw** and **Evened**.

### 38. The Manual cites its sources, two levels deep (v0.4.7)

The Manual now links in two steps: **How to Play** and **Running a Sub** point to the science behind each topic, and **The Real Science** points to the published sources. Everything comes from one shared list, `src/sources/sources.ts`, so the Manual and the contact Database can’t disagree.

| What | Count in the v0.4.7 game file |
| --- | --- |
| Numbered footnotes in The Real Science | 56 |
| “Science” buttons from How to Play and Running a Sub | 31 |
| Sources listed in the Sources tab, each with full citation, where to find it, how the game uses it, changes made for gameplay, status and “Cited in” buttons | 42 (27 verified, 5 weak, 10 not opened yet) |
| Manual topics in all (57 written topics plus one per source) | 98 |

- **Numbering** follows the order The Real Science first cites a source, so source 1 is the first one you meet. Sources nothing cites yet come last.
- **Every jump is a button inside the page,** never a web link. Web addresses are shown as plain text, so the game still makes no network calls. A **Back** button returns you to where you were.
- **A typo can’t go live:** an unknown source name or topic title stops the build (test 64).
- **The 1986 contrast study** (DiVita, US Navy Submarine Medical Research Laboratory) is now cited in the LOFAR topic: 12 submarine school students found targets on a simulated waterfall equally well at high and low contrast.
- **Size:** each game file grows by 58.8 KB (lite 334.1 → 392.9 KB, standard font 432.0 → 490.8 KB, measured against the live v0.4.6 build). About 42 KB of that is the Sources tab.

Measured in Chromium (22 Dec 2026), lite build:

| Check | Result |
| --- | --- |
| Footnote in Doppler opens its source in the Sources tab | Passed |
| Back returns to Doppler | Passed |
| “Science” button in How to Play opens the right Real Science topic, and its “Linked from” button comes back | Passed |
| Searching “thorp” finds the topic and the source, and a footnote works from the search results | Passed |
| Database: 11 source numbers, each opens the Manual at that source | Passed |
| Page errors / network requests | 0 / 0 |
| Phone width (sideways overflow) | 0 px |

**Not checked:** Firefox (not available here).

**Check it yourself:** in the game, open the Manual, pick The Real Science, open Doppler and press a small number button: the Sources tab opens at that source. Press **Back**. In How to Play, open a topic and press its **Science** button at the end. Press the Database button at the top and press a number in a class’s Sources row. The suite’s Manual tab will show the same Manual once it is published.

### 39. LOFAR’s gain follows its source (v0.4.8)

LOFAR used to add a tuned 10 dB “averaging gain” to every tone and to a ship’s hiss. No source supports that. Tones now gain 3 dB, because LOFAR’s pitch slices are half a hertz wide and each halving of the slice width lifts a tone 3 dB above the noise ([Smith 2011](https://ccrma.stanford.edu/~jos/sasp/Processing_Gain.html)). A ship’s hiss is noise too, so it gains nothing. Averaging over time only steadies the background, which the game already shows as a small 1.5 dB flicker.

Measured on 22 Dec 2026 with the game’s own sonar on one scripted 80-minute route per mission (random seed 5, a reading every 2 minutes, 30 lines each). “Readable” means the line averages at least 2 dB on the Evened display over one minute:

| Line | Average height, before → now | Readable, before → now |
| --- | --- | --- |
| Mission 2 opposing sub, generator (60 Hz) | 16.6 → 10.2 dB | 100% → 100% |
| Mission 2 opposing sub, pump (211.6 Hz) | 11.4 → 5.8 dB | 100% → 98% |
| Mission 2 opposing sub, blade rate (3.3 Hz) | 6.4 → 2.4 dB | 98% → 44% |
| Mission 2 merchant, generators (60 Hz) | 11.0 → 11.0 dB | 100% → 100% |
| Mission 2 ferry, diesel (38 Hz) | 5.9 → 3.6 dB | 93% → 66% |
| Mission 2 fishing boat 1, engine (77.8 Hz) | 7.1 → 2.6 dB | 100% → 90% |
| Mission 1 fishing boat 1, generator (50 Hz) | 4.4 → 1.4 dB | 100% → 29% |
| Mission 1 fishing boat 2, engine (76.5 Hz) | 9.4 → 4.1 dB | 100% → 100% |
| Mission 1 container ship, generators (60 Hz) | 12.6 → 12.1 dB | 100% → 100% |

- **The Raw view floods less.** The Mission 2 merchant lifts the Raw background 5.0 dB on average, down from 12.0. A ship within about 5 km can still flood it: the Mission 1 merchant at 4.9 km lifts it 11.2 dB, down from 20.9.
- **Quiet vessels are clearly harder at long range.** 2 dB is a generous cutoff: in a side-by-side browser check, a fishing boat’s engine line that used to be plain was only a faint trace.
- **Nothing else changed.** The waterfall, the headphones, DEMON, ship loudness and sound paths are as before.

- **The Manual’s LOFAR picture has a new scene.** At 3 km the boat’s 50 Hz line had become too faint to see, though the caption named it. The boat now closes from 3 km to 2 km, and a test checks that all three lines average at least 5 dB in the picture (measured: 16.7, 6.0 and 12.2 dB).

**Closed in v0.4.9 (proof 41):** DEMON had its own tuned 10 dB gain with no source.

### 41. DEMON’s line strength follows its sources (v0.4.9)

DEMON used to add a tuned 10 dB to every line. It now works out each line from how deeply the ship’s hiss pulses, the ship’s share of all the noise in the beam, and how narrow DEMON’s 0.1 Hz slices are:

line height = 20 log(pulse depth) + 20 log(ship’s share of the noise) + 44.3 dB

This is worked out from Parzen and Shiren 1954, an analysis of detecting pulsing noise. [Vishnu and Chitre 2017](https://arl.nus.edu.sg/wp-content/publications/Hari2017_RobustEstimation.pdf) agree that faint pulsing noise fades with the square of the signal-to-noise ratio. A test also runs a full DEMON analysis on made-up pulsing noise and gets the same line height within 1.5 dB.

Measured on 22 Dec 2026 with the game’s own sonar on one scripted 80-minute route per mission (random seed 5, a reading every 2 minutes, 30 lines each). “Readable” means the blade-rate line averages at least 2 dB over one minute, which is a generous cutoff:

| Blade-rate line | Average height, before → now | Readable, before → now |
| --- | --- | --- |
| Mission 2 opposing sub | 2.0 → 2.8 dB | 51% → 73% |
| Mission 2 merchant | 29.0 → 34.9 dB | 100% → 100% |
| Mission 2 ferry | 15.6 → 19.2 dB | 100% → 95% |
| Mission 2 fishing boat 1 | 1.0 → 0.3 dB | 17% → 0% |
| Mission 2 fishing boat 2 | 2.2 → 1.1 dB | 39% → 24% |
| Mission 1 merchant | 24.1 → 23.7 dB | 100% → 76% |
| Mission 1 container ship | 30.4 → 37.4 dB | 100% → 100% |
| Mission 1 fishing boat 1 | 6.9 → 7.8 dB | 88% → 61% |
| Mission 1 fishing boat 2 | 3.6 → 2.7 dB | 66% → 32% |

- **Ships now mask each other on DEMON.** A louder ship on the same bearing weakens a quieter one’s beat. Before, they didn’t affect each other.
- **Nothing else changed.** The waterfall, the headphones, LOFAR, ship loudness and sound paths are as before.

**Still unproven:** the pulse depths (0.2, or 0.6 when cavitating), the shaft line being 10 dB weaker than the blade line and the second harmonic 6 dB weaker are tuned, with no measured source yet. A 0.1 Hz slice really needs 10 seconds of sound, but the game draws a finished line every 2 seconds.

### 42. Colour palettes: all 8 looks measured (v0.4.11)

The Briefing's **Palette** list, under **Start in Light Mode**, recolours everything, sonar screens and the Manual's pictures included: **Standard** (as before), **Grayscale** (every colour turned into a grey of the same brightness), **Cool Blue** (a matter of taste, no realism claim) and **High Contrast** (for colour-blind players). Each works in dark and light mode. Every visit starts dark on Standard; nothing is saved.

High Contrast uses [Okabe and Ito](https://jfly.uni-koeln.de/color/)'s colour-blind-safe hues (RGB values from [Wong 2011](https://doi.org/10.1038/nmeth.1618)), each made lighter or darker only as far as needed for 7:1 text, and the [cividis](https://doi.org/10.1371/journal.pone.0199239) colour map on its sonar screens. Contrast is measured as [WCAG 2.2](https://www.w3.org/TR/WCAG22/) defines it; colour blindness is simulated with [Machado, Oliveira and Fernandes 2009](https://doi.org/10.1109/TVCG.2009.113). Separation is the CIE 1976 colour difference (ΔE) between the four accent colours (orders, contacts, caution, danger): about 2 is just noticeable, above 10 clearly different. Measured 22 Dec 2026 from the colours in the code:

| Look | Weakest text (AA needs 4.5:1) | Weakest chart symbol on water (needs 3:1) | Worst separation, any kind of colour blindness |
| --- | --- | --- | --- |
| Standard dark / light | 6.2 / 5.3:1 | 1.0 (14 weak spots) / 3.2:1 | 8 / 4 |
| Grayscale dark / light | 6.2 / 5.3:1 | 1.0 (14) / 3.3:1 | 0 to 4 (no colour, on purpose) |
| Cool Blue dark / light | 6.4 / 5.3:1 | 1.8 (6) / 3.2:1 | 19 / 6 |
| High Contrast dark | 7.0:1 (AAA) | 4.5:1 | 31 red-green, 10 blue-yellow |
| High Contrast light | 7.0:1 (AAA) | 4.5:1 | 10 red-green, 9 blue-yellow |

- **Standard is unchanged:** screenshots of the Helm tab and the Manual's waterfall picture, in dark and light mode, match v0.4.9 exactly (0 pixels differ).
- **Switching mid-mission works:** the waterfall and LOFAR history and the Manual's pictures redraw in the new colours.
- **0 network requests** while playing and switching. Each game file grew by about 19.5 KB.

**Known, not changed yet:** dark Standard, Grayscale and Cool Blue charts have weak spots on the palest shallow water (on hold until all looks have been played).

**Not checked by me:** Firefox (only Chromium is available here).

### 43. The Manual’s seafloor bounce picture, and marks on claims with no source yet

The Real Science topic “Bounces off the Seafloor and Surface” now has a twelfth live picture. The game traces one made-up sea twice with its own sound model (`traceEnergyGrid`, the same code the sonar uses): 120 m deep, flat, a source 90 m down sounding at 1 kHz across 8 km. The top copy has a sand floor and the bottom copy a mud floor (`bouncePicture` in `src/manual/figure-scenes.ts`). Nothing else differs. Mud absorbs more at every bounce, so the sound over mud fades sooner.

Measured with the game’s code on 23 Dec 2026 (v0.4.12), averaged over depths 20 to 100 m:

| 4 km from the source | Loss (dB) |
| --- | --- |
| Over sand | 68.9 |
| Over mud | 77.4 |
| Mud quieter by | 8.6 |

Test 56 fails unless mud is 7 to 11 dB quieter there, so the caption’s “about 9 dB” stays true. The picture stops at 8 km on purpose. Farther out only the shallowest paths survive over either floor, because they bounce below the critical angle and lose almost nothing (“mode stripping”), so sand and mud end up nearly equally loud (about 91 dB) and the contrast disappears.

Claims without a source are now marked in the Manual. A claim with no source yet ends in a dashed **?** button instead of a numbered footnote. It opens **Not Sourced Yet** at the end of the Sources tab, which explains the mark and has a button back to each topic that holds one. There are 10 marks in 9 topics: the 2.5° per second rudder rate, the afternoon warming figures, the ridge-crossing formula, the rock shear formula, the ferry’s shafts 1 to 2% apart, the 6 dB quiet-state drop, LOFAR’s Evened settings, DEMON’s pulse depths and line strengths, the scattering layer’s figures, and the seawater density formula. Test 67 checks that every mark jumps there and that the list names every marked topic. When a source is found, the mark becomes a footnote.

- **Follows the palette:** in Chromium both canvases redraw on each of the four palettes (Standard, Grayscale, Cool Blue, High Contrast), in 0.6 to 0.9 s the first time the topic opens.
- **0 page errors and 0 network requests** in the game file while opening the picture, pressing a **?** and going back.
- Each game file grew by 6,086 bytes over v0.4.11 (lite 438,981 to 445,067 B; standard font 539,223 to 545,309 B).

**History (v0.4.12):** on High Contrast the orange “Over sand” and “Over mud” labels sat on yellow near the source and were hard to read. The other pictures’ source dots share that colour.

**Fixed in v0.4.13:** the labels were hard to read on every palette, not only High Contrast, because a source sits in the loudest, brightest part of every colour map. Label text is now light on a dark plate; dots take the palette's coral with a dark ring. Measured in Chromium on 23 Dec 2026 (label text against the colour under it, WCAG 2.2 contrast ratio; 4.5:1 is the minimum for text):

| Palette | v0.4.12 | v0.4.13 |
| --- | --- | --- |
| Standard | 2.1:1 | 9.9:1 |
| Grayscale | 2.1:1 | 9.9:1 |
| Cool Blue | 2.1:1 | 10.0:1 |
| High Contrast | 2.0:1 | 15.8:1 |

The v0.4.12 figures compare the label colour with the brightest colour inside its box; the v0.4.13 figures compare the light text with the plate behind it. The suite's Sound paths tool uses the same drawing code, so its “source” label changed the same way. The distance labels along the top and side of these pictures are still faint over the loudest colours.

**Check it yourself:** open the Manual, The Real Science, *Bounces off the Seafloor and Surface*, then switch the Palette list in the Briefing; the “Over sand” and “Over mud” labels should read clearly on all four.

**Not checked:** Firefox (the container has Chromium only).

**Check it yourself:** open the Manual, go to **The Real Science**, open **Bounces off the Seafloor and Surface** and compare the two strips 4 km out. Then press any dashed **?** (for example in **Where Ship Noise Comes From**) and use the buttons under **Marked in** to jump back.

## What is simplified or scripted

Nothing the sensors show is invented, but some of the physics underneath is simplified for this early stage. Each simplification below is deliberate, written down in the code, and could be made more realistic later.

| Area | How it works now | How the real ocean differs |
| --- | --- | --- |
| Enemy behaviour | **Scripted.** The enemy follows a fixed circle on autopilot. Its movement and noise are simulated physics; its decisions are not. | A real crew reacts, sprints, drifts, and listens back. |
| Sound paths | Since v0.4.0 sound bends through the layers along traced paths (proofs 19 to 26). The paths are traced in a flat slice between the two ends, so sound bending sideways around an island is not included. | Real sound also bends sideways a little, and the water changes in more detail than the map holds. |
| The thermocline (layer) | Since v0.4.0 no fixed loss: the layer bends the traced paths, and its depth varies by place and time (proof 25). | Real layers also have small ripples (internal waves) that make sound flicker. Not simulated. |
| Terrain shadow | Since v0.4.0 sound goes over or around obstacles along bent and bounced paths, with a diffraction loss at the crest (proof 24). | Real diffraction is more detailed than the knife-edge rule. |
| Sonar gains | Single tuned numbers for how well the arrays pick out one direction and dig signals from noise. | Real values depend on the exact array, pitch and processing. |
| Echo range | Each echo is placed at its true distance. The scope's reveal uses 1,500 m/s. | A real sonar converts echo time to range using an assumed sound speed, so ranges can be off by a percent or two. |
| Echo snapshot | Echoes are worked out at the moment of the ping, then revealed at the speed sound would return. | The target keeps moving for the few seconds the echo is in flight (a few metres at most here). |
| Fathometer | Hears a 30° cone and reads the nearest echo in it, with no measurement error. | Real echo sounders have small errors and miss very narrow features. |
| Hearing pings | Every ping is recorded as a loud sound in the world, but nothing listens for it yet. | The enemy would hear your pings. Planned for later. |
| Machinery hums | The world already gives each sub its own hums (50 Hz vs 60 Hz electrics, pumps, blade rate), and since milestone 3 the narrowband (LOFAR and DEMON) displays show them (proofs 9 and 10). | Real sonars pick these out the same way, with narrowband processing. |
| Own-ship gauges | Read your sub's true heading, depth and speed directly. | This is realistic: a real sub's own instruments measure these accurately. Only position is uncertain, and that is simulated (dead reckoning drift). |

## Problems found, and what I couldn't check

**History: both problems below are fixed**, as reported in the v0.3.3 update of 17 December 2026. See proof 15 (chart depth) and proof 16 (map edge). The original reports are kept as written.

I changed no game code. These are reported for you to decide on.

Decision (11 Dec 2026): both problems are on the list for a future update, not fixed now.

### Problem 1: "Chart depth here" gives away the hidden rocks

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

In experiment 7 my sub, heading east, ended up 26.8 km east, past the 24 km edge of the map, with no warning. Beyond the edge, the seafloor simply repeats the depth at the edge. Options: a warning, an invisible wall, or a larger map.

### What I couldn't check

- **Whether it feels right to play.** Numbers can prove the sensors are honest; only you can judge if the game is fun and readable.
- **Real-world accuracy of the tuned numbers** (the sonar gains). They give the right behaviour, but I didn't compare each against a published real sonar. Since v0.4.0 the layer and terrain losses are no longer tuned numbers; they come from the traced paths.
- **Sound you'd hear through speakers.** Since milestone 3 the game makes sound from the simulation (proof 12), but I can’t listen to it. Whether it sounds right is yours to judge, with the Audio bench’s listening tests.

## Automated tests: what each one checks

The game has **186 automated tests in 28 files**, and on 23 Dec 2026 (version 0.4.13) all 186 passed. They run with `npm test`, and the website only updates when every one passes. Numbers match the suite’s Tests tab; test names are as written in the code.

### active-sonar (Mission 1 map)

| # | Test | What it checks, in plain words |
| --- | --- | --- |
| 1 | the metal wreck echoes far brighter than the mud around it | Steel reflects sound much more strongly than soft mud, so the wreck stands out on the scope. |
| 2 | a wreck dead astern does not also show up dead ahead | Each echo appears only at its real bearing, never mirrored. |
| 3 | high pitch fades with distance much faster than low pitch | Seawater absorbs high frequencies faster (Thorp’s formula), so the high band sees sharper but shorter. |
| 4 | a narrow beam only looks where it is aimed | A focused ping returns echoes only from inside its beam. |
| 5 | every ping and sounding is recorded as a sound in the world | Pinging is loud and is logged, so later the enemy can hear it. |
| 6 | the fathometer reads the true water under the keel, including over the wreck | The echo sounder measures the real seafloor (or wreck) below you: never deeper than straight down, and the wreck’s top when you are right over it. |
| 7 | the chart leaves out the uncharted rocks | The player’s chart is an old survey that misses the hidden rocks. |
| 8 | auto ping waits for the chosen ping interval (default 30 s), a ping by hand doesn’t | Automatic pinging keeps its timer; a manual ping goes at once. |
| 9 | at 16x, auto ping on ‘echo time’ still waits 2 real seconds (32 game seconds) | At high time speed, pings can’t come so fast you can’t read them. |

### audio-bench (the Audio bench tab)

| # | Test | What it checks, in plain words |
| --- | --- | --- |
| 10 | the bench ocean holds only your sub and the one contact | No other ships leak into the bench; surface ships stay at their propeller depth. |
| 11 | ‘drive past’ puts the contact on a track that passes at the chosen distance | The shortcut really gives the closest pass you asked for. |
| 12 | ‘hide behind terrain’ finds a blocked spot, and ‘back into clear water’ a clear one | The terrain shortcuts really block or clear the sound line. |
| 13 | change commands: unique ids, and a surface ship can’t be ordered to dive | The order buttons are well formed and refuse impossible orders. |
| 14 | every listening test uses real commands and runs without error | All 11 guided tests can run start to finish. |
| 15 | listening tests: the effects the notes promise really happen | What each test says you should hear really happens in the numbers. |
| 16 | tuning knobs change the live sound settings, and the game’s values come back | Knobs change the sound at once, and the game’s own values are restored afterwards. |

### contacts (contact log, trackers, TMA and chart marks)

| # | Test | What it checks, in plain words |
| --- | --- | --- |
| 17 | a tracker follows the enemy’s faint trace through your turn, within a degree | A contact tracker locks onto the faint enemy and follows it for 18 minutes, through your own turn, never more than 1° off its true bearing (proof 29). |
| 18 | a tracker on empty water finds nothing and reports lost | A tracker started where nothing is making noise doesn’t invent a contact; it gives up and says lost. |
| 19 | contacts are numbered S-1, S-2... and numbers are not reused | Contacts get Sierra-style names in order, and a removed name is never handed out again. |
| 20 | one leg can’t tell range; a second leg can (bearings-only ambiguity) | The real reason crews turn: on one steady leg, a target at half the range fits the bearings just as well; after a turn it doesn’t (proof 30). |
| 21 | on the real enemy after two legs, the true track fits and half the range doesn’t | On real game bearings after two legs, the true track fits within 2° and the wrong (half-range) answer misses by more than 4°. |
| 22 | chart tools plot, move and erase marks; areas need three corners | The chart plotting tools do what their buttons say, and mark times are written as navigators write them. |

### depth-and-tide (depth gauge, tide, listening sector)

| # | Test | What it checks, in plain words |
| --- | --- | --- |
| 23 | depth from pressure matches the UNESCO check value (10,000 dbar at 30° = 9,712.653 m) | The pressure-to-depth formula matches its published check value. |
| 24 | the depth gauge reads within 1 % of the true depth, and a depth order is held on the gauge | The gauge is accurate, and ordering a depth gets you that gauge reading. |
| 25 | the tide swings between 0 and its range every 12.42 hours | The tide follows the main lunar tide’s period. |
| 26 | chart depth + tide = real water depth where the chart is right; the wreck’s seafloor follows the tide | The chart is at low water, and the tide changes every real depth. |
| 27 | a wide listening sector hears inside it fully, with less boost than one beam | A wider sector costs gain by the standard rule (40° costs 9 dB). |
| 28 | the narrowband sonar can be trained on a sector, and a new sector starts its history afresh | Retraining the narrowband display clears old, misleading history. |

### fathometer (the echo sounder’s beam)

| # | Test | What it checks, in plain words |
| --- | --- | --- |
| 29 | over a flat bottom the fathometer reads straight down, with a footprint about 0.54 x depth wide | With a 30° beam the sounder hears a circle 0.54 x the water under you wide; on a flat bottom it reads straight down. |
| 30 | on a slope the fathometer reads shallower than straight down, from the up-slope side | Like a real sounder, on a slope the nearest echo comes from the shallow side, so it reads less than straight down. |
| 31 | a rock inside the footprint shows up; one outside it does not | A rock 40 m to the side shows up in 240 m of water; one 150 m away, outside the beam, does not. |
| 32 | a wreck just off to the side shows up before you are over it, and reads its top when right over it | The wreck’s hull 25 m to the side is heard before you pass over it; right above, the sounder reads the top of the hull. |

### fixes (milestone 3 fixes)

| # | Test | What it checks, in plain words |
| --- | --- | --- |
| 33 | chart depth over an uncharted rock shows the charted seafloor, not the rock | The Chart depth gauge can’t give away hidden rocks (Problem 1). |
| 34 | edge warnings: none in the middle, caution inside 2 km, warning inside 1 km | The edge warnings appear at the right distances and point the way back. |
| 35 | the player’s sub is held on the map edge but can turn away | You can’t leave the map, and you can drive away from the edge (Problem 2). |

### keymap (keyboard controls, v0.4.2)

| # | Test | What it checks, in plain words |
| --- | --- | --- |
| 36 | every action has a key in the left-hand, right-hand and number-pad sets (or a stated reason) | Every action can be done with the left hand, the right hand or the number pad alone. |
| 37 | only the stated rudder keys are missing from the number pad | The only gap in the number pad is hand rudder (course orders steer instead). |
| 38 | left-hand keys sit on the left half, right-hand keys on the right half, number-pad keys on the pad | Each hand’s keys really are under that hand. |
| 39 | no key does two things | No key clash between the sets. |
| 40 | no key the browser or assistive tools need is taken (Tab, Enter, modifiers, F keys, Num Lock) | Normal web keys and assistive tools keep working. |
| 41 | every action is one single key (no chords): each key is one physical key code | Nothing needs two keys at once. |
| 42 | every key has a readable name for players | Hover text and the Controls card show names like “Num 8”, never code names. |
| 43 | hover text adds the keys once, even if applied twice | Button hover text lists the keys correctly. |
| 44 | the Manual’s Keyboard table lists every action and every left- and right-hand key | The Manual can’t drift out of step with the real keys. |

### lofar-display (evened background, Gain and Contrast, v0.4.6)

| # | Test | What it checks, in plain words |
| --- | --- | --- |
| 45 | evening out: a flat hiss goes to 0 dB at any loudness, and a hum keeps its height above it | The background goes dark whether the hiss is quiet or loud, and hums don’t lose strength (proof 37). |
| 46 | Mission 1: a merchant floods the raw LOFAR but not the evened one, and its 60 Hz line stays | The fix works on a real mission’s ship, not just made-up numbers. |
| 47 | evening out can’t uncover a hum buried under a louder ship’s hiss | A sub can still hide in a loud ship’s noise. |
| 48 | Gain and Contrast move the colour scale and nothing else | Each setting changes brightness by the stated amount. |
| 49 | Gain and Contrast stop at their limits | Pressing − or + many times can’t break the display. |

### manual-figures (the Manual’s live pictures, v0.4.4)

| # | Test | What it checks, in plain words |
| --- | --- | --- |
| 50 | waterfall picture: the carrier’s bearing swings through 090 while the boat’s stays near 315 | The waterfall picture’s caption is true: the passing ship’s streak swings across, the stopped boat’s stays put (proof 35). |
| 51 | LOFAR and DEMON pictures: the fishing boat’s lines are where the captions say | The LOFAR and DEMON pictures show the boat’s lines at the pitches the captions give, and the background isn’t swamped. |
| 52 | scope picture: one ping, all its echoes back within the scene time | The scope picture waits long enough for every echo to come back. |
| 53 | fathometer picture: the seafloor rises from about 400 m to about 150 m and falls again | The fathometer picture really crosses the ridge its caption describes. |
| 54 | layer picture: below the layer, a few km out, the sound is 10-15 dB or more quieter | The shadow zone in the layer picture is real: at least 10 dB quieter below the layer at 6 km. |
| 55 | deep picture: a convergence zone comes back near the surface 55-60 km out | The deep-ocean picture’s convergence zone is where the caption says. |
| 56 | bounce picture: the same sea over mud is about 9 dB quieter 4 km out than over sand; its labelled dot follows the palette | The seafloor bounce picture traces the same 120 m sea twice, once over sand and once over mud. Averaged over depths 20 to 100 m, 4 km out, the sound over mud is 7 to 11 dB quieter, because mud absorbs more at every bounce. It also checks that both seas have the same depths and only the seafloor type differs, and that the source dot has no fixed colour, so it takes the palette's. |
| 57 | sonar budget picture: the fishing boat 4 km away shows with a positive signal excess | The sonar budget picture uses the same sum as the game’s own sonar, and the boat 4 km away is heard. |

### manual-sources (Manual footnotes and Sources tab, v0.4.7)

| # | Test | What it checks, in plain words |
| --- | --- | --- |
| 58 | every source in the shared list appears once in the Sources tab, numbered 1 to N | Every source in the shared list shows up once in the Manual’s Sources tab, with its own number. |
| 59 | sources are numbered in the order The Real Science first cites them | Footnote numbers count up in reading order, so source 1 is the first one cited. |
| 60 | every footnote and science button jumps to something that exists | No footnote, Science button or back button in the Manual leads nowhere. |
| 61 | How to Play and Running a Sub link to The Real Science; only The Real Science cites sources | The two levels hold: the gameplay tabs point to the science, and the science points to the sources. |
| 62 | every Real Science topic about the game today cites at least one source | Every science topic about something in the game names at least one source. |
| 63 | cited sources and linked science topics get buttons back to where they were cited | Each source lists the topics that cite it, and each science topic lists the topics that link to it, as buttons back. |
| 64 | an unknown source id or science topic stops the build | A typo in a source id or topic name stops the build, so a broken link can’t go live. |
| 65 | jumps are buttons and source addresses are plain text, never web links | Jumps inside the Manual are buttons and web addresses are only text, so the game stays offline. |
| 66 | citations are written out in full and in short | Each source’s reference is written out correctly in full and in short. |
| 67 | a \[?\] mark on an unsourced claim jumps to Not Sourced Yet, which lists every topic with one | A claim with no source yet carries a dashed ? button. It opens the Not Sourced Yet topic at the end of the Sources tab, which has a button back to every topic that holds a ? mark. |

### manual (in-game Manual)

| # | Test | What it checks, in plain words |
| --- | --- | --- |
| 68 | every ### heading in manual.md becomes one clickable topic | Every Manual topic can be opened. |
| 69 | the Manual’s sections are How to play, Running a sub, The real science, then Sources | The Manual keeps its agreed order (How to Play, then Running a Sub and a Mission, then The Real Science, then Sources). |
| 70 | links are shown as text with the address, never as clickable links | The game stays offline: no clickable web links. |
| 71 | bold, italic, code, lists and tables are converted | The Manual’s formatting shows correctly. |
| 72 | the comment at the top of manual.md is not shown to players | Notes for developers stay hidden. |
| 73 | a list indented under an item becomes a list inside that item | Lists inside lists show correctly in the Manual. |
| 74 | every topic starts with a one-line takeaway | Every Manual topic opens with a bold one-line summary. |
| 75 | a \[\[figure: id \| caption\]\] line becomes an empty picture box with its caption | A picture line in the Manual’s text becomes a picture box with its caption. |
| 76 | every picture the Manual asks for exists, and every picture is used | No Manual picture is missing or left unused. |
| 77 | section and topic headings use Title Case, with no A/B/C letters | Manual headings use Title Case and the sections have no A/B/C letters. |

### narrowband (LOFAR and DEMON)

| # | Test | What it checks, in plain words |
| --- | --- | --- |
| 78 | LOFAR shows the enemy’s 60 Hz generator and 210 Hz pump when trained on it | The enemy’s hums appear at their true pitches (proof 9); the pump’s exact pitch now varies a little from ship to ship. |
| 79 | trained on an empty bearing, nothing stands out | No hums are invented where nothing is. |
| 80 | DEMON: the merchant’s blade rate / shaft rate = 5 blades | The propeller beat reveals the true blade count (proof 10). |
| 81 | Doppler: a closing contact’s hum reads higher than an opening one’s | Motion shifts pitch the right way (proof 11). |
| 82 | LOFAR’s half-hertz slices lift a hum 3 dB over the noise, but not a ship’s hiss | LOFAR’s gain matches its published source (proof 39). |
| 83 | DEMON’s line strength matches a full analysis of made-up pulsing noise | The DEMON formula agrees with a real analysis that uses none of the game’s sums (proof 41). |
| 84 | DEMON: a faint ship 10 dB fainter loses 20 dB, and the loudest possible line has a ceiling | DEMON fades the way its sources say. |
| 85 | DEMON: a loud ship on the same bearing weakens a quiet ship’s beat | A sub can hide its propeller beat behind a merchant. |

### no-personal-names (privacy)

| # | Test | What it checks, in plain words |
| --- | --- | --- |
| 86 | no personal name appears in src, tests, docs, scripts or the README | No personal name is ever published with the game. |

### noise-sources (ship and sea noise sources, v0.4.5)

| # | Test | What it checks, in plain words |
| --- | --- | --- |
| 87 | ship noise rises 60 dB per tenfold speed (doubling speed adds 18.1 dB) | Ships get louder with speed by the standard published rule (MacGillivray & de Jong 2021, from Ross 1976). |
| 88 | civilian classes keep their measured level at their measured speed | Each civilian ship type still makes its measured noise at the speed it was measured at. |
| 89 | sea noise at 1 kHz matches Hildebrand et al. (2021) Table IV for Beaufort 4 | Sea noise matches the 2021 measured model at the game’s usual sea state, at 100 m and 1,000 m depth. |
| 90 | sea noise falls 15 dB per tenfold pitch above 1 kHz and is flat below 400 Hz | Sea noise has the model’s shape across pitches. |

### palettes (colour palettes, v0.4.11)

| # | Test | What it checks, in plain words |
| --- | --- | --- |
| 91 | page text meets AA 4.5:1 in every look, and AAA 7:1 in High Contrast | All text is readable in all 8 looks (4 palettes, dark and light); High Contrast reaches the top level, 7:1. |
| 92 | chart symbols: 3:1 on every light chart, 4.5:1 on both High Contrast charts | Every line and symbol stands out from the water and the plot paper on light charts and on High Contrast. |
| 93 | dark charts: the known weak spots on pale shallow water are not getting worse | The known hard-to-see spots on dark charts (Standard 14, Grayscale 14, Cool Blue 6) don’t grow. |
| 94 | Grayscale: no colour anywhere, and the same brightness as Standard | Grayscale really is grey, and as readable as Standard (within 1%). |
| 95 | High Contrast keeps its accent colours apart for colour-blind players | Simulating colour blindness (Machado 2009), High Contrast’s orders, contacts, caution and danger colours stay further apart than Standard’s. |
| 96 | every sonar colour map gets steadily brighter from quiet to loud | On every palette, a louder sound never looks dimmer than a quieter one. |
| 97 | Standard’s page colours in palettes.ts match index.html’s style sheet | The two written copies of Standard’s colours can’t drift apart. |
| 98 | sonar screens and instruments draw only with palette colours | No fixed colour is left on the sonar screens or instruments that a palette would miss. |
| 99 | every visit starts dark, on the Standard palette | The game always opens dark, on Standard colours. |

### playthrough (Mission 2)

| # | Test | What it checks, in plain words |
| --- | --- | --- |
| 100 | a player using only sonar and chart can find the circling sub | A robot player that sees only the sonar, chart and its own estimated position wins Mission 2. |

### proof-suite (the Tests tab’s list)

| # | Test | What it checks, in plain words |
| --- | --- | --- |
| 101 | the Tests tab lists every test file, each with a description and at least one test | The suite’s test list is complete. |
| 102 | a test run once per seed is listed once per seed (treasure hunt: seeds 1, 7, 42) | Repeated tests are counted the same way the test runner counts them. |
| 103 | test names in single, double or back quotes are all found, and the description is joined into one line | No test is missed because of how its name is written. |
| 104 | text from the test files is made safe before it goes into the page | Test text can’t break the suite page. |
| 105 | the suite’s Manual tab is built from the game’s own Manual text, style sheet and code | The suite’s Manual tab can’t drift from the game’s Manual. |
| 106 | the front page names every suite tab and offers the suite as .html and as text | The front page’s description of the suite and its downloads are complete. |

### propagation (bent sound paths, milestone 4)

| # | Test | What it checks, in plain words |
| --- | --- | --- |
| 107 | in uniform deep water, sound spreads like the textbook: direct path plus its surface echo | With no layers, the tracer gives the textbook answer within 1 dB (proof 19). |
| 108 | Snell’s law: along a bent path, cos(angle) / sound speed stays the same | Sound bends exactly as Snell’s law says. |
| 109 | deep ocean (Munk profile): a shadow zone, then a convergence zone about 55-70 km out | The standard deep-ocean test gives the real shadow and convergence zones (proof 20). |
| 110 | the surface duct: a shallow source is louder to a shallow listener than to a deep one | Sound trapped near the surface favours shallow listeners (proof 21). |
| 111 | seafloor bounce loss follows the material: sand keeps sound below its critical angle, mud loses more | Each material reflects as Rayleigh’s formula says (proof 22). |
| 112 | bottom bounce carries sound in shallow water, and a hard bottom carries more than mud | Bounces make shallow water louder than open-water spreading. |
| 113 | surface bounce loss grows with sea state and pitch, and calm water loses nothing | Rough seas and high pitches lose more at the surface (proof 23). |
| 114 | a ridge in the way: the straight line is blocked but some sound bends over the crest | A seamount costs over 10 dB but doesn’t make sound vanish (proof 24). |
| 115 | water layers vary by place and time: deeper mixed layer offshore, deepening with wind, afternoon warming | The water changes across the map and through the day (proof 25). |
| 116 | traced paths are kept, and re-traced only when an end moves or time passes | The game doesn’t waste time re-tracing paths that haven’t changed. |
| 117 | reverberation: pings come back from sea life and waves, strongest close in | Pings show reverberation, brightest near the sub (proof 26). |

### replay (the Debrief replay)

| # | Test | What it checks, in plain words |
| --- | --- | --- |
| 118 | a recorded track gives in-between positions and headings, and nothing outside it | The Debrief replay puts each vessel at the right in-between spot and heading. |
| 119 | the track so far stops exactly at the chosen moment | Dragging the replay timeline shows tracks only up to that moment. |
| 120 | world history and the dead-reckoning track are both stamped every 10 s from the start | The true tracks and your estimated track line up in time, so the replay compares like with like. |
| 121 | the Debrief names the vessel a contact really was, and nothing for an empty bearing | The Debrief’s “It really was” column picks the right vessel, and names none for a contact that pointed at nothing (proof 31). |

### sensors (passive sonar, navigation, mission rules)

| # | Test | What it checks, in plain words |
| --- | --- | --- |
| 122 | decibels add by power: two equal sounds are 3 dB louder | Sounds combine by the real decibel rule. |
| 123 | Thorp absorption at 1 kHz is about 0.07 dB per km | Seawater absorption matches Thorp’s published formula. |
| 124 | a contact gets quieter with range: about 6 dB per doubling up close | Sound spreads out with distance; further out, bent paths and bounces take over. |
| 125 | the layer hides a deep contact from a shallow listener (at range) | At 4 km the layer bends sound away, so a deep contact is quieter to a shallow listener. |
| 126 | terrain between the subs cuts the signal | A ridge in the way blocks sound. |
| 127 | going fast deafens your own sonar | Your own flow noise drowns out faint contacts. |
| 128 | the sonar is nearly deaf directly behind (the baffles) | The hull and propeller blank out the arc behind you. |
| 129 | the waterfall’s brightest slice points at the contact | The waterfall shows the contact at its true bearing. |
| 130 | from the start position the enemy is faint, and only below the layer | Mission 2 is fair: you must dive to hear the enemy. |
| 131 | dead reckoning drifts with the current it cannot sense | Your estimated position drifts away from the truth, as on a real sub. |
| 132 | a report counts only if it’s close to where the enemy really is | A wrong guess doesn’t win; a close one does. |
| 133 | giving up ends a running mission, and only a running one | Give Up and Debrief only works once a mission is under way, and ends it. |

### sonar-audio (what the headphones hear)

| # | Test | What it checks, in plain words |
| --- | --- | --- |
| 134 | Doppler: closing raises pitch, opening lowers it, by speed / sound speed | The sound’s pitch shift matches the Doppler formula exactly. |
| 135 | far sounds are duller: the absorption cutoff falls with range | Distance takes the treble out of a sound, as seawater does. |
| 136 | off the listening beam a contact fades; all round has no beam boost | Pointing the beam matters for what you hear. |
| 137 | the merchant is loudest when the beam points at it, and beats at its blade rate | The merchant pulses at 7.5 beats a second and carries its 60 Hz hum (proof 12). |
| 138 | speeding up raises your own background hiss | You hear your own speed as rising hiss. |
| 139 | echo trace: an echo from 1.5 km comes back 2 seconds after the ping | Echoes return at the real speed of sound (3 km round trip at 1,500 m/s). |

### sources (the shared source list)

| # | Test | What it checks, in plain words |
| --- | --- | --- |
| 140 | source ids are unique, lowercase with hyphens, and sorted | Every source has its own short name the Manual can cite. |
| 141 | every source has the required fields in the agreed form | Each source has a title, how the game uses it, a check result, and a proper year and link. |
| 142 | sourceById finds a source and returns undefined for an unknown id | Looking up a source by its name works, and a wrong name is caught. |
| 143 | no source is another game | The game is built only on real-world sources. |

### theme (dark and light mode, v0.4.3)

| # | Test | What it checks, in plain words |
| --- | --- | --- |
| 145 | page text colours meet WCAG AA (4.5:1) on every background, in both modes | All text on the page is readable in dark and in light mode. |
| 146 | light mode keeps the instrument faces dark (the .console block uses the dark colours) | Sonar screens and instrument faces stay dark in light mode. |
| 147 | light chart symbols meet WCAG AA for non-text marks (3:1) on paper and every water depth | Every line and symbol on the light chart stands out from the water and the plot paper. |
| 148 | dark chart: the known low-contrast shallow-water cases are unchanged (none added) | No new hard-to-see dark chart colours creep in. |
| 149 | every visit starts dark, and nothing reads the computer’s dark/light setting | The game always opens dark and never looks at your computer’s setting. |

### traffic (civilian ships)

| # | Test | What it checks, in plain words |
| --- | --- | --- |
| 150 | merchant ship holds a steady course along its lane and never dives | The merchant behaves like a ship in a shipping lane. |
| 151 | merchant ship turns back at the end of the lane | It reverses at the lane’s end instead of leaving the map. |
| 152 | fishing boats stay near their patch and change course | Fishing boats wander their fishing ground, as real ones do. |
| 153 | ship noise matches the published levels used in hulls.ts | Each ship’s loudness matches the published measurements for its class (within 2.5 dB, since ships now vary). |
| 154 | the merchant ship shows on the waterfall at its true bearing | Civilian ships are heard where they really are (proof 13). |

### treasure-hunt (Mission 1)

| # | Test | What it checks, in plain words |
| --- | --- | --- |
| 155 | a player using only pings and the chart can find the wreck (seed 1) | A robot player wins Mission 1 using only what the player sees. |
| 156 | a player using only pings and the chart can find the wreck (seed 7) | The same, with different random sonar noise, so a win isn’t luck. |
| 157 | a player using only pings and the chart can find the wreck (seed 42) | The same, with a third set of random noise. |

### vessel-classes (vessel classes, milestone 4)

| # | Test | What it checks, in plain words |
| --- | --- | --- |
| 158 | every ship’s values sit inside its class ranges, for several seeds | Every ship’s own values (loudness, shaft speed, hums) stay inside its class’s published ranges (proof 27). |
| 159 | the same seed gives the same ships; a different seed gives different ones | Ships vary from mission to mission seed, but the same seed always rebuilds the same ships. |
| 160 | the twin-shaft ferry turns two shafts at slightly different, constant rates | The ferry’s two controllable-pitch propellers turn at a steady speed, 1 to 2 % apart. |
| 161 | DEMON shows the ferry’s two shaft lines a little apart | A twin-shaft ship shows two sets of propeller lines on DEMON. |
| 162 | the quiet state silences the enemy’s pump and lowers its machinery floor | Going quiet switches off the pump hum and lowers the machinery noise by 6 dB, leaving the generator (proof 28). |
| 163 | every class cites at least one source from the shared list | Every vessel class names its sources from the shared source list, which the Database shows as numbers. |
| 164 | the contact database lists every class with its LOFAR lines | The in-game Database lists every class, what to expect on LOFAR and DEMON, and has no clickable links. |

### world (the hidden ocean)

| # | Test | What it checks, in plain words |
| --- | --- | --- |
| 165 | sound speed matches Mackenzie’s published check value | Sound speed from temperature, saltiness and depth matches Mackenzie (1981). |
| 166 | water pressure grows about 1 bar per 10 m of depth | Pressure rises with depth as in real seawater. |
| 167 | water has a mixed layer, a thermocline, and sound speed peaks at the layer | The water column has the real layered shape. |
| 168 | the same seed always builds the same seafloor | A map can be rebuilt exactly. |
| 169 | a different seed changes the small bumps but keeps the big features | Random detail varies; the ridge, seamount and canyon stay put. |
| 170 | seafloor features are where the scenario puts them | The map matches its description. |
| 171 | a ridge or seamount blocks a straight line; open water does not | Line-of-sight through the seafloor works. |
| 172 | the enemy sub keeps driving its circle for two hours | The enemy stays on its circle for a whole mission. |
| 173 | a sub turns, changes depth and speed toward its orders at realistic rates | Subs can’t turn, dive or speed up instantly. |
| 174 | a fixed rudder turns the sub at a rate set by rudder angle and speed | More rudder or more speed turns faster. |
| 175 | left and right rudder turn equally fast | Turning is symmetrical. |
| 176 | diving planes change depth both ways at a rate set by angle and speed | Planes work like the rudder, up and down. |
| 177 | the rudder and planes swing to their orders at 2.5° per second, not instantly | The control surfaces take time to move. |
| 178 | on autopilot the rudder and planes also lag, and a 90° turn still ends without overshoot | The autopilot steers smoothly with real lag. |
| 179 | holding a steady course, the autopilot leaves the rudder still (no hunting) | No needless rudder swinging on a steady course. |
| 180 | the current pushes a stopped sub along | Currents move everything in the water. |
| 181 | driving into the seamount runs aground and logs it | The seafloor is solid. |
| 182 | going faster is louder, and deep water delays cavitation | Speed makes noise, and depth pressure delays propeller cavitation, as on real subs. |
| 183 | sound path reports bearing, range, layer and travel time | The sensors get complete sound-path answers. |
| 184 | simulation runs identically regardless of how time is chopped up | Running at 1× or 300× gives the same result. |
| 185 | a snapshot is plain data that survives a trip through JSON | The world can be saved and restored exactly (for replays later). |

### writes-nothing (privacy)

| # | Test | What it checks, in plain words |
| --- | --- | --- |
| 186 | no page stores or exports anything (no browser storage, cookies, downloads or clipboard) | No page in the game or the suite stores anything on your computer or offers a save or export. |

## Keeping this document up to date

This is a living document. Every build that adds or changes a feature also updates it in the same change:

1. Add a numbered proof for the feature, with measured numbers and **Check it yourself** steps in the suite (or say plainly why it can’t be checked there yet).
2. Update the automated-tests list above (count, date and a plain-words line for each new test). The suite’s Tests tab updates itself.
3. If a proof needs a new tool, add it as a tab of the Proofing and testing suite (one entry in `SUITE_TOOLS` in `scripts/build.mjs`).
4. Copy the document into the repository as `docs/sensor-proof.md`.

Next up: milestone 5 (see the Roadmap).
