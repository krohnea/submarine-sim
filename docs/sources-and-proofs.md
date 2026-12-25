# Sources and Proofs

_Snapshot of the project's working document, published with the code. Kept in step by hand, so the working copy may be newer._

The game’s sensors read a simulated ocean built on real physics. This doc holds the measured proofs, the science behind them, every source, and every test, as of v0.5.11.

| Part | What it answers |
| --- | --- |
| [Proofs](#proofs) | Does the game really do it? 58 numbered proofs with measured numbers and steps to check them yourself |
| [Physics](#physics) | What is the real science, how does the game simulate it, and what is simplified? Includes features not built yet |
| [Sources](#sources) | Where does each number come from, how well was it checked, and what was tuned for gameplay? |
| [Tests](#tests) | What does each of the 281 automated tests check, in plain words? |

### Find a topic

Proof numbers never change, so other documents can point to them.

| Topic | Proofs | Section in Physics | Main sources |
| --- | --- | --- | --- |
| Water, sound speed, layers | 8, 21, 25, 47 | Ocean environment | Mackenzie 1981, Hanawa et al. 1994 |
| How sound bends and fades | 3, 19, 20, 24 | Sound propagation | Porter & Bucker 1987, Thorp 1967, Munk 1974 |
| Seafloor and surface bounces, reverberation | 22, 23, 26, 43 | Bending, bouncing and scattering | Hamilton 1980, Chapman & Harris 1962 |
| Passive sonar | 1, 2, 3, 17 | Sonar systems and displays | Urick 1983 |
| Narrowband, DEMON, Doppler | 9, 10, 11, 37, 39, 41 | Sonar systems and displays | Hashmi & Raza 2023, Lampert 2010, Fernandes et al. 2022, Smith 2011, Zhang, Wang & Du 2025, Vishnu & Chitre 2017 |
| Towed array | 48 | Sonar systems and displays | Barbagelata et al. 2008, Felisberto & Jesus 1996, Beerens & van IJsselmuide, Orfanidis |
| Sea life, rain and currents | 49 | Ocean environment | Guazzo et al. 2020, Garcia et al. 2018, McCauley & Cato 2016, Bohnenstiehl et al. 2016, Zhao & D'Asaro 2023, Stewart |
| Random maps, seafloor shapes, chart surveys, islands | 52, 54, 57 | Terrain and seafloor; Sound propagation | Webb, Gevorgian et al. 2023, Harris & Macmillan-Lawler 2015, IHO S-44, Klein et al. 2023, Ricchi et al. 2020 |
| Active sonar | 4, 5, 26, 58 | Sonar systems and displays | Urick 1983 |
| Fathometer | 6, 32 | Sonar systems and displays | Furuno manual, IHO C-13 |
| Sound you hear | 12 | Listening by ear | Built from the same data as the displays |
| Ship and sea noise, vessel classes | 13, 27, 28, 36, 55, 56 | Own ship; Vessel classes; Wind and wave noise | NRC 2003, McKenna 2012, MacGillivray & de Jong 2021, Hildebrand 2021 |
| Navigation, depth gauge, tide, chart | 7, 14, 15, 16 | Navigation | Fofonoff & Millard 1983, NOAA |
| Contacts and target motion analysis | 29, 30, 31 | Target motion analysis; Contact management | Sönmez & Hocaoğlu 2020 |
| Layout, keyboard, colours, Settings, Manual pictures and sources | 18, 33, 34, 35, 38, 42, 43, 44, 45, 46, 50, 51, 53 | Not physics | WCAG 2.2, Okabe & Ito 2008, Nuñez et al. 2018 (cividis), Machado et al. 2009 for colours; Humminbird and Raymarine manuals for sonar polarity |

### How to read older passages

Nothing was removed when three documents were combined into this one on 22 December 2026. Passages that no longer match the game are kept and marked **History**, with the date they describe. Lists and tables that said the same thing twice were merged into one.

## Proofs

**The sensors read the real simulation.**

Dec 17, 2026 · first written 10 Dec 2026, kept up to date with each build

### Short answer

Yes. Every sensor in the game takes its readings from the hidden simulated ocean, and none of them is faked or scripted. I proved this by moving things around inside that hidden ocean and watching the sensors follow, every time.

**History: the four points below describe the game on 10 December 2026.** Both problems have since been fixed (proofs 15 and 16), and since v0.4.0 sound bends through the water layers instead of travelling in straight lines (proofs 19 to 26). The dated updates under them bring the story up to today.

- **40 of 40 automatic checks passed**, and the type check found no mistakes.
- **9 live experiments** all behaved as the real-world physics says they should. When I moved the enemy sub, its waterfall trace moved to the new bearing. When I silenced it, the trace vanished. When I moved the wreck, its sonar echo moved to the new spot. The fathometer matched the true seafloor to the decimetre.
- **Two small problems found**, both reported below and not fixed (you asked for proof, not changes). One gauge, "Chart depth here", secretly reads the true seafloor instead of the chart, which gives away the hidden rocks in Mission 1. And your sub can drive off the edge of the map without anything stopping it.
- **Some physics is simplified**, as planned for this stage. The biggest simplification: sound travels in straight lines, and the thermocline costs a fixed amount of loudness instead of bending the sound. The full list is near the end.

**Update, 17 Dec 2026 (version 0.3.3):** all **86 of 86** automated tests pass. Both problems found on 10 December are fixed and tested. Everything built since (narrowband, sound, civilian ships, the pressure depth gauge, tides, the listening sector, the map edge) has its own proof below, with steps to check it yourself in the **Proofing and testing suite**. Every test is explained in plain language in the Tests part. The sections from 10 December are kept as they were written.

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

**Update, 22 Dec 2026 (v0.4.9, DEMON formula):** all **174 of 174** automated tests pass, 3 of them new. The strength of a DEMON line now follows a published analysis instead of a tuned 10 dB gain (proof 41).

**Update, 22 Dec 2026 (suite Manual tab and download):** all **170 of 170** automated tests pass, 2 of them new. The suite has a **Manual** tab with the game’s full Manual, and the front page offers the suite as Download .html and Download as Text (proof 40).

**Update, 22 Dec 2026 (v0.4.10, sources read-through):** all **175 of 175** automated tests pass, 1 of them new. Every source was read again (or an open copy giving the same formula), and each entry now says exactly what was checked; 8 open sources added (52 in all). Game behaviour unchanged.

**Update, 22 Dec 2026 (v0.4.11, colour palettes):** all **184 of 184** automated tests pass, 9 of them new. The player can pick a palette (Standard, Grayscale, Cool Blue, High Contrast) in dark or light mode; sonar screens and the Manual’s pictures follow it. Proof 42 measures all 8 looks.

**Update, 23 Dec 2026 (v0.4.12, Manual seafloor picture and unsourced marks):** all **186 of 186** automated tests pass, 2 of them new. The Manual’s seafloor bounce topic now draws the same sea over sand and over mud, and claims with no source yet carry a **?** mark that opens a Not Sourced Yet list (proof 43).

**Update, 23 Dec 2026 (v0.4.13, readable labels on the sound-path pictures):** all **186 of 186** automated tests pass (test 56 gained a check). Labels beside a source dot in the Manual’s sound-path pictures and the suite’s Sound paths tool are now light text on a dark plate, readable on every palette (proof 43).

**Update, 23 Dec 2026 (v0.4.14, Manual only):** all **186 of 186** automated tests pass, none new. The Manual now says where the game differs from its sources, in three Real Science topics (proof 44).

**Update, 23 Dec 2026 (v0.4.15, Settings window and sonar display polarity):** all **190 of 190** automated tests pass, 4 of them new (tests 100 to 103; later tests renumbered). A Settings window gathers mode, palette, the new Sonar Polarity (Bright or Dark Signals), the keyboard switches and sound (proof 45).

**Update, 23 Dec 2026 (v0.4.17, Manual only):** all **190 of 190** automated tests pass: 1 new (test 68) and 1 removed (the automatic source link check; sources are now checked by hand). Later tests renumbered. The Manual's Sources tab now gives each source a one-line status; the detailed checking notes stay here, in the Sources part under Checking notes (proof 46). A few source entries were reworded to drop project-internal references. Game behaviour unchanged.

**Update, 23 Dec 2026 (v0.5.0, water probes and Mission 3):** all **202 of 202** automated tests pass, 12 of them new (tests 169 to 180; later tests renumbered). The player can launch probes that measure the water, and a new training mission teaches finding the layer and listening below it. Missions 1 and 2 behave exactly as before (proof 47).

**Update, 24 Dec 2026 (v0.5.1, towed array):** all **213 of 213** automated tests pass: 13 new for the towed array, and 2 of Mission 3's older tests replaced by them. The player can stream a long array behind the sub that hears farther but can't tell left from right, and Mission 3 now teaches it. Missions 1 and 2 behave exactly as before (proof 48).

**Update, 24 Dec 2026 (v0.5.2, sea life, rain and currents):** all **234 of 234** automated tests pass, 21 of them new (tests 127 to 147; later tests renumbered). Whales, fish and snapping shrimp now make sound, a rain shower crosses Mission 3, currents differ by place and depth there, and the sea-life layer moves at its measured speed. In Missions 1 and 2 only the haze on pings changed (proof 49).

**Update, 25 Dec 2026 (v0.5.3, Manual only):** all **235 of 235** automated tests pass, 1 of them new (test 69; later tests renumbered). Each source in the Manual's Sources tab now shows its details as a table, one labelled row each (proof 50). Game behaviour unchanged.

**Update, 25 Dec 2026 (v0.5.4, front page and Manual only):** all **241 of 241** automated tests pass, 6 of them new (tests 171 to 176; later tests renumbered). The front page offers the Manual on its own: open it without starting a mission, download it as .html, or download its words as readable plain text (proof 51). The Manual inside the game is unchanged, and so are both game files apart from the version number.

**Update, 25 Dec 2026 (v0.5.5, random maps):** all **255 of 255** automated tests pass, 14 of them new (tests 124 to 136 and 141; later tests renumbered). The game can now make its own maps from a short code, with four goals: find the wreck, find the submarine, identify every contact, and freeplay. Missions 1, 2 and 3 behave exactly as before (proof 52).

**Update, 25 Dec 2026 (v0.5.6, the code explained):** all **262 of 262** automated tests pass, 7 of them new (tests 45 and 138 to 143; later tests renumbered). The Standard font download now carries every note in the code, in plain language, with a START HERE guide at the top (proof 53). The game plays exactly as before, apart from one fix: keys no longer reach a paused mission from the Random Map screen.

**Update, 25 Dec 2026 (v0.5.7, Large maps):** all **265 of 265** automated tests pass, 3 of them new (tests 126, 127 and 140; later tests renumbered). Random maps now come in two sizes, Standard (24 km) and Large (48 km). Standard codes make the same maps as before (proof 54).

**Update, 25 Dec 2026 (v0.5.8, Database marks):** all **267 of 267** automated tests pass, 2 of them new (tests 234 and 235; later tests renumbered). The Contact Database puts a **?** beside every value the game assumes (proof 55). No ship sounds or behaves differently.

**Update, 25 Dec 2026 (v0.5.9, engine cylinders):** all **268 of 268** automated tests pass, 1 of them new (test 230; later tests renumbered). Container ships now have 7 or 8 engine cylinders and bulk carriers 5 or 6, picked for each ship (proof 56). The training missions sound the same.

**Update, 25 Dec 2026 (v0.5.10, islands):** all **278 of 278** automated tests pass, 10 of them new (tests 36 to 45; later tests renumbered). About half of Large random maps have islands, which block sound and pings (proof 57). Missions 1 to 3, Standard maps and Large maps without an island are exactly as before.

**Update, 25 Dec 2026 (v0.5.11, echoes from high ground):** all **281 of 281** automated tests pass, 3 of them new (tests 43, 44 and 66; later tests renumbered). Seafloor higher than your own submarine now returns a ping's echo, right up to an island's shore, and the Manual has a new topic, Identifying Islands (proof 58).

### How the game is built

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

### Automatic checks on 10 December: 40 of 40 passed

The project has 40 automatic checks ("tests"): small programs that set up a situation, run the simulation, and fail loudly if the result breaks a real-world rule. I ran all of them on the latest code (commit `ea6fc30`) on 10 December 2026. All 40 passed, in about 5 seconds. The separate type check, which catches certain programming mistakes, also passed with no errors.

| Group | Checks | Passed | Examples of what they prove |
| --- | --- | --- | --- |
| Hidden world | 18 | 18 | Sound speed matches the published Mackenzie (1981) check value; pressure rises about 1 bar per 10 m; the enemy keeps its circle for 2 hours; ridges and seamounts block straight lines; driving into the seamount runs you aground; the same map seed always builds the same seafloor |
| Passive sonar and navigation | 11 | 11 | A contact gets about 6 dB quieter each time range doubles; the layer hides a deep contact from a shallow listener; terrain cuts the signal; going fast deafens your sonar; the baffles behind you are nearly deaf; the brightest waterfall slice points at the contact; dead reckoning drifts with the current |
| Active sonar and fathometer | 7 | 7 | Metal echoes far brighter than mud; high pitch fades faster than low pitch; a narrow beam only looks where it is aimed; every ping is recorded as a sound in the world; the chart really leaves out the rocks |
| Full playthroughs | 4 | 4 | A robot "player" that sees only the sonar, chart and its own estimated position wins Mission 2, and wins Mission 1 on three different random seeds |

The playthroughs matter most for your question. The robot player is never told where the target is. It wins only because the sensor readings carry real information about the hidden world.

Since then the tests have grown to 86. The full current list, with what each one checks, is in the Tests part.

### Live experiments: change the world, watch the sensors follow

A faked sensor would not notice if I secretly changed the world. A real one must. So for each sensor I changed something in the hidden world and compared the sensor's answer with the truth. I did this with a separate test program that drives the real game code, without changing any game code. Angles are true compass bearings; ranges are metres. In the sonar experiments both subs sit at 250 m depth in open water, 9 km north and 19 km east of the map's south-west corner, unless noted.

**History: experiments 1 to 8 were measured on 10 December 2026**, before sound could bend (v0.4.0), before the fathometer’s 30° beam (v0.4.1) and before the new noise models (v0.4.5). They prove the sensors follow the world, but some decibel and depth numbers would differ today. Proofs 19 to 26, 32 and 36 give the newer figures.

#### 1. Passive sonar: move the enemy, the trace moves with it

I placed the enemy in four different spots and averaged 20 waterfall lines (40 simulated seconds) for each. "Loudness" is how far the brightest slice stands above the background, in decibels (dB).

| Where I put the enemy | True bearing | Waterfall's brightest bearing | Error | Loudness |
| --- | --- | --- | --- | --- |
| 3 km north-east | 045.0° | 045.5° | 0.5° | 15.1 dB |
| 3 km west-north-west | 292.5° | 291.5° | 1.0° | 14.9 dB |
| 5 km north | 000.0° | 359.5° | 0.5° | 10.3 dB |
| 3 km south (directly behind me) | 180.0° | 177.5° | 2.5° | 2.5 dB |

The trace followed the enemy every time, within the 5° width of one listening beam. The last row is a bonus check: my sub was pointing north, so the enemy was in the "baffles", the deaf zone behind every sub where its own propeller drowns everything. The enemy dropped from about 15 dB to 2.5 dB, barely above the background, just as on a real submarine.

#### 2. Passive sonar: silence the enemy, the trace disappears

| What I did to the enemy | Waterfall at the enemy's bearing | Brightest spot anywhere else |
| --- | --- | --- |
| Left it running normally | 15.1 dB | 2.5 dB |
| Turned its noise down to almost nothing | −0.1 dB | 2.5 dB |
| Deleted it from the world | 0.8 dB | 2.5 dB |

With the enemy quiet or gone, its bearing looks like any other patch of background noise (which flickers by a few dB). Nothing is painted onto the waterfall on a schedule: the trace exists only because the sub is making noise.

#### 3. Passive sonar: real acoustics change what you hear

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

#### 4. Active sonar: ping the enemy sub, the echo lands where it really is

To isolate the enemy's echo from the seafloor's, I pinged twice from the same spot, once with the enemy and once with it deleted, and looked for the spot that changed. I switched off the random echo fading for this experiment only, so the two pings could be compared exactly.

| True bearing | Echo bearing | True range | Echo range | Echo stood out by |
| --- | --- | --- | --- | --- |
| 045.0° | 045.5° | 3,000 m | 2,985 m | 31 dB |
| 180.0° | 180.5° | 3,000 m | 3,015 m | 37 dB |
| 281.3° | 281.5° | 2,550 m | 2,535 m | 26 dB |

Every echo landed within one display cell (30 m) and one bearing slice (1°) of the true position.

**Echo timing.** The scope reveals echoes as they would come back, out and back at 1,500 m/s. For the 3,000 m target that is 2 × 3,000 ÷ 1,500 = 4.0 seconds. The true sound speed at 250 m in this water is about 1,484 m/s, which gives 4.04 seconds. The 1% difference is a real effect (real sonars also assume a standard speed), but here it doesn't shift the echo on the screen; see the simplifications list.

#### 5. Active sonar: move the wreck, the echo moves with it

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

#### 6. Fathometer: matches the true seafloor, and catches what the chart misses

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

#### 7. Compass, depth, speed, pressure and navigation

I ordered Mission 2's sub to turn to 090°, speed up to 8 knots and dive to 150 m, then let it run for an hour.

| Time | Compass | Depth | Speed | Hull pressure | Pressure by hand | True position vs estimated position |
| --- | --- | --- | --- | --- | --- | --- |
| Start | 000° | 50 m | 4.0 kn | 6.05 bar | 6.04 bar | 0 m apart |
| 10 min | 090° | 150 m | 8.0 kn | 16.12 bar | 16.10 bar | 93 m apart |
| 30 min | 090° | 150 m | 8.0 kn | 16.12 bar | 16.10 bar | 278 m apart |
| 60 min | 090° | 150 m | 8.0 kn | 16.12 bar | 16.10 bar | 556 m apart |

The gauges reached the ordered values and held them. Pressure matches the hand formula (1 atmosphere plus seawater weight) within 0.02 bar. The estimated position on the chart drifted 556 m in an hour, which is exactly what a 0.3 knot current carries a sub in an hour (0.3 × 1,852 m). The navigator can't feel the current, just like a real dead-reckoning plot.

#### 8. The water itself

Sound speed comes from the published Mackenzie formula applied to the water's temperature and saltiness at each depth: 1,511 m/s at the bottom of the mixed layer (60 m), falling through the thermocline to 1,485 m/s at 180 m. That sharp change is the "layer" that hides a deep sub from a shallow listener in experiment 3.

### Seeing it on the real screens

The tables above came from the game's code run directly. To show the same thing on the screens you play with, I ran the real game page in a browser, moved things in the hidden world, and put each player screen next to the debug map's view of the truth at the same moment. To move things by hand I used a throwaway copy of the game with one extra line that lets a test script reach inside; the copy has been deleted and the real game was not changed. Straight lines in the subs' trails on the truth maps are the jumps where I moved them by hand.

#### Passive sonar: the trace follows the enemy, then vanishes

The enemy started 3 km north-east (bottom of the waterfall: bright trace near 050°). After 2 minutes I moved it west-north-west (middle: the trace jumps to about 285°). After 2 more minutes I turned its noise down to near silence (top: nothing but background). The coral strip at 150–210° is my own baffles, the deaf zone behind me. The trace drifts a few degrees within each phase because the enemy keeps driving its circle.

![Truth maps of two enemy positions beside the player's waterfall, whose trace moves from about 050 to about 285 degrees and then disappears](images/passive-sonar.png)

#### Active sonar: the wreck's echo moves when the wreck moves

One low-pitch ping each time, from the same spot 1 km south of the wreck. Top: the bright arc at 000°, just inside the 1 km ring, is the wreck. Bottom: after I moved the wreck 600 m east, the echo is at about 030°, 1.1 km, and nothing is left at 000°. The fuzzy patches at about 255° and 130° are uncharted rocks A and D, which didn't move. The bright disc around the centre is the seafloor directly below, which every ping hears first.

![Two active sonar scopes beside truth maps: the wreck echo is due north at 1 km, then at about 030 degrees after the wreck is moved east](images/active-sonar.png)

#### Fathometer and Problem 1, on screen

My sub at 200 m, crossing uncharted rock A heading north. The fathometer trace shows the bottom rising as the rock passes underneath, and reads 102 m under the keel. The "Chart depth here" gauge shows 306 m, the true depth over the rock. The chart itself says 336 m here, so this gauge is leaking the truth (Problem 1 below).

![Fathometer and ship's status panels beside a truth map showing the sub over uncharted rock A](images/fathometer.png)

### The Proofing and testing suite

The suite is one developer page that holds every proofing tool as a tab. Players never see it, and it shows spoilers. It is published at krohnea.github.io/submarine-sim/proof-suite.html and linked from the front page’s “See How It Works” box. Like the game, it is one file that never connects to the internet, so a downloaded copy works offline too.

| Tab | What it shows | Use it to check |
| --- | --- | --- |
| World map | The hidden truth from above and side-on: seafloor, every vessel and its trail, wrecks, rocks missing from the chart (dashed yellow rings), the sound line between the subs, the water layers, and true numbers for everything. A **Map** menu switches between Missions 1, 2 and 3, and **Random map**, which shows the map of any code typed in. Hovering gives the true depth beside the chart depth plus the tide. | Where things really are, true depths, tide, map edge, traffic movement |
| Sound paths | A side-on slice of the ocean along any line: how sound energy spreads from a source, the bent sound paths, the seafloor coloured by material, the layer, and the sound-speed profiles. Controls for map (Mission 1, Mission 2, Deep test), line, source depth, pitch, mission time and sea state. Click to read the loss, strongest path and travel time. | Bending, ducts, shadow and convergence zones, bounces, varying layers |
| Vessels | Every ship a map and seed builds: its class, its own values with a tick inside each class range, and what its machinery sounds like now. A Quiet box puts a submarine into its quiet state. | Vessel classes, per-ship variation, twin shafts, quiet state |
| Manual | The game’s full Manual as a page, always open: search, section tabs, footnotes, science links with Back, and the live pictures. It is built from the same text, style sheet and code as the game’s Manual, so the two can’t differ. | Reading the Manual and its sources without starting a mission |
| Audio bench | Your sub and one contact (your class of sub, the enemy sub, a merchant ship or a fishing boat) in an otherwise empty ocean, with the game’s own waterfall, LOFAR and DEMON displays and sound. Buttons give the contact or your sub orders; 11 guided listening tests set up scenes for you. It remembers nothing and has no save or export: tuning and test marks are gone when the page closes. | Narrowband hums, propeller beat, Doppler, sound, layer and terrain effects |
| Tests | Every automated test, grouped by file. The list is read from the test files each time the game is built, so it is always complete. | Which checks exist for this version |

A web address can open a tab directly: add #world-map, #sound-paths, #manual, #audio-bench or #tests to the end. Switching away from the Audio bench turns its sound off.

### Proofs for features built since 10 December

Each feature below reads the same hidden world as the sensors above. I measured the numbers on 17 Dec 2026 (version 0.3.3) with a test program that drives the real game code, then checked the suite by hand in a browser. Each proof ends with steps to see it yourself.

#### 9. Narrowband (LOFAR): each machine’s hum, at the right bearing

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

#### 10. DEMON: counting propeller blades from the beat

A propeller makes noise that pulses once per blade per turn. DEMON processing measures that pulse rate. The merchant ship turns its shaft at 1.5 turns per second (90 rpm at 12 knots); its 5 blades give 7.5 beats per second. Measured from 7.1 km: **blade rate 7.5 Hz, shaft rate 1.5 Hz, ratio 5.00**, the true blade count.

**Check it yourself (Audio bench tab):** in Set-up, pick **Merchant ship**, set its speed to 12 kn and press **Start from this set-up**. After a few seconds DEMON shows a line at 7.5 per second (blade rate), and often fainter ones at 1.5 (shaft) and 15 (twice the blade rate). In Changes, give the contact **Set speed** 6 kn: as it slows, the lines move down to half, because shaft speed follows ship speed. (At the default 5 kn the lines sit at about 0.6, 3.1 and 6.3.)

#### 11. Doppler: a closing ship sounds higher

A source coming toward you squeezes its sound waves; one going away stretches them. The shift is the speed divided by the speed of sound (about 1,500 m/s). The merchant ship 3 km away at 12 knots (6.2 m/s):

| Merchant’s course | Its 60 Hz hum heard at | Physics says |
| --- | --- | --- |
| Straight toward you | 60.248 Hz | 60 × 1500 / (1500 − 6.2) = 60.248 Hz |
| Straight away | 59.754 Hz | 60 × 1500 / (1500 + 6.2) = 59.752 Hz |
| Crossing | 60.000 Hz | no shift |

**Check it yourself (Audio bench tab):** in Changes, press **Drive past you** (closest 500 m) and run at 10× (it passes about 7 game minutes later). The numbers panel’s **Doppler** row shows a plus percentage marked “closing”, which flips to minus and “opening” as the contact passes its closest point; with sound on, the pitch drops at that moment. The shift is too small to see on the LOFAR display (under 1 Hz on a 250 Hz-wide screen). Listening test **Merchant ship passes ahead at 800 m** sets this up for you.

#### 12. Generated sonar sound follows the simulation

The sound is made live from the same numbers as the displays: hiss for broadband noise, tones for the hums, pulsing at the blade rate, and Doppler. With the merchant at 288°:

| Situation | Merchant above background | Real-world reason |
| --- | --- | --- |
| Listening beam on it | +6.9 dB, beating at 7.53 Hz | The array’s beam gain |
| Beam 90° away | −33.1 dB (silent) | Off the beam, the array rejects it |
| Your own hiss at 4 kn vs 19 kn | 0 dB vs 33.7 dB above background | Flow noise deafens a fast sub |

**Check it yourself (Audio bench tab):** turn sound on (headphones help) and open the Tests tab inside the bench. Its 11 listening tests (own noise, the layer, hiding behind the ridge, baffles, ping and echo and more) each say what you should hear and the numbers behind it. Mark each Pass or Fail as you listen; the marks are not saved.

#### 13. Civilian ships move by real rules and show at their true bearing

A merchant ship sails a shipping lane at 12 knots and turns back at its end; fishing boats wander their fishing ground at up to 8 knots, changing course often. Their noise uses published figures: the merchant measured 161.0 dB in the sonar band (NRC 2003, Table 2-3). On the waterfall, the merchant’s loudest slice was 289.5° against a true bearing of 290.3°.

**Check it yourself (World map tab):** press **300×** and watch the merchant ship run straight along its lane and turn back at the end, while the fishing boats zig-zag inside their patches. Mission 1’s map has a fishing boat working the wreck’s area, because fish gather at wrecks.

#### 14. Pressure depth gauge and the tide

The depth gauge works like a real one: it measures water pressure and converts it to depth with the UNESCO formula (Fofonoff and Millard 1983), which a test checks against its published value. It reads within 0.2% of the true depth (350 m reads 349.43 m). The tide raises and lowers the sea surface by 2 m over 12.42 hours, the main lunar tide. Charts give depths at low water (“chart datum”), so true depth = chart depth + tide.

| Mission 1 | Tide | Wreck’s seafloor | Chart + tide vs true depth (open seafloor) |
| --- | --- | --- | --- |
| Start | 1.87 m, falling | 364.6 m | 318.52 + 1.87 = 320.40 m, matches |
| 3 hours later | 0.56 m, falling | 363.3 m | matches to 0.01 m |

**Check it yourself (World map tab):** pick **Mission 1** in the Map menu. Sea and weather shows the tide. Hover over open seafloor: “seafloor” equals “chart says” plus the tide. Press 300× for a minute and watch the tide fall and the numbers follow.

#### 15. The chart-depth fix: the chart no longer gives away the rocks

The “Chart depth here” gauge now reads the chart (Problem 1 below). At the five uncharted rocks, true depth and chart depth now differ, as they should:

| Rock | True depth (tide 1.87 m) | Chart says |
| --- | --- | --- |
| A (5.3 km E, 13.9 km N) | 308 m | 336 m |
| B (8.4 km E, 16.8 km N) | 321 m | 359 m |
| C (6.0 km E, 17.7 km N) | 282 m | 305 m |
| D (8.0 km E, 13.2 km N) | 353 m | 386 m |
| E (4.2 km E, 16.2 km N) | 252 m | 280 m |

**Check it yourself (World map tab):** pick **Mission 1**. Hover over a dashed yellow “uncharted rock” ring: the true depth is 25 to 40 m shallower than “chart says”. Then in the game, Mission 1, the Chart depth gauge matches “chart says”, and only the fathometer finds the rock.

#### 16. The edge of the operating area

The map is 24 km square. I drove my sub east at 15 knots from 23 km out: it stopped at exactly 24.000 km, flagged as at the edge, and the world logged “Your sub reached the edge of the operating area”. Turning back west frees it. In the game the panel warns 2 km and 1 km before the edge.

**Check it yourself (World map tab):** click the map near the east edge to steer there, set Speed to 25 kn and press 300×. Your sub stops at the edge and “Events” shows the message. Click back toward the middle and it moves away.

#### 17. Listening sector

The narrowband display can listen across a sector instead of one 5° beam. A wider sector hears everything inside it, but loses some of the beam’s advantage: a 40° sector costs 10 × log10(40 ÷ 5) = 9 dB, the standard array-gain rule. Two tests check this. The sector is only in the game (Passive tab), not in the suite yet.

#### 18. The screen layout fits the window (v0.3.5)

This is a layout check, not a sensor proof. In version 0.3.5 the open tab’s display gets the most space, and from 1280×560 up to 2560×1340 nothing scrolls. I measured the Mission 1 page in Chromium at 10 window sizes, on all 6 tabs, in both builds. At each size I recorded the display’s size in screen points and how far the page could scroll. Both builds made zero network requests.

| Window | Active scope before → after | Small chart before → after | Page scroll before → after |
| --- | --- | --- | --- |
| 1280×560 (laptop at 150% display scaling) | 160 → 350 | 371 → 256 | 167 → 0 |
| 1366×650 | 160 → 440 | 371 → 346 | 77 → 0 |
| 1366×768 | 183 → 503 | 439 → 411 | 0 → 0 |
| 1920×950 | 407 → 708 | 632 → 586 | 0 → 0 |
| 2560×915 (ultrawide) | 372 → 673 | 597 → 563 | 0 → 0 |

**Check it yourself:** open the game, start Mission 1 and open the Active sonar tab. Make the browser window narrower and shorter. When the tab is wider than it is tall, the ping controls stay beside the scope, and the page never gets a scroll bar. Firefox has not been tested yet.

#### 19. Sound bends through the water layers (milestone 4, v0.4.0)

Sound no longer travels in straight lines. The game now traces a fan of 241 sound paths from each source, and each path bends by Snell’s law as the sound speed changes with depth. This is the standard ray method used by real sonar prediction programs (Jensen and others, *Computational Ocean Acoustics*; Porter and Bucker’s Gaussian beams). It replaces the old fixed 10 dB layer loss and fixed 20 dB terrain loss. Every passive sensor, the sound you hear and the active sonar all use these traced paths.

| Check | Result | Real-world rule |
| --- | --- | --- |
| Uniform water, 1, 3 and 10 km | Within 1 dB of the textbook answer | Spreading plus the surface echo (direct path and its mirror image) |
| A bending path, 30 km long | cos(angle) ÷ sound speed stays the same within 0.02 % | Snell’s law |
| Mission 2 start (you at 50 m, enemy at 250 m) | 88.8 dB lost, mostly by bouncing off the seafloor; a straight line would lose 82.9 dB | In shallow water the layer bends sound away, and the seafloor carries some back |

**Check it yourself:** open the suite’s **Sound paths** tab. Pick Mission 2 and the line “From the enemy toward your sub”. The coloured picture is sound energy from the enemy, side-on. The thin lines are individual sound paths: they curve at the layer (the dashed lime line) instead of running straight. Click anywhere to read the loss there, the strongest path and the travel time.

#### 20. Shadow zones and convergence zones, on a deep-ocean test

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

#### 21. The surface duct and the layer

When the top of the water is well mixed, sound bends back toward the surface and gets trapped there: a surface duct. A sub below the layer is then hard to hear from inside it, and the other way round. Mission 2, source at 30 m, listener 8 km away, 950 Hz:

| Listener depth | Loss |
| --- | --- |
| 30 m (in the duct) | 71.2 dB |
| 60 m | 72.2 dB |
| 100 m | 75.7 dB |
| 250 m (well below the layer) | 78.1 dB |

**Check it yourself:** in the Sound paths tab, pick Mission 2, a custom line, and source depth 30 m. Paths launched nearly flat curve back up under the dashed lime line. Click above and below the line to compare.

#### 22. Seafloor bounce depends on what the seafloor is made of

Each bounce off the seafloor loses sound by the Rayleigh reflection formula, using real values for each material: mud (clayey silt) and fine sand from Hamilton’s measurements, and limestone rock including its shear waves. Loss in dB for one bounce, by grazing angle (how steeply the sound hits):

| Material | 2° | 10° | 20° | 45° | 80° |
| --- | --- | --- | --- | --- | --- |
| Mud | 0.8 | 7.6 | 12.7 | 14.1 | 14.3 |
| Sand | 0.1 | 0.4 | 0.6 | 6.9 | 8.5 |
| Rock | 1.6 | 8.7 | 16.6 | 9.4 | 4.1 |

Sand reflects almost everything below about 30° (its critical angle). Rock loses most at moderate angles, where it turns sound into shear waves. Passive listening uses these bounces too, which is why contacts in shallow water carry further than in open water.

**Check it yourself:** in the Sound paths tab the seafloor is coloured by material. On Mission 1, compare the energy picture where paths bounce off sand with where they bounce off mud: less sound carries on after the mud.

#### 23. Surface bounce depends on the sea state

A rough sea scatters sound away at each surface bounce, more for high pitches (Kirchhoff’s rough-surface rule, using wave height). Loss in dB for one bounce at 10° grazing:

| Pitch | Calm | Wave height 0.4 m | 0.9 m (the missions) | 1.9 m |
| --- | --- | --- | --- | --- |
| 950 Hz | 0 | 0.08 | 0.42 | 1.87 |
| 3,500 Hz (active, low band) | 0 | 1.13 | 5.70 | 10.72 |
| 25 kHz (active, high band) | 0 | 10.72 | 10.72 | 10.72 |

The loss stops growing at 10.7 dB because a very rough surface already scatters as much as it can.

**Check it yourself:** in the Sound paths tab raise **Sea state** and watch the energy that travels by surface bounces dim, most at the higher pitches.

#### 24. Terrain shadow on bent paths

A seamount in the way no longer costs a fixed 20 dB. Sound now goes around it however it can: over the crest, bouncing off the surface, or bending over the top, with a diffraction loss over the crest (the knife-edge rule, ITU-R P.526). Mission 2, two subs at 150 m, 6 km apart, 950 Hz:

| Line | Loss | Strongest path |
| --- | --- | --- |
| Through the seamount | 88.7 dB | bounces off the surface over the crest |
| Same distance, clear water | 73.4 dB | bounces off the seafloor |

The seamount costs 15.3 dB here. Behind a tall obstacle it can cost much more.

**Check it yourself:** on the suite’s **World map** tab, put the seamount between the subs. The new **Sound path** row shows the strongest path and the loss. The Audio bench’s “terrain” listening test plays the same effect.

#### 25. The water changes with place and time

The water layers now come from the map’s data instead of being one fixed column, so a later map generator can fill them in. On Mission 2:

| What changes | Value |
| --- | --- |
| Mixed layer depth, west / middle / east of the map at the start | 51 / 60 / 69 m |
| Mixed layer in the middle at the start / 1 hour / 3 hours (wind mixing) | 60 / 64 / 72 m |
| Surface warming at 19:00 / 14:00 next day (afternoon effect) | 0 / 0.8 °C |
| Sound speed at the surface vs 10 m down, 14:00 | 1,512.5 vs 1,511.0 m/s: sound bends down, so the surface duct breaks up |

The afternoon effect is a real sonar problem that crews plan around (Urick, *Principles of Underwater Sound*).

**Check it yourself:** in the Sound paths tab, move the **Mission time** slider from evening to afternoon. The sound-speed profiles picture changes and the duct near the surface weakens.

#### 26. Reverberation on pings

A ping now comes back from more than targets and the seafloor. Waves (Chapman and Harris’s surface scattering rule), sea life and the seafloor scatter some of it back, so the scope shows a haze that is strongest close in and fades with range. The sea life sits in the deep scattering layer, which rises at night and sinks by day, as in the real ocean: 80 m at midnight, about 290 m at dawn and dusk, 400 m at noon. In the automatic test, cells close to the sub are more than 3 dB brighter with reverberation than without it.

**Check it yourself:** in the game, ping on Mission 1 and look at the scope near the centre: it now has a speckled haze that version 0.3.5 didn’t show. Switch to the high band and narrow beam to cut it down.

#### Speed of the new physics (measured 17 Dec 2026)

The traced paths are kept and only traced again when a vessel moves more than 75 m or 2 % of the range, or after 30 game seconds. Measured in headless Chromium, 16× speed, window 1366×768, auto ping on:

| Mission | Before (v0.3.5): average / worst frame | After (v0.4.0): average / worst frame |
| --- | --- | --- |
| Mission 1 (pinging) | 66.9 / 99.9 ms | 73.0 / 150 ms |
| Mission 2 | 16.7 / 16.8 ms | 16.7 / 16.8 ms |

Mission 1 already ran at about 15 frames a second before this change, because of pinging at 16×. Each ping now takes about 90 to 175 ms to work out (it was 26 to 117 ms). Firefox has not been measured yet.

#### 27. Every ship is built from its class, within real ranges (milestone 4, v0.4.1)

Each kind of vessel is now a class with published ranges: loudness, shaft speed per knot (or a constant shaft speed for a controllable-pitch propeller), blade count, engine cylinders, generator hum. Each ship in a mission gets its own values inside those ranges, picked from the mission seed and its name, so the same seed always gives the same ships. Sources (McKenna et al. 2012; the US National Research Council’s *Ocean Noise and Marine Mammals*, 2003; engine-maker and ship studies) are listed in the in-game **Database**. Measured on Mission 2 with three seeds:

| Seed | Enemy sub loudness at 5 kn | Enemy pump hum | Ferry’s two shaft rates |
| --- | --- | --- | --- |
| 1 | 134.3 dB | 210.2 Hz | 2.000 and 2.039 Hz |
| 2 | 135.2 dB | 212.5 Hz | 1.905 and 1.931 Hz |
| 3 | 134.4 dB | 205.4 Hz | 1.843 and 1.862 Hz |

The new twin-shaft ro-pax ferry (Mission 2) turns its two shafts 1 to 2 % apart, so DEMON shows two sets of propeller lines. The 1 to 2 % gap is an assumption: real twin-shaft ships are never perfectly matched, but I found no published figure. A container ship now sails Mission 1’s westbound lane.

**Check it yourself:** open the suite’s **Vessels** tab, pick a map and change the seed. Each card shows the ship’s own values with a tick inside the class range. In the game, press **Database** (or I) to see every class and its sources.

#### 28. A submarine can go quiet

A real submarine rigged for quiet switches off machinery it can do without. A class marks which hums can be switched off. In the quiet state the enemy’s pump hum disappears, its generator hum stays, and its machinery noise floor drops by exactly 6 dB (the 6 dB is assumed for gameplay balance). The game’s Mission 2 enemy never goes quiet yet: that comes with enemy behaviour in later missions.

**Check it yourself:** in the **Vessels** tab, tick **Quiet** on the enemy sub and press **Sound now**: the pump line goes and the floor drops.

#### 29. Contact trackers follow the real trace

**New contact** (or T) puts a tracker on the waterfall cursor. Each sweep it averages the last 5 sweeps, looks within ±4° of the last bearing, and needs the trace 3 dB above the local background (the median of ±15° around it). It calls the contact lost after 60 s without it. On the faint Mission 2 enemy, below the layer, the tracker followed it for 18 minutes through a 90° turn, recording 541 bearings, never more than 0.14° from the true bearing. A tracker started on empty water gives up and says lost.

**Check it yourself:** in Mission 2, click a trace on the waterfall and press **New contact**. Open the side panel’s **Contacts** view: the bearing updates as the trace moves. Compare with the enemy’s true bearing on the suite’s **World map**.

#### 30. Target motion analysis: why you must turn

Passive sonar gives only bearings. On one steady leg, a target at half the range moving at half the relative speed gives exactly the same bearings, so range can’t be known. After you turn, that wrong answer stops fitting. The automatic test proves it with exact bearings: on one leg both answers fit within 0.01°; after a turn the wrong one misses by more than 3°. On the real game enemy after two legs, the true track fits within 2° and the half-range answer misses by more than 4°. The **Plot** tab shows the bearings over time, your solution’s line, the average miss and the number of legs. A solution is drawn solid on the chart once it fits within 1.5° over two legs.

**Check it yourself:** track the enemy, open **Plot**, and set range, course and speed until the line runs through the dots. Then check your answer on the suite’s **World map**, or in the Debrief.

#### 31. The Debrief shows the truth beside your chart

After a mission the Debrief switches between **Your chart** (the chart, where you thought you were, your bearing lines, contacts, plotting marks and reports) and **True map** (the real seafloor, optionally by bottom type, rocks missing from your chart, wrecks and every vessel’s real track, with your plot drawn faintly on top). A timeline replays the mission from the world’s own records (every vessel every 10 s, and your estimated position every 10 s). For each contact it says which vessel it really was, by comparing the tracker’s bearings with the true bearing to every vessel at the same moments: a match needs a typical miss of 3° or less. In a test run, a contact on the ferry was named “Ferry (bearings within 0.4°)”; a made-up contact pointing 100° away from anything was named as nothing. Ships beyond the operating area show at its edge with their distance off the map. Nothing is saved.

**Check it yourself:** finish a mission. Switch between the two maps, drag the timeline, and read **Your contacts**.

#### 32. The fathometer hears a 30° beam, like a real echo sounder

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

#### Speed with the new gameplay (measured 17 Dec 2026)

Two more ships and the trackers added no measurable cost. Headless Chromium, 16× speed, window 1366×768, 20 seconds each, two runs:

| Mission | v0.4.0: average / worst frame | v0.4.1: average / worst frame |
| --- | --- | --- |
| Mission 2 (listening) | 16.7 / 16.8 ms | 16.7 / 33.4 ms (one late frame in 20 s) |
| Mission 1 (auto ping) | 91 / 233 ms | 85 to 91 / 183 to 233 ms |

This machine was busier than on the earlier measurement, so the Mission 1 numbers are higher than in the table above for both versions. Game file size: Lite 217 → 272 KB, Standard font 315 → 370 KB.

#### 33. Keyboard controls: every action from either hand or the number pad alone (v0.4.2)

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

#### 34. Dark and light mode: every colour measured (v0.4.3)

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

#### 35. The Manual’s pictures are drawn by the real simulation (v0.4.4)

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

#### 36. Ship and sea noise follow their published sources (v0.4.5)

A source audit (now the Sources part of this doc) checked every number behind the game. Two noise models were changed, approved on 21 Dec 2026:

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

#### 37. A loud ship no longer floods LOFAR (v0.4.6)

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

#### 38. The Manual cites its sources, two levels deep (v0.4.7)

The Manual now links in two steps: **How to Play** and **Running a Sub** point to the science behind each topic, and **The Real Science** points to the published sources. Everything comes from one shared list, `src/sources/sources.ts`, so the Manual and the contact Database can’t disagree.

| What | Count in the v0.4.7 game file |
| --- | --- |
| Numbered footnotes in The Real Science | 56 |
| “Science” buttons from How to Play and Running a Sub | 31 |
| Sources listed in the Sources tab, each with full citation, where to find it, how the game uses it, changes made for gameplay, status and “Cited in” buttons | 42 (27 verified, 5 weak, 10 not opened yet) |
| Manual topics in all (57 written topics plus one per source) | 98 |

- **Numbering** follows the order The Real Science first cites a source, so source 1 is the first one you meet. Sources nothing cites yet come last.
- **Every jump is a button inside the page,** never a web link. Web addresses are shown as plain text, so the game still makes no network calls. A **Back** button returns you to where you were.
- **A typo can’t go live:** an unknown source name or topic title stops the build (test 75).
- **The 1986 contrast study** (DiVita, US Navy Submarine Medical Research Laboratory) is now cited in the LOFAR topic: 12 submarine school students found targets on a simulated waterfall equally well at high and low contrast. (Removed 23 Dec 2026: no openly readable copy or replacement was found.)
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

#### 39. LOFAR’s gain follows its source (v0.4.8)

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

**Not checked:** DEMON has its own tuned 10 dB gain, which has no source yet.

**Closed in v0.4.9 (proof 41):** DEMON now follows a sourced formula instead of its tuned 10 dB gain.

#### 40. The suite carries the game’s own Manual, and can be downloaded (v0.4.7)

The suite’s **Manual** tab is not a copy. The build pastes in the same Manual text (`src/manual/manual.md`) and the game’s whole style sheet, and runs the game’s own Manual code (`src/game/manual-view.ts`), set to show the Manual as a page with no Close button. Any change to the game’s Manual reaches the suite at the next build, and test 122 fails if the tab stops using those pieces. The front page now offers the suite like the game: **Download .html** and **Download as Text**, saved as `proof-suite-v<version>`. Test 123 checks that both links are there and that the front page describes every suite tab.

Measured in Chromium on 22 Dec 2026 (v0.4.7 plus this change):

| Check | Result |
| --- | --- |
| Topics in the suite’s Manual | 98, the same as the game’s, in the same 4 sections |
| Search for “thermocline” | 3 of 98 topics, as in the game |
| Science link from How to Play | opened The Real Science, and Back returned to How to Play |
| Live picture (waterfall) | drawn when its topic opened |
| Suite file size | 421 KB before, 696 KB after (the Manual brings its text and picture code) |
| Network requests, page errors | 0 and 0, on the suite and the front page |
| Text download | byte-for-byte the same as the .html |

**Not checked:** Firefox (not available in the cloud computer).

**Check it yourself:** on the front page, press **Open the Suite** and pick the **Manual** tab. Search, switch sections, open a topic with a picture, and press a science link, then **Back**. On the front page, **Download .html** under the suite saves a file that opens offline.

#### 41. DEMON’s line strength follows its sources (v0.4.9)

DEMON used to add a tuned 10 dB to every line. It now works out each line from how deeply the ship’s hiss pulses, the ship’s share of all the noise in the beam, and how narrow DEMON’s 0.1 Hz slices are:

line height = 20 log(pulse depth) + 20 log(ship’s share of the noise) + 44.3 dB

This is worked out from the pulsing-noise model in [Zhang, Wang and Du 2025](https://pmc.ncbi.nlm.nih.gov/articles/PMC12736511/) (hiss multiplied by a pulse, plus other noise). [Vishnu and Chitre 2017](https://arl.nus.edu.sg/wp-content/publications/Hari2017_RobustEstimation.pdf) agree that faint pulsing noise fades with the square of the signal-to-noise ratio. A test also runs a full DEMON analysis on made-up pulsing noise and gets the same line height within 1.5 dB.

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

**Still unproven:** the pulse depths (0.2, or 0.6 when cavitating), the shaft line being 10 dB weaker than the blade line and the second harmonic 6 dB weaker are tuned, with no measured source yet. A 0.1 Hz slice really needs 10 seconds of sound, but the game draws a finished line every 2 seconds. The 1954 report was read from a poor machine-read scan, so its equations still need checking by eye. Firefox was not tested.

#### 42. Colour palettes: all 8 looks measured (v0.4.11)

The Briefing’s **Palette** list, under **Start in Light Mode**, recolours everything, sonar screens and the Manual’s pictures included: **Standard** (as before), **Grayscale** (every colour turned into a grey of the same brightness), **Cool Blue** (a matter of taste, no realism claim) and **High Contrast** (for colour-blind players). Each works in dark and light mode. Every visit starts dark on Standard; nothing is saved.

High Contrast uses [Okabe and Ito](https://jfly.uni-koeln.de/color/)’s colour-blind-safe hues (RGB values from [Wong 2011](https://doi.org/10.1038/nmeth.1618)), each made lighter or darker only as far as needed for 7:1 text, and the [cividis](https://doi.org/10.1371/journal.pone.0199239) colour map on its sonar screens. Contrast is measured as [WCAG 2.2](https://www.w3.org/TR/WCAG22/) defines it; colour blindness is simulated with [Machado, Oliveira and Fernandes 2009](https://doi.org/10.1109/TVCG.2009.113). Separation is the CIE 1976 colour difference (ΔE) between the four accent colours (orders, contacts, caution, danger): about 2 is just noticeable, above 10 clearly different. Measured 22 Dec 2026 from the colours in the code:

| Look | Weakest text (AA needs 4.5:1) | Weakest chart symbol on water (needs 3:1) | Worst separation, any kind of colour blindness |
| --- | --- | --- | --- |
| Standard dark / light | 6.2 / 5.3:1 | 1.0 (14 weak spots) / 3.2:1 | 8 / 4 |
| Grayscale dark / light | 6.2 / 5.3:1 | 1.0 (14) / 3.3:1 | 0 to 4 (no colour, on purpose) |
| Cool Blue dark / light | 6.4 / 5.3:1 | 1.8 (6) / 3.2:1 | 19 / 6 |
| High Contrast dark | 7.0:1 (AAA) | 4.5:1 | 31 red-green, 10 blue-yellow |
| High Contrast light | 7.0:1 (AAA) | 4.5:1 | 10 red-green, 9 blue-yellow |

- **Standard is unchanged:** screenshots of the Helm tab and the Manual’s waterfall picture, in dark and light mode, match v0.4.9 exactly (0 pixels differ).
- **Switching mid-mission works:** the waterfall and LOFAR history and the Manual’s pictures redraw in the new colours.
- **0 network requests** while playing and switching. Each game file grew by about 19.5 KB. Tests 104 to 112 check all of this.

**Known, not changed yet:** dark Standard, Grayscale and Cool Blue charts have weak spots on the palest shallow water (on hold until all looks have been played).

**Not checked by me:** Firefox (only Chromium is available here).

#### 43. The Manual’s seafloor bounce picture, and marks on claims with no source yet

The Real Science topic “Bounces off the Seafloor and Surface” now has a twelfth live picture. The game traces one made-up sea twice with its own sound model (`traceEnergyGrid`, the same code the sonar uses): 120 m deep, flat, a source 90 m down sounding at 1 kHz across 8 km. The top copy has a sand floor and the bottom copy a mud floor (`bouncePicture` in `src/manual/figure-scenes.ts`). Nothing else differs. Mud absorbs more at every bounce, so the sound over mud fades sooner.

Measured with the game’s code on 23 Dec 2026 (v0.4.12), averaged over depths 20 to 100 m:

| 4 km from the source | Loss (dB) |
| --- | --- |
| Over sand | 68.9 |
| Over mud | 77.4 |
| Mud quieter by | 8.6 |

Test 67 fails unless mud is 7 to 11 dB quieter there, so the caption’s “about 9 dB” stays true. The picture stops at 8 km on purpose. Farther out only the shallowest paths survive over either floor, because they bounce below the critical angle and lose almost nothing (“mode stripping”), so sand and mud end up nearly equally loud (about 91 dB) and the contrast disappears.

Claims without a source are now marked in the Manual. A claim with no source yet ends in a dashed **?** button instead of a numbered footnote. It opens **Not Sourced Yet** at the end of the Sources tab, which explains the mark and has a button back to each topic that holds one. There are 10 marks in 9 topics: the 2.5° per second rudder rate, the afternoon warming figures, the ridge-crossing formula, the rock shear formula, the ferry’s shafts 1 to 2% apart, the 6 dB quiet-state drop, LOFAR’s Evened settings, DEMON’s pulse depths and line strengths, the scattering layer’s figures, and the seawater density formula. Test 78 checks that every mark jumps there and that the list names every marked topic. When a source is found, the mark becomes a footnote.

- **Follows the palette:** in Chromium both canvases redraw on each of the four palettes (Standard, Grayscale, Cool Blue, High Contrast), in 0.6 to 0.9 s the first time the topic opens.
- **0 page errors and 0 network requests** in the game file while opening the picture, pressing a **?** and going back.
- Each game file grew by 6,086 bytes over v0.4.11 (lite 438,981 to 445,067 B; standard font 539,223 to 545,309 B).

**History:** on High Contrast the orange “Over sand” and “Over mud” labels sat on yellow near the source and were hard to read (v0.4.12; fixed in v0.4.13, below). The other pictures’ source dots share that colour.

**Fixed in v0.4.13:** the labels were hard to read on every palette, not only High Contrast, because a source sits in the loudest, brightest part of every colour map. Label text is now light on a dark plate; dots take the palette’s coral with a dark ring. Measured in Chromium on 23 Dec 2026 (label text against the colour under it, WCAG 2.2 contrast ratio; 4.5:1 is the minimum for text):

| Palette | v0.4.12 | v0.4.13 |
| --- | --- | --- |
| Standard | 2.1:1 | 9.9:1 |
| Grayscale | 2.1:1 | 9.9:1 |
| Cool Blue | 2.1:1 | 10.0:1 |
| High Contrast | 2.0:1 | 15.8:1 |

The v0.4.12 figures compare the label colour with the brightest colour inside its box; the v0.4.13 figures compare the light text with the plate behind it. The suite’s Sound paths tool uses the same drawing code, so its “source” label changed the same way. The distance labels along the top and side of these pictures are still faint over the loudest colours.

**Check it yourself:** open the Manual, The Real Science, *Bounces off the Seafloor and Surface*, then switch the Palette list in the Briefing; the “Over sand” and “Over mud” labels should read clearly on all four.

**Not checked:** Firefox (the container has Chromium only).

**Check it yourself:** open the Manual, go to **The Real Science**, open **Bounces off the Seafloor and Surface** and compare the two strips 4 km out. Then press any dashed **?** (for example in **Where Ship Noise Comes From**) and use the buttons under **Marked in** to jump back.

### What is simplified or scripted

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

### Problems found, and what I couldn't check

**History: both problems below are fixed**, as reported in the v0.3.3 update of 17 December 2026. See proof 15 (chart depth) and proof 16 (map edge). The original reports are kept as written.

I changed no game code. These are reported for you to decide on.

Decision (11 Dec 2026): both problems are on the list for a future update, not fixed now.

#### Problem 1: "Chart depth here" gives away the hidden rocks

The "Chart depth here" gauge (Ship's status panel) is supposed to show what the old chart says at your estimated position. It actually reads the **true** seafloor (`src/game/main.ts`, line 444, uses `world.terrain` where it should use `world.chartTerrain`). In Mission 2 the two are the same, so nobody would notice. In Mission 1 the gauge secretly reveals every uncharted rock:

| Uncharted rock | Gauge shows (true depth) | Chart actually says |
| --- | --- | --- |
| A (5.3 km E, 13.9 km N) | 306 m | 336 m |
| B (8.4 km E, 16.8 km N) | 319 m | 359 m |
| C (6.0 km E, 17.7 km N) | 280 m | 305 m |
| D (8.0 km E, 13.2 km N) | 351 m | 386 m |
| E (4.2 km E, 16.2 km N) | 250 m | 280 m |

The fix is a one-word change, plus a test so it can't come back.

#### Problem 2: you can drive off the edge of the map

In experiment 7 my sub, heading east, ended up 26.8 km east, past the 24 km edge of the map, with no warning. Beyond the edge, the seafloor simply repeats the depth at the edge. Options: a warning, an invisible wall, or a larger map.

#### What I couldn't check

- **Whether it feels right to play.** Numbers can prove the sensors are honest; only you can judge if the game is fun and readable.
- **Real-world accuracy of the tuned numbers** (the sonar gains). They give the right behaviour, but I didn't compare each against a published real sonar. Since v0.4.0 the layer and terrain losses are no longer tuned numbers; they come from the traced paths.
- **Sound you'd hear through speakers.** Since milestone 3 the game makes sound from the simulation (proof 12), but I can’t listen to it. Whether it sounds right is yours to judge, with the Audio bench’s listening tests.

### Keeping this document up to date

This is a living document. Every build that adds or changes a feature also updates it in the same change:

1. Add a numbered proof for the feature, with measured numbers and **Check it yourself** steps in the suite (or say plainly why it can’t be checked there yet).
2. Update the automated-tests list in the Tests part (count, date and a plain-words line for each new test). The suite’s Tests tab updates itself.
3. If a proof needs a new tool, add it as a tab of the Proofing and testing suite (one entry in `SUITE_TOOLS` in `scripts/build.mjs`).
4. Copy the document into the repository as `docs/sources-and-proofs.md`.

When the physics or a source changes, update the Physics and Sources parts in the same change too.

Next up: milestone 5 (see the Roadmap).

#### 44. The Manual says where the game differs from its sources

The source audit found three places where the game's numbers differ from what their sources say. The decision was to leave the game as it is for now and say so in the Manual. The Real Science now has a line starting **Differs from its source:** in each of the three topics, citing the source it differs from. Nothing in the simulation changed.

| Topic | Game | Source | Cited |
| --- | --- | --- | --- |
| Spreading and Absorption | Thorp's formula: 0.069 dB/km at 1 kHz, 0.135 at 2 kHz, 1.187 at 10 kHz | Francois and Garrison 1982, Table IV (10 °C, salinity 35, pH 8): 0.060, 0.123, 0.963 | francois-garrison-1982 |
| Layers in the Water (afternoon effect) | 0.8 °C warming over the top 15 m | DOSITS: 1-2 °C in the top few metres | dosits-history-1930s |
| Echoes (deep scattering layer) | **History (until v0.5.2, now 5 cm a second, proof 49):** 3 hours to rise or sink, about 3 cm a second | DOSITS: measured moves of 5-12 cm a second | dosits-scattering-layers |

The Thorp figures were worked out with the game's own function on 23 Dec 2026: it fades 15% more at 1 kHz, 10% at 2 kHz and 23% at 10 kHz. Over 24 km that is 0.22, 0.29 and 5.38 dB more loss. The afternoon-effect line no longer carries a ? mark, because a source now backs it, so the Manual has 11 ? marks. Citing Francois and Garrison and the DOSITS history page in The Real Science renumbers the Sources tab from source 6 onward. The Manual text doc was checked against the game's own numbering: all 78 footnotes and the order of the 57 sources match.

**Check it yourself:** open the Manual, The Real Science, *Spreading and Absorption*, *Layers in the Water* and *Echoes: What Active Sonar Sees*, and look for the line that begins **Differs from its source:**.

#### 45. Settings window and sonar display polarity (v0.4.15)

A **Settings** window (top bar, Esc menu or Briefing) gathers the player's choices: mode, palette and the new **Sonar Polarity**, the two keyboard switches (moved there from the Esc menu), and the sound controls (the same as the top bar's, kept in step). The game pauses while it is open. Nothing is saved: every visit starts dark, Standard, Bright Signals.

**Sonar Polarity** chooses which way round the sonar screens shade sound. **Bright Signals** ("white hot", the default) is how the game has always looked: loud is bright on a dark screen. **Dark Signals** ("black hot") runs each palette's colour scale backwards: loud is dark on a light screen. Real displays offer the same choice: a [Humminbird fish-finder manual](https://www.manualslib.com/manual/710188/Humminbird-561.html?page=19) lists both "Inverse" (strong returns light) and "Structure ID" (strong returns dark), and [Raymarine's sonar settings](https://docs.raymarine.com/81406/en-US/latest/SonarDisplaySettingsMenuSV-E37377C6.html) have "Invert colors" beside the palette list. Only the sonar screens flip (waterfall, scope, LOFAR, DEMON, fathometer, and the Manual's pictures of them); instrument faces stay dark. Measured 23 Dec 2026 from the colours in the code:

| Palette with Dark Signals | Weakest text: scale numbers (needs 4.5:1; 7:1 in High Contrast) | Weakest mark: cursor, sector, own ship (needs 3:1; 4.5:1 in High Contrast) | Loudest against silence |
| --- | --- | --- | --- |
| Standard | 6.9:1 | 4.9:1 | 14.5:1 or more |
| Grayscale | 6.8:1 | 4.9:1 | 14.5:1 or more |
| Cool Blue | 7.2:1 | 4.9:1 | 17.5:1 or more |
| High Contrast | 9.2:1 | 4.7:1 | 12.8:1 |

- **Bright Signals is unchanged:** a Helm tab screenshot matches v0.4.13 except the top bar (which gained the Settings button), and the Manual's waterfall picture matches exactly (0 pixels differ).
- **Switching works mid-mission:** the waterfall, LOFAR and DEMON history, the scope and the Manual's pictures redraw at once; the game stays paused while Settings is open; Settings' sound buttons and volume move the top bar's.
- **0 network requests** while playing and switching. Each game file grew by about 12 KB. Tests 113 to 116 check all of this.

**Not checked by me:** Firefox (only Chromium is available here).


#### 46. The Manual's Sources give a plain status line (v0.4.17)

Each source in the Manual's **Sources** tab ends with one plain line: **Status:** and its verdict, for example "Checked: the source says what the game uses." The detailed notes on how each source was checked are working notes for the project, so they now live only here (Sources part, Checking notes). Test 79 checks that the Manual shows the status line and never the notes. A few entries were also reworded to drop project-internal references (finding numbers, source ids, "next table").

**Check it yourself:** open the Manual (in the game or the suite's Manual tab), go to **Sources**, and open any source: its last line before **Cited in** is a single Status sentence. (**History:** since v0.5.3 the Status is the last row of the source's table, proof 50.)

#### 47. Water probes, and Mission 3 (v0.5.0)

The **Water** tab (key 8) launches two kinds of probe. A float takes the probe up to the surface; then it sinks and draws the water on a graph, about 2 minutes to 760 m. The probe reads the hidden water where and when it was launched and adds its own small error, inside the limits the maker gives: 0.1 °C, 0.25 m/s and 2% of depth. The game never marks the layer; the player reads it off the bend. A solid line was measured; a dashed line was calculated (a temperature probe’s sound speed).

**The probe follows the real water** (measured 23 Dec 2026, tests 248 to 251): over five different probes every temperature reading stays inside those limits at every depth; the layer read off the graph is within 5 m of the true layer in the west, in the east (more than 10 m deeper there) and 4 hours later.

**Mission 3 teaches what it says.** The submarine's sound compared with what the sonar needs (0 dB is just visible), from the starting place, averaged over 10 minutes:

| Your depth | Submarine on the waterfall |
| --- | --- |
| 50 m, above the layer (100 m) | -2.9 dB: too faint |
| 250 m, below the layer | +8.6 dB: clear |

Nothing in the physics or the sonar was changed to get this: it comes from where the submarine is and how fast it goes. A scripted player using only the probe, the waterfall and the chart wins the mission (this test was replaced by test 228 in v0.5.1).

**Missions 1 and 2 are unchanged.** The same scripted 40 minutes of each, with the same random noise, gives exactly the same waterfall, ping echoes and ship positions before and after. The Mission 2 briefing no longer says how deep the layer is; the player measures it.

| | Before (v0.4.16) | After (v0.5.0) |
| --- | --- | --- |
| Mission 2 submarine heard | 64% of the time | 64% |
| Mission 1 container ship heard | 100% | 100% |
| Fingerprint of everything heard, Mission 1 / Mission 2 | 34bec420 / 907a5385 | 34bec420 / 907a5385 |

**Our guesses, marked ? in the Manual:** the float rises at 3 m/s, and the sound-speed probe falls like the temperature probe. No published figure was found for either. Left out: the sound the launch makes, and wires that break early.

**Check it yourself:** in the suite, open **Water probes**. The teal line is the probe, the white dashes are the true water. Change East, or Mission time to 240 minutes, and the true layer moves; the probe follows. **Launch Another** gives a probe with different small errors.

**Not checked by me:** Firefox (only Chromium is available here).

#### 48. The towed array (v0.5.1)

A 156 m line of hydrophones on a 500 m cable that the player streams behind the sub. It is worked out from its shape and place in the simulated sea, not given a bonus.

**It hears more, for two reasons** (measured 24 Dec 2026, Mission 3's sea, 250 m deep, dB). It is about ten times longer than the hull array's effective length, which is worth 9.9 dB. And your own noise reaches it from far away:

| Speed | Sea noise | Your noise at the hull array | Your noise at the towed array | Towed array's lead |
| --- | --- | --- | --- | --- |
| 4 kn | 95.8 | 74.2 | 76.8 | +9.8 dB |
| 8 kn | 95.8 | 92.2 | 84.9 | +11.1 dB |
| 12 kn | 95.8 | 102.8 | 93.0 | +15.8 dB |
| 18 kn | 95.8 | 113.4 | 104.9 | +17.9 dB |

At 4 knots the towed array's own noise is a little higher than the hull's: that is water flowing past it. Both are far below the sea's noise, so it costs nothing there.

**A turn bends it, minutes later.** After ordering a 90° turn:

| Speed | Sub on its new course after | Array bent (loses over 6 dB) | Worst loss, straight out to the side |
| --- | --- | --- | --- |
| 4 kn | 1 min 44 s | from 4 min 22 s to 6 min 44 s | 19.8 dB |
| 8 kn | 54 s | from 2 min 14 s to 3 min 24 s | 19.7 dB |
| 12 kn | 54 s | from 1 min 32 s to 2 min 34 s | 19.2 dB |

**Left or right.** Every contact shows on its real bearing and mirrored across the array. After a turn the real one is still within 2° of the true bearing and the mirror image has moved by twice the turn (test 221). The sound and the narrowband displays hear both alike (test 222).

**Mission 3 needs it.** The submarine moved from about 7 km to 11 km away and slowed from 5 to 4 knots. Its sound compared with what each array needs (0 dB is just visible), averaged over 10 minutes at 4 knots:

| Your depth | Hull array | Towed array |
| --- | --- | --- |
| 50 m, above the layer | -11.3 dB | -2.8 dB |
| 230 m, below the layer | -0.6 dB: barely there | +8.4 dB: clear |

No sound rule or sonar number was changed for this. A scripted player using only the probe, the towed array and the chart wins (test 228). With six different sets of random noise its report was 269 to 525 m out, in 46 minutes of mission time. **History:** proof 47's Mission 3 table describes v0.5.0, before the submarine moved.

**Missions 1 and 2 are unchanged.** The same scripted 20 minutes of each, with the same random noise, gives exactly the same waterfall, narrowband lines, soundings and ping echoes before and after:

| Fingerprint of everything heard | Before (v0.5.0) | After (v0.5.1) |
| --- | --- | --- |
| Mission 1 | d361733cef4b714e | d361733cef4b714e |
| Mission 2 | a3bcbf8186945584 | a3bcbf8186945584 |

**Our guesses, marked ? in the Manual:** the cable's length, the winch's speed (2 m/s) and the 2-knot limit. **Simplified:** the array follows your track exactly and rides at the depth you had there; its hydrophones are taken to be close enough together at every pitch; its gain is worked out from the hull array's 5° beam at mid-band, and the hull array keeps that gain at low pitches too.

**Check it yourself:** in the suite, open **Towed array** and press **Play**. The bend travels down the cable, the teal line drops while it passes, and only the amber mirror line ends up somewhere new.

**Not checked by me:** Firefox (only Chromium is available here).

#### 49. Sea life, rain and currents (v0.5.2)

**Animals make sound the way their sources measured it.** Each one is a real sound source in the simulated sea, so its sound bends, fades and gets blocked like a ship's.

| Animal | Sound in the game | Source |
| --- | --- | --- |
| Humpback whale | Separate notes of about 1 s, pattern every 11 s, 169-177 dB | Guazzo et al. 2020; Mercado 2016 |
| Fin whale | One pulse of 14.7-29.2 Hz, 0.88 s long, every 14.5 s, 190.5 dB | Garcia et al. 2018 |
| Fish chorus | Peaks 2.1 hours after sunset, 3 dB down about an hour either side | McCauley & Cato 2016 |
| Snapping shrimp | Never stops; 110 dB across 1.5-20 kHz just above the bed | Bohnenstiehl et al. 2016 |

**They can be told apart from ships.** None gives a DEMON line or a LOFAR line that stays (test 169). The waterfall alone can't do it: each line adds up 2 seconds, so a humpback 15 km away is a steady 36-44 dB band 16° wide, like the merchant ship's (28-33 dB, 14°), and the gaps between its notes show only on LOFAR and by ear (test 163). A crowd of animals is wide even when dim: in Mission 3 the fish school's smudge is 16° wide where the submarine's streak is 2° (measured 24 Dec 2026, towed array, 230 m deep).

**Whales and fish echo a ping** (tests 171 and 172). Average echo of a full-power, low-pitch ping, compared with the same water without the animal (each 60 m or 110 m deep, measured 24 Dec 2026):

| Range | Haze alone | Humpback, side-on | Haze alone at the school | Fish school |
| --- | --- | --- | --- | --- |
| 1.5 km | 36.1 dB | 53.9 dB | 35.9 dB | 39.6 dB |
| 3 km | 28.2 dB | 41.7 dB | 28.4 dB | 30.4 dB |
| 6 km | 19.8 dB | 30.9 dB | 21.5 dB | 23.9 dB |

A whale is a clear blip; a school is only a slightly brighter patch. In Mission 3 itself, 40 minutes in and 50 m deep, the humpback stands 9.9 dB above the haze from 6.7 km away, but the school only 0.3 dB from 4.6 km: the sea-life layer is at the same depth then and hides it. The strengths are published ones (Geoffroy et al. 2016; Irigoien et al. 2014; Gong et al. 2010) and were not raised to make the school easier to see. Shrimp give no echo of their own.

**Whales are played at their real pitch** (test 173). Machinery hums are played two octaves up for small speakers; the first test copy did that to the humpback too, which put the middle of its song at 1,236 Hz instead of 309 Hz.

**The sounds were measured against real recordings** (NOAA Fisheries' humpback and snapping shrimp clips, one of each; tests 174 and 175):

| | Real | First version | Now |
| --- | --- | --- | --- |
| Humpback: share of time with sound | 38% | 92% | 47% |
| Shrimp: time for a click to fade by 10 dB, in the sonar's band | 1.0 ms | 2.0 ms | 1.0 ms |
| Fish: length of one pop (McCauley & Cato 2016) | 4.7 ms | about 2.9 ms | 4.7 ms |
| Exact repeat | none | every 4 s | none |

Real recordings also carry echoes, which the game's sounds don't yet have.

**Rain raises the sea's noise while a shower is overhead** (test 176). Mission 3's shower, for a sub that stays at the starting place at 230 m:

| Mission time | Rain overhead | Sea noise rises by |
| --- | --- | --- |
| 10 min | 0.3 mm/h | 0.0 dB |
| 20 min | 8.2 mm/h | 1.0 dB |
| 30 min | 29.1 mm/h | 4.6 dB |
| 40 min | 12.4 mm/h | 1.8 dB |
| 60 min | none | 0.0 dB |

**The current differs by place and depth** (Mission 3, knots):

| Depth | At the start | North side of the eddy | South side of the eddy |
| --- | --- | --- | --- |
| Surface | 0.28 | 0.80 | 0.03 |
| 50 m | 0.21 | 0.53 | 0.08 |
| 230 m | 0.09 | 0.22 | 0.03 |

An hour at 4 knots leaves the plotted position 630 m out at 50 m deep and 258 m out at 230 m. Before, it was 556 m at any depth.

**The sea-life layer moves at its measured speed.** It now rises and sinks at 5 cm a second (DOSITS), 320 m in 1 hour 47 minutes, centred on 18:30 and 05:30. Before, it took 3 hours (3 cm a second).

**Mission 3 is still winnable.** A scripted player who uses only the probe, the towed array and the chart, and leaves wide bands alone (the briefing says this submarine is quiet, so its streak is thin), finds the submarine with every ship, animal and the shower present (test 182). With six different sets of random noise it picked the same bearings each time: 144 m out, 46 minutes of mission time.

**Missions 1 and 2:** the same scripted 30 minutes, with the same random noise, gives exactly the same waterfall, narrowband lines and ship positions before and after. Only the haze on pings changed, because it is evening there and the layer is deeper at that hour than it used to be:

| Average brightness on the ping scope | Before (v0.5.1) | After (v0.5.2) |
| --- | --- | --- |
| Mission 1 | 26.7 dB | 24.2 dB |
| Mission 2 | 26.0 dB | 24.5 dB |

**Our guesses, marked ? in the Manual:** the order and overtones of the humpback's notes, how rain noise falls off outside 1-10 kHz, the eddy's shape and speed, and how fast the current fades with depth. **Simplified:** whales never pause to breathe, their echo is the same at both pitches and at any depth, the fin whale borrows the humpback's echo, and the fish school is far smaller than the real chorus, so that it has a bearing.

**Cost:** 30 simulated minutes of Mission 3 took 2.8 s to work out before and 7.6 s after, still over 200 times faster than real time.

**Check it yourself:** in the suite, open **Sea life and weather**. The map shows the currents, animals and shower; the graph shows the layer's depth through the day, old and new.

**Not checked by me:** Firefox (only Chromium is available here), and how the animals sound to a person's ear.

#### 50. Each source's details in a table (v0.5.3)

Each source in the Manual's **Sources** tab now opens to a two-column table with one labelled row per detail: Title, Author or Authors, Year, Type, Published in, Where to find it, How the game uses it, Changes made for gameplay and Status. A row is left out when the source has nothing for it (for example, a web page with no year). Under the table, **Cite as** gives the same details as one written-out reference, then the **Cited in** buttons. Test 80 checks the row labels and their order, that empty rows are left out, and that the reference stays.

To keep the file small, the tables aren't stored ready-made. The game file holds the 79 sources once, as a compact list, and the Manual draws every table from it when it starts (`src/manual/source-details.ts`). The player sees the same tables, and the Manual's search finds their words. Stored as finished HTML they would have added about 43 KB to each file; this way each file is about 9 KB *smaller* than v0.5.2 (lite 542,308 to 532,991 bytes; standard font 642,550 to 633,233), because the labels and the written-out reference are now put together by the game instead of being stored for each source.

Measured in Chromium on both built games and the suite's Manual tab: 79 sources, 79 tables, 79 Status rows, no empty boxes left, a search for "Mackenzie 1981 coefficients" finds the two sources that say it, no page errors and no network requests. On a 390-pixel-wide phone screen, the labels take about a third of the width and long web addresses wrap.

**Check it yourself:** open the Manual (in the game or the suite's Manual tab), go to **Sources**, and open any source.

#### 51. The Manual on its own page, and as readable text (v0.5.4)

The front page has a **Read the Manual** box. **Open the Manual** shows the game's full Manual on a page of its own, with no game: the same tabs, search, pictures, footnotes and source tables as in the game. **Download .html** saves that page as one file that works offline. **Download as Text** saves the Manual's words as plain text for any text editor. The Manual inside the game stays as it was.

Nothing is copied by hand, so the three can't drift apart. The page is the suite's Manual tab (`src/manual-tab/`) built on its own with the game's built-in font. The text is written at build time by `src/manual/plain-text.ts` from the same HTML the game's Manual uses, with the source tables filled in. Sections are in capitals, topics are underlined, footnotes are [12] and unsourced claims are [?]. Each picture appears as its caption, and each source as labelled lines (Title:, Author:, ... Status:) with its "Cite as" line. Tests 205 to 210 check this, including that every topic title, footnote, picture caption and source is in the text and no page code is left over.

Sizes in v0.5.4: the Manual page is 464,264 bytes and the text is 159,354 bytes. Both game files are unchanged apart from the version number (lite 532,991 bytes, standard font 633,233). In v0.5.3 they matched the live files byte for byte, before the version was raised.

Measured in Chromium, at desktop width and at 390 pixels (phone): the front page's three links point to the right files. The Manual page shows all 79 source tables, its search and Back button work, and nothing runs off the side of the screen. The text file opens as text. No page errors and no network requests on any of the three.

**Check it yourself:** on the front page, press **Open the Manual**, then try **Download as Text** and open the file in Notepad or TextEdit.

**Not checked by me:** Firefox (only Chromium is available here).

#### 52. Random maps (v0.5.5)

**Random Map** in the Missions menu makes a new sea from a short code such as SUB-482913: the seafloor, the water, the weather, the chart, the ships and animals, your starting place and the target. The same code gives the same map on every computer running the same version of the game (test 135). There are four goals: find the wreck, find the submarine, identify every contact, and freeplay, which has nothing to win or lose.

**Missions 1, 2 and 3 are unchanged.** Each was played for 30 minutes with the same orders and the same random numbers, in v0.5.4 and in v0.5.5: a turn, a dive, two pings, a water probe, and in Mission 3 the towed array.

| Compared, v0.5.4 with v0.5.5 | Mission 1 | Mission 2 | Mission 3 |
| --- | --- | --- | --- |
| True seafloor, chart, every vessel's position | Identical | Identical | Identical |
| Waterfall (480 lines; Mission 3 also 480 from the towed array) | Identical | Identical | Identical |
| LOFAR and DEMON | Identical | Identical | Identical |
| Two pings, and a water probe | Identical | Identical | Identical |
| Navigation estimate | Identical | Identical | Identical |
| Briefing text | Identical | Identical | Identical |

One thing differs in Mission 3's Debrief: a contact that pointed at fish or shrimp used to be listed as nothing. It now names them, because such a wide source counts across its whole width when nothing else lies on that bearing.

**Can the maps be won?** Before a map is shown, the game checks that the start is safe and that the target can be heard or seen from more than one place; maps that fail are thrown away (test 143). Then a script that reads only the instruments played hundreds of them:

| Goal | Maps won | Mission time, half under | 90% under |
| --- | --- | --- | --- |
| Find the wreck | 89 of 90 | about 96 min | 106 min |
| Find the submarine | 199 of 200 | about 70 min | about 150 min |
| Identify every contact | 74 of 75 | 16 to 52 min in different batches | not recorded |

Times are on the mission clock, which can run up to 16 times faster than real time. What the script doesn't show: it played the submarine maps without other ships and sea life, because it can't tell them apart, and on the contact maps it is told what a contact is once it has tracked it. So the table shows that every sound can be found, not how hard it is to put a name to it. The three lost maps were a submarine the script didn't find in five hours, a wreck it didn't find in 99 minutes, and a fish chorus too faint for it to track.

**How long a map takes to make** (60 maps of each goal, in Node.js): half the wreck and submarine maps take about 0.3 seconds, contact maps 0.6 seconds and freeplay under 0.01. The slowest contact map took 4.6 seconds, because several attempts were thrown away.

**The chart is really drawn from soundings.** A pretend survey ship runs lines over the hidden seafloor, and the chart knows only what it measured, so it is close at the soundings and can be far out between them (test 142). The soundings show as dots on the Chart tab.

**A crash fixed on the way:** after more than two hours of mission time, the oldest track records are dropped. Asking for the very first moment left could then stop the Debrief. The same fault was in v0.5.4 and earlier (test 161).

Measured in Chromium at desktop width and at 390 pixels (phone), for all four goals: the New Map screen, the briefing and the start work, nothing runs off the side, there are no page errors and no network requests.

**Briefings open at the top.** They used to open scrolled down to the Take Command button, so the orders at the top were easy to miss. The browser scrolls to whatever button gets the keyboard, and that one is last. Measured in Chromium, how far down each briefing opened:

| Window | v0.5.4 (Missions 1 / 2 / 3) | v0.5.5 |
| --- | --- | --- |
| 390 × 844 (phone) | 1,576 / 1,488 / 1,901 pixels | 0 |
| 1366 × 800 | 474 / 502 / 712 pixels | 0 |
| 1920 × 1080 | 210 / 238 / 448 pixels | 0 |

Pressing Enter still takes command straight away.

Sizes: lite 532,991 to 585,950 bytes; standard font 633,233 to 686,192.

**Check it yourself:** in the game, open **Missions**, then **Random Map**, and press **New Map** a few times. Then open the suite's **World map** tab, choose **Random map** and type the same code to see the truth behind it.

**Not checked by me:** Firefox (only Chromium is available here), and how hard the contact maps are for a person.

#### 53. The code explains itself (v0.5.6)

The **Standard font** download now holds the whole game with its explanations: a START HERE guide, a banner where each source file begins, every real name, and every note. Open the text download in any text editor to read it. **Lite** and the Manual page stay compact, with one line at the top saying where the explained version is.

**The notes changed nothing in the game.** With the notes stripped out, the code of all 11 pages (the game, the Manual page and the suite's tools) was character for character the same as in v0.5.5. That was measured before the keyboard fix below, which is the only change to the code.

| Compared with v0.5.5 | v0.5.5 | v0.5.6 |
| --- | --- | --- |
| Standard font file | 686,192 bytes | 1,368,933 bytes |
| Lite file | 585,950 bytes | 571,954 bytes |
| Time to draw a frame, Standard font | 2.84 ms | 3.07 ms |
| Time to draw a frame, Lite | 3.12 ms | 2.93 ms |

The frame times differ by about as much as two runs of the same file do. The same scripted moves were played in both versions, in Missions 1, 2 and 3 and on two random maps. All 34 screens, words and pictures, came out identical, in both files.

**One fix.** With the Random Map screen open during a mission, keys still steered the paused mission: W raised its ordered speed from 4 to 8 knots. The keys now work the window that is open. The direction keys move between its choices and buttons, and the mission's orders stay as they were (test 55).

**Check it yourself:** on the front page, press **Download as Text** beside Standard font and open the file in Notepad or TextEdit. Search for `FILE: src/sensors/active-sonar.ts` to read how a ping works.

**Not checked by me:** Firefox (only Chromium is available here).

#### 54. Large random maps (v0.5.7)

The Random Map screen has a size choice under the map picture, apart from the four missions at the top. **Standard** is the 24 km map from v0.5.5. **Large** is 48 km across, so four times the area. Its code has an L, such as SUB-L-482913.

| | Standard | Large |
| --- | --- | --- |
| Width | 24 km | 48 km |
| Kinds of seafloor in one map | One | Two joined: shelf to deep sea, banks and a drop-off, a chain of seamounts over hills, or a ridge with seamounts |
| Search box: wreck / submarine | 7 km / 10 km | The same |
| Start, from the middle of the box: wreck / submarine | 6-9 km / 7-11 km | 10-20 km / 12-20 km |
| Ships and boats on a submarine map, average of 16 | 3.2 | 6.4 |

**Standard maps and Missions 1 to 3 are unchanged.** 600 Standard maps (150 of each goal), with their briefings, were made before and after this change and came out identical. Test 136 keeps a fingerprint of eight of them. No file of the ocean, the vessels or the sensors was changed.

**Can Large maps be won?** The scripted player of proof 52, with the same limits, played these:

| Goal | Large maps won | Mission time, half under | Longest |
| --- | --- | --- | --- |
| Find the wreck | 40 of 40 | about 2 hours | 143 min |
| Find the submarine | 100 of 100 | 102 min | 351 min |
| Identify every contact | 30 of 30 | 16 min | 144 min |

**What it costs the computer** (middle value of 16 maps, in Node.js):

| Measured | Standard | Large |
| --- | --- | --- |
| Make a wreck map / submarine map / contact map | 0.17 / 0.20 / 0.39 s | 1.0 / 0.44 / 1.2 s |
| Work for one second of mission time, submarine map | 1.2 ms | 3.6 ms |
| The heaviest map seen | 3.1 ms | 6.0 ms |

At the fastest setting (16×) the heaviest Large map needs about a tenth of one processor core for the ocean and its ships. The extra work is tracing sound from more ships, over longer distances.

On the Chart, a Large map's grid lines are twice as far apart (2 km, and 8 km on the small chart), so they are no more crowded than before. Where a shallow Large map packs about ten thousand survey dots together, they are drawn smaller and fainter, so that the seafloor still shows.

Every slope and height stays inside the limits of proof 52. Test 141 checks the mountains of both sizes. Two sizes come closer to the real sea than before: the slope beyond the shelf ends at 900 to 2,400 m (real ones mostly end at 3,000 to 5,000 m), and canyons are 12 to 26 km long (Mediterranean ones average 23 km).

Measured in Chromium at desktop width and at 390 pixels (phone), in both builds and for all four goals: a Large map can be made and started, briefings open at the top, nothing runs off the side, there are no page errors and no network requests.

Sizes: lite 571,954 to 580,482 bytes; standard font 1,368,933 to 1,391,939, because the new code brings its explanations with it.

**Check it yourself:** in the game, open **Missions**, then **Random Map**, choose **Large** under the map, and press **New Map** a few times. Then type the same code into the suite's **World map** tab to see the truth behind it.

Checked in Firefox too, at desktop width and at 500 pixels, on Linux. **Not checked:** Firefox on Windows or on a phone.

#### 55. Assumed values marked in the Contact Database (v0.5.8)

Some numbers on the Database cards are the game's own choice, with no published source yet. Each now has a small dashed **?** beside it, the same mark the Manual uses. Pressing it opens **Not Sourced Yet** in the Manual. Every number on every card was compared with the sources that card cites. A number counts as backed when a source gives it, or gives the figure its range is built around.

| Card | Marked **?** | Backed by a source |
| --- | --- | --- |
| Type A attack submarine | Usual speed, blades, shaft and blade rates, both LOFAR lines, the 6 dB quiet drop | That machinery is switched off to go quiet |
| Bulk carrier | Blades, shaft and blade rates, engine firing, 60 Hz generators | Usual speed |
| Container ship | 60 Hz generators | Usual speed, blades, shaft and blade rates, engine firing |
| Ro-pax ferry | Usual speed, the 1-2% gap between its shafts | Shafts, blades, shaft and blade rates, engine firing, 50 Hz generators |
| Fishing boat | Blades, shaft and blade rates, engine firing, 50 Hz generator | Usual speed |
| Your boat | Usual speed, blades, shaft and blade rates, both LOFAR lines | Nothing: its numbers are all the game's own |
| Fin whale | Its echo on a ping (borrowed from a humpback's) | Everything else |
| Humpback, fish chorus, snapping shrimp | Nothing | Everything on the card |

**Two things came out of the check.** The Manual said every class's shaft speeds and blade counts come from published studies. That is true only of the container ship and the ferry, so the Manual now says so. And the ferry study's ship has a service speed of 25 knots, while the game's ferry sails at 16 to 22; that speed is marked, not changed.

**Nothing about the ships changed.** 12,000 ships (6 classes, 2,000 seeds each) were built before and after, and every value came out identical. Eight random maps were compared with v0.5.7's field by field: only the Database's own labels differ (test 136).

**Check it yourself:** press **Database** (or I) and look for the dashed **?** buttons. Press one to read what the mark means.

#### 56. Engine cylinders vary from ship to ship (v0.5.9)

A big cargo ship's diesel is bolted straight to its propeller shaft and fires once per cylinder on every turn. So its engine line sits at the shaft rate times the number of cylinders. Until now every ship of a class had the same number. Now each ship has its own, picked from its seed like its other values.

| Class | Before | Now | Where the range comes from |
| --- | --- | --- | --- |
| Container ship | 7 | 7 or 8 | The engine maker's study of these ships |
| Bulk carrier | 6 | 5 or 6 | The game's own choice (**?** on its card) |

In 2,000 seeds each, container ships came out 992 with 7 and 1,008 with 8; bulk carriers 992 with 5 and 1,008 with 6. The two ranges don't overlap on purpose: engine line ÷ shaft rate still tells the classes apart. A 5-cylinder bulk carrier also has 5 blades, so its engine line falls right on its blade rate and shows as one line.

**Nothing else moved.** The count is drawn last for each ship. With it left out, 12,000 ships are identical to v0.5.8's, and so are 8 Standard and 4 Large random maps. The ships in Missions 1, 2 and 3 happen to draw the counts they always had, so those missions sound the same.

**Check it yourself:** open the suite's **Vessels** tab and change the seed: the cargo ships' cards show **Engine cylinders** with the class range beside it.

#### 57. Islands on Large random maps (v0.5.10)

About half of Large (48 km) random maps have islands: 154 of the first 300 freeplay codes. Standard maps never do. On a shelf there are one to three low islands on the shallow side; in deep water there is one volcanic island.

**Sizes and slopes come from surveys.** Test 37 checks every island of 100 maps against these limits:

| | Surveys of real islands | In the game |
| --- | --- | --- |
| Slope of the land, volcanic islands | 4.3 to 13.1 degrees on average (Klein et al. 2023, 47 islands) | The same range |
| Slope under water | 2.7 to 10.9 degrees on average (Klein et al. 2023) | 5.7 to 10.9 degrees |
| Shelf round the coast | 0.6 to 8.7 km wide, edge 50 to 170 m deep (Ricchi et al. 2020, Santa Maria) | 0.6 to 3.5 km wide, edge 50 to 170 m deep |
| Middle to coast | Small islands far outnumber big ones (Weigelt et al. 2013); the smallest in Klein et al. is about 415 m | 400 to 2,500 m on a shelf, 700 to 3,000 m in deep water; small ones more often |

**Land blocks sound.** Two submarines 14 km apart, 100 m down, with and without a round island (2 km from middle to coast) between them. Test 40 checks it.

| Sound lost on the way | 100 Hz | 1,000 Hz | 3,500 Hz |
| --- | --- | --- | --- |
| Open sea | 88 dB | 90 dB | 94 dB |
| Straight behind the island | 138 dB | 148 dB | 159 dB |
| Line of sight passes 4.2 km from the island's middle | 95 dB | 98 dB | 102 dB |

What little gets through bends round the island's two ends, more at low pitch, and the shadow fades out toward its edges (test 41). Lin et al. (2022) measured both the shadow and the bending round a real island, with 1 kHz sound. Their summary gives no loss in decibels, so the size of the effect comes from the edge rule the game already uses for ridges (ITU-R P.526).

**It blocks pings too.** On the loudest low-pitch ping, a submarine side-on at 14 km stood 8.5 dB above everything round it in open water. Behind the island it added nothing at all (test 42).

**Nobody starts on land.** On the maps with islands among 100 codes, you, the target, every ship and every animal start in the sea, and no ship touches the bottom in 4 hours (test 38). Of 466 ships on a lane, 90 needed a lane that bends round an island, and they sail it both ways (test 39).

**Can they be won?** The scripted player of proof 52 played Large maps with islands, steering round them by the chart. It never ran aground.

| Goal | Maps with islands won | Mission time, half under | Longest |
| --- | --- | --- | --- |
| Find the wreck | 31 of 31 | 124 min | 145 min |
| Find the submarine | 197 of 198 | 102 min | 359 min |
| Identify every contact | 56 of 56 | 16 min | 188 min |

These games were played just before the engine change of v0.5.9 (proof 56) was combined with the islands. The one it lost (SUB-L-287) it also loses with the island taken away. It heard the submarine all along, but each report came out 1.2 to 2.8 km from it and only 1 km counts: the script goes round the box in the same rhythm as the submarine goes round its circle.

**Running ashore isn't the end.** In deeper water you rise to float free, as before. With less than 30 m under you there is nothing to rise into, so the crew stops and backs out at 3 knots for at least 600 m. This was played in the real game, which turned up a fault: a boat that touched at its shallowest order, 20 m, could never get off. It is fixed, and test 45 now touches bottom at six depths from 20 to 60 m.

**Nothing else changed.** The same script was run on v0.5.9 and on this version, and compared number by number:

| Compared | Result |
| --- | --- |
| Missions 1, 2 and 3, an hour each: every waterfall and narrowband line, pings, positions | Identical |
| 240 Standard maps with their briefings | Identical |
| 53 Large maps without islands, out of 120 codes | Identical |

A Large code from v0.5.9 whose map now has an island makes a different map. As always, a code belongs to one version.

**What it costs the computer.** Tracing sound past an island takes 22 to 29 ms, against about 9 ms without. In Chromium at 16× on three maps with islands, frames came every 16.7 ms (60 a second), 99 in 100 within 26 ms. The slowest single frame was 123 ms; the same three codes in v0.5.8, without islands, gave up to 74 ms.

Checked in Chromium at 1,440 and 390 pixels, and in Firefox at 1,440 and 500 pixels, all on Linux: nothing runs off the side, no page errors, no network requests. The coast shows in dark and light mode and in every palette. **Not checked:** Firefox on Windows or on a phone.

**Simplified:** sound isn't turned sideways by a sloping seafloor.

**History (v0.5.10 only; changed in v0.5.11, proof 58):** a ping got no echo from seafloor that lay higher than your own submarine, which was already so for seamounts: near an island the scope showed the slope below you, then black, not the beach.

**Check it yourself:** in the game, open **Missions**, then **Random Map**, type **SUB-L-11** and press **Get Map**: three islands. In the suite's **World map** tab, choose **Random map** and type the same code to see where everything is.

#### 58. Echoes from ground higher than you (v0.5.11)

**What was wrong.** On each bearing the ping code walked outward along the seafloor and stopped at the first point higher than your submarine. A real slope that climbs above you faces you like a wall and returns sound, so islands and high hills looked like nothing but a hole in the picture.

**What changed.** The walk now goes on up the slope, with the same echo rules as everywhere else (Lambert's law, the seafloor's own strength, bent sound paths, shadows). It stops at the shore. Toward an island, the sound paths are traced in five narrower slices per compass sector, 3 degrees each instead of 15, so the shore isn't drawn in wide blocks.

**Measured** on four Large freeplay maps with islands (FREE codes 3, 7, 11 and 31), low pitch, 8 km range, with the haze switched off so that only the seafloor's own echo counts. "Lit" is the part of the slope between your own depth and the shore that stands more than 8 dB above the noise:

| Your place | Slope lit, before | Slope lit, after | Last echo to shore, before | Last echo to shore, after |
| --- | --- | --- | --- | --- |
| 25 m deep, 2.5 km off | 26 to 75% | 96 to 99% | 115 to 383 m | 25 to 39 m |
| 60 m deep, 3 km off | 9 to 27% | 40 to 98% | 649 to 1,025 m | 37 to 686 m |
| 100 m deep, 5 km off | 0 to 44% | 0 to 99% | 633 to 1,528 m | 35 to 1,440 m |

The low figures after the change are all map 31, where the water bends most of the sound away from the shallows. High pitch gains too: from 25 m deep and 2.5 km off, the slope showed an echo on 7 to 28% of the bearings before and 37 to 100% after.

**An island or a hill?** In the Manual picture's sea, 60 m deep, a hill was put where the island is. The average haze 900 to 1,300 m past the near shore, low pitch:

| Behind | From 60 m deep | From 120 m deep |
| --- | --- | --- |
| An island | None | None |
| A hill whose top is 20 m deep | 1 dB | None |
| A hill whose top is 100 m deep | 9 dB | None |
| A hill whose top is 180 m deep | 17 dB | 24 dB |
| Nothing (open sea) | 14 dB | 13 dB |

So black behind a slope means high ground, not always land. That is why the Manual says to look at the chart, or to go shallower and ping again (test 44).

**What else changed.** One steady ping (no random flicker) at each pitch, from the starting place, was compared with v0.5.10 number by number: Missions 1, 2 and 3 and eight Standard maps are identical. Beside the shallowest peak of each training mission, 200 m deep, the echo from the peak's upper side is new: 0.7% more of the scope lights up in Missions 1 and 2, and none in Mission 3, where the haze already covers it. A ping takes about as long to work out as before: 119 to 455 ms before and 138 to 403 ms after, on the test computer.

Checked in Chromium at 1,440 and 390 pixels, and in Firefox at 1,440 and 500 pixels, all on Linux: a ping on FREE-L-3 and the new Manual topic gave no page errors, nothing ran off the side, and the game made no network requests. The Lite file grew from 598,724 to about 604,100 bytes, and Standard font from 1,440,661 to about 1,449,500. **Not checked:** Firefox on Windows or on a phone.

**Simplified:** the black behind an island is wider than the land, because the shallows round it swallow sound. Behind an undersea hill the shadow is still worked out in slices 15 degrees wide, so its sides are coarse.

**Check it yourself:** open **Identifying Islands** in the Manual, where a picture made by the game shows the echoes with the true coast traced on top. In the game, open **Missions**, then **Random Map**, type **FREE-L-3** and play it. You start 6 km north of an island: ping with low pitch, high power and 8 km range, and look to the south.

## Physics

First written 10 Dec 2026

This doc explains how real-world submarine, sonar and ocean science is simulated in the game, what is simplified, and the real source for each piece. It is organized by real-world topic. What each feature is lives in the [Design doc](design-doc.md); what gets built when lives in the [Roadmap](roadmap.md).

### Goal and rules

- **Inside only.** No outside camera and no map of the sea. Everything comes from instruments and an imperfect nautical chart.
- **Real-world only.** Every concept, technology and piece of physics is based on real submarines, sonar and oceanography, checked against real sources.
- **Scaled for pace.** Real physics and procedures, but distances, times and workloads are shrunk so a mission takes minutes, not hours.
- **Many data streams, cross-checked.** No single instrument tells the whole story. The player compares several to build a picture.
- **Original.** Vessel classes and weapons are fictional but behave like real ones.

Each section below lists the real-world concept, how we simulate it and what we simplify, and a source. Which milestone (M1 to M10) builds each piece is in the Roadmap.

The measured proof for each piece that is built is in the Proofs part, and how well each source was checked is in the Sources part. The full list of links from these tables is at the end of the Sources part.

### How the simulation works

Under the hood is a real 3D ocean: seafloor, surface, water layers, your sub, other vessels and sea life. It is never drawn. Sensors query it with math, and only their readouts reach the screens.

**You only know what the sensors hear.** How the hidden world reaches the player, in one loop:

1. **Hidden 3D world:** never drawn on screen.
2. **Sound model:** bends, echoes, fades.
3. **Sensors:** sonar and gauges.
4. **Control room:** all the player sees.
5. **You decide** (your choices): listen, ping, steer.
6. **Controls:** helm and sonar. Your sub moves and makes noise, which changes the hidden world, and the loop starts again.

A **debug map**, for developers only, shows the hidden world directly.

No 3D graphics are drawn, so the work is sound-path math plus flat 2D displays, which a browser handles well. A developer-only debug map shows true positions to check that sensors tell the truth. The world simulation is kept separate from the screens so it can later run on a server for multiplayer.

### Ocean environment

| Real-world concept | How we simulate it (and what's simplified) | Source |
| --- | --- | --- |
| Temperature, salinity and pressure set sound speed by depth | Each area has a sound speed profile built from temperature and salinity by depth. Stored as horizontal layers, not a full 3D grid. | [NOAA](https://oceanexplorer.noaa.gov/technology/xbts/xbts.html) |
| The layer (thermocline): a sharp temperature change below a mixed surface layer | One main layer per area at first. Later it can be sharp, fuzzy or missing, and shift with weather and season. | [Underwater sound propagation](https://www.arc.id.au/UWAcoustics.html) |
| Seafloor terrain and materials | Ridges, canyons, seamounts and wrecks. Rock, mud, sand and metal each have their own echo strength. | General knowledge |
| Sea surface | Reflects sound and adds wave and weather noise. | [Underwater sound propagation](https://www.arc.id.au/UWAcoustics.html) |
| Wind and wave noise | Sea noise follows a 2021 wind-noise model built from years of deep-ocean recordings: its level at 1 kHz depends on wind speed and listening depth (louder near the surface). It is flat below 400 Hz and falls 15 dB for every tenfold rise in pitch above 1 kHz. Built in v0.4.5; before that the game used Knudsen’s 1948 table. Simplified: one smooth curve, without the exact low-frequency peak shape. | [Hildebrand et al. 2021](https://pubmed.ncbi.nlm.nih.gov/34241440/) |
| Currents | **Built in v0.5.2 for Mission 3 (proof 49).** One base current that fades with depth, slowly turning eddies, and wind drift at the surface (Ekman spiral). Pushes your sub off its estimated track. Missions 1 and 2 keep one steady current. Simplified: eddies stay put; no tidal currents yet. | [McWilliams 2016](https://pmc.ncbi.nlm.nih.gov/articles/PMC4893189), [Stewart, section 9.2](https://geo.libretexts.org/Bookshelves/Oceanography/Introduction_to_Physical_Oceanography_(Stewart)/09%3A_Response_of_the_Upper_Ocean_to_Winds/9.2%3A_Ekman_Layer_at_the_Sea_Surface) |
| Rain noise | **Built in v0.5.2 (proof 49).** A shower drifts across the map; its noise is worked out from the rainfall overhead: 42.4 + 15.4 log10(mm per hour) dB at 5 kHz, flat from 1 to 10 kHz, the same at every depth. | [Zhao & D'Asaro 2023](https://par.nsf.gov/servlets/purl/10635951) |
| Sea life | **Built in v0.5.2 (proof 49).** Humpback and fin whales, a shrimp bed and a fish school as sound sources with measured loudness, pitch and timing. They create false contacts. | [Guazzo et al. 2020](https://research-repository.st-andrews.ac.uk/bitstream/10023/20640/1/Guazzo_2020_Lombard_effect_in_singing_JASA_542_CC.pdf), [Garcia et al. 2018](https://par.nsf.gov/servlets/purl/10080289), [McCauley & Cato 2016](https://core.ac.uk/download/195681055.pdf), [Bohnenstiehl et al. 2016](https://pmc.ncbi.nlm.nih.gov/articles/PMC4711987) |
| Imperfect charts | The chart shows known features only; some ridges, rocks and wrecks are missing. | General knowledge |

### Sound propagation

| Real-world concept | How we simulate it (and what's simplified) | Source |
| --- | --- | --- |
| Spreading and absorption: sound fades with distance, high pitches faster | Standard textbook loss formulas, with distances scaled down for pace. | General knowledge |
| Refraction: sound bends toward slower water | Sound paths bend through the layered profile. The layer bends and leaks sound; it is not a mirror. Built in v0.4.0 by ray tracing (see Bending, bouncing and scattering below). | [Underwater sound propagation](https://www.arc.id.au/UWAcoustics.html) |
| Surface duct and shadow zones | Near-surface sound can stay trapped above the layer; some depth bands get almost no sound. Built in v0.4.0: they come from the traced paths. | [Underwater sound propagation](https://www.arc.id.au/UWAcoustics.html) |
| Going below the layer to avoid detection | A sub below a shallow layer is much harder to hear from above it: sound bends away, leaving a shadow zone. | [DOSITS shadow zone](https://dosits.org/glossary/shadow-zone/), [DOSITS 1930s history](https://dosits.org/people-and-sound/history-of-underwater-acoustics/between-world-war-i-and-world-war-ii-the-1920s-and-1930s) |
| Terrain shadowing | Ridges and seamounts block sound; a contact behind one goes silent. Since v0.4.0 the traced paths go over or bounce past obstacles, with a knife-edge diffraction loss at the crest. | General knowledge |
| Reflection at the seafloor, surface and hulls | Echo strength depends on material: rock is strong, mud weak, metal sharp. A few material types. | General knowledge |
| Doppler shift | A contact's tones shift up while it closes and down while it opens, changing fastest near its closest point. Useful once you know its normal tone. | [Tonal signal study](https://pmc.ncbi.nlm.nih.gov/articles/PMC10422508/) |

#### Bending, bouncing and scattering (M4, built in v0.4.0, approved 2026-12-17)

These replace today’s straight-line sound with the real ways sound bends, bounces and scatters. They are built first in M4, as their own step, before the M4 gameplay.

| Real-world concept | How we simulate it (and what’s simplified) | Source |
| --- | --- | --- |
| Refraction through layers | A fan of 241 paths is traced from each source through the sound-speed profile using Snell’s law (rays bend toward slower water), in a flat vertical slice between source and listener. Loudness comes from Gaussian beams around each path (Porter and Bucker 1987), summed. Checked against textbook spreading (within 1 dB) and Snell’s law (within 0.02 %). Round an island some sound bends past the two ends (proof 57). Simplified: no sideways bending over a sloping seafloor. | [Underwater sound propagation](https://www.arc.id.au/UWAcoustics.html) |
| Surface duct and shadow zones | Fall out of the traced paths: sound trapped above the layer, and depth bands the paths skip. Mission 2, 8 km: a 30 m source is 6.9 dB louder at 30 m than at 250 m. Deep test: no direct path at all from about 12 to 40 km. | [Underwater sound propagation](https://www.arc.id.au/UWAcoustics.html), [DOSITS shadow zone](https://dosits.org/glossary/shadow-zone/) |
| Layers that vary by place and time | The mission’s map data sets how the mixed layer deepens across the map and with wind over time, and how much the sun warms the top in the afternoon (8:00 to 18:00). Mission 2: 51 m in the west to 69 m in the east, deepening 4 m per hour; 0.8 °C afternoon warming over 15 m, which breaks up the surface duct (the afternoon effect, Urick). Data-driven so the M5 generator can fill it. | [NOAA](https://oceanexplorer.noaa.gov/technology/xbts/xbts.html) |
| Bottom bounce | Each bounce loses energy by the Rayleigh reflection formula for that spot’s material: mud (clayey silt), fine sand (Hamilton’s values) and limestone rock with shear waves. Sand loses almost nothing below its 30° critical angle; mud loses 7.6 dB at 10°; rock loses most at moderate angles. Applies to passive listening and pings. A few material types, not full sediment layers. | [Underwater sound propagation](https://www.arc.id.au/UWAcoustics.html), [Jensen, bottom effects in shallow water](https://www.ioa.org.uk/system/files/publications/FB%20JENSON%20THE%20EFFECT%20OF%20THE%20OCEAN%20BOTTOM%20ON%20SOUND%20PROPAGATION%20IN%20SHALLOW%20WATER.pdf) |
| Surface bounce | Each surface bounce loses energy by the Kirchhoff rough-surface rule from wave height, pitch and angle, capped where a rough sea scatters as much as it can (10.7 dB). Mission sea state: 0.9 m waves. Not a wave model, and no bubbles yet. | [Jones et al. 2014, surface reflection loss](https://espace.curtin.edu.au/handle/20.500.11937/52018?show=full) |
| Terrain shadowing on bent paths | A path is stopped only where the bent path hits the seafloor, so sound arcs over ridges or bounces past them. Sound that grazes a crest gets a knife-edge diffraction loss (ITU-R P.526). Mission 2: the seamount costs 15.3 dB at 6 km instead of the old fixed 20 dB. | General knowledge (follows from the traced paths) |
| Convergence zones | In deep water only, deep paths curve back up to the surface in rings roughly 50 to 70 km apart, so a far contact can be heard while closer ones are not. Real physics, not scaled: today’s maps are at most about 1,000 m deep, so convergence zones appear only on the 5 km deep test in the proof suite (Munk profile: loudest at 60 to 65 km, about 12 dB above straight spreading). Bigger maps vs scaled physics is a later decision. | [Underwater sound propagation](https://www.arc.id.au/UWAcoustics.html), [JHU APL convergence zone study](https://secwww.jhuapl.edu/techdigest/Content/techdigest/pdf/V03-N01/03-01-Boyles.pdf) |
| Reverberation | After a ping, scattered sound comes back from the seafloor, the surface and the water itself (mostly sea life, strongest in the deep scattering layer), and can hide a real echo. Surface: Chapman and Harris backscatter from wind speed. Volume: −72 dB per cubic metre in the deep scattering layer (80 m at night, 400 m at noon), −90 dB elsewhere. Bottom: from each spot’s material. Worked out once per ping. Under ice comes later. | [DOSITS: reverberation](https://dosits.org/science/movement/how-does-sound-move/reverberation), [DOSITS: scattering layers](https://dosits.org/science/movement/sound-scattering-layers) |

**Performance (browser cost).** Ray tracing is the heavy part. Each source-listener pair is traced once (about 4 ms) and kept; it is traced again only when an end moves more than 75 m or 2 % of the range sideways, 5 m in depth, or after 30 game seconds. Pings trace one energy field per sector and work out reverberation once. Measured in Chromium at 16×: Mission 2 unchanged at 16.7 ms a frame; Mission 1 with auto ping 67 to 73 ms average (it was already slow from pinging). Each ping takes about 90 to 175 ms.

### Sonar systems and displays

Terms: "waterfall" means the broadband bearing-time display; "narrowband display" means the frequency-time display.

| Real-world concept | How we simulate it (and what's simplified) | Source |
| --- | --- | --- |
| Passive bow array and broadband bearing-time display (BTR) | Waterfall with direction across and time scrolling down. Shows where sound comes from and how that changes. | [JHU APL](https://secwww.jhuapl.edu/techdigest/Content/techdigest/pdf/V16-N03/16-03-Allensworth.pdf) |
| Baffles: the blind arc behind your own sub | The bow array can't hear directly astern; you turn to clear it. | General knowledge |
| Active sonar and the circular display (PPI) | Ping, then time the echo. Controls for pitch, power, rate and beam width. Echoes show at their direction and distance on a 360° scope. | General knowledge |
| Fathometer (echo sounder) | Single-beam echo sounder at 12 kHz with a 30° cone (real navigation sounders: 6° to 35°; a 0.25 m transducer at 12 kHz gives about 30° by beam width ≈ 60 × wavelength ÷ diameter). The footprint is 2 × depth × tan 15°, about 0.54 × the water under the keel. It shows the nearest echo anywhere in the footprint, so slopes read shallow and a rock or wreck slightly to the side shows up early. Reads the true seafloor, never the chart. | [Furuno FE-700 manual](https://www.instructionsmanuals.com/sites/default/files/2019-06/Furuno-FE700-en.pdf) (35° at 50 kHz, 6° at 200 kHz); [IHO C-13 Manual on Hydrography, ch. 3](https://iho.int/uploads/user/pubs/cb/c-13/english/C_13_Chapter_3_December2010.pdf) (sections 4.2, 4.5) |
| Counter-detection | Others hear your ping farther away than you get echoes back. Simple range rule. | General knowledge |
| Narrowband display (LOFAR) | Locks on one bearing and shows pitch across, time down. Machinery tones appear as steady lines that identify subs, ships and sea life. Core display for most missions. A few tones per vessel type. | [LOFAR](https://en.wikipedia.org/wiki/Low_Frequency_Analyzer_and_Recorder) |
| DEMON processing | Pulls out the propeller's beat to show shaft count, shaft rate and blade rate. A class database turns that into an estimated speed, with error. | [LOFAR and DEMON](https://yaoqs.github.io/20240410/lofar-and-demon-analysis-technical-description) |
| Contact database | Reference book of fictional vessel classes and their sound signatures. | General knowledge |
| Towed array | **Built in v0.5.1 (proof 48).** A long line of hydrophones behind the sub. Hears farther and away from own-ship noise, can hang below the layer, can't tell left from right until you turn, goes deaf while a turn bends it, and limits speed to 18 knots. | [Barbagelata et al. 2008](https://tos.org/oceanography/assets/docs/21-2_barbagelata.pdf), [Felisberto & Jesus 1996](https://www.siplab.fct.ualg.pt/pubs/pfelis1.96.pdf), [Towed array](https://en.wikipedia.org/wiki/Towed_array_sonar), [JHU APL](https://secwww.jhuapl.edu/techdigest/Content/techdigest/pdf/V16-N03/16-03-Allensworth.pdf) |
| Submarine-launched temperature probe (SSXBT) | Launched from a signal tube, floats up, then profiles temperature from the surface to 760 m over a thin wire. Built in v0.5.0: the game turns it into a sound speed graph, with salinity assumed (35 ppt). Falls by the published formula, depth = 6.691 t − 0.00225 t² (Hanawa et al. 1994). Limited supply (4 aboard). | [Lockheed Martin SSXBT](https://www.lockheedmartin.com/content/dam/lockheed-martin/rms/documents/oceanographic-instrumentation/20050053_SSXBT_Aug2013.pdf), [NOAA](https://oceanexplorer.noaa.gov/technology/xbts/xbts.html) |
| Sound velocity probe (SSXSV) | Same launch, measures sound speed directly to 850 m. Built in v0.5.0, 2 aboard. | [Lockheed Martin SSXBT](https://www.lockheedmartin.com/content/dam/lockheed-martin/rms/documents/oceanographic-instrumentation/20050053_SSXBT_Aug2013.pdf) |

#### Listening by ear (audio)

Real sonar operators listen as well as watch. The game will let players hear what the selected sonar beam hears, through speakers or headphones.

**Recommended approach: generate most sound live from the simulation, and use recordings only for natural sounds.** The browser has a built-in sound engine (the Web Audio API) that can build sounds from parts in real time, with no files needed.

| Sound | How it's made | Why |
| --- | --- | --- |
| Vessel noise | Generated live: a hiss (broadband noise) plus steady tones at the vessel's machinery pitches | Uses the same numbers the displays show, so ears and screens always agree |
| Propeller beat | Generated live: the hiss pulses at the shaft and blade rate | It's what DEMON measures, so players can learn to count blades by ear |
| Distance, layer, terrain | Generated live: volume and muffling follow the simulated sound loss | A contact behind a ridge goes quiet in your ears too |
| Doppler | Generated live: tones shift pitch with closing speed | You hear a contact pass as a drop in pitch |
| Direction | Generated live: stereo panning follows the beam bearing relative to your bow | Turn the beam toward a sound and it centers |
| Pings and echoes | Generated live: a short tone, with echoes delayed by real travel time | Echo timing is the actual range |
| Whales, shrimp, ice cracking, hull creaks | Short recordings, mixed in by the simulation | Hard to synthesize convincingly; needs public-domain or licensed recordings |

**Simplified:** many real machinery tones are too low for laptop speakers, so the game shifts them up into the audible range while keeping their spacing. Headphones are recommended.

**When (confirmed):** with M3 (narrowband), since audio and the narrowband display share the same tone data.

### Own ship: noise and engineering

| Real-world concept | How we simulate it (and what's simplified) | Source |
| --- | --- | --- |
| Radiated noise | Every source on your sub adds to a noise level that other vessels can hear, just as you hear them. Propeller and flow noise rises 60 dB for every tenfold rise in speed (sound power grows with the sixth power of speed), the standard ship-noise model. Built in v0.4.5; before that the game used 50 dB. | [MacGillivray & de Jong 2021](https://www.mdpi.com/2077-1312/9/4/369), Ross 1976 |
| Self-noise and flow noise | Your own noise and water rushing past the array make your sonar deafer at higher speed. | [Li et al. 2023, flow noise](https://www.mdpi.com/2076-3417/13/19/11095) |
| Cavitation | Fast propellers form vapor bubbles that collapse loudly; it's a sub's loudest normal noise. Lower pressure near the surface makes it start at lower speeds, so your quiet top speed rises with depth. Other subs cavitate too. | [MIT OCW 2.611 cavitation notes](https://ocw.mit.edu/courses/2-611-marine-power-and-propulsion-fall-2006/b5483b7eff2776524737db0929227a26_04cavitation.pdf), [Kongsberg: cavitation inception speed](https://www.kongsberg.com/maritime/services/hydrodynamics--collaboration--references/propeller-design--cavitation/cavitation-inception-speed--cis), [TU Delft](https://ocw.tudelft.nl/wp-content/uploads/Chapter_4.pdf) |
| Tactical speed vs. burst speed | A quiet speed for hunting and a maximum speed that ignores noise. | [Kongsberg: cavitation inception speed](https://www.kongsberg.com/maritime/services/hydrodynamics--collaboration--references/propeller-design--cavitation/cavitation-inception-speed--cis) |
| Transients | Sudden sounds (a hatch, a hard rudder, a ping) are short, loud and easy to notice. | General knowledge |
| Machinery tones | Pumps and other equipment hum at fixed pitches that show on an enemy's narrowband display. | [LOFAR](https://en.wikipedia.org/wiki/Low_Frequency_Analyzer_and_Recorder) |
| Depth and pressure limits | Pressure rises about 44.45 psi per 100 ft of seawater. Operating, safe excursion and crush depths. | [NOAA: pressure with depth](https://oceanservice.noaa.gov/facts/pressure.html) (1 atmosphere per 33 ft = 44.5 psi per 100 ft) |
| Engine plant | Propeller RPM, power, temperatures and limits. Pushing it raises noise or causes faults. | General knowledge |

### Navigation

| Real-world concept | How we simulate it (and what's simplified) | Source |
| --- | --- | --- |
| Standby instruments | Compass, depth gauge, speed log and clock. True bearing by default; relative bearing as an option. | General knowledge |
| Dead reckoning | Estimated position from heading, speed and time. Currents slowly make it wrong. | General knowledge |
| Nautical chart | Known depths, ridges and charted wrecks. Never shows your true position or other vessels; you plot yourself on it. | General knowledge |
| Position fix at periscope depth | Coming shallow corrects dead-reckoning drift, at the risk of being detected from above. | General knowledge |

### Target motion analysis

Passive sonar mostly gives only a direction. Range can't be worked out from bearings alone unless your own sub maneuvers ([bearing-only tracking paper](https://arxiv.org/abs/2002.09183)). The game follows the real loop:

1. **Hold a steady leg** and record bearings to the contact over a few minutes. Each bearing is drawn from where your sub was at that moment.
2. **Turn to a new leg.** Seeing the contact from a new angle is what makes range solvable.
3. **Add sound clues.** Doppler hints whether the contact is closing or opening, and DEMON gives an estimated speed.
4. **Fit a solution.** Drag a target track (range, course, speed) until it fits every bearing at its time. The target keeps moving, so the answer is a fitted track, not a single crossing point. A fit score shows how good it is.
5. **Watch for staleness.** If the target turns, the solution goes wrong and you start again.

**Simplified:** a visual fit score instead of the full math, and a contact icon that goes from dotted to solid as confidence grows. A solution is always a best estimate.

#### Passive ranging without maneuvering (later, not yet placed)

Some real methods estimate range from listening alone, without turning. These are advanced tools for later:

| Real-world concept | How we simulate it (and what's simplified) | Source |
| --- | --- | --- |
| Wide-aperture array: wavefront curvature | Sensors spread along the hull hear a nearby sound arrive at slightly different times. The curve of the wavefront gives range at once, with no maneuver. Works best on closer contacts. | [Acoustics Today](https://acousticstoday.org/issues/2019AT/Spring2019/files/basic-html/page14.html) |
| Multipath ranging | The same sound arrives by direct, surface-bounced and seafloor-bounced paths. The time gaps between them give range and depth. Rough seas weaken it. | [US patent 7315488](https://patents.google.com/patent/US7315488) |

### Contact management

Real crews don't keep contacts in their heads. Every new sound gets a tracker and a label, and the team keeps a running picture.

| Real-world concept | How we simulate it (and what's simplified) | Source |
| --- | --- | --- |
| Trackers | Marking a sound on the waterfall puts a tracker on it, which records its bearing history automatically. | [The War Zone](https://www.twz.com/35603/veteran-submariner-on-how-sonar-crews-tirelessly-hunt-enemies-they-cant-even-see.md) |
| Contact designations | Each sonar contact gets a label like S-1, S-2 (S for Sierra, a sonar contact). | [Naval Submarine League](https://archive.navalsubleague.org/?p=3882) |
| Contact log | A list of every contact: label, current bearing, bearing trend, classification, and (once known) range, course and speed. Linked to the chart. | [The War Zone](https://www.twz.com/35603/veteran-submariner-on-how-sonar-crews-tirelessly-hunt-enemies-they-cant-even-see.md) |
| Classification in steps | First a quick call (biologic, merchant, warship, sub), then a closer look that confirms or corrects it. | [The War Zone](https://www.twz.com/35603/veteran-submariner-on-how-sonar-crews-tirelessly-hunt-enemies-they-cant-even-see.md) |
| Time-bearing plot | Each contact's bearing plotted against time. A steady course gives a recognizable curve; a change in shape means the contact maneuvered. | [Naval Submarine League](https://archive.navalsubleague.org/?p=3882) |
| Combined plot | All contacts from all arrays on one picture, used by the team building solutions. | [The War Zone](https://www.twz.com/35603/veteran-submariner-on-how-sonar-crews-tirelessly-hunt-enemies-they-cant-even-see.md) |

**Simplified:** the player does the jobs of the sonar team and the tracking team alone. Busy scenes can overwhelm even real operators, so the log is what keeps the picture manageable.

#### Vessel classes and random variation (M4)

Decided 2026-12-15. Real ships of the same class are never quite identical, so the game makes each ship a little different.

- **More classes.** Add more vessel classes, including twin-shaft ships (two propellers, so two shaft-rate lines that may sit close together on DEMON). Every parameter range (blade count, shaft rate, machinery tones, noise level, speed) cites a published source.
- **Per-ship variation.** Each ship picks its exact values at random from inside its class ranges. A mission seed makes the picks repeatable: the same seed always gives the same ships, so replays and bug reports match.
- **Contact database.** The in-game database lists each class's ranges, not single numbers. The player identifies a contact by checking that what they measure fits inside a class's range, as real crews do.
- **Offline.** Class data is built into the game file.

Built in M4 (src/world/vessel-classes.ts). Each ship’s values are picked from these ranges using the mission seed and the ship’s name. Levels are in the game’s 300–3,000 Hz passive band, at 5 knots. The civilian levels at 5 knots are worked back from each type’s measured level at its normal speed with the 60 dB rule (v0.4.5), so each ship is still as loud as measured at its normal speed.

| Class (fictional name, real type) | Shafts and blades | Shaft rate | Engine and generator lines | Hiss at 5 kn | Sources |
| --- | --- | --- | --- | --- | --- |
| Bulk carrier, about 190 m | 1 shaft, 5 blades, fixed pitch | 80–100 rpm at 12 kn | 5- or 6-cylinder two-stroke bolted to shaft (firing = 5 or 6 × shaft rate); 60 Hz | 136–140 dB | [NRC 2003](https://nap.nationalacademies.org/catalog/10564/ocean-noise-and-marine-mammals), [McKenna 2012](https://www.cetus.ucsd.edu/docs/publications/McKennaJASA2012.pdf), [MAN engine programme](https://man-es.com/docs/default-source/document-sync-archive/marine-engine-programme-eng.pdf) |
| Container ship, about 250 m | 1 shaft, 5 blades, fixed pitch | 85–108 rpm at 21 kn | 7- or 8-cylinder two-stroke bolted to shaft (firing = 7 or 8 × shaft rate); 60 Hz | 122–126 dB | [McKenna 2012](https://www.cetus.ucsd.edu/docs/publications/McKennaJASA2012.pdf), [MAN 2,200–3,000 TEU study](https://man-es.com/docs/default-source/document-sync/propulsion-of-2-200---3-000-teu-container-vessels-eng.pdf) |
| Ro-pax ferry, about 200 m | 2 shafts, 4 blades, variable pitch | constant 110–120 rpm; second shaft 1–2 % faster (assumed) | geared medium-speed diesel, firing about 38 Hz; 50 Hz | 122–126 dB | [Finnstar propulsion study](https://hrcak.srce.hr/file/381875), [McKenna 2012](https://www.cetus.ucsd.edu/docs/publications/McKennaJASA2012.pdf) |
| Fishing boat, about 25 m | 1 shaft, 4 blades, geared | 32–38 rpm per knot | diesel firing 70–80 Hz; 50 Hz | 127–131 dB | [NRC 2003](https://nap.nationalacademies.org/catalog/10564/ocean-noise-and-marine-mammals) |
| Type A attack submarine (older) | 1 shaft, 5 blades | 8.6–9.4 rpm per knot | 60 Hz generator; 204–216 Hz coolant pump (securable) | 134–136 dB | [Silent running](<https://en.wikipedia.org/wiki/Silent_running_(submarine)>) |

**Assumed values.** Not every number above has a source. The in-game Database puts a **?** beside each one that is the game's own choice; proof 55 lists them.

**Quiet state.** Real submarines cut noise by shutting down nonessential machinery ([silent running](<https://en.wikipedia.org/wiki/Silent_running_(submarine)>)). A class marks which machinery lines are securable. In the quiet state those lines stop and the machinery floor drops; for the Type A submarine the drop is 6 dB, assumed for gameplay balance. The broadband hiss only falls when the boat is slow enough for machinery, not flow, to set it.

**Ship-to-ship spread.** Levels vary about ±2 dB within a type, the spread McKenna et al. measured. The submarine’s ranges are kept narrow (±1 dB) so the missions keep the difficulty they were balanced for.

### Weapons

| Real-world concept | How we simulate it (and what's simplified) | Source |
| --- | --- | --- |
| Wire-guided heavyweight torpedo | Steered by wire after launch, then the wire is cut and the torpedo's own active/passive sonar homes in. Programmed search and depth settings; can reattack after a miss. Fictional weapon with fewer settings. | [Lockheed Martin: MK 48](https://lockheedmartin.com/en-us/news/features/2025/5-fast-facts-about-the-mk-48-heavyweight-torpedo.html) |
| Fire control | Turns your target motion solution into torpedo orders. | General knowledge |

### Surface vessels

| Real-world concept | How we simulate it (and what's simplified) | Source |
| --- | --- | --- |
| Surface ship noise | Ships are loud: engines and propellers near the surface, often cavitating. Always at the surface, so they can never go below the layer. | [McKenna et al. 2012](https://doi.org/10.1121/1.3664100), [Kongsberg: cavitation inception speed](https://www.kongsberg.com/maritime/services/hydrodynamics--collaboration--references/propeller-design--cavitation/cavitation-inception-speed--cis) |
| Hull-mounted active sonar | Escorts ping to search. You hear their pings far beyond the range at which they can detect you, which is your warning. Going below the layer can hide you in their shadow zone. | [Underwater sound propagation](https://www.arc.id.au/UWAcoustics.html) |
| Ship-launched torpedoes | Surface ships, helicopters and aircraft can launch torpedoes at a submarine. | [Lockheed Martin: MK 48](https://lockheedmartin.com/en-us/news/features/2025/5-fast-facts-about-the-mk-48-heavyweight-torpedo.html) |
| Depth charges | Explosives set to go off at a depth. Mainly a historical weapon; modern navies rely mostly on torpedoes. Could appear in historical scenarios. Needs a source before it's built. | General knowledge |
| Escort screens | A valuable ship protected by escorts and subs. The core of Mission 4. | General knowledge |

#### Neutral traffic

Ordinary ships clutter the sonar picture, so the player has to sort harmless contacts from real threats.

| Real-world concept | How we simulate it (and what's simplified) | Source |
| --- | --- | --- |
| Shipping noise | Merchant ships, tankers and fishing boats are loud and mostly low-pitched (roughly 20–500 Hz). Distant ships add to the background hum. | [DOSITS](https://dosits.org/science/sounds-in-the-sea/how-does-shipping-affect-ocean-sound-levels/) |
| Each ship sounds different | Noise depends on ship type, size, hull, propulsion, speed and load. Each traffic type gets its own tone set and propeller beat in the contact database. | [DOSITS](https://dosits.org/science/sounds-in-the-sea/how-does-shipping-affect-ocean-sound-levels/) |
| Sorting contacts | The player uses narrowband tones, DEMON blade counts and movement (steady merchant course, slow wandering fishing boats) to decide what each contact is. A warship or sub can hide among them. | [LOFAR](https://en.wikipedia.org/wiki/Low_Frequency_Analyzer_and_Recorder) |
| Traffic as cover | Busy shipping lanes mask your own noise, and an enemy's. | [DOSITS](https://dosits.org/science/sounds-in-the-sea/how-does-shipping-affect-ocean-sound-levels/) |

Confirmed for M3, because sorting traffic is exactly what the narrowband display is for.

### Threats from above

| Real-world concept | How we simulate it (and what's simplified) | Source |
| --- | --- | --- |
| Radar detection (ESM) | An antenna that warns when radars are nearby while you're shallow. | General knowledge |
| Anti-submarine aircraft and sonobuoys | Splashes and pings from above make shallow water dangerous. | General knowledge |

### Under the ice

| Real-world concept | How we simulate it (and what's simplified) | Source |
| --- | --- | --- |
| Upward-refracting water under ice | Cold surface water makes sound bend up toward the ice, then bounce back down, over and over. | [DOSITS](https://dosits.org/science/movement/sea-ice) |
| Rough ice underside | Each bounce off the rough ice scatters energy, so sound fades faster than in open water, especially high pitches. | [DOSITS](https://dosits.org/science/movement/sea-ice) |
| Ice keels (pressure ridges) | Piled-up ice blocks hang down 40 m or more. They are obstacles to steer around, block and scatter sound, and give false echoes. | [Physics Today](https://physicstoday.aip.org/news/submarines-afford-a-view-from-below-the-arctic), [DOSITS](https://dosits.org/science/movement/sea-ice) |
| Upward-looking sonar | Measures ice thickness overhead and shows keels, level ice and open water (leads). | [NSIDC](https://nsidc.org/data/g01360) |
| Surfacing through ice | You can only surface where the ice is thin enough or open. Finding a spot becomes a mission goal. | [Physics Today](https://physicstoday.aip.org/news/submarines-afford-a-view-from-below-the-arctic) |
| Ice noise | Ice fracturing, shearing and grinding make transient noises, more often near ridges and much louder near the ice edge. A noisy background that can hide contacts. | [Arctic ambient noise study](https://arxiv.org/pdf/1702.01356) |
| No position fixes | Satellite navigation doesn't reach under ice, so dead reckoning and sonar matter even more. | [MIT Climate](https://climate.mit.edu/posts/navigating-beneath-arctic-ice) |

### Play the other side: surface ASW hunter (future)

The player commands a surface warship hunting submarines, with the same instruments-only interface: chart, compass, sonar displays and a contact picture, no outside view. It reuses the surface vessel, aircraft and sonobuoy pieces from M6 and M7, seen from the hunter's side.

| Real-world concept | How we simulate it (and what's simplified) | Source |
| --- | --- | --- |
| Ship sonar | Hull-mounted active and passive sonar, plus a towed array. Same displays the sub uses. | [Towed array](https://en.wikipedia.org/wiki/Towed_array_sonar) |
| Sonobuoys | Dropped in patterns. Passive buoys listen, directional (DIFAR) buoys give bearings, active buoys ping, special buoys measure the water. They radio data back, run on limited battery, then scuttle. | [DOSITS: finding submarines](https://dosits.org/people-and-sound/national-defense/how-is-sound-used-to-find-submarines/), [DOSITS DIFAR](https://dosits.org/galleries/technology-gallery/locating-objects-by-listening-to-their-sounds/difar/) |
| Maritime patrol aircraft and helicopters | Support units you task: they lay sonobuoys, helicopters lower dipping sonar, and radar spots periscopes and masts. | [Boeing: P-8 Poseidon](https://www.boeing.com/defense/patrol-early-warning-and-battle-management/p-8-poseidon) |
| Magnetic anomaly detection (MAD) | Senses the sub's disturbance of Earth's magnetic field, but only from almost directly overhead and at low altitude. Used for final pinpointing. | [Boeing: P-8 Poseidon](https://www.boeing.com/defense/patrol-early-warning-and-battle-management/p-8-poseidon), [IEEE Spectrum](https://spectrum.ieee.org/nuclear-submarine) |
| Satellites | Cannot reliably find submerged submarines. Small role in the game: mainly the sub's position fix when it surfaces or raises a mast (corrects drift and current, risks being seen). Also communications and spotting a sub on the surface. | [IEEE Spectrum](https://spectrum.ieee.org/nuclear-submarine) [Transit (Wikipedia)](<https://en.wikipedia.org/wiki/Transit_(satellite)>) |
| Weapons | Ship- and air-launched torpedoes; depth charges for historical scenarios only. | [Lockheed Martin: MK 48](https://lockheedmartin.com/en-us/news/features/2025/5-fast-facts-about-the-mk-48-heavyweight-torpedo.html), [Boeing: P-8 Poseidon](https://www.boeing.com/defense/patrol-early-warning-and-battle-management/p-8-poseidon) |
| Torpedo countermeasures | A towed decoy behind the ship that mimics ship noise for passive torpedoes and returns pings for active ones. | [AN/SLQ-25 Nixie](https://en.wikipedia.org/wiki/AN/SLQ-25_Nixie) |

**Why it fits:** with PvP later, one player can hunt from the surface while another hides below, each seeing only their own instruments.

**Aircraft tasking (decided 2026-12-11).** The player draws a search area or line on the chart and picks a real pattern; the game's aircrew flies it. A fixed menu of quick orders sits alongside (lay a buoy line, attack a contact). The player never flies the aircraft. Real basis: the ship calls for support, and the aircrew searches the area of uncertainty with set patterns, such as a spiral of dipping-sonar dips around its centre, or a "3-ray" sonobuoy drop spaced by how fast the sub could have travelled. Buoys keep listening after the aircraft leaves. Source: [The War Zone](https://www.twz.com/36885/how-warships-above-the-waves-hunt-for-enemy-submarines-down-below).

**Finite bank (decided).** Each mission sets a stock of 1 or 2 sorties, a number of sonobuoys and a number of weapons. Real basis: a P-8 patrol aircraft has about 4 hours on station at 1,200 nautical miles out and carries a fixed load ([P-8, Wikipedia](https://en.wikipedia.org/wiki/P-8A)). Helicopters trade weapons for fuel: two weapons for a nearby contact, or one weapon plus extra fuel (The War Zone).

**Occasional satellite fix (designed now, built later).** The sub can get a satellite position fix only now and then, and only with an antenna up at the surface or periscope depth. It wipes out built-up drift but exposes the sub while the mast is up. Real basis: the Transit satellite system gave submarines a fix every hour or two, needing the antenna up about 2 minutes ([Transit, Wikipedia](<https://en.wikipedia.org/wiki/Transit_(satellite)>)). The gap between fixes and the exposure time are tuning knobs for balance. Planned to build after the core sub milestones; it pairs with M7 (threats from above).

### Left out on purpose

- **Full wave-physics sound simulation.** Too heavy for a browser and invisible to the player. The layered model teaches the same lessons.
- **Real vessel and weapon names.** Fictional classes behave like real ones and keep the game original.

### Map editor (M9)

A browser page, like a simple paint program for the ocean, that saves a map as one small file anyone can load. The hidden world is already built from separate layers, so the editor lets people change each one.

| Layer | How you edit it |
| --- | --- |
| Seafloor | Paint depth with raise, lower and smooth brushes, or stamp ridges, seamounts and canyons. Paint bottom type (rock, sand, mud), which changes echoes. |
| Real seafloor (optional) | Import a slice of real ocean floor from GEBCO, the free public-domain global seafloor grid at 15 arc-second spacing. The player downloads the data once themselves and the editor loads it from a local file; the game itself never goes online. ([GEBCO](https://www.gebco.net/data-products/gridded-bathymetry-data)) |
| Water column | Pick a sound speed profile preset (summer, winter, Arctic, tropical) or draw custom temperature and salinity curves. These set where the layer sits. |
| Ice | Draw ice cover, keels and open leads for under-ice maps. |
| Currents | Drag arrows to set direction and strength. |
| Objects | Place wrecks, rocks, sea life areas, and vessels with a route and noise level. |
| Chart | Choose what the player's chart shows or leaves out, so maps can hide uncharted hazards. |
| Mission | Set the start point, search area, goal (find, track, avoid, surface) and win rule. |

**Testing:** a reveal button shows the true world, like the debug map, so creators can check a map before playing it blind. **Sharing:** one file per map; an online map library could come later with multiplayer.

#### Procedurally generated maps (M5, built in v0.5.5)

Decided 2026-12-15; moved from the Map editor milestone to M5 on 2026-12-23. Alongside hand-made maps, the game can build a new map from a random seed.

| Part | How it's generated |
| --- | --- |
| Seafloor | Five kinds of place: the edge of the shelf (with canyons), a deep shelf, seamounts, a ridge, and abyssal hills. Sizes and slopes stay inside published ranges (Webb; Gevorgian 2023; Harris and Macmillan-Lawler 2015; Chamberlin). A Large map (48 km) joins two kinds that lie side by side in real oceans. |
| Water layers | Layer depth, thermocline strength, temperature and salinity vary inside realistic ranges for the chosen season and region type. |
| Chart | Made from sparse, simulated survey soundings, not the true seafloor, so the chart is imperfect in the same way real charts are, and can miss hazards. |
| Seeds | Same seed gives the same map. Players can share a seed instead of a file. |
| Fairness checks | Before a map is used, the game checks that objectives are reachable and that the target can be heard or seen from more than one place. Maps that fail are regenerated. (**History:** the plan was missions of about 15 minutes; a scripted player takes about 1 to 1½ hours of mission time, proof 52.) |

Everything runs inside the game file with no internet.

## Sources

Dec 18, 2026 · Submarine sim, code version 0.4.1

### Where the findings stand (22 Dec 2026)

Two of the ten findings are done. The rest of this part is the audit as written on 18 and 21 December, with notes where something has changed since.

| Finding | Status |
| --- | --- |
| 1. Sea noise model | Done in v0.4.5: Hildebrand et al. (2021) replaced Knudsen (1948) |
| 2. Speed rule for ship noise | Done in v0.4.5: 60 dB per tenfold speed replaced 50 dB |
| 3. Wrong citation details | Open |
| 4 to 6. Weak sources, afternoon effect, unsourced values | Open |
| 7. Unused bottom “reflection loss” numbers | Open |
| 8 to 10. Seafloor citation, radio formula label, sea-life timing | Open |
| New: LOFAR added an unsourced 10 dB to a ship’s hiss and tones | Done in v0.4.8: tones gain 3 dB from the half-hertz slices (Smith 2011), hiss gains nothing (proof 39) |
| New: DEMON’s 10 dB gain had no source | Done in v0.4.9: a formula worked out from Zhang, Wang and Du (2025) and Vishnu and Chitre (2017) replaced it (proof 41) |

The game’s shared source list (`src/sources/sources.ts`, 89 entries as of v0.5.5) was built from this audit and merged on 22 Dec 2026 (PR 11). It is the master list: every source below has an entry there.

### Read-through (v0.4.10, 22 Dec 2026)

Every source was read again, either the original or an open copy that gives the same formula. Each entry in the source list now says exactly what was checked. Where an original can’t be opened (a book or a paywalled paper), it names the open source that confirmed the claim.

**23 Dec 2026: only openly readable sources.** Sources that can't be read openly were replaced by openly readable ones where one was found. The five Federation of American Scientists (man.fas.org) pages were replaced too, with an open textbook, DOSITS, MIT OpenCourseWare, a peer-reviewed paper and makers' pages. Mentions of withheld figures were also replaced with "assumed for gameplay".

| Source | Result |
| --- | --- |
| DiVita 1986 (contrast study) | Removed 23 Dec 2026; no replacement found |
| Nardone & Aidala 1980 | Removed 23 Dec 2026: replaced by Sönmez & Hocaoğlu 2020 |
| Parzen & Shiren 1954 | Removed 23 Dec 2026: replaced by Zhang, Wang & Du 2025 |
| APL-UW TR 9407 (proposed) | Not used: no openly readable copy |

**New open sources (7):** Porter 2019 (beam equations), the BELLHOP manual 2019 (Munk check), Francois & Garrison 1982 and Kibblewhite & Hampton 1980 (Thorp check), the TU Delft noise reader (Wenz check), DOSITS history of the 1930s (afternoon effect), and Vote 1985 (quiet machinery).

**Mismatches recorded, game not changed:**

| What | Source says | Game does |
| --- | --- | --- |
| Sound fading (Thorp) | Francois & Garrison 1982: 0.060, 0.123, 0.963 dB/km at 1, 2, 10 kHz | 10-23% more; under 0.3 dB over 24 km at 1-2 kHz, 5.4 dB at 10 kHz |
| Afternoon warming | 1-2 °C in the top few metres (DOSITS) | 0.8 °C over 15 m |
| Sea-life layer moves | 5-12 cm/s (DOSITS) | **History:** about 3 cm/s until v0.5.1. Fixed in v0.5.2: 5 cm/s (proof 49) |

Chapman-Harris units (per square metre or per square yard, about 0.8 dB) are still open: the original paper hasn't been read yet.

**Link fixes:** Duncan 2009 pointed to another paper’s record. Porter & Bucker 1987 linked to the 2019 paper. Hashmi & Raza now have their full title and initials.


### Checking notes (v0.4.17, extended in v0.5.2, v0.5.5 and v0.5.10)

The game's Manual shows only a one-line status for each source. The full note on how each source was checked is kept here, copied from the shared source list (`src/sources/sources.ts`, field `checked`) on 23 Dec 2026. The verdicts mean: Verified, the source says what the game uses; Weak, second-hand or unattributed, to be replaced; Not opened, not yet checked against the source itself.

| Source (id) | Verdict | Checking note |
| --- | --- | --- |
| barbagelata-2008 | Verified | 2026-12-24: opened; beam-width rule (Box 3), left/right ambiguity, straightness and cable length read in the paper |
| beerens-tno | Verified | 2026-12-24: opened; the per-knot rise, the comparison with sea states and the slope read in the paper. It gives no publication year; its sea trials were in 1997 |
| bellhop-manual-2019 | Verified | 2026-12-22: Munk table compared (1,500.12 m/s at 1,400 m; 1,551.91 at 5,000 m) |
| bohnenstiehl-2016 | Verified | 2026-12-24: opened; levels, band, recording height, snap rates and depth range read in the paper |
| cfr-46-58-25-10 | Verified | 2026-12-22: re-read: 35° on one side to 30° on the other in 28 s or less, at deepest draft and full ahead service speed |
| chamberlin-seafloor | Verified | 2026-12-25: opened; the relief figures for plains, hills, seamounts and ridges read on the page |
| chapman-harris-1962 | Weak | 2026-12-22: original not open; citation confirmed in Ainslie, Harrison & Burns 1994 (the link). |
| collins-arc | Weak | 2026-12-22: still weak: a personal website; a stronger source is still to be found. |
| deboyer-montegut-2004 | Verified | 2026-12-25: opened; the seasonal range for the subtropics and mid-latitudes read in section 4.1 of the paper |
| desouza-2016 | Verified | 2026-12-25: opened; towing speeds, set lengths and the near-stationary phases read in the paper |
| dosits-history-1930s | Verified | 2026-12-22: page read |
| dosits-marine-life | Verified | 2026-12-24: opened; the figures read on the page |
| dosits-noise-budgets | Verified | 2026-12-22: read: shipping 20-500 Hz, wind 500 Hz-100 kHz, storms up to +30 dB, rain up to +35 dB, sea life +20-25 dB at low pitch |
| dosits-scattering-layers | Verified | 2026-12-22: re-read; the page gives no echo strength or thickness. 2026-12-24: speeds re-read |
| dosits-speed-tutorial | Verified | 2026-12-18: all five values match the Manual |
| duncan-2009 | Verified | 2026-12-22: full paper read (open copy on SciSpace); Table 1 matches. The earlier link pointed to a different 2012 record. |
| felisberto-jesus-1996 | Verified | 2026-12-24: opened; array length, delayed course and loss of output in turns read in the paper |
| fernandes-2022 | Verified | 2026-12-22: paper read: the LOFAR picture is made with a Hanning window, short-time FFT and two-pass split-window (TPSW) normalization, on Brazilian Navy recordings |
| fofonoff-millard-1983 | Verified | 2026-12-18, against the NODC page |
| francois-garrison-1982 | Verified | 2026-12-22: Table IV read and compared |
| garcia-2018 | Verified | 2026-12-24: opened; pitch range, length, interval, level and assumed depth read in the paper |
| general-dynamics-towed | Verified | 2026-12-24: opened; 18 knots maximum operating speed read on the sheet |
| geoffroy-2016 | Verified | 2026-12-24: opened; the table of earlier whale measurements and the paper's own averages read |
| gevorgian-2023 | Verified | 2026-12-25: opened; the shape, the steepest slope and the height range read in the authors' preprint |
| gong-2010 | Verified | 2026-12-24: opened; fish per square metre and the range of shoal echo strengths read in the paper; title and page numbers from its citation record |
| guazzo-2020 | Verified | 2026-12-24: opened; median, quartiles, band and swimming speed read in the paper |
| hamilton-1980 | Verified | 2026-12-18, Table I compared |
| hanawa-1994 | Verified | 2026-12-23: opened; formula and its mean error (about 1 m over 0-800 m) read in the report |
| harris-macmillan-lawler-2015 | Verified | 2026-12-25: opened; the width, length and depth-of-cut figures read in the paper |
| hashmi-raza-2023 | Verified | 2026-12-22: full paper read (open copy at UCL Discovery): shaft rpm = fm × 60, blade count = fh / fm |
| hildebrand-2021 | Verified | 2026-12-21, Table IV values compared with the code by test |
| humminbird-561 | Verified | 2026-12-23: page read; both quotes word for word. The manual is the maker's; the copy is on a third-party manuals site. |
| iho-s44-1998 | Verified | 2026-12-25: opened; Table 1 (line spacing and accuracy for each order) and section 3.4.1 read |
| irigoien-2014 | Verified | 2026-12-24: opened; the table of target strengths and the group medians read in the paper |
| itu-r-p526-16 | Verified | 2026-12-22: re-read: eq. 31 J(v) = 6.9 + 20 log10(√((v−0.1)²+1) + v − 0.1) for v > −0.78, and eq. 26 for v; code identical |
| jensen-2011 | Verified | Book not opened (no open copy). The ray and beam equations it holds are confirmed in Porter 2019 and the BELLHOP manual (porter-2019, bellhop-manual-2019). |
| kibblewhite-hampton-1980 | Verified | 2026-12-22: read; the attribution and units are legible, the printed equation only in part |
| kizu-2011 | Verified | 2026-12-23: opened; fall coefficients 6.691 and 0.00225 and the error figures read in the paper |
| klein-2023 | Verified | 2026-12-25: opened; the slope ranges and island sizes read in section 3.1 |
| korlak-2021 | Verified | 2026-12-22: re-read: four Wärtsilä 8L46F (600 rpm max, 576 rpm normal), two 4-bladed controllable-pitch propellers at 115 rpm. 2026-12-25: re-read: service speed 25 knots, generator sets at 750 rpm, electrical frequency not stated |
| lampert-2010 | Verified | 2026-12-22: thesis read: TPSW takes a local mean over 2W+1 bins, clips peaks and repeats; machinery and propeller sources make the tracks |
| lin-2022 | Verified | 2026-12-25: the abstract read; the full paper is not open |
| lockheed-ssxbt-2013 | Verified | 2026-12-23: opened; depths and launch sequence read in the sheet |
| lockheed-xbt-xsv-2013 | Verified | 2026-12-23: opened; the three accuracy figures read in the sheet |
| macgillivray-dejong-2021 | Verified | 2026-12-21, speed term read in the paper |
| machado-2009 | Verified | 2026-12-22: matrices compared with the authors' page (inf.ufrgs.br, Table 1) |
| mackenzie-1981 | Verified | 2026-12-22: all nine coefficients and the valid range re-checked against the NPL copy |
| man-2019-feeder | Verified | 2026-12-18: 7L70 and 8G60 engines at 84.5-108 rpm, 5 blades at 21 kn |
| man-2021-engines | Verified | 2026-12-18: 56-195 rpm, 5-12 cylinders confirmed |
| mccauley-cato-2016 | Verified | 2026-12-24: opened; frequency, timing, levels, receiver depth and fish depth read in the paper |
| mckenna-2012 | Verified | 2026-12-22: re-read Table I: container ships 185.5 dB (6 ships, spread 1.5 dB), bulk carriers 185.7 (1.2), vehicle carriers 180.3 (1.7) |
| mcwilliams-2016 | Verified | 2026-12-24: opened; the size range read in the paper |
| mercado-2016 | Verified | 2026-12-24: opened; note lengths, repeat times, pitches and depth read in the paper |
| miracosta-shelf | Verified | 2026-12-25: opened; the average slope read on the page |
| morency-2022 | Weak | 2026-12-18: the rule is there, but the authors take it from lecture notes (D. Kraus, Hochschule Bremen). The code’s label “SEARAY model” is wrong: the paper uses SEARAY only for seafloor echo. |
| munk-1974 | Verified | Paper not opened. Formula and values confirmed by the BELLHOP manual's Munk example (1,500.12 m/s at 1,400 m, 1,551.91 at 5,000 m; game identical), 2026-12-22. |
| noaa-pressure-depth | Verified | 2026-12-18: 1 atmosphere per 33 ft (10.06 m) |
| noaa-survey-age-2015 | Verified | 2026-12-25: opened; the survey methods and the gaps they left read on the page |
| noaa-tidal-datums | Verified | 2026-12-22: re-read: MLLW is "the reference datum for ... nautical charting" |
| npl-sound-speed | Verified | 2026-12-22: Mackenzie's nine terms and range (2-30 °C, 25-40 ppt, 0-8,000 m) read |
| nrc-2003 | Verified | 2026-12-18, table values match. 2026-12-24: the passages on fish and shrimp read (chapter 2) |
| nunez-2018 | Verified | 2026-12-22: paper opened (PMC6070163) |
| okabe-ito-2008 | Verified | 2026-12-22: page opened; the colour set is in its Fig. 16 (an image), so the RGB values come from wong-2011 |
| orfanidis-ewa | Verified | 2026-12-24: opened; both beam-width rules read in the chapter |
| pamguard-spectrogram | Verified | 2026-12-22: Scales tab sets the min and max amplitude of the colour scale |
| porter-2019 | Verified | 2026-12-22: equations compared with rays.ts |
| porter-bucker-1987 | Verified | Paper not opened (no open copy). The same beam equations are in Porter 2019 (porter-2019), which cites it. The earlier link was to that 2019 paper. |
| raymarine-lighthouse-4 | Verified | 2026-12-23: page read; lists "Invert colors" and "Color palette". |
| ricchi-2020 | Verified | 2026-12-25: opened; the shelf's width and edge depth read in the authors' copy |
| ross-1976 | Verified | Book not opened. Rule confirmed in MacGillivray & de Jong 2021, which takes it from Ross. |
| smailes-1975 | Verified | 2026-12-18: peak of about -70 dB near 1,000 m at 2 kHz confirmed |
| smith-2011 | Verified | 2026-12-22: "Each doubling of the DFT length adds 3 dB to the within-bin SNR" |
| sonmez-hocaoglu-2020 | Verified | 2026-12-23: read: "the observer must have an accelerating motion" and "the ownship must outmaneuver the target" |
| stewart-ipo | Verified | 2026-12-23: section read |
| stewart-ipo-ekman | Verified | 2026-12-24: opened; the formulas, directions and both sets of numbers read on the page |
| thorp-1967 | Verified | Original not opened (paywalled). Form and units confirmed in Kibblewhite & Hampton 1980, which attributes it to Thorp; values compared with Francois & Garrison 1982 (2026-12-22). |
| tu-delft-noise-ch3 | Verified | 2026-12-22: read |
| tu-delft-seafloor | Verified | 2026-12-18: Table 1 values match exactly (1,515 / 1.5 / 0.15; 1,725 / 1.95 / 0.80) |
| urick-1983 | Not opened | Not opened (book, no open copy). The afternoon effect is now backed by DOSITS (dosits-history-1930s) and Thorp's formula by Kibblewhite & Hampton 1980. |
| veirs-2016 | Verified | 2026-12-22: read: +1.8 dB per m/s (+0.93 dB per knot) overall; +0.2 to +3.4 dB per m/s by class |
| vishnu-chitre-2017 | Verified | 2026-12-22 |
| vote-1985 | Verified | 2026-12-22: read: "Below cavitation inception speed machinery noise assumes greater significance than propeller noise" |
| wcag-22 | Verified | 2026-12-22 |
| webb-margins | Verified | 2026-12-25: opened; the shelf break depth, slope angle and depth range read on the page |
| webb-temperature | Verified | 2026-12-25: opened; the ranges read on the page |
| weigelt-2013 | Verified | 2026-12-25: opened; both counts read in the paper |
| wenz-1962 | Verified | Original not open (abstract only). Level confirmed in the TU Delft reader (tu-delft-noise-ch3): about 69 dB at 100 Hz for moderate shipping, game 70 (2026-12-22). |
| wikipedia-lofar | Weak | 2026-12-22: replaced in substance by fernandes-2022 and lampert-2010, which describe real LOFAR processing |
| wikipedia-silent-running | Weak | 2026-12-22: replaced in substance by vote-1985, a naval engineering paper |
| wong-2011 | Verified | 2026-12-22: table read from a copy of the column. Its yellow came out garbled in that copy; 240, 228, 66 (#F0E442) matches the R colour packages that carry this set. |
| zhang-2025 | Verified | 2026-12-23: model (eq. 11) and DEMON description read |
| zhao-dasaro-2023 | Verified | 2026-12-24: opened; the formula, its wind limit, the frequencies and the depth statement read in the paper |
| zhu-2021 | Verified | 2026-12-22: paper read: window with a gap (outer G = 16, inner E = 3 bins) and threshold r = 1.14 in its tests; results depend strongly on window and threshold |

### Summary

The game’s core physics is built on real, checkable science. The code and Manual name 35 sources: 22 were opened and say what the code claims, 5 are weak (Wikipedia, a personal website, an unattributed web page, a second-hand paper) and should be swapped, 1 needs updating (Knudsen’s 1948 sea-noise values, close at the missions’ sea state but off in calm and rough seas), and 7 could not be opened yet. The audit also proposes 5 new sources to fill gaps. No other games are cited anywhere.

The audit also found 1 dated noise table (sea noise by sea state), 2 wrong citation details, 1 rule that differs from the standard model (how ship noise grows with speed; checked and measured 21 Dec), and about 25 values that were tuned or assumed for gameplay. Those are listed with the real-world value where one is public.

Scope: every number, formula and model in `src/` on the 0.4.1 branch, the 33 commits in the project history, and the Manual’s source list. Each source was opened (the paper, the publisher’s or a government copy) and the specific numbers compared with the code. Nothing in the game was changed.

**How to read a source table.** “How the game uses it” says what the source drives. “Changes made for gameplay” gives the real value, the game value and the gap. “Verdict” is one of: *Verified* (opened, numbers match), *Verified, cite the original* (numbers match but the code names a second-hand copy), *Replace* (weak source), *Fix* (mismatch), *Not yet opened*.

### Findings to fix

Ten findings, most important first. When this was written none had been changed in the game, and each needed approval. Findings 1 and 2 have since been approved and built in v0.4.5.

| # | Finding | Where in the code | Why it matters | Proposed fix |
| --- | --- | --- | --- | --- |
| 1 | **Sea noise: close at the sea state the missions use, off at the extremes.** Checked 21 Dec against Hildebrand et al. (2021), a modern wind-based model. At sea state 3 (both missions) the game’s 61.5 dB is within about 1 dB of the model (60.7 dB for deep water, 62.6 dB for 100 m water). The game is 3-8 dB too quiet in calm seas (states 0-1) and 4-6 dB too quiet at state 6. The “shifted by one sea state” reading from 18 Dec could not be confirmed; Knudsen’s original table (1948) is only available as an unreadable scan. | src/world/surface.ts | Little effect today (about 1 dB at state 3). Matters once missions use calm or rough weather. | Take sea noise from the Hildebrand 2021 model, keyed to wind speed. Measured effect in today’s missions: contacts about 0.5 dB easier to hear (see Measured effect below). |
| 2 | **Speed rule for ship noise: the game uses 50 dB per tenfold speed; the standard model uses 60.** Checked 21 Dec. The JOMOPANS-ECHO reference model (MacGillivray & de Jong 2021), which comes from Ross (1976), uses 60 log10(speed), valid above the speed where the propeller starts to cavitate (about 9-14 kn for cargo ships, per Findlay et al. 2023). Field measurements of single merchant ships often show much less (Veirs et al. 2016: about 1 dB per knot; Sakai et al. 2023: weak speed effect for bulk carriers). **Correction:** on 18 Dec this audit said the game’s rule rises too much. Against the standard model it rises too little. | src/world/vessel.ts (noiseSignature), hulls.ts, vessel-classes.ts | Sets how loud every vessel is away from its measured speed, and how much your own speed deafens you. Between 5 and 15 kn: 23.9 dB now vs 28.6 dB with the standard rule. | Use 60 log10(speed), cited to MacGillivray & de Jong 2021 and Ross 1976. Re-base each civilian class so it still matches its measured level at its measured speed. Measured effect: contacts 1-2 dB harder to hear, mostly because your own sub is louder at speed (see Measured effect below). |
| 3 | **Wrong citation details.** The ferry paper’s real title is “Analysis of Operational Efficiency of the Proposed Propulsion Systems for Selected Large RoPax Vessel” (Korlak 2021), not “Propulsion options for the ro-pax ferry Finnstar”. The DEMON paper is Hashmi & Raza, vol. 18 (2023), not 2022. | vessel-classes.ts, narrowband.ts | Readers can’t find a paper from a wrong title. | Correct both when the shared source file is made. |
| 4 | **Five weak sources.** Wikipedia (“Silent running”, “LOFAR”), a personal website with no references (A. R. Collins, arc.id.au), an unattributed US Navy training page on FAS, and an AUV-simulation paper (Morency et al. 2022) used second-hand for sea-life echo strength. | vessel-classes.ts, narrowband.ts, scattering.ts, Manual Sources | Design rule: academic, technical or professional sources only. | Replacements in each source table below (Urick 1983, Waite 2002, APL-UW TR 9407, Jensen et al. 2011). |
| 5 | **Afternoon effect cites “Urick ch. 5” without a page.** The primary report exists: Iselin & Woodcock (1942), WHOI / OSRD. | src/world/water.ts | A vague book chapter is hard to check. | Cite Iselin & Woodcock 1942 as the primary, Urick as the textbook. |
| 6 | **Unsourced physics values:** seawater density coefficients; cavitation onset growing with the square root of pressure; seafloor echo strengths for mud, rock and metal (sand’s -27 dB is the classic Mackenzie 1961 value); the ear’s \~100 Hz critical band; wind speed per sea state. | water.ts, vessel.ts, active-sonar.ts, sonar-audio-model.ts, surface.ts | The values look right, but nothing backs them. | Sources proposed in the tables below (TEOS-10 or a textbook for density; Carlton or Ross for cavitation; Jackson & Richardson 2007 for seafloor echoes; Zwicker 1961 for critical bands). |
| 7 | **Dead data:** each bottom type still carries a “reflection loss” (15 / 8 / 3 dB) that nothing uses since the 0.4.0 physics, and it has no source. | src/world/terrain.ts | Misleads anyone reading the code. | Delete it. |
| 8 | **Seafloor values cited second-hand.** The mud and sand numbers come from a TU Delft course reader that rounds Hamilton (1980). Example: fine sand 1,725 m/s in the reader vs 1,749 m/s in Hamilton’s lab table (1.4% lower). | src/world/boundaries.ts | Small difference, but the original should be cited. | Cite Hamilton 1980 as the source and the reader as where the rounded values come from. |
| 9 | **Radio formula used for sound.** Diffraction over a ridge uses the ITU-R knife-edge formula from radio engineering. The physics is the same wave result (Fresnel-Kirchhoff), but it is an adaptation. | src/world/propagation.ts | Honest labelling for the Manual. | Say “adapted from radio-wave diffraction; same wave physics” in the source entry. |
| 10 | **Sea-life layer timing is partly assumed.** The day depth range and the rise at sunset match DOSITS. The 80 m night depth, 100 m thickness and equal 3-hour rise and fall are assumptions; DOSITS says the dawn descent is faster. | src/world/scattering.ts | Minor. | Mark as assumptions now; take values from APL-UW TR 9407 or a measured study when sea life gets its own step (M5). |

#### Measured effect of findings 1 and 2

Measured 21 Dec 2026 on v0.4.4. A scripted player drove the same 1 h 50 min route in each mission (dive to 150 m, slow listening legs at 4 kn, transits at 8 and 12 kn), with the same random seed. Every 20 seconds it recorded each contact’s signal excess (above 0 dB = shows on the waterfall). “Heard” = share of those moments a contact was above 0 dB.

| Contact | Now | Speed rule 60 | Sea noise model | Both changes |
| --- | --- | --- | --- | --- |
| Mission 2: opposing sub, heard | 31% | 27% | 38% | 33% |
| Mission 2: opposing sub, average excess | -4.8 dB | -6.3 dB | -4.3 dB | -5.8 dB |
| Mission 2: opposing sub, farthest heard | 13.9 km | 13.8 km | 13.9 km | 13.9 km |
| Mission 2: merchant / ferry, heard | 84% / 51% | 84% / 51% | 85% / 51% | 84% / 51% |
| Mission 1: container ship, heard | 89% | 71% | 91% | 72% |
| Mission 1: container ship, farthest heard | 24.0 km | 20.5 km | 24.0 km | 20.5 km |
| Own noise raising the background (average) | 5.9 dB | 6.9 dB | 6.1 dB | 7.2 dB |

Predicted before building (using the 1,000 m row of the sea-noise model): with both changes the opposing sub is heard about as often as now (33% vs 31%). Fast transits deafen you about 1 dB more. The Mission 1 container ship, which sails at 20 kn against its 21 kn measured speed, is heard about 3.5 km less far.

**As built in v0.4.5 (measured 21 Dec 2026, same scripted route, seed 42).** The game uses sea noise at the listener’s own depth (about 100–150 m), where the 2021 model is about 2 dB louder than at 1,000 m. So the opposing sub got harder to hear than predicted.

The before-and-after table of these measurements is in proof 36, in the Proofs part.

### Sources: water, sound speed and pressure

#### Mackenzie (1981): speed of sound in seawater

| Field | Entry |
| --- | --- |
| Title | Nine-term equation for sound speed in the oceans |
| Author(s) | K. V. Mackenzie |
| Year | 1981 |
| Type | Peer-reviewed journal article |
| Published in | Journal of the Acoustical Society of America, vol. 70, no. 3, pp. 807-812 |
| DOI / link | [10.1121/1.386920](https://doi.org/10.1121/1.386920); coefficients also in the [NPL guide](https://resource.npl.co.uk/acoustics/techguides/soundseawater/underlying-phys.html) |
| How the game uses it | Speed of sound at every depth from temperature, salinity and depth. Drives the water layers, the sonic layer depth and all sound bending. |
| Changes made for gameplay | None. All nine coefficients match. Valid for 2-30 °C, 25-40 ppt, 0-8,000 m; game water stays inside that. |
| Where in the code | src/world/water.ts (mackenzieSoundSpeed) |
| Checked | 2026-12-18, coefficients compared with the NPL copy |
| Verdict | Verified |

#### Fofonoff & Millard (1983): depth from pressure

| Field | Entry |
| --- | --- |
| Title | Algorithms for computation of fundamental properties of seawater |
| Author(s) | N. P. Fofonoff, R. C. Millard Jr. |
| Year | 1983 |
| Type | Intergovernmental technical report |
| Published in | UNESCO Technical Papers in Marine Science, no. 44 |
| DOI / link | [NOAA NODC copy of the depth formula](https://www.nodc.noaa.gov/archive/arc0022/0001155/1.1/data/0-data/docs/common/depthCTD-calculated.htm) |
| How the game uses it | The depth gauge turns sea pressure into metres the way real gauges do, so it reads slightly off the true depth. |
| Changes made for gameplay | None. Coefficients and gravity term match; check value 9,712.653 m at 10,000 dbar, 30° latitude. Gauge set for 45° latitude (game choice). |
| Where in the code | src/sensors/depth-gauge.ts |
| Checked | 2026-12-18, against the NODC page |
| Verdict | Verified |

#### Barbagelata, Guerrini & Troiano (2008): towed arrays

| Field | Entry |
| --- | --- |
| Title | Thirty Years of Towed Arrays at NURC |
| Author(s) | Barbagelata, A., Guerrini, P., Troiano, L. |
| Year | 2008 |
| Type | paper |
| Published in | Oceanography 21(2):24-33 |
| DOI / link | [tos.org](https://tos.org/oceanography/assets/docs/21-2_barbagelata.pdf) |
| How the game uses it | Towed array: beam width = 51 x wavelength / length (degrees); every contact also shows mirrored left to right; useful only while straight; a longer cable leaves less of the ship's own noise at the array, by spherical spreading. |
| Changes made for gameplay | Cable 500 m in the game, 1,000 m on the paper's example. Shorter means the bend after a turn passes sooner. |
| Where in the code | src/sensors/towed-array.ts (HULL_EQUIVALENT_METRES, towedBeamWidthDeg, bearingsHeard, noiseBudget) |
| Checked | 2026-12-24: opened; beam-width rule (Box 3), left/right ambiguity, straightness and cable length read in the paper |
| Verdict | Verified |

#### Beerens & van IJsselmuide (TNO): flow noise on a towed array

| Field | Entry |
| --- | --- |
| Title | Nature and causes of flow-induced noise on a sonar with a towed triplet array receiver |
| Author(s) | Beerens, S. P., van IJsselmuide, S. P. |
| Year | not stated |
| Type | conference paper |
| Published in | TNO Physics and Electronics Laboratory, The Hague |
| DOI / link | [publications.tno.nl](https://publications.tno.nl/publication/34618804/h6uUI9/pub445003.pdf) |
| How the game uses it | Noise of water flowing past the towed array: about 2 dB more per knot, a little above sea state 1 at 15 knots, falling 30 dB for each tenfold rise in pitch above 200-300 Hz. |
| Changes made for gameplay | "A little above" is taken as 1 dB, at 2,070 Hz (the paper's array is designed for that pitch). The same slope is used at every speed. |
| Where in the code | src/sensors/towed-array.ts (TOWED_ARRAY.flow, flowNoisePerHzDb) |
| Checked | 2026-12-24: opened; the per-knot rise, the comparison with sea states and the slope read in the paper. It gives no publication year; its sea trials were in 1997 |
| Verdict | Verified |

#### Felisberto & Jesus (1996): towed arrays in turns

| Field | Entry |
| --- | --- |
| Title | Beamforming of deformed towed array |
| Author(s) | Felisberto, P., Jesus, S. M. |
| Year | 1996 |
| Type | paper |
| Published in | IEE Proceedings - Radar, Sonar and Navigation 143(3):210-215 |
| DOI / link | [www.siplab.fct.ualg.pt](https://www.siplab.fct.ualg.pt/pubs/pfelis1.96.pdf) |
| How the game uses it | The towed array's length (156 m); that it follows the ship's course with a delay; and that its output falls sharply while a turn bends it. |
| Changes made for gameplay | The game's array follows the sub's track exactly; the way a real cable cuts corners is left out. |
| Where in the code | src/sensors/towed-array.ts (TOWED_ARRAY.arrayMetres, shape, bendLossDb) |
| Checked | 2026-12-24: opened; array length, delayed course and loss of output in turns read in the paper |
| Verdict | Verified |

#### General Dynamics UK: towed array speed limit

| Field | Entry |
| --- | --- |
| Title | Towed Array Sonar (data sheet) |
| Author(s) | General Dynamics UK |
| Year | not stated |
| Type | maker's data |
| Published in | General Dynamics UK |
| DOI / link | [generaldynamics.uk.com](https://generaldynamics.uk.com/wp-content/uploads/2025/08/Towed-Array-Sonar_072723.pdf) |
| How the game uses it | Fastest speed with the towed array out: 18 knots. |
| Changes made for gameplay | None. |
| Where in the code | src/sensors/towed-array.ts (TOWED_ARRAY.maxKnots) |
| Checked | 2026-12-24: opened; 18 knots maximum operating speed read on the sheet |
| Verdict | Verified |

#### Orfanidis: beam width of a line array

| Field | Entry |
| --- | --- |
| Title | Electromagnetic Waves and Antennas, chapter 23: Array Design Methods |
| Author(s) | Orfanidis, S. J. |
| Year | not stated |
| Type | online textbook |
| Published in | Rutgers University |
| DOI / link | [www.ece.rutgers.edu](https://www.ece.rutgers.edu/%7eorfanidi/ewa/ch23.pdf) |
| How the game uses it | How a line array's beam widens when it looks away from straight out to the side: width divided by the sine of the angle, up to a widest value at the ends. |
| Changes made for gameplay | Written for radio aerials; the geometry is the same for sound. |
| Where in the code | src/sensors/towed-array.ts (towedBeamWidthDeg) |
| Checked | 2026-12-24: opened; both beam-width rules read in the chapter |
| Verdict | Verified |

#### Hanawa et al. (1994): how fast a probe falls

| Field | Entry |
| --- | --- |
| Title | Calculation of new depth equations for expendable bathythermographs using a temperature-error-free method (application to Sippican/TSK T-7, T-6 and T-4 XBTs) |
| Author(s) | Hanawa, K., Rual, P., Bailey, R., Sy, A., Szabados, M. |
| Year | 1994 |
| Type | report |
| Published in | UNESCO Technical Papers in Marine Science 67 |
| DOI / link | [www.jodc.go.jp](https://www.jodc.go.jp/info/ioc_doc/UNESCO_tech/102227e.pdf) |
| How the game uses it | How fast a water probe falls: depth = 6.691 t - 0.00225 t squared, t in seconds since it left the surface. |
| Changes made for gameplay | None for the temperature probe. No fall figures were found for the sound-speed probe, so the game uses the same formula for it. |
| Where in the code | src/sensors/water-probe.ts (probeDepthAt) |
| Checked | 2026-12-23: opened; formula and its mean error (about 1 m over 0-800 m) read in the report |
| Verdict | Verified |

#### Kizu, Sukigara & Hanawa (2011): probe fall speed and errors

| Field | Entry |
| --- | --- |
| Title | Comparison of the fall rate and structure of recent T-7 XBT manufactured by Sippican and TSK |
| Author(s) | Kizu, S., Sukigara, C., Hanawa, K. |
| Year | 2011 |
| Type | paper |
| Published in | Ocean Science, vol. 7, pp. 231-244 |
| DOI / link | [doi.org](https://doi.org/10.5194/os-7-231-2011) |
| How the game uses it | Second source for the water probe's fall formula, and for how far out its readings can be. |
| Changes made for gameplay | It quotes errors of 0.2 °C and 2% of depth or 5 m, whichever is larger. The game uses the maker's 0.1 °C and 2% with no 5 m minimum, so game readings near the surface are a little better than real ones. |
| Where in the code | src/sensors/water-probe.ts (PROBES) |
| Checked | 2026-12-23: opened; fall coefficients 6.691 and 0.00225 and the error figures read in the paper |
| Verdict | Verified |

#### Lockheed Martin (2013): submarine-launched probes

| Field | Entry |
| --- | --- |
| Title | Submarine-Launched Expendable Bathythermograph (SSXBT) and Submarine-Launched Expendable Sound Velocimeter (SSXSV) |
| Author(s) | Lockheed Martin |
| Year | 2013 |
| Type | product sheet |
| DOI / link | [www.lockheedmartin.com](https://www.lockheedmartin.com/content/dam/lockheed-martin/rms/documents/oceanographic-instrumentation/20050053_SSXBT_Aug2013.pdf) |
| How the game uses it | The two water probes: launched from the signal ejector, carried to the surface by a float, then sinking to 760 m (temperature) or 850 m (sound speed). |
| Changes made for gameplay | The sheet doesn't say how fast the float rises; the game uses 3 m/s. The number carried (4 and 2 unless a map says otherwise) is a game choice. |
| Where in the code | src/sensors/water-probe.ts (PROBES) |
| Checked | 2026-12-23: opened; depths and launch sequence read in the sheet |
| Verdict | Verified |

#### Lockheed Martin (2013): probe accuracy

| Field | Entry |
| --- | --- |
| Title | Expendable Bathythermograph (XBT) and Expendable Sound Velocimeter (XSV) |
| Author(s) | Lockheed Martin |
| Year | 2013 |
| Type | product sheet |
| DOI / link | [lockheedmartin.com](https://lockheedmartin.com/content/dam/lockheed-martin/rms/documents/oceanographic-instrumentation/20050054_XBT_XSV_reader_page.pdf) |
| How the game uses it | How far out a water probe's readings can be: 0.1 °C, 0.25 m/s and 2% of depth. |
| Changes made for gameplay | None. The sheet covers ship-, air- and submarine-launched probes together. |
| Where in the code | src/sensors/water-probe.ts (PROBES) |
| Checked | 2026-12-23: opened; the three accuracy figures read in the sheet |
| Verdict | Verified |

#### Iselin & Woodcock (1942): the afternoon effect

| Field | Entry |
| --- | --- |
| Title | Preliminary report on the prediction of “afternoon effect” |
| Author(s) | C. O. Iselin, A. H. Woodcock |
| Year | 1942 |
| Type | Government research report (wartime) |
| Published in | Woods Hole Oceanographic Institution, for the Office of Scientific Research and Development (NDRC Division C, Section 4) |
| DOI / link | [WHOI archive record](https://darchive.mblwhoilibrary.org/handle/1912/2044) |
| How the game uses it | Afternoon sun warms the top few metres, weakening the surface duct. |
| Changes made for gameplay | Warming size (0.8 °C) and timing (08:00-18:00, peak about 13:00) are game choices, not from the report. |
| Where in the code | src/world/water.ts (WaterField.warmingAt), scenario.ts |
| Checked | 2026-12-18, report record found; contents not read |
| Verdict | Proposed: replaces the code’s vague “Urick ch. 5” |

#### Seawater density (no source yet)

| Field | Entry |
| --- | --- |
| Title | Proposed: The international thermodynamic equation of seawater, 2010 (TEOS-10) |
| Author(s) | IOC, SCOR and IAPSO |
| Year | 2010 |
| Type | International standard |
| Published in | Intergovernmental Oceanographic Commission, Manuals and Guides no. 56, UNESCO |
| DOI / link | teos-10.org |
| How the game uses it | Weight of the water column, which sets pressure at depth (depth gauge, cavitation). |
| Changes made for gameplay | Game uses a simple straight-line formula (1027 kg/m³, expansion 1.7e-4 per °C, salt 7.6e-4 per ppt). Code claims “good to about 0.1%”; not yet checked against TEOS-10. |
| Where in the code | src/world/water.ts (seawaterDensity) |
| Checked | Not yet |
| Verdict | Unsourced: add source and check accuracy |

#### Manual sources for this topic

| Source | Type | Checked | Verdict |
| --- | --- | --- | --- |
| [DOSITS, Tutorial: Speed of Sound](https://dosits.org/tutorials/science/tutorial-speed), University of Rhode Island | University education site | 2026-12-18: 1,500 m/s; +4.0 m/s per °C; +1.4 per salinity unit; +17 per km; slowest near 1,000 m. All match the Manual. | Verified |
| [NPL, Speed of sound in sea water: underlying physics](https://resource.npl.co.uk/acoustics/techguides/soundseawater/underlying-phys.html), National Physical Laboratory (UK) | National lab technical guide | 2026-12-18 | Verified |
| [NOAA, How does pressure change with ocean depth?](https://oceanservice.noaa.gov/facts/pressure.html) | US government | 2026-12-18: 1 atmosphere per 33 ft (10.06 m) | Verified |
| [Stewart, Introduction to Physical Oceanography, 6.4](https://geo.libretexts.org/Bookshelves/Oceanography/Introduction_to_Physical_Oceanography_(Stewart)/06:_Temperature_Salinity_and_Density/6.04:_The_Oceanic_Mixed_Layer_and_Thermocline), Texas A&M open textbook | Robert H. Stewart | 2026-12-23: read; replaces the FAS “Seasonal Variations” page | Verified |

### Sources: sound paths, seafloor and sea surface

#### Porter & Bucker (1987): Gaussian beam tracing

| Field | Entry |
| --- | --- |
| Title | Gaussian beam tracing for computing ocean acoustic fields |
| Author(s) | M. B. Porter, H. P. Bucker |
| Year | 1987 |
| Type | Peer-reviewed journal article |
| Published in | Journal of the Acoustical Society of America, vol. 82, no. 4, p. 1349 onward |
| DOI / link | Citation confirmed in later papers by the same author ([hlsresearch.com](https://www.hlsresearch.com/personnel/porter/papers/JASA/3D%20SI%20Beam%20tracing.pdf)); DOI not yet confirmed |
| How the game uses it | The method behind sound loudness along bent paths: each traced path carries a thin beam of energy; spreading beams get quieter. The basis of the research model BELLHOP. |
| Changes made for gameplay | Beams are added by energy, not by phase, so fine interference ripples are left out (a standard simplification, stated in the code). Beam width never drops below the Fresnel zone. |
| Where in the code | src/world/rays.ts (beamEnergy), propagation.ts |
| Checked | 2026-12-18: citation found; paper not read |
| Verdict | Not yet opened |

#### Jensen, Kuperman, Porter & Schmidt (2011): Computational Ocean Acoustics

| Field | Entry |
| --- | --- |
| Title | Computational Ocean Acoustics, 2nd edition |
| Author(s) | F. B. Jensen, W. A. Kuperman, M. B. Porter, H. Schmidt |
| Year | 2011 |
| Type | Graduate textbook |
| Published in | Springer, New York (Modern Acoustics and Signal Processing series) |
| DOI / link | To confirm |
| How the game uses it | Ray equations and dynamic ray tracing (ch. 3); fluid-solid seafloor reflection; the Munk test profile. |
| Changes made for gameplay | None known. |
| Where in the code | rays.ts, boundaries.ts, deep-ocean.ts |
| Checked | Not yet (book; no open copy found) |
| Verdict | Not yet opened |

#### Munk (1974): the Munk deep-ocean profile

| Field | Entry |
| --- | --- |
| Title | Sound channel in an exponentially stratified ocean, with application to SOFAR |
| Author(s) | W. H. Munk |
| Year | 1974 |
| Type | Peer-reviewed journal article |
| Published in | Journal of the Acoustical Society of America, vol. 55, no. 2, p. 220 onward |
| DOI / link | To confirm |
| How the game uses it | A 5 km deep test ocean used only in the proof suite and tests, to show convergence zones form. Never used in a mission. |
| Changes made for gameplay | None. Uses the standard values (axis 1,300 m, eps 0.00737). |
| Where in the code | src/world/deep-ocean.ts |
| Checked | 2026-12-18: citation found; formula is the textbook form, not compared with the paper |
| Verdict | Not yet opened |

#### Thorp (1967): sea absorption

| Field | Entry |
| --- | --- |
| Title | Analytic description of the low-frequency attenuation coefficient |
| Author(s) | W. H. Thorp |
| Year | 1967 |
| Type | Peer-reviewed journal article (letter) |
| Published in | Journal of the Acoustical Society of America, vol. 42, no. 1, p. 270 |
| DOI / link | [10.1121/1.1910566](https://doi.org/10.1121/1.1910566) |
| How the game uses it | How fast sound fades with distance at each pitch. High pitches (active sonar, 25 kHz) fade within a few km. |
| Changes made for gameplay | None. The code uses the dB-per-km form (0.11, 44); Urick prints the same formula per kiloyard (0.1, 40). Units checked: correct. The two small extra terms were added after Thorp’s paper (via Urick). |
| Where in the code | src/sensors/acoustics.ts, src/world/propagation.ts |
| Checked | 2026-12-18: citation and unit form confirmed in secondary sources; original not read |
| Verdict | Verified (formula); cite Urick 1983 alongside |

#### ITU-R P.526: knife-edge diffraction

| Field | Entry |
| --- | --- |
| Title | Recommendation ITU-R P.526-16: Propagation by diffraction |
| Author(s) | International Telecommunication Union, Radiocommunication Sector |
| Year | 2025 (edition 16, November 2025) |
| Type | International standard |
| Published in | ITU, Geneva |
| DOI / link | [itu.int PDF](https://www.itu.int/dms_pubrec/itu-r/rec/p/R-REC-P.526-16-202511-I!!PDF-E.pdf) |
| How the game uses it | A little sound still bends over a ridge that blocks the straight line. |
| Changes made for gameplay | None to the formula: J(v) and v match eq. 26 and 31. It is a radio-wave formula applied to sound (same wave physics; see finding 9). |
| Where in the code | src/world/propagation.ts (knifeEdgeLossDb) |
| Checked | 2026-12-18 |
| Verdict | Verified |

#### Hamilton (1980): seafloor materials

| Field | Entry |
| --- | --- |
| Title | Geoacoustic modeling of the sea floor |
| Author(s) | E. L. Hamilton |
| Year | 1980 |
| Type | Peer-reviewed journal article |
| Published in | Journal of the Acoustical Society of America, vol. 68, no. 5, p. 1313 onward |
| DOI / link | [Ifremer copy](https://data-ww3.ifremer.fr/BIB/Hamilton_JASA1980.pdf) |
| How the game uses it | Sound speed and density of mud and sand, which set how much sound bounces off the seafloor. |
| Changes made for gameplay | Game uses rounded values from a course reader (next table): mud 1,515 m/s and 1.50 g/cm³ vs Hamilton clayey silt 1,549 and 1.488 (lab, 23 °C); sand 1,725 and 1.95 vs fine sand 1,749 and 1.941. Differences 1-2%. |
| Where in the code | src/world/boundaries.ts |
| Checked | 2026-12-18, Table I compared |
| Verdict | Verified, cite the original |

#### TU Delft course reader: interaction of sound with the seafloor

| Field | Entry |
| --- | --- |
| Title | Reader chapter 4: Interaction of sound with the seafloor |
| Author(s) | Not named on the chapter |
| Year | Not stated |
| Type | University course reader (open courseware) |
| Published in | TU Delft OpenCourseWare |
| DOI / link | [ocw.tudelft.nl PDF](https://ocw.tudelft.nl/wp-content/uploads/Reader_chapter_4_01.pdf) |
| How the game uses it | Mud and sand properties (Table 1), seafloor reflection formula (eq. 2), sea-surface roughness rule (eq. 23-24). |
| Changes made for gameplay | Above the roughness rule’s limit the game holds the surface loss steady instead of letting it grow (the scattered sound still travels on). Stated in the code. |
| Where in the code | src/world/boundaries.ts |
| Checked | 2026-12-18: Table 1 values match exactly (1,515 / 1.5 / 0.15; 1,725 / 1.95 / 0.80) |
| Verdict | Verified |

#### Duncan, Gavrilov & Fan (2009): limestone seabeds

| Field | Entry |
| --- | --- |
| Title | Acoustic propagation over limestone seabeds |
| Author(s) | A. J. Duncan, A. Gavrilov, L. Fan |
| Year | 2009 |
| Type | Conference paper |
| Published in | Proceedings of Acoustics 2009, Australian Acoustical Society, Adelaide |
| DOI / link | [Curtin University repository](https://espace.curtin.edu.au/handle/20.500.11937/29453) |
| How the game uses it | Properties of rock (calcarenite limestone), including shear waves. |
| Changes made for gameplay | None. All five values match Table 1: 2,800 m/s, 1,400 m/s shear, 2,400 kg/m³, 0.1 and 0.2 dB per wavelength. |
| Where in the code | src/world/boundaries.ts |
| Checked | 2026-12-18 |
| Verdict | Verified |

#### Chapman & Harris (1962): sea-surface echo

| Field | Entry |
| --- | --- |
| Title | Surface backscattering strengths measured with explosive sound sources |
| Author(s) | R. P. Chapman, J. H. Harris |
| Year | 1962 |
| Type | Peer-reviewed journal article |
| Published in | Journal of the Acoustical Society of America, vol. 34, pp. 1592-1597 |
| DOI / link | Cited in Ainslie et al., [Proc. IOA](https://www.ioa.org.uk/system/files/publications/MA%20AINSLIE%20CH%20HARRISON%20PW%20BURNS%20REVERBERATION%20MODELLING%20WITH%20INSIGHT.pdf) |
| How the game uses it | Surface reverberation: waves echo a ping, more in strong wind. |
| Changes made for gameplay | None. Formula matches (wind in knots, pitch in Hz, angle in degrees); stated fit is within ±3 dB of the data. |
| Where in the code | src/world/boundaries.ts (surfaceBackscatterDb) |
| Checked | 2026-12-18, against a paper that reprints the formula |
| Verdict | Verified |

#### Collins, “Underwater Sound Propagation” (Manual)

| Field | Entry |
| --- | --- |
| Title | Underwater Sound Propagation |
| Author(s) | A. R. Collins |
| Type | Personal technical website, no references |
| DOI / link | [arc.id.au](https://www.arc.id.au/UWAcoustics.html) |
| How the game uses it | Manual text on the surface duct, shadow zone, convergence zones at 50-70 km, spreading and absorption. |
| Verdict | Replace with Urick 1983 or Jensen et al. 2011 (same facts) |

### Sources: sea noise and reverberation

#### Knudsen, Alford & Emling (1948): sea noise by sea state

| Field | Entry |
| --- | --- |
| Title | Underwater ambient noise |
| Author(s) | V. O. Knudsen, R. S. Alford, J. W. Emling (Yale’s record lists only Alford and Emling) |
| Year | 1948 |
| Type | Peer-reviewed journal article |
| Published in | Journal of Marine Research, vol. 7, no. 3 |
| DOI / link | [Yale EliScholar](https://elischolar.library.yale.edu/journal_of_marine_research/679) |
| How the game uses it | Background hiss from wind and waves at each sea state, falling about 17 dB per tenfold rise in pitch (Knudsen’s -5 dB per octave). |
| Changes made for gameplay | Possibly shifted one sea state (finding 1). The -17 dB per decade slope is correct. |
| Where in the code | src/world/surface.ts |
| Checked | 2026-12-18: record found; the scanned PDF could not be read. Values compared with Hildebrand et al. 2021, Table IV. |
| Verdict | Fix: confirm the table, then correct. No longer used: replaced by Hildebrand et al. (2021) in v0.4.5 |

#### Hildebrand et al. (2021): modern wind-noise model (proposed)

| Field | Entry |
| --- | --- |
| Title | An empirical model for wind-generated ocean noise |
| Author(s) | J. A. Hildebrand et al. |
| Year | 2021 |
| Type | Peer-reviewed journal article |
| Published in | Journal of the Acoustical Society of America |
| DOI / link | [Scripps copy](https://www.cetus.ucsd.edu/docs/publications/HildebrandJASA2021.pdf) |
| How the game could use it | Wind-speed-based sea noise, with Knudsen’s values compared in Table IV. Would also give the missing wind speeds per sea state (finding 6). |
| Checked | 2026-12-18 |
| Verdict | Proposed |

**Used since v0.4.5.** The table above was written when this model was only proposed. The game now takes the 1 kHz level from wind speed and listening depth (Table IV), flat below 400 Hz and falling 15 dB per tenfold rise in pitch above 1 kHz, without the model’s exact low-wind peak. Levels between the 100 m and 1,000 m rows are blended by depth. Checked 2026-12-21: Table IV values compared with the code by test (`src/world/surface.ts`). Verdict: Verified. Full reference: J. A. Hildebrand, K. E. Frasier, S. Baumann-Pickering, S. M. Wiggins, vol. 149, no. 6, p. 4516 onward.

#### Wenz (1962): shipping noise at low pitches

| Field | Entry |
| --- | --- |
| Title | Acoustic ambient noise in the ocean: spectra and sources |
| Author(s) | G. M. Wenz |
| Year | 1962 |
| Type | Peer-reviewed journal article |
| Published in | Journal of the Acoustical Society of America, vol. 34, no. 12, p. 1936 onward |
| DOI / link | [Tethys record](https://tethys.pnnl.gov/publications/acoustic-ambient-noise-ocean-spectra-sources) |
| How the game uses it | Distant-shipping hum on the narrowband display: flat 70 dB up to 100 Hz, then falling 20 dB per tenfold pitch (“moderate shipping”). |
| Changes made for gameplay | The curve is read off Wenz’s figure as one straight-line fit. Not yet compared with the figure. |
| Where in the code | src/sensors/narrowband.ts |
| Checked | Citation found; figure not compared |
| Verdict | Not yet opened |

#### Smailes (about 1975): sea-life echo strength

| Field | Entry |
| --- | --- |
| Title | Low frequency volume reverberation in the North East Atlantic |
| Author(s) | I. C. Smailes (Admiralty Research Laboratory, Teddington) |
| Year | About 1975 (Crown copyright 1975; exact proceedings volume not shown) |
| Type | Conference paper |
| Published in | Proceedings of the Institute of Acoustics (UK) |
| DOI / link | [IOA PDF](https://www.ioa.org.uk/system/files/publications/IC%20SMAILES%20LOW%20FREQUENCY%20VOLUME%20REVERBERATION%20IN%20THE%20NORTH%20EAST%20ATLANTIC.pdf) |
| How the game uses it | Strength of the deep scattering layer: about -70 dB at 2 kHz. |
| Changes made for gameplay | Game uses -72 dB in the layer and -90 dB outside it. The -90 dB background is not from this paper. |
| Where in the code | src/world/scattering.ts |
| Checked | 2026-12-18: peak of about -70 dB near 1,000 m at 2 kHz confirmed |
| Verdict | Verified |

#### DOSITS: sound scattering layers

| Field | Entry |
| --- | --- |
| Title | Sound Scattering Layers |
| Author(s) | Discovery of Sound in the Sea (University of Rhode Island) |
| Type | University education site |
| DOI / link | [dosits.org](https://dosits.org/science/movement/sound-scattering-layers) |
| How the game uses it | The sea-life layer sits 200-1,000 m deep by day, rises at sunset and sinks at sunrise. |
| Changes made for gameplay | Game layer: 400 m by day, 80 m at night, 100 m thick. Moves at 5 cm/s since v0.5.2, the speed DOSITS gives for a move this long (**History:** 3-hour moves before). Night depth and thickness are not from DOSITS (finding 10). |
| Where in the code | src/world/scattering.ts |
| Checked | 2026-12-18 |
| Verdict | Verified (partly; rest are assumptions) |

#### Morency, Stilwell & Hess (2022): replace

| Field | Entry |
| --- | --- |
| Title | Development of a Simulation Environment for Evaluation of a Forward Looking Sonar System for Small AUVs |
| Author(s) | C. Morency, D. J. Stilwell, S. Hess |
| Year | 2022 (preprint; earlier OCEANS conference paper) |
| Type | Preprint (arXiv 2210.06535) |
| How the game uses it | The rule that sea-life echo grows by 7 log10(pitch in kHz). |
| Checked | 2026-12-18: the rule is there, but the authors take it from lecture notes (D. Kraus, Hochschule Bremen). The code’s label “SEARAY model” is wrong: the paper uses SEARAY only for seafloor echo. |
| Verdict | Replace with an openly readable source (none found yet) |

#### APL-UW TR 9407 (proposed replacement)

| Field | Entry |
| --- | --- |
| Title | APL-UW High-Frequency Ocean Environmental Acoustic Models Handbook |
| Author(s) | Applied Physics Laboratory, University of Washington |
| Year | 1994 (October) |
| Type | Technical report (US Navy funded) |
| Published in | APL-UW Technical Report TR 9407 |
| DOI / link | No openly readable copy found |
| How the game could use it | Volume scattering strengths for dense, intermediate and sparse sea life; seafloor echo strength by sediment and angle. |
| Checked | 2026-12-18: report found, but no openly readable copy, so it is not used. |
| Verdict | Proposed (no openly readable copy) |

#### DOSITS: Ocean Noise Variability and Noise Budgets (Manual)

| Field | Entry |
| --- | --- |
| Type | University education site |
| DOI / link | [dosits.org](https://dosits.org/science/advanced-topics/ocean-noise-variability-and-noise-budgets) |
| How the game uses it | Manual text: shipping, wind, rain and sea-life noise by pitch. |
| Checked | Not yet |
| Verdict | Not yet opened |

### Sources: sea life, rain and currents (v0.5.2)

#### bohnenstiehl-2016

| Field | Entry |
| --- | --- |
| Title | The Curious Acoustic Behavior of Estuarine Snapping Shrimp: Temporal Patterns of Snapping Shrimp Sound in Sub-Tidal Oyster Reef Habitat |
| Author(s) | Bohnenstiehl, D. R., Lillis, A., Eggleston, D. B. |
| Year | 2016 |
| Type | Paper |
| Published in | PLoS ONE 11(1):e0143691 |
| DOI / link | https://pmc.ncbi.nlm.nih.gov/articles/PMC4711987 |
| How the game uses it | How loud a bed of snapping shrimp is: about 105 dB in winter and 120 dB in summer between 1.5 and 20 kHz, about 1 m above the bottom; roughly 2,000 snaps a minute; shallow, mild water only. |
| Changes made for gameplay | The game takes 110 dB for 15 °C water and spreads the sound evenly over the measured band, so 99 dB falls between 1.5 and 3 kHz. Beds are 700 m in radius (our choice). |
| Where in the code | src/world/sea-life.ts (SNAPPING_SHRIMP) |
| Checked | 2026-12-24: opened; levels, band, recording height, snap rates and depth range read in the paper |
| Verdict | Verified |

#### dosits-marine-life

| Field | Entry |
| --- | --- |
| Title | How does marine life affect ocean sound levels? |
| Author(s) | Discovery of Sound in the Sea (University of Rhode Island) |
| Type | Web page |
| Published in | DOSITS, University of Rhode Island |
| DOI / link | https://dosits.org/science/sounds-in-the-sea/how-does-marine-life-affect-ocean-sound-levels |
| How the game uses it | Snapping shrimp live on the bottom less than 60 m down and are strongest at 2-5 kHz; humpback songs reach from 300 Hz to 10 kHz at up to about 174 dB; fin whale calls lie at 10-40 Hz at up to 190 dB. |
| Changes made for gameplay | None. |
| Where in the code | src/world/sea-life.ts, src/manual/manual.md |
| Checked | 2026-12-24: opened; the figures read on the page |
| Verdict | Verified |

#### garcia-2018

| Field | Entry |
| --- | --- |
| Title | Temporal–spatial, spectral, and source level distributions of fin whale vocalizations in the Norwegian Sea observed with a coherent hydrophone array |
| Author(s) | Garcia, H. A., Zhu, C., Schinault, M. E., Kaplan, A. I., Handegard, N. O., Godø, O. R., Ahonen, H., Makris, N. C., Wang, D., Huang, W., Ratilal, P. |
| Year | 2018 |
| Type | Paper |
| Published in | ICES Journal of Marine Science, doi:10.1093/icesjms/fsy127 |
| DOI / link | https://par.nsf.gov/servlets/purl/10080289 |
| How the game uses it | The fin whale's call: a pulse sweeping between 14.7 and 29.2 Hz, 0.88 s long, about every 14.5 s, 190.5 dB re 1 µPa at 1 m, from a whale about 13 m down. |
| Changes made for gameplay | None to the call. The whale's speed (3 kn) is our choice. |
| Where in the code | src/world/sea-life.ts (FIN_WHALE) |
| Checked | 2026-12-24: opened; pitch range, length, interval, level and assumed depth read in the paper |
| Verdict | Verified |

#### geoffroy-2016

| Field | Entry |
| --- | --- |
| Title | Target strengths and echotraces of whales and seals in the Canadian Beaufort Sea |
| Author(s) | Geoffroy, M., Rousseau, S., Knudsen, F. R., Fortier, L. |
| Year | 2016 |
| Type | Paper |
| Published in | ICES Journal of Marine Science 73(2):451-463 |
| DOI / link | https://academic.oup.com/icesjms/article/73/2/451/2614313 |
| How the game uses it | How strongly a whale echoes a ping. The paper tables earlier measurements: a humpback about 14 m long, 10-20 kHz, 6-8 dB from the side and -4 dB head-on (Love 1973). Its own bowheads averaged 2.4 dB at 20-30 kHz. |
| Changes made for gameplay | 7 dB side-on and -4 dB end-on, at both of the sonar's pitches (3.5 and 25 kHz) and for the fin whale too. The echo doesn't weaken with depth, though a diving whale's lungs shrink. |
| Where in the code | src/world/sea-life.ts, src/sensors/active-sonar.ts |
| Checked | 2026-12-24: opened; the table of earlier whale measurements and the paper's own averages read |
| Verdict | Verified |

#### gong-2010

| Field | Entry |
| --- | --- |
| Title | Low-frequency target strength and abundance of shoaling Atlantic herring (Clupea harengus) in the Gulf of Maine during the Ocean Acoustic Waveguide Remote Sensing 2006 Experiment |
| Author(s) | Gong, Z., Andrews, M., Jagannathan, S., Patel, R., Jech, J. M., Makris, N. C., Ratilal, P. |
| Year | 2010 |
| Type | Paper |
| Published in | Journal of the Acoustical Society of America 127(1):104-123 |
| DOI / link | https://acoustics.mit.edu/faculty/makris/Low-frequency%20target%20strength...JASA_2010.pdf |
| How the game uses it | How crowded a dense shoal is: more than 10 fish under each square metre of sea in the middle of a shoal. Whole shoals returned about -55 to -31 dB per square metre. |
| Changes made for gameplay | The game's school has 10 fish per square metre all over, but small ones instead of herring: -44.7 dB per square metre, inside the measured range. |
| Where in the code | src/world/sea-life.ts, src/sensors/active-sonar.ts |
| Checked | 2026-12-24: opened; fish per square metre and the range of shoal echo strengths read in the paper; title and page numbers from its citation record |
| Verdict | Verified |

#### irigoien-2014

| Field | Entry |
| --- | --- |
| Title | Large mesopelagic fishes biomass and trophic efficiency in the open ocean |
| Author(s) | Irigoien, X., Klevjer, T. A., Røstad, A., Martinez, U., Boyra, G., Acuña, J. L., Bode, A., Echevarria, F., Gonzalez-Gordillo, J. I., Hernandez-Leon, S., Agusti, S., Aksnes, D. L., Duarte, C. M., Kaartvedt, S. |
| Year | 2014 |
| Type | Paper |
| Published in | Nature Communications 5:3271 |
| DOI / link | https://pmc.ncbi.nlm.nih.gov/articles/PMC3926006 |
| How the game uses it | How strongly one small fish echoes: the middle value for kinds about 6 cm long with a swim bladder is -54.7 dB. |
| Changes made for gameplay | Measured at 38 kHz or higher; the game uses it at 3.5 and 25 kHz as well. |
| Where in the code | src/world/sea-life.ts, src/sensors/active-sonar.ts |
| Checked | 2026-12-24: opened; the table of target strengths and the group medians read in the paper |
| Verdict | Verified |

#### guazzo-2020

| Field | Entry |
| --- | --- |
| Title | The Lombard effect in singing humpback whales: Source levels increase as ambient ocean noise levels increase |
| Author(s) | Guazzo, R. A., Helble, T. A., Alongi, G. C., Durbach, I. N., Martin, C. R., Martin, S. W., Henderson, E. E. |
| Year | 2020 |
| Type | Paper |
| Published in | Journal of the Acoustical Society of America 148(2):542-555 |
| DOI / link | https://research-repository.st-andrews.ac.uk/bitstream/10023/20640/1/Guazzo_2020_Lombard_effect_in_singing_JASA_542_CC.pdf |
| How the game uses it | How loud a singing humpback is: 173 dB re 1 µPa at 1 m in the middle, with half the notes between 169 and 176 dB (150-1,000 Hz); singers swim about 3.5 km/h. |
| Changes made for gameplay | None to the levels; the game counts all of a note's sound as inside its 300-3,000 Hz band, so whales are a little louder on the waterfall than real. The paper's finding that whales sing louder in noise is left out. |
| Where in the code | src/world/sea-life.ts (HUMPBACK) |
| Checked | 2026-12-24: opened; median, quartiles, band and swimming speed read in the paper |
| Verdict | Verified |

#### mccauley-cato-2016

| Field | Entry |
| --- | --- |
| Title | Evening choruses in the Perth Canyon and their potential link with Myctophidae fishes |
| Author(s) | McCauley, R. D., Cato, D. H. |
| Year | 2016 |
| Type | Paper |
| Published in | Journal of the Acoustical Society of America 140(4):2384-2398 |
| DOI / link | https://core.ac.uk/download/195681055.pdf |
| How the game uses it | The evening fish chorus: centred near 2.2 kHz (about 1-5 kHz), peaking about 2.1 hours after sunset and lasting about 2.1 hours; typical seasonal levels near 68 dB re 1 µPa²/Hz on a seabed 430-490 m deep, from fish 70-160 m down. |
| Changes made for gameplay | The game takes 1,000 Hz worth of that level in its listening band (98 dB). The real chorus covered more than 13 x 33 km; the game's school is 1.2 km in radius, so it has a bearing. |
| Where in the code | src/world/sea-life.ts (FISH_CHORUS) |
| Checked | 2026-12-24: opened; frequency, timing, levels, receiver depth and fish depth read in the paper |
| Verdict | Verified |

#### mcwilliams-2016

| Field | Entry |
| --- | --- |
| Title | Submesoscale currents in the ocean |
| Author(s) | McWilliams, J. C. |
| Year | 2016 |
| Type | Review paper |
| Published in | Proceedings of the Royal Society A 472:20160117 |
| DOI / link | https://pmc.ncbi.nlm.nih.gov/articles/PMC4893189 |
| How the game uses it | Eddies and fronts between 0.1 and 10 km across are common in the upper ocean, so a current can change within a few kilometres. |
| Changes made for gameplay | The game's eddy (3.5 km in radius, 0.4 kn at its fastest) stays put, and its cross-section and speed are our choice. |
| Where in the code | src/world/currents.ts |
| Checked | 2026-12-24: opened; the size range read in the paper |
| Verdict | Verified |

#### mercado-2016

| Field | Entry |
| --- | --- |
| Title | Acoustic Signaling by Singing Humpback Whales (Megaptera novaeangliae): What Role Does Reverberation Play? |
| Author(s) | Mercado, E. |
| Year | 2016 |
| Type | Paper |
| Published in | PLoS ONE 11(12):e0167277 |
| DOI / link | https://pmc.ncbi.nlm.nih.gov/articles/PMC5132011/ |
| How the game uses it | Shape of a humpback's song: notes about 0.8-1.8 s long, a pattern coming round every 7-16 s, deep notes starting near 80 Hz, singers 15-25 m down, singing for hours. |
| Changes made for gameplay | One pattern length (11 s) and four notes to a pattern, each 0.8-1.3 s, so that rests are left between them. The order and pitches of the notes are made up by the game, up to 600 Hz. |
| Where in the code | src/world/sea-life.ts (HUMPBACK) |
| Checked | 2026-12-24: opened; note lengths, repeat times, pitches and depth read in the paper |
| Verdict | Verified |

#### stewart-ipo-ekman

| Field | Entry |
| --- | --- |
| Title | Introduction to Physical Oceanography, section 9.2: Ekman Layer at the Sea Surface |
| Author(s) | Stewart, R. H. |
| Type | Open textbook |
| Published in | Texas A&M University; LibreTexts Geosciences (CC BY-NC-SA 4.0) |
| DOI / link | https://geo.libretexts.org/Bookshelves/Oceanography/Introduction_to_Physical_Oceanography_(Stewart)/09%3A_Response_of_the_Upper_Ocean_to_Winds/9.2%3A_Ekman_Layer_at_the_Sea_Surface |
| How the game uses it | Wind drift: the surface moves 45° to the right of the wind (north of the equator) and each deeper slice turns further and slows. Speed and depth use the later measured numbers given there (Ralph and Niiler 2000). |
| Changes made for gameplay | None. Used between 10 and 80 degrees of latitude. |
| Where in the code | src/world/currents.ts (windDrift) |
| Checked | 2026-12-24: opened; the formulas, directions and both sets of numbers read on the page |
| Verdict | Verified |

#### zhao-dasaro-2023

| Field | Entry |
| --- | --- |
| Title | Detection of Rain in Tropical Cyclones by Underwater Ambient Sound |
| Author(s) | Zhao, Z., D'Asaro, E. A. |
| Year | 2023 |
| Type | Paper |
| Published in | Journal of Atmospheric and Oceanic Technology 40:987-1003 |
| DOI / link | https://par.nsf.gov/servlets/purl/10635951 |
| How the game uses it | How loud rain is under water: level at 5 kHz = 42.4 + 15.4 log10(rain in mm per hour), from Ma et al. (2005), eq. 2 in this paper; heavy rain is strong from 1 to 10 kHz; nearly the same at every depth. |
| Changes made for gameplay | The formula holds in light and moderate wind, as in the missions. The game holds the level flat from 1 to 10 kHz; how it falls off outside that is our assumption. |
| Where in the code | src/world/rain.ts (rainNoiseDb) |
| Checked | 2026-12-24: opened; the formula, its wind limit, the frequencies and the depth statement read in the paper |
| Verdict | Verified |

### Sources: random maps (v0.5.5)

#### chamberlin-seafloor

| Field | Entry |
| --- | --- |
| Title | Our World Ocean, section 6.4: Seafloor Provinces |
| Author(s) | Chamberlin, W. S., Shaw, N., Rich, M. |
| Type | Open textbook |
| Published in | LibreTexts Geosciences |
| DOI / link | https://geo.libretexts.org/Bookshelves/Oceanography/Our_World_Ocean%3A_Understanding_the_Most_Important_Ecosystem_on_Earth_Essentials_Edition_(Chamberlin_Shaw_and_Rich)/03%3A_New_Page/06%3A_The_Seafloor/6.04%3A_Seafloor_Provinces |
| How the game uses it | Random maps: abyssal hills stand 300-1,000 m above the seafloor and ridges rise more than 1,000 m; abyssal plains have less than 300 m of relief. |
| Changes made for gameplay | None in height. How deep the surrounding seafloor lies (1,600-3,200 m) is the game's choice, shallower than most real abyssal seafloor. |
| Where in the code | src/generator/region.ts, src/generator/large-region.ts |
| Checked | 2026-12-25: opened; the relief figures for plains, hills, seamounts and ridges read on the page |
| Verdict | Verified |

#### deboyer-montegut-2004

| Field | Entry |
| --- | --- |
| Title | Mixed layer depth over the global ocean: An examination of profile data and a profile-based climatology |
| Author(s) | de Boyer Montégut, C., Madec, G., Fischer, A. S., Lazar, A., Iudicone, D. |
| Year | 2004 |
| Type | Paper |
| Published in | Journal of Geophysical Research 109, C12003 |
| DOI / link | https://doi.org/10.1029/2004JC002378 |
| How the game uses it | Random maps: the well-stirred top layer at mid-latitudes is about 20 m deep in summer and 150 m in winter. |
| Changes made for gameplay | Winter maps use 100-150 m and summer maps 20-45 m. The far deeper winter layers of a few seas (300 m and more) are left out. |
| Where in the code | src/generator/climate.ts |
| Checked | 2026-12-25: opened; the seasonal range for the subtropics and mid-latitudes read in section 4.1 of the paper |
| Verdict | Verified |

#### desouza-2016

| Field | Entry |
| --- | --- |
| Title | Improving Fishing Pattern Detection from Satellite AIS Using Data Mining and Machine Learning |
| Author(s) | de Souza, E. N., Boerder, K., Matwin, S., Worm, B. |
| Year | 2016 |
| Type | Paper |
| Published in | PLoS ONE 11(7): e0158248 |
| DOI / link | https://doi.org/10.1371/journal.pone.0158248 |
| How the game uses it | Random maps: fishing boats work at different speeds (trawlers tow at 2.5-5.5 knots) and some stop for long spells while working their gear. The slow end of the fishing boat's usual speeds in the Contact Database. |
| Changes made for gameplay | Every fishing boat is one class. Its seed picks 2.5-4 knots at the slow end, 5-9 at the fast end, and how often it stops (up to half its legs). Real hauls last hours; a leg here is 3 to 10 minutes. |
| Where in the code | src/generator/traffic.ts, src/world/controllers.ts, src/world/vessel-classes.ts |
| Checked | 2026-12-25: opened; towing speeds, set lengths and the near-stationary phases read in the paper |
| Verdict | Verified |

#### gevorgian-2023

| Field | Entry |
| --- | --- |
| Title | Global Distribution and Morphology of Small Seamounts |
| Author(s) | Gevorgian, J., Sandwell, D. T., Yu, Y., Kim, S.-S., Wessel, P. |
| Year | 2023 |
| Type | Paper |
| Published in | Earth and Space Science 10 (author preprint read) |
| DOI / link | https://topex.ucsd.edu/pub/synbath/samount_morphology_preprint.pdf |
| How the game uses it | Random maps: seamounts are bell-shaped (Gaussian) with a steepest slope of about 0.25, and the 739 well-surveyed ones are 421-2,500 m high. |
| Changes made for gameplay | Steepest slopes are rolled from 0.15 to 0.25, so some are gentler than the average. Ridges use the same shape and slopes. |
| Where in the code | src/generator/region.ts, src/generator/large-region.ts |
| Checked | 2026-12-25: opened; the shape, the steepest slope and the height range read in the authors' preprint |
| Verdict | Verified |

#### harris-macmillan-lawler-2015

| Field | Entry |
| --- | --- |
| Title | Geomorphology of Mediterranean submarine canyons in a global context |
| Author(s) | Harris, P. T., Macmillan-Lawler, M. |
| Year | 2015 |
| Type | Paper |
| Published in | CIESM Workshop Monographs 47:23-35 |
| DOI / link | https://ciesm.org/online/monographs/47/CIESM_Monograph_47_Submarine_Canyons_Dynamics_23_35.pdf |
| How the game uses it | Random maps: canyons cut into the continental slope. Mediterranean ones average 8 km wide (give or take 7) and 23 km long; large canyons are cut in by at least 100 m. |
| Changes made for gameplay | The game's are on the small side, about 1.5-4.5 km wide and 9-16 km long, to fit a 24 km map (12-26 km long on Large maps). They are 120-450 m deep. |
| Where in the code | src/generator/region.ts, src/generator/large-region.ts |
| Checked | 2026-12-25: opened; the width, length and depth-of-cut figures read in the paper |
| Verdict | Verified |

#### iho-s44-1998

| Field | Entry |
| --- | --- |
| Title | IHO Standards for Hydrographic Surveys, 4th edition (S-44) |
| Author(s) | International Hydrographic Organization |
| Year | 1998 |
| Type | Standard |
| Published in | International Hydrographic Bureau, Special Publication No. 44 |
| DOI / link | https://epic2-clone.awi.de/29773/1/IHO1998a.pdf |
| How the game uses it | Random maps: the chart is drawn from soundings along lines up to 4 times the water depth apart, placed to within 150 m plus 5% of the depth, with depths good to about 2.3% (Order 3, offshore). |
| Changes made for gameplay | Lines are 2 to 4 times the depth apart but never more than 2.5 km, so a deep map isn't left with only a line or two; the place error is capped at 300 m. |
| Where in the code | src/world/survey.ts, src/generator/region.ts (rollSurvey) |
| Checked | 2026-12-25: opened; Table 1 (line spacing and accuracy for each order) and section 3.4.1 read |
| Verdict | Verified |

#### miracosta-shelf

| Field | Entry |
| --- | --- |
| Title | Oceanography 101, section 5.3: Continental Shelf |
| Author(s) | MiraCosta College |
| Type | Open textbook |
| Published in | LibreTexts Geosciences |
| DOI / link | https://geo.libretexts.org/Bookshelves/Oceanography/Oceanography_101_(Miracosta)/05%3A_Ocean_Basins/5.03%3A_Continental_Shelf |
| How the game uses it | Random maps: continental shelves slope by about a tenth of a degree on average. |
| Changes made for gameplay | Rolled from 0.06 to 0.23 degrees. |
| Where in the code | src/generator/region.ts, src/generator/large-region.ts |
| Checked | 2026-12-25: opened; the average slope read on the page |
| Verdict | Verified |

#### noaa-survey-age-2015

| Field | Entry |
| --- | --- |
| Title | What does the age of the survey mean for nautical charts? |
| Author(s) | NOAA Office of Coast Survey |
| Year | 2015 |
| Type | Web page |
| Published in | NOAA Coast Survey |
| DOI / link | https://nauticalcharts.noaa.gov/updates/?p=165948 |
| How the game uses it | Charts mix surveys of different ages. Lead lines and single-beam echo sounders left gaps between the lines, so features there can be missing. |
| Changes made for gameplay | Each random map has one survey, not a patchwork. |
| Where in the code | src/world/survey.ts, src/manual/manual.md |
| Checked | 2026-12-25: opened; the survey methods and the gaps they left read on the page |
| Verdict | Verified |

#### webb-margins

| Field | Entry |
| --- | --- |
| Title | Introduction to Oceanography, section 1.2: Continental Margins |
| Author(s) | Webb, P. |
| Type | Open textbook |
| Published in | Roger Williams University; LibreTexts Geosciences |
| DOI / link | https://geo.libretexts.org/Bookshelves/Oceanography/Introduction_to_Oceanography_(Webb)/01%3A_Introduction_to_the_Oceans/1.02%3A_Continental_Margins |
| How the game uses it | Random maps: the shelf breaks at about 135 m, and the continental slope below it drops at about 4 degrees. |
| Changes made for gameplay | The break is rolled from 125 to 175 m, on the deep side, so a submarine has room on the shelf. The slope is rolled from 2.6 to 5.7 degrees and ends at 700-1,500 m (900-2,400 m on Large maps), not the real 3,000-5,000 m. |
| Where in the code | src/generator/region.ts, src/generator/large-region.ts |
| Checked | 2026-12-25: opened; the shelf break depth, slope angle and depth range read on the page |
| Verdict | Verified |

#### webb-temperature

| Field | Entry |
| --- | --- |
| Title | Introduction to Oceanography, section 6.2: Temperature |
| Author(s) | Webb, P. |
| Type | Open textbook |
| Published in | Roger Williams University; LibreTexts Geosciences |
| DOI / link | https://geo.libretexts.org/Bookshelves/Oceanography/Introduction_to_Oceanography_(Webb)/06:_Physical_Oceanography/6.02:_Temperature |
| How the game uses it | Random maps: sea temperatures lie between -2 and 30 °C, change by 8-15 °C from summer to winter at temperate latitudes, and are about 2 °C in the deep ocean. |
| Changes made for gameplay | Deep water is 2-3.5 °C. The temperature at the bottom of the thermocline is the game's own estimate. |
| Where in the code | src/generator/climate.ts |
| Checked | 2026-12-25: opened; the ranges read on the page |
| Verdict | Verified |

### Sources: islands (v0.5.10)

#### klein-2023

| Field | Entry |
| --- | --- |
| Title | An evaluation of the General Bathymetric Chart of the Ocean in shoreline-crossing geomorphometric investigations of volcanic islands |
| Author(s) | Klein, E., Hadré, E., Krastel, S., Urlaub, M. |
| Year | 2023 |
| Type | Paper |
| Published in | Frontiers in Marine Science 10:1259262 |
| DOI / link | https://www.frontiersin.org/articles/10.3389/fmars.2023.1259262/full |
| How the game uses it | Large random maps: how steep islands are. Over 47 volcanic islands the land averages 4.3 to 13.1 degrees and the slope under water 2.7 to 10.9 degrees. |
| Changes made for gameplay | Volcanic islands use the whole land range. Under water they use the steeper half, 5.7 to 10.9 degrees, to leave room to sail. The game's islands are 700 to 3,000 m from middle to coast; the study's smallest is about 415 m. |
| Where in the code | src/generator/islands.ts, src/world/islands.ts |
| Checked | 2026-12-25: opened; the slope ranges and island sizes read in section 3.1 |
| Verdict | Verified |

#### lin-2022

| Field | Entry |
| --- | --- |
| Title | Horizontal refraction and diffraction of underwater sound around an island |
| Author(s) | Lin, Y.-T., Van Uffelen, L. J., Miller, J. H., Potty, G. R., Vigness-Raposa, K. J. |
| Year | 2022 |
| Type | Paper |
| Published in | Journal of the Acoustical Society of America 151(3) |
| DOI / link | https://digitalcommons.uri.edu/gsofacpubs/2556 |
| How the game uses it | Large random maps: an island casts a sound shadow, and some sound bends round its ends into it. Measured at sea with 1 kHz sound. |
| Changes made for gameplay | The abstract gives no loss in decibels, so the game uses the same edge rule as for a ridge (ITU-R P.526), laid on its side. Sound that bends sideways because the water gets shallower is left out. |
| Where in the code | src/world/propagation.ts |
| Checked | 2026-12-25: the abstract read; the full paper is not open |
| Verdict | Verified |

#### ricchi-2020

| Field | Entry |
| --- | --- |
| Title | Imprints of volcanic, erosional, depositional, tectonic and mass-wasting processes in the morphology of Santa Maria insular shelf (Azores) |
| Author(s) | Ricchi, A., Quartau, R., Ramalho, R. S., Romagnoli, C., Casalbore, D., Zhao, Z. |
| Year | 2020 |
| Type | Paper |
| Published in | Marine Geology 424:106163 (authors' copy read) |
| DOI / link | https://cris.unibo.it/bitstream/11585/752571/3/main.pdf |
| How the game uses it | Large random maps: the shallow shelf round an island. Round Santa Maria it is about 0.6 to 8.7 km wide, and its edge lies about 50 to 170 m deep. |
| Changes made for gameplay | The game's shelves are 0.6 to 3.5 km wide, the narrow side of the range, to leave room to sail. |
| Where in the code | src/generator/islands.ts, src/world/islands.ts |
| Checked | 2026-12-25: opened; the shelf's width and edge depth read in the authors' copy |
| Verdict | Verified |

#### weigelt-2013

| Field | Entry |
| --- | --- |
| Title | Bioclimatic and physical characterization of the world's islands |
| Author(s) | Weigelt, P., Jetz, W., Kreft, H. |
| Year | 2013 |
| Type | Paper |
| Published in | Proceedings of the National Academy of Sciences 110(38):15307-15312 |
| DOI / link | https://pmc.ncbi.nlm.nih.gov/articles/PMC3780862 |
| How the game uses it | Large random maps: small islands are far more common than big ones. Of 85,122 islands on the study's list, 65,730 are smaller than 1 square kilometre. |
| Changes made for gameplay | Small sizes come up more often, but no island is less than 800 m across. |
| Where in the code | src/generator/islands.ts |
| Checked | 2026-12-25: opened; both counts read in the paper |
| Verdict | Verified |

### Sources: ships, sonar processing, navigation and steering

#### National Research Council (2003): ship noise by type

| Field | Entry |
| --- | --- |
| Title | Ocean Noise and Marine Mammals |
| Author(s) | Committee on Potential Impacts of Ambient Noise in the Ocean on Marine Mammals, National Research Council (US) |
| Year | 2003 |
| Type | National Academies consensus report |
| Published in | National Academies Press, Washington DC; Table 2-3, p. 56 |
| DOI / link | [nap.nationalacademies.org](https://nap.nationalacademies.org/catalog/10564/ocean-noise-and-marine-mammals) |
| How the game uses it | Loudness of merchant ships (137 dB per Hz at 300 Hz, 84-122 m, 10-15 kn) and fishing boats (117 dB, 15-46 m, 7-10 kn). Table values come from the RANDI ship-noise model. |
| Changes made for gameplay | None to the measured numbers. The game adds them up over its 300-3,000 Hz band (+24 dB, arithmetic checked), then converts to 5 knots with the unsourced 50-dB rule (finding 2). |
| Where in the code | src/world/hulls.ts, vessel-classes.ts |
| Checked | 2026-12-18, table values match |
| Verdict | Verified |

#### McKenna, Ross, Wiggins & Hildebrand (2012): modern merchant ship noise

| Field | Entry |
| --- | --- |
| Title | Underwater radiated noise from modern commercial ships |
| Author(s) | M. F. McKenna, D. Ross, S. M. Wiggins, J. A. Hildebrand |
| Year | 2012 |
| Type | Peer-reviewed journal article |
| Published in | Journal of the Acoustical Society of America, vol. 131, no. 1, pp. 92-103 |
| DOI / link | [10.1121/1.3664100](https://doi.org/10.1121/1.3664100) |
| How the game uses it | How loud container ships, bulk carriers and car carriers are compared with each other, and the ±2 dB spread within a type. |
| Changes made for gameplay | None. Table I: container ships about 185.5 dB at about 21 kn, bulk carriers 185.7 dB at 14 kn, vehicle carriers 180.3 dB at 16.5 kn, all match the code’s notes. |
| Where in the code | src/world/vessel-classes.ts, hulls.ts |
| Checked | 2026-12-18 |
| Verdict | Verified |

#### Veirs, Veirs & Wood (2016): how ship noise changes with speed (proposed)

| Field | Entry |
| --- | --- |
| Title | Ship noise extends to frequencies used for echolocation by endangered killer whales |
| Author(s) | S. Veirs, V. Veirs, J. D. Wood |
| Year | 2016 |
| Type | Peer-reviewed journal article (open access) |
| Published in | PeerJ, vol. 4, e1657 |
| DOI / link | [10.7717/peerj.1657](https://doi.org/10.7717/peerj.1657) |
| How the game could use it | Measured: merchant ship loudness rises about +1 dB per knot (+0.2 to +3.4 dB per m/s by class). Basis for fixing finding 2. |
| Checked | 2026-12-18 |
| Verdict | Proposed |

#### MacGillivray & de Jong (2021): how ship noise grows with speed

| Field | Entry |
| --- | --- |
| Title | A reference spectrum model for estimating source levels of marine shipping based on Automated Identification System data |
| Author(s) | A. MacGillivray, C. de Jong |
| Year | 2021 |
| Type | Peer-reviewed journal article |
| Published in | Journal of Marine Science and Engineering, vol. 9, no. 4, article 369 |
| DOI / link | [MDPI](https://www.mdpi.com/2077-1312/9/4/369) |
| How the game uses it | Propeller and flow noise rises 60 dB for every tenfold rise in speed. Used since v0.4.5 in place of an unsourced 50 dB. The rule comes from Ross (1976), a book not yet opened. |
| Changes made for gameplay | None to the rule. The model holds above the speed where propellers start to cavitate (about 9-14 kn); the game uses it at all speeds. Civilian levels at 5 kn are worked back from each type’s measured level at its normal speed. |
| Where in the code | src/world/vessel.ts (SPEED\_NOISE\_DB\_PER\_DECADE), hulls.ts, vessel-classes.ts |
| Checked | 2026-12-21, speed term read in the paper |
| Verdict | Verified |

#### MAN Energy Solutions (2021): Marine engine programme

| Field | Entry |
| --- | --- |
| Title | Marine engine programme 2021 |
| Author(s) | MAN Energy Solutions |
| Year | 2021 |
| Type | Manufacturer’s technical catalogue |
| DOI / link | [man-es.com PDF](https://man-es.com/docs/default-source/document-sync-archive/marine-engine-programme-eng.pdf) |
| How the game uses it | Two-stroke ship engines turn 56-195 rpm with 5-12 cylinders, which sets shaft and engine-firing tones. |
| Changes made for gameplay | None to the limits. Picking 80-100 rpm and 5 or 6 cylinders for the bulk carrier, inside them, is the game's own choice. |
| Where in the code | src/world/vessel-classes.ts |
| Checked | 2026-12-18: 56-195 rpm, 5-12 cylinders confirmed |
| Verdict | Verified |

#### MAN Energy Solutions (2019): container feeder propulsion

| Field | Entry |
| --- | --- |
| Title | Propulsion of 2,200-3,000 TEU container vessels (“Container Feeder”) |
| Author(s) | MAN Energy Solutions |
| Year | 2019 (January) |
| Type | Manufacturer’s technical paper |
| DOI / link | [man-es.com PDF](https://man-es.com/docs/default-source/document-sync/propulsion-of-2-200---3-000-teu-container-vessels-eng.pdf) |
| How the game uses it | Container ship class: 7-8 cylinder engine (each ship has one or the other), 85-108 rpm, 5-bladed propeller at 21 kn. |
| Changes made for gameplay | None. |
| Where in the code | src/world/vessel-classes.ts |
| Checked | 2026-12-18: 7L70 and 8G60 engines at 84.5-108 rpm, 5 blades at 21 kn |
| Verdict | Verified |

#### Korlak (2021): ro-pax ferry propulsion

| Field | Entry |
| --- | --- |
| Title | Analysis of Operational Efficiency of the Proposed Propulsion Systems for Selected Large RoPax Vessel |
| Author(s) | P. K. Korlak (Maritime University of Szczecin) |
| Year | 2021 |
| Type | Peer-reviewed journal article (review paper) |
| Published in | Naše more, vol. 68, no. 3, pp. 199-210 |
| DOI / link | [hrcak.srce.hr PDF](https://hrcak.srce.hr/file/381875) |
| How the game uses it | Ferry class: two shafts, 4-bladed controllable-pitch propellers at about 115 rpm, Wärtsilä 8L46F engines at 576-600 rpm (firing near 38 Hz). |
| Changes made for gameplay | The 1-2% speed difference between the two shafts is an assumption (no published figure found). The study's ship has a service speed of 25 knots; the game's ferry sails at 16-22, its own choice. |
| Where in the code | src/world/vessel-classes.ts |
| Checked | 2026-12-18; 2026-12-25: service speed 25 knots, generator sets at 750 rpm, electrical frequency not stated |
| Verdict | Verified; fix the title in the code (finding 3) |

#### Hashmi & Raza (2023): DEMON analysis

| Field | Entry |
| --- | --- |
| Title | Novel DEMON spectra analysis techniques |
| Author(s) | Hashmi, Raza |
| Year | 2023 (online 2022) |
| Type | Peer-reviewed journal article |
| Published in | Journal of Electrical Engineering & Technology, vol. 18 |
| DOI / link | [Springer](https://link.springer.com/article/10.1007/s42835-022-01167-3); [UCL open copy](https://discovery.ucl.ac.uk/10162591/1/Novel%20DEMON%20spectra%20analysis%20techniques_s42835-022-01167-3.pdf) |
| How the game uses it | DEMON shows a line at shaft rate and lines at its harmonics; their ratio gives the blade count. |
| Changes made for gameplay | Line strengths and modulation depths (0.2, 0.6 when cavitating) are tuned (see tuned values). |
| Where in the code | src/sensors/narrowband.ts, sonar-audio-model.ts |
| Checked | 2026-12-18: shaft-rate and blade-count method confirmed |
| Verdict | Verified; add authors and year 2023 (finding 3) |

#### LOFAR background evening (v0.4.6)

| Source (id) | Used for | Checked | Verdict |
| --- | --- | --- | --- |
| [Lampert 2010](https://etheses.whiterose.ac.uk/956/), *Spectrogram Track Detection: An Active Contour Algorithm*, PhD thesis, University of York (lampert-2010) | The two-pass split-window method that evens out LOFAR’s background | 2026-12-22: title, author, university confirmed; wording not read | Not yet opened |
| [Fernandes, de Moura Junior & de Seixas 2022](https://doi.org/10.3390/rs14112648), Remote Sensing 14(11):2648 (fernandes-2022) | The same step applied to LOFAR pictures of real military sonar recordings | 2026-12-22: DOI record confirmed; wording not read | Not yet opened |
| [Zhu et al. 2021](https://doi.org/10.3390/jmse9080803), J. Mar. Sci. Eng. 9(8):803 (zhu-2021) | Why the evening settings must be chosen for the display | 2026-12-22: DOI record and abstract confirmed | Not yet opened |
| [PAMGuard: Configuring a Spectrogram Display](https://www.pamguard.org/olhelp/displays/spectrogramDisplayHelp/docs/UserDisplay_Spectrogram_Configuring.html) (pamguard-spectrogram) | Real software lets the operator set the colour scale’s amplitude range, like Gain and Contrast | 2026-12-22: Scales tab sets min and max amplitude | Verified |

Our own choices, not published figures: the 12 Hz window, 1 Hz gap and 2x clip ratio, and the Gain and Contrast steps.

#### Smith (2011): Processing Gain

| Field | Details |
| --- | --- |
| Title | Spectral Audio Signal Processing, section “Processing Gain” |
| Author(s) | Smith, J. O. |
| Year | 2011 |
| Type | Book section (free online) |
| Published in | W3K Publishing |
| Link | [ccrma.stanford.edu](https://ccrma.stanford.edu/~jos/sasp/Processing_Gain.html) |
| How the game uses it | How far a machinery hum stands above noise on LOFAR: 3 dB more each time the pitch slices are made half as wide |
| Changes made for gameplay | None. Half-hertz slices give 3 dB over noise measured per hertz. Up to v0.4.7 the game added a tuned 10 dB, to a ship’s hiss as well |
| Where in code | src/sensors/narrowband.ts (NARROW\_SLICE\_GAIN\_DB) |
| Checked | 2026-12-22 |
| Verdict | Verified |

#### Zhang, Wang & Du (2025): the pulsing-noise model behind DEMON
| Field | Details |
| --- | --- |
| Title | Adaptive Hoyer-L-Moment Envelope Spectrum: A Method for Robust Demodulation of Ship-Radiated Noise in Low-SNR Environments |
| Author(s) | Zhang, R.; Wang, Q.; Du, S. |
| Year | 2025 |
| Type | Paper (open access) |
| Published in | Sensors, vol. 25, no. 24, article 7434 |
| Link | [pmc.ncbi.nlm.nih.gov](https://pmc.ncbi.nlm.nih.gov/articles/PMC12736511/) |
| How the game uses it | The model DEMON works on: ship noise is broadband hiss multiplied by a pulse, [1 + A cos(2πkαt)], plus other noise (eq. 11); DEMON demodulates the envelope to turn the pulse into lines |
| Changes made for gameplay | The game’s line-strength formula is worked out from this model, not copied from the paper (which gives no such formula), and checked against simulated noise (within 1.5 dB). Pulse depths (0.2, 0.6 when cavitating) are game choices |
| Where in code | src/sensors/narrowband.ts (demonLineDb) |
| Checked | 2026-12-23: model (eq. 11) and DEMON description read |
| Verdict | Verified |
#### Vishnu & Chitre (2017): how faint pulsing noise fades

| Field | Details |
| --- | --- |
| Title | Robust Estimation of Modulation Frequency in Impulsive Acoustic Data |
| Author(s) | Vishnu, H.; Chitre, M. |
| Year | 2017 |
| Type | Paper |
| Published in | IEEE Transactions on Aerospace and Electronic Systems, vol. 53, no. 4 |
| Link | [arl.nus.edu.sg](https://arl.nus.edu.sg/wp-content/publications/Hari2017_RobustEstimation.pdf) |
| How the game uses it | Second source for how DEMON fades: for faint pulsing noise, the best possible measurement error depends on the square of the signal-to-noise ratio, so a ship 10 dB fainter loses 20 dB |
| Changes made for gameplay | None |
| Where in code | src/sensors/narrowband.ts (demonLineDb) |
| Checked | 2026-12-22 |
| Verdict | Verified |

#### Sönmez & Hocaoğlu (2020): target motion analysis
| Field | Entry |
| --- | --- |
| Title | Analysis of performance criteria for optimization based bearing only target tracking algorithms |
| Author(s) | H. H. Sönmez, A. K. Hocaoğlu (Gebze Technical University) |
| Year | 2020 |
| Type | Preprint (open access) |
| Published in | arXiv:2002.09183 |
| DOI / link | [arxiv.org](https://arxiv.org/abs/2002.09183) |
| How the game uses it | Manual and plot tools: range can’t be worked out from bearings alone until your own boat manoeuvres. |
| Changes made for gameplay | None. |
| Checked | 2026-12-23: read: “the observer must have an accelerating motion” and “the ownship must outmaneuver the target” |
| Verdict | Verified |
#### NOAA: Tidal Datums

| Field | Entry |
| --- | --- |
| Title | Tidal Datums |
| Author(s) | NOAA Center for Operational Oceanographic Products and Services |
| Type | US government reference page |
| DOI / link | [tidesandcurrents.noaa.gov](https://tidesandcurrents.noaa.gov/datum_options.html) |
| How the game uses it | Chart depths are measured from low water (Mean Lower Low Water), so the tide adds depth on top. |
| Changes made for gameplay | One tidal component only (12.42-hour M2 tide), same everywhere, no tidal current. Stated in the code. |
| Where in the code | src/world/tide.ts |
| Checked | 2026-12-18 |
| Verdict | Verified |

#### US Code of Federal Regulations: steering gear speed

| Field | Entry |
| --- | --- |
| Title | 46 CFR 58.25-10: Main and auxiliary steering gear |
| Author(s) | US Coast Guard (Code of Federal Regulations, Title 46) |
| Type | Government regulation (matches SOLAS) |
| DOI / link | [law.cornell.edu](https://www.law.cornell.edu/cfr/text/46/58.25-10) |
| How the game uses it | Rudder and planes swing at 2.5° per second. |
| Changes made for gameplay | Rule requires 35° to 30° the other side in 28 s or less (at least 2.3°/s); game uses 2.5°/s. Applying a merchant-ship rule to a submarine is an assumption for gameplay. |
| Where in the code | src/world/hulls.ts, vessel.ts |
| Checked | 2026-12-18 |
| Verdict | Verified |

### Sources: colour and accessibility (v0.4.11)

These back the colour palettes, not the simulation: every look’s contrast, the High Contrast palette’s colours, and how colour blindness is checked.

#### WCAG 2.2 (2023)

| Field | Details |
| --- | --- |
| Title | Web Content Accessibility Guidelines (WCAG) 2.2 |
| Author(s) | World Wide Web Consortium (W3C) |
| Year | 2023 |
| Type | Standard |
| Published in | W3C Recommendation |
| Link | [w3.org/TR/WCAG22](https://www.w3.org/TR/WCAG22/) |
| How the game uses it | Contrast targets for every look: text 4.5:1 (AA, 1.4.3), lines and symbols 3:1 (1.4.11), text 7:1 in High Contrast (AAA, 1.4.6); never colour alone (1.4.1). Contrast ratio and relative luminance use its definitions |
| Changes made for gameplay | Known gap: on the palest shallow water of the dark Standard, Grayscale and Cool Blue charts some symbols fall below 3:1 (on hold until all looks are played) |
| Where in code | tests/theme.test.ts, tests/palettes.test.ts; src/ui/palettes.ts |
| Checked | 2026-12-22 |
| Verdict | Verified |

#### Okabe & Ito (2008)

| Field | Details |
| --- | --- |
| Title | Color Universal Design (CUD): how to make figures and presentations that are friendly to colorblind people |
| Author(s) | Okabe, M.; Ito, K. |
| Year | 2008 (first published 2002) |
| Type | Web page |
| Published in | J\*Fly data depository for Drosophila researchers |
| Link | [jfly.uni-koeln.de/color](https://jfly.uni-koeln.de/color/) |
| How the game uses it | High Contrast’s accent hues (sky blue, bluish green, yellow, vermillion, reddish purple, orange), chosen to stay apart for all common kinds of colour blindness. Also the share of men with red-green colour blindness quoted in the Manual (1 in 12 European, 1 in 20 Asian, 1 in 25 African) |
| Changes made for gameplay | Hues kept; each lightened (dark mode) or darkened (light mode) only as far as needed for 7:1 text |
| Where in code | src/ui/palettes.ts (High Contrast) |
| Checked | 2026-12-22: page opened; the colour set is an image (Fig. 16), so RGB values come from Wong 2011 |
| Verdict | Verified |

#### Wong (2011)

| Field | Details |
| --- | --- |
| Title | Points of view: Color blindness |
| Author(s) | Wong, B. |
| Year | 2011 |
| Type | Paper (column) |
| Published in | Nature Methods, vol. 8, p. 441 |
| Link | [doi.org/10.1038/nmeth.1618](https://doi.org/10.1038/nmeth.1618) |
| How the game uses it | RGB values of the Okabe & Ito colours (e.g. orange 230, 159, 0; sky blue 86, 180, 233), the starting points of High Contrast |
| Changes made for gameplay | See Okabe & Ito: lightened or darkened to reach 7:1 |
| Where in code | src/ui/palettes.ts (High Contrast) |
| Checked | 2026-12-22: table read from a copy of the column; its yellow came out garbled in that copy, so 240, 228, 66 (#F0E442) is taken from the R colour packages that carry this set |
| Verdict | Verified |

#### Nuñez, Anderton & Renslow (2018)

| Field | Details |
| --- | --- |
| Title | Optimizing colormaps with consideration for color vision deficiency to enable accurate interpretation of scientific data |
| Author(s) | Nuñez, J. R.; Anderton, C. R.; Renslow, R. S. |
| Year | 2018 |
| Type | Paper |
| Published in | PLoS ONE, vol. 13, no. 7, e0199239 |
| Link | [doi.org/10.1371/journal.pone.0199239](https://doi.org/10.1371/journal.pone.0199239) |
| How the game uses it | The cividis colour map (dark blue to yellow) on every sonar screen in High Contrast: looks nearly the same with and without red-green colour blindness, and brightens evenly |
| Changes made for gameplay | None. Drawn from the polynomial fit in d3-scale-chromatic (ISC licence); a test checks it brightens steadily |
| Where in code | src/ui/palettes.ts (cividis) |
| Checked | 2026-12-22: paper opened (PMC6070163) |
| Verdict | Verified |

#### Machado, Oliveira & Fernandes (2009)

| Field | Details |
| --- | --- |
| Title | A physiologically-based model for simulation of color vision deficiency |
| Author(s) | Machado, G. M.; Oliveira, M. M.; Fernandes, L. A. F. |
| Year | 2009 |
| Type | Paper |
| Published in | IEEE Transactions on Visualization and Computer Graphics, vol. 15, no. 6, pp. 1291-1298 |
| Link | [doi.org/10.1109/TVCG.2009.113](https://doi.org/10.1109/TVCG.2009.113) |
| How the game uses it | Simulates protanopia, deuteranopia and tritanopia (severity-1.0 matrices) to measure how far apart the palettes’ warning and marker colours stay for colour-blind players |
| Changes made for gameplay | None. Used only to choose and test colours |
| Where in code | tests/palettes.test.ts; colour choices in src/ui/palettes.ts |
| Checked | 2026-12-22: matrices compared with the authors’ page (Table 1) |
| Verdict | Verified |

### Sources: sonar display polarity (v0.4.15)

#### Humminbird 561 Operation Manual

| Field | Details |
| --- | --- |
| Title | Humminbird 561 Operation Manual (What's on the Sonar Display) |
| Author(s) | Humminbird |
| Year | Not given |
| Type | Manufacturer manual |
| Published in | Humminbird fish finder manual, printed page 12; copy hosted by ManualsLib |
| Link | [manualslib.com/manual/710188/Humminbird-561.html?page=19](https://www.manualslib.com/manual/710188/Humminbird-561.html?page=19) |
| How the game uses it | Shows real sonar displays offer both ways round: "Inverse is a method where weak returns are shown with dark pixels and strong returns with lighter pixels"; "Structure ID represents weak returns as light pixels and strong returns as dark pixels." The game's Bright Signals and Dark Signals |
| Changes made for gameplay | None. The game flips its own colour scales; the manual's colours are not copied |
| Where in code | src/ui/palettes.ts (darkSignalsConsole), src/ui/theme.ts (setPolarity) |
| Checked | 2026-12-23: page read; both quotes word for word. The manual is the maker's; the copy is on a third-party manuals site |
| Verdict | Verified |

#### Raymarine Axiom LightHouse 4 Operation Instructions

| Field | Details |
| --- | --- |
| Title | Axiom LightHouse 4 Operation Instructions: SideVision sonar display settings |
| Author(s) | Raymarine |
| Year | Not given |
| Type | Manufacturer manual (web) |
| Published in | Raymarine document 81406 |
| Link | [docs.raymarine.com/81406/…/SonarDisplaySettingsMenuSV](https://docs.raymarine.com/81406/en-US/latest/SonarDisplaySettingsMenuSV-E37377C6.html) |
| How the game uses it | A current marine sonar display with an "Invert colors" option next to its colour palettes, as the game's Settings has Sonar Polarity next to Palette |
| Changes made for gameplay | None |
| Where in code | src/ui/palettes.ts (darkSignalsConsole), src/game/settings-view.ts |
| Checked | 2026-12-23: page read; lists "Invert colors" and "Color palette" |
| Verdict | Verified |

#### Weak sources to replace

| Source in code | Used for | Proposed replacement |
| --- | --- | --- |
| [Wikipedia: Silent running (submarine)](<https://en.wikipedia.org/wiki/Silent_running_(submarine)>) | Quiet state: nonessential machinery shut down | Urick 1983 (radiated noise chapter) or Ross 1976, *Mechanics of Underwater Noise*; to be checked |
| [Wikipedia: LOFAR](https://en.wikipedia.org/wiki/Low_Frequency_Analyzer_and_Recorder) | What LOFAR analysis is | A. D. Waite, *Sonar for Practising Engineers*, 3rd ed. (Wiley, 2002), or Urick 1983; to be checked |

#### Not yet opened

| Source | Used for | Note |
| --- | --- | --- |
| R. J. Urick, *Principles of Underwater Sound*, 3rd ed., McGraw-Hill, 1983 | Sonar equations, array gain, target strength, reverberation, Thorp’s formula, afternoon effect | Standard textbook; no open copy. Page or table numbers still needed for each claim. |
| [NOAA nautical chart tutorial: hydrography](https://oceanservice.noaa.gov/education/tutorial_nautical_charts/nautical_charts07_hydrography_7a.html) | Chart datum and soundings | Government page; not yet read |

### Tuned and assumed values

About 25 groups of values were chosen for gameplay or assumed. The physics formulas themselves are not tuned; these are sonar settings, ship numbers and scenario choices. Where no public source was found, the table says so instead of guessing. This is the material for the Manual’s “tuned or approximated” notes.

| Value | Game value | Real-world value | How far off | Where in the code |
| --- | --- | --- | --- | --- |
| Passive sonar array gain | 23 dB | Not public for military arrays; needs a textbook example (Urick ch. 3) | Unknown | src/sensors/acoustics.ts |
| Passive processing gain (averaging) | 18 dB | Depends on bandwidth and averaging time; formula in Urick | Not yet worked out | acoustics.ts |
| Own-noise isolation from the hull | 32 dB | Not public | Unknown | acoustics.ts |
| Listening beam width | 5° | Depends on array size and pitch | Not yet worked out | acoustics.ts |
| Baffles (blind zone astern) | ±30°, 25 dB loss | Real baffle size depends on the boat; not public | Unknown | acoustics.ts |
| Narrowband gains, line strengths, flicker | Gains no longer tuned (LOFAR’s 10 dB was replaced in v0.4.8 by a sourced 3 dB, DEMON’s 10 dB in v0.4.9 by a sourced formula); shaft line -10 dB, blade harmonic -6 dB; modulation 0.2 (0.6 cavitating); 1.5 dB flicker | No source found | Unknown | src/sensors/narrowband.ts |
| Active sonar pitches | 3.5 kHz and 25 kHz | Typical for hull sonars and high-resolution sonars; source still needed | Probably close | src/sensors/active-sonar.ts |
| Ping source levels | 200 / 212 / 224 dB | Hull-mounted sonars are commonly quoted around 220-235 dB; source needed | Up to about 10 dB quieter (unconfirmed) | active-sonar.ts |
| Active beam widths and array gains | 8° and 20 dB (low), 2° and 28 dB (high); narrow beam +6 dB | No source found | Unknown | active-sonar.ts |
| Seafloor echo strength | Mud -37, sand -27, rock -17, metal -10 dB; glint +15 dB | Sand -27 dB is Mackenzie’s classic 1961 Lambert value. Others unsourced. | Mud, rock, metal unknown | active-sonar.ts |
| Echo sounder | 190 dB at 12 kHz | 12 kHz is a standard deep-water sounder pitch; level unsourced | Unknown | src/sensors/fathometer.ts |
| Own submarine performance | 25 kn top speed, 0.05 m/s², 2°/s turn, 1.5 m/s dive, 450 m test depth | Chosen for gameplay. Code says “scaled for pace”. | Unknown | src/world/hulls.ts |
| Own submarine noise | 112 dB at 5 kn, 100 dB floor, 50 Hz and 150 Hz hums at 108 and 102 dB | Chosen for gameplay balance | Unknown | hulls.ts |
| Opposing submarine noise | 135 dB at 5 kn, 122 dB floor, 60 Hz and 210 Hz hums at 130 and 122 dB | Deliberately noisy “older design” so a training target can be heard at several km | Unknown; intentional | hulls.ts, vessel-classes.ts |
| Cavitation | Starts at 4 kn at the surface, adds 20 dB | Onset rises with the square root of pressure (physics sound, source needed). The 4 kn and 20 dB are unsourced. | Unknown | vessel.ts, hulls.ts |
| Speed rule for ship noise | +50 dB per tenfold speed (until v0.4.4; +60 dB since v0.4.5) | Merchant ships measured at about +1 dB per knot (Veirs 2016) | About 12 dB too much rise between 5 and 12 kn for merchants (finding 2) | vessel.ts |
| Blade-rate and engine-firing tone levels | 6 dB and 10 dB below the flow noise | No source found | Unknown | vessel.ts |
| Civilian machinery hums | e.g. 60 Hz generators 140 dB, fishing engine 128 dB | Frequencies follow real engine and grid speeds; levels unsourced | Levels unknown | hulls.ts, vessel-classes.ts |
| Quiet state | Machinery floor drops 6 dB; pump tone stops | Assumed for gameplay balance | Unknown | vessel-classes.ts |
| Twin-shaft speed difference | 1-2% | No published figure found | Unknown | vessel-classes.ts |
| Contact Database values without a source | Speeds, blades, shaft rates and hums of several classes (listed in proof 55) | The game's own choice; each has a **?** on its card | Unknown | vessel-classes.ts (`assumed`), sea-life.ts (`assumedSigns`) |
| Per-ship spread within a class | ±1-2 dB, a few % in pitch | ±2 dB matches McKenna 2012’s spread for merchants | Close for merchants | vessel-classes.ts |
| Mission 2 water | 16 °C surface, 60 m mixed layer, thermocline to 180 m (8 °C), 3.5 °C deep, salinity 35.2 to 34.95 | Typical mid-latitude summer values; could be checked against NOAA’s World Ocean Atlas | Plausible, not checked | src/world/scenario.ts |
| Mission 2 weather and sea | Sea state 3, 2 m tide, 0.3 kn current, 0.8 °C afternoon warming | Scenario choices | n/a | scenario.ts |
| Opposing sub speed in Mission 2 | 4.5 kn (was 6) | Realistic patrol speed, chosen to keep difficulty after the 0.4.0 physics | Scenario choice (design rule: balance by scenario, not physics) | scenario.ts |
| Sea-life layer details | 80 m at night, 100 m thick, moves at 5 cm/s since v0.5.2 (3-hour moves before), -90 dB background | DOSITS gives 200-1,000 m by day and a faster dawn descent | Night depth and timing unsourced | src/world/scattering.ts |
| Headphones vs screen | Sound 18 dB quieter to the ear than the waterfall; tones judged against a \~100 Hz band | Ear’s critical band near 100 Hz at low pitch is standard (Zwicker 1961, to cite) | Matches if Zwicker confirms | src/sensors/sonar-audio-model.ts |
| Speed of sound used to turn echo time into range | 1,500 m/s fixed | Real sonars also assume a nominal speed; real water here is 1,480-1,510 m/s | Up to about 1.5% range error, as on real sets | active-sonar.ts |
| Random maps: depths | Deep plains at 1,600-3,200 m, deep shelf, slopes ending at 700-1,500 m (900-2,400 m on Large maps) | Continental slopes usually end at 3,000-5,000 m (Webb) | Shallower than most real deep sea, so sound still reaches the bottom and back | src/generator/region.ts |
| Random maps: water | Bottom of the thermocline (depth and temperature), salinity | Estimated for each climate | Not checked against measured profiles | src/generator/climate.ts |
| Random maps: weather, ships and animals | Odds of each sea state and shower; how many ships and animals | Scenario choices | n/a | climate.ts, traffic.ts |
| Random maps: currents | 0.05-0.2 kn, eddies 0.1-0.3 kn | Real currents are often stronger | Kept weak because you can't yet fix your position at sea | climate.ts |
| Random maps: islands | On half of Large maps; 1-3 shelf islands or 1 volcanic one; shelf islands climb 2-7.5%; coast shape; at least 3 km apart and 3 km from the map's edge | The sizes, shelves and slopes are sourced (proof 57); these are not | The game's own choice | src/generator/islands.ts, generate.ts |
| Running ashore | Backs off at 3 kn for at least 600 m | None found | The game's own choice, so that a mission can go on | src/world/vessel.ts |
| Random maps: survey lines | 2-4 times the depth apart, at most 2.5 km | The 1998 standard allows 4 times the depth (IHO S-44) | Closer than allowed in deep water | region.ts |

### From the project history

The history shows the game moving from placeholder numbers to traced physics. Three early shortcuts had no source and were all removed in 0.4.0 (17 Dec 2026, commit 902ff94). No removed value was ever cited to another game.

| Date | Version | Value | Source then | What replaced it |
| --- | --- | --- | --- | --- |
| 17 Dec 2026 | 0.4.0 | Sound always spread spherically (20 log r) | Textbook rule, no citation | Bent-path tracing (Porter & Bucker method) |
| 17 Dec 2026 | 0.4.0 | Fixed 10 dB loss when sound crossed the layer | None (placeholder) | Real bending through the layer from Mackenzie sound speeds |
| 17 Dec 2026 | 0.4.0 | Fixed 20 dB loss behind a ridge | None (placeholder) | Bent paths blocked by terrain, plus ITU-R knife-edge diffraction |
| 17 Dec 2026 | 0.4.0 | Bottom “reflection loss” 15 / 8 / 3 dB | “Typical textbook figures”, none named | Hamilton / TU Delft / Duncan seafloor properties; old numbers left in the code unused (finding 7) |
| 17 Dec 2026 | 0.4.0 | Opposing sub 6 kn in Mission 2 | Scenario choice | 4.5 kn, to keep difficulty after real bending made it about 5 dB louder |

One earlier tuning change matters for the Manual: on 9 Dec 2026 (prototype, commit 9552d17) the opposing submarine was made 17 dB louder (118 to 135 dB at 5 kn; hums 114 to 130 and 106 to 122 dB) so the first target could be heard from several kilometres. It has stayed that loud since. The sonar gains (23, 18 and 32 dB) and the active sonar levels and echo strengths were set on 9-10 Dec and have never changed.

The Mackenzie, Thorp, Knudsen, NRC and UNESCO sources were added between 9 and 15 Dec and are still in use. No other physics numbers were removed in the history.

### Still open and next steps

**Not yet opened (7, plus Knudsen):** Porter & Bucker 1987, Jensen et al. 2011, Munk 1974, Wenz 1962, Urick 1983, DOSITS noise budgets, NOAA chart tutorial, and Knudsen 1948 (record found, scan unreadable). The first five are standard, well-cited works; what is still missing is a page or table number for each claim. Urick and Jensen are books with no open copy online, so they need a library copy.

**Proposed next steps, each needing approval:**

1. Settle finding 1 (sea noise table) and finding 2 (speed rule). These two can change how far contacts are heard, so they would go through a measured before-and-after test like the 0.4.0 physics did.
2. Create the shared source file `src/sources/sources.ts` with one entry per source above, in the table’s fields. The Manual thread then shows it as the Sources tab and the database footnotes.
3. Fix the citation details (finding 3), replace the weak sources (finding 4), and remove the dead bottom data (finding 7) in the next normal release.
4. Update the Physics and sources doc to match this list.

**Since then:** step 1 is done (v0.4.5), and step 2 is done (shared source list, PR 11, merged 22 Dec 2026). Steps 3 and 4 follow the status table at the top.

### Sources used for this audit

Every link in the source tables was opened on 18 Dec 2026 unless its row says “not yet”. Extra pages used only to check facts: [Hildebrand et al. 2021](https://www.cetus.ucsd.edu/docs/publications/HildebrandJASA2021.pdf) (Knudsen values), [Veirs et al. 2016](https://pmc.ncbi.nlm.nih.gov/articles/PMC4800784) (speed slope), [ns-3 bug 1055](https://www.nsnam.org/bugzilla/show_bug.cgi?id=1055) (Thorp units), [Scilit](https://scilit.com/publications/2b09562f36ddec29bb3abfb08cb47f6e) (Mackenzie DOI) and [Scilit](https://scilit.com/publications/e10d2d0a8625fb0859655ca789a1b3d5) (Thorp DOI).

### Source links from the Physics part

"General knowledge" in the tables means standard sonar and navigation practice that hasn't been checked against a specific source yet. Those rows get a source before their milestone is built.

- [NOAA Ocean Exploration: XBTs](https://oceanexplorer.noaa.gov/technology/xbts/xbts.html)
- [Lockheed Martin: Submarine-launched expendable bathythermograph](https://www.lockheedmartin.com/content/dam/lockheed-martin/rms/documents/oceanographic-instrumentation/20050053_SSXBT_Aug2013.pdf)
- [Underwater sound propagation (arc.id.au)](https://www.arc.id.au/UWAcoustics.html)
- [Kongsberg: cavitation inception speed](https://www.kongsberg.com/maritime/services/hydrodynamics--collaboration--references/propeller-design--cavitation/cavitation-inception-speed--cis)
- [MIT OpenCourseWare 2.611: cavitation notes](https://ocw.mit.edu/courses/2-611-marine-power-and-propulsion-fall-2006/b5483b7eff2776524737db0929227a26_04cavitation.pdf)
- [Lockheed Martin: 5 fast facts about the MK 48 heavyweight torpedo](https://lockheedmartin.com/en-us/news/features/2025/5-fast-facts-about-the-mk-48-heavyweight-torpedo.html)
- [Johns Hopkins APL Technical Digest: towed array displays](https://secwww.jhuapl.edu/techdigest/Content/techdigest/pdf/V16-N03/16-03-Allensworth.pdf)
- [Wikipedia: Low Frequency Analyzer and Recorder (LOFAR)](https://en.wikipedia.org/wiki/Low_Frequency_Analyzer_and_Recorder)
- [LOFAR and DEMON analysis: technical description](https://yaoqs.github.io/20240410/lofar-and-demon-analysis-technical-description)
- [Wikipedia: Towed array sonar](https://en.wikipedia.org/wiki/Towed_array_sonar)
- [TU Delft: propeller cavitation, chapter 4](https://ocw.tudelft.nl/wp-content/uploads/Chapter_4.pdf)
- [Bearing-only target tracking performance (arXiv)](https://arxiv.org/abs/2002.09183)
- [Target motion from tonal signals with a single hydrophone (PMC)](https://pmc.ncbi.nlm.nih.gov/articles/PMC10422508/)
- [DOSITS: How does sea ice affect how sound travels?](https://dosits.org/science/movement/sea-ice)
- [Physics Today: Submarines afford a view from below the Arctic](https://physicstoday.aip.org/news/submarines-afford-a-view-from-below-the-arctic)
- [NSIDC: Submarine upward-looking sonar ice draft data](https://nsidc.org/data/g01360)
- [Eastern Arctic ambient noise on a drifting vertical array (arXiv)](https://arxiv.org/pdf/1702.01356)
- [MIT Climate Portal: Navigating beneath Arctic ice](https://climate.mit.edu/posts/navigating-beneath-arctic-ice)
- [GEBCO gridded bathymetry data](https://www.gebco.net/data-products/gridded-bathymetry-data)
- [Hildebrand, Frasier, Baumann-Pickering & Wiggins 2021: An empirical model for wind-generated ocean noise (JASA 149(6):4516)](https://pubmed.ncbi.nlm.nih.gov/34241440/)
- [MacGillivray & de Jong 2021: A reference spectrum model for estimating source levels of marine shipping based on AIS data (JMSE 9(4):369)](https://www.mdpi.com/2077-1312/9/4/369)
- Ross, D. 1976: Mechanics of Underwater Noise (book, Pergamon)

## Tests

### Automated tests: what each one checks

The game has **281 automated tests in 35 files**, and on 25 Dec 2026 (version 0.5.11) all 281 passed. They run with `npm test`, and the website only updates when every one passes. Numbers match the suite’s Tests tab; test names are as written in the code.

#### active-sonar (Mission 1 map)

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

#### audio-bench (the Audio bench tab)

| # | Test | What it checks, in plain words |
| --- | --- | --- |
| 10 | the bench ocean holds only your sub and the one contact | No other ships leak into the bench; surface ships stay at their propeller depth. |
| 11 | ‘drive past’ puts the contact on a track that passes at the chosen distance | The shortcut really gives the closest pass you asked for. |
| 12 | ‘hide behind terrain’ finds a blocked spot, and ‘back into clear water’ a clear one | The terrain shortcuts really block or clear the sound line. |
| 13 | change commands: unique ids, and a surface ship can’t be ordered to dive | The order buttons are well formed and refuse impossible orders. |
| 14 | every listening test uses real commands and runs without error | All 11 guided tests can run start to finish. |
| 15 | listening tests: the effects the notes promise really happen | What each test says you should hear really happens in the numbers. |
| 16 | tuning knobs change the live sound settings, and the game’s values come back | Knobs change the sound at once, and the game’s own values are restored afterwards. |

#### contacts (contact log, trackers, TMA and chart marks)

| # | Test | What it checks, in plain words |
| --- | --- | --- |
| 17 | a tracker follows the enemy’s faint trace through your turn, within a degree | A contact tracker locks onto the faint enemy and follows it for 18 minutes, through your own turn, never more than 1° off its true bearing (proof 29). |
| 18 | a tracker on empty water finds nothing and reports lost | A tracker started where nothing is making noise doesn’t invent a contact; it gives up and says lost. |
| 19 | contacts are numbered S-1, S-2... and numbers are not reused | Contacts get Sierra-style names in order, and a removed name is never handed out again. |
| 20 | one leg can’t tell range; a second leg can (bearings-only ambiguity) | The real reason crews turn: on one steady leg, a target at half the range fits the bearings just as well; after a turn it doesn’t (proof 30). |
| 21 | on the real enemy after two legs, the true track fits and half the range doesn’t | On real game bearings after two legs, the true track fits within 2° and the wrong (half-range) answer misses by more than 4°. |
| 22 | chart tools plot, move and erase marks; areas need three corners | The chart plotting tools do what their buttons say, and mark times are written as navigators write them. |

#### depth-and-tide (depth gauge, tide, listening sector)

| # | Test | What it checks, in plain words |
| --- | --- | --- |
| 23 | depth from pressure matches the UNESCO check value (10,000 dbar at 30° = 9,712.653 m) | The pressure-to-depth formula matches its published check value. |
| 24 | the depth gauge reads within 1 % of the true depth, and a depth order is held on the gauge | The gauge is accurate, and ordering a depth gets you that gauge reading. |
| 25 | the tide swings between 0 and its range every 12.42 hours | The tide follows the main lunar tide’s period. |
| 26 | chart depth + tide = real water depth where the chart is right; the wreck’s seafloor follows the tide | The chart is at low water, and the tide changes every real depth. |
| 27 | a wide listening sector hears inside it fully, with less boost than one beam | A wider sector costs gain by the standard rule (40° costs 9 dB). |
| 28 | the narrowband sonar can be trained on a sector, and a new sector starts its history afresh | Retraining the narrowband display clears old, misleading history. |

#### fathometer (the echo sounder’s beam)

| # | Test | What it checks, in plain words |
| --- | --- | --- |
| 29 | over a flat bottom the fathometer reads straight down, with a footprint about 0.54 x depth wide | With a 30° beam the sounder hears a circle 0.54 x the water under you wide; on a flat bottom it reads straight down. |
| 30 | on a slope the fathometer reads shallower than straight down, from the up-slope side | Like a real sounder, on a slope the nearest echo comes from the shallow side, so it reads less than straight down. |
| 31 | a rock inside the footprint shows up; one outside it does not | A rock 40 m to the side shows up in 240 m of water; one 150 m away, outside the beam, does not. |
| 32 | a wreck just off to the side shows up before you are over it, and reads its top when right over it | The wreck’s hull 25 m to the side is heard before you pass over it; right above, the sounder reads the top of the hull. |

#### fixes (milestone 3 fixes)

| # | Test | What it checks, in plain words |
| --- | --- | --- |
| 33 | chart depth over an uncharted rock shows the charted seafloor, not the rock | The Chart depth gauge can’t give away hidden rocks (Problem 1). |
| 34 | edge warnings: none in the middle, caution inside 2 km, warning inside 1 km | The edge warnings appear at the right distances and point the way back. |
| 35 | the player’s sub is held on the map edge but can turn away | You can’t leave the map, and you can drive away from the edge (Problem 2). |

#### islands (islands on Large maps, v0.5.10)

| # | Test | What it checks, in plain words |
| --- | --- | --- |
| 36 | about half of Large maps have islands, and no Standard map has one | The share is what was planned: about half. |
| 37 | every island keeps to the sizes and slopes that surveys of real islands measured | Size, height, shelf and slopes stay inside the limits of the Klein and Ricchi studies. |
| 38 | nothing starts on land, and every vessel has water under it for 4 hours | You, the target, ships and animals start in the sea, and no ship runs aground in 4 hours. |
| 39 | some shipping lanes bend round an island, and a ship on one sails the bend both ways | Ships steer round islands instead of through them. |
| 40 | an island cuts off sound: a sub behind one is far fainter | Sound doesn’t pass through land. |
| 41 | a little sound bends round the ends: more at low pitch, and more near the edge of the shadow | The shadow isn’t perfectly silent, and its edges are soft. |
| 42 | a ship behind an island gives a ping no echo | A sub that echoes clearly in open water can’t be found by pinging at the land in front of it. |
| 43 | the slope above your own depth echoes right up to an island's shore, and nothing beyond it does | The near side of an island lights up on the scope, and the land and what lies behind it stay black (proof 58). |
| 44 | a hill higher than you leaves black behind it; go above its top and the haze comes back | Going shallower tells a hill from an island (proof 58). |
| 45 | a sub that hits the shore backs off by itself and can sail on | Running into an island isn’t the end of the mission. |
| 46 | the chart shows the coast where it really is, with no soundings on land | The coastline can be trusted. |
| 47 | the briefing mentions islands when there are some, and only then | You’re told about islands before you start. |

#### keymap (keyboard controls, v0.4.2)

| # | Test | What it checks, in plain words |
| --- | --- | --- |
| 48 | every action has a key in the left-hand, right-hand and number-pad sets (or a stated reason) | Every action can be done with the left hand, the right hand or the number pad alone. |
| 49 | only the stated rudder keys are missing from the number pad | The only gap in the number pad is hand rudder (course orders steer instead). |
| 50 | left-hand keys sit on the left half, right-hand keys on the right half, number-pad keys on the pad | Each hand’s keys really are under that hand. |
| 51 | no key does two things | No key clash between the sets. |
| 52 | no key the browser or assistive tools need is taken (Tab, Enter, modifiers, F keys, Num Lock) | Normal web keys and assistive tools keep working. |
| 53 | every action is one single key (no chords): each key is one physical key code | Nothing needs two keys at once. |
| 54 | every key has a readable name for players | Hover text and the Controls card show names like “Num 8”, never code names. |
| 55 | hover text adds the keys once, even if applied twice | Button hover text lists the keys correctly. |
| 56 | the Manual’s Keyboard table lists every action and every left- and right-hand key | The Manual can’t drift out of step with the real keys. |
| 57 | an open window takes the keys: every full-screen window is on the keyboard's list | Keys pressed in a window work that window, never the mission behind it. |

#### lofar-display (evened background, Gain and Contrast, v0.4.6)

| # | Test | What it checks, in plain words |
| --- | --- | --- |
| 58 | evening out: a flat hiss goes to 0 dB at any loudness, and a hum keeps its height above it | The background goes dark whether the hiss is quiet or loud, and hums don’t lose strength (proof 37). |
| 59 | Mission 1: a merchant floods the raw LOFAR but not the evened one, and its 60 Hz line stays | The fix works on a real mission’s ship, not just made-up numbers. |
| 60 | evening out can’t uncover a hum buried under a louder ship’s hiss | A sub can still hide in a loud ship’s noise. |
| 61 | Gain and Contrast move the colour scale and nothing else | Each setting changes brightness by the stated amount. |
| 62 | Gain and Contrast stop at their limits | Pressing − or + many times can’t break the display. |

#### manual-figures (the Manual’s live pictures, v0.4.4)

| # | Test | What it checks, in plain words |
| --- | --- | --- |
| 63 | waterfall picture: the carrier’s bearing swings through 090 while the boat’s stays near 315 | The waterfall picture’s caption is true: the passing ship’s streak swings across, the stopped boat’s stays put (proof 35). |
| 64 | LOFAR and DEMON pictures: the fishing boat’s lines are where the captions say | The LOFAR and DEMON pictures show the boat’s lines at the pitches the captions give, and the background isn’t swamped. |
| 65 | scope picture: one ping, all its echoes back within the scene time | The scope picture waits long enough for every echo to come back. |
| 66 | island picture: the echoes stop close to the near shore, and it stays black behind | The island picture's caption is true: echoes 200 m before the shore, none 300 m past it. |
| 67 | fathometer picture: the seafloor rises from about 400 m to about 150 m and falls again | The fathometer picture really crosses the ridge its caption describes. |
| 68 | layer picture: below the layer, a few km out, the sound is 10-15 dB or more quieter | The shadow zone in the layer picture is real: at least 10 dB quieter below the layer at 6 km. |
| 69 | deep picture: a convergence zone comes back near the surface 55-60 km out | The deep-ocean picture’s convergence zone is where the caption says. |
| 70 | bounce picture: the same sea over mud is about 9 dB quieter 4 km out than over sand; its labelled dot follows the palette | The seafloor bounce picture traces the same 120 m sea twice, once over sand and once over mud. Averaged over depths 20 to 100 m, 4 km out, the sound over mud is 7 to 11 dB quieter, because mud absorbs more at every bounce. It also checks that both seas have the same depths and only the seafloor type differs, and that the source dot has no fixed colour, so it takes the palette’s. |
| 71 | sonar budget picture: the fishing boat 4 km away shows with a positive signal excess | The sonar budget picture uses the same sum as the game’s own sonar, and the boat 4 km away is heard. |

#### manual-sources (Manual footnotes and Sources tab, v0.4.7)

| # | Test | What it checks, in plain words |
| --- | --- | --- |
| 72 | every source in the shared list appears once in the Sources tab, numbered 1 to N | Every source in the shared list shows up once in the Manual’s Sources tab, with its own number. |
| 73 | sources are numbered in the order The Real Science first cites them | Footnote numbers count up in reading order, so source 1 is the first one cited. |
| 74 | every footnote and science button jumps to something that exists | No footnote, Science button or back button in the Manual leads nowhere. |
| 75 | How to Play and Running a Sub link to The Real Science; only The Real Science cites sources | The two levels hold: the gameplay tabs point to the science, and the science points to the sources. |
| 76 | every Real Science topic about the game today cites at least one source | Every science topic about something in the game names at least one source. |
| 77 | cited sources and linked science topics get buttons back to where they were cited | Each source lists the topics that cite it, and each science topic lists the topics that link to it, as buttons back. |
| 78 | an unknown source id or science topic stops the build | A typo in a source id or topic name stops the build, so a broken link can’t go live. |
| 79 | jumps are buttons and source addresses are plain text, never web links | Jumps inside the Manual are buttons and web addresses are only text, so the game stays offline. |
| 80 | citations are written out in full and in short | Each source’s reference is written out correctly in full and in short. |
| 81 | a \[?\] mark on an unsourced claim jumps to Not Sourced Yet, which lists every topic with one | A claim with no source yet carries a dashed ? button. It opens the Not Sourced Yet topic at the end of the Sources tab, which has a button back to every topic that holds a ? mark. |
| 82 | the Sources tab shows a one-line status, never the working notes | Each source in the Manual has one plain Status row; the detailed checking notes stay in this document. |
| 83 | each source's details sit in a table, one labelled row each, empty ones left out | Each source's details show as a table with one labelled row each (Title, Authors, Year and so on); rows with nothing in them are left out, and the written-out reference stays under the table. |

#### manual (in-game Manual)

| # | Test | What it checks, in plain words |
| --- | --- | --- |
| 84 | every ### heading in manual.md becomes one clickable topic | Every Manual topic can be opened. |
| 85 | the Manual’s sections are How to play, Running a sub, The real science, then Sources | The Manual keeps its agreed order (How to Play, then Running a Sub and a Mission, then The Real Science, then Sources). |
| 86 | links are shown as text with the address, never as clickable links | The game stays offline: no clickable web links. |
| 87 | bold, italic, code, lists and tables are converted | The Manual’s formatting shows correctly. |
| 88 | the comment at the top of manual.md is not shown to players | Notes for developers stay hidden. |
| 89 | a list indented under an item becomes a list inside that item | Lists inside lists show correctly in the Manual. |
| 90 | every topic starts with a one-line takeaway | Every Manual topic opens with a bold one-line summary. |
| 91 | a \[\[figure: id \| caption\]\] line becomes an empty picture box with its caption | A picture line in the Manual’s text becomes a picture box with its caption. |
| 92 | every picture the Manual asks for exists, and every picture is used | No Manual picture is missing or left unused. |
| 93 | section and topic headings use Title Case, with no A/B/C letters | Manual headings use Title Case and the sections have no A/B/C letters. |

#### narrowband (LOFAR and DEMON)

| # | Test | What it checks, in plain words |
| --- | --- | --- |
| 94 | LOFAR shows the enemy’s 60 Hz generator and 210 Hz pump when trained on it | The enemy’s hums appear at their true pitches (proof 9); the pump’s exact pitch now varies a little from ship to ship. |
| 95 | trained on an empty bearing, nothing stands out | No hums are invented where nothing is. |
| 96 | DEMON: the merchant’s blade rate / shaft rate = 5 blades | The propeller beat reveals the true blade count (proof 10). |
| 97 | Doppler: a closing contact’s hum reads higher than an opening one’s | Motion shifts pitch the right way (proof 11). |
| 98 | LOFAR’s half-hertz slices lift a hum 3 dB over the noise, but not a ship’s hiss | LOFAR’s gain matches its published source (proof 39). |
| 99 | DEMON’s line strength matches a full analysis of made-up pulsing noise | The DEMON formula agrees with a real analysis that uses none of the game’s sums (proof 41). |
| 100 | DEMON: a faint ship 10 dB fainter loses 20 dB, and the loudest possible line has a ceiling | DEMON fades the way its sources say. |
| 101 | DEMON: a loud ship on the same bearing weakens a quiet ship’s beat | A sub can hide its propeller beat behind a merchant. |

#### no-personal-names (privacy)

| # | Test | What it checks, in plain words |
| --- | --- | --- |
| 102 | no personal name appears in src, tests, docs, scripts or the README | No personal name is ever published with the game. |

#### noise-sources (ship and sea noise sources, v0.4.5)

| # | Test | What it checks, in plain words |
| --- | --- | --- |
| 103 | ship noise rises 60 dB per tenfold speed (doubling speed adds 18.1 dB) | Ships get louder with speed by the standard published rule (MacGillivray & de Jong 2021, from Ross 1976). |
| 104 | civilian classes keep their measured level at their measured speed | Each civilian ship type still makes its measured noise at the speed it was measured at. |
| 105 | sea noise at 1 kHz matches Hildebrand et al. (2021) Table IV for Beaufort 4 | Sea noise matches the 2021 measured model at the game’s usual sea state, at 100 m and 1,000 m depth. |
| 106 | sea noise falls 15 dB per tenfold pitch above 1 kHz and is flat below 400 Hz | Sea noise has the model’s shape across pitches. |

#### palettes (colour palettes v0.4.11, sonar polarity v0.4.15)

| # | Test | What it checks, in plain words |
| --- | --- | --- |
| 107 | page text meets AA 4.5:1 in every look, and AAA 7:1 in High Contrast | All text is readable in all 8 looks (4 palettes, dark and light); High Contrast reaches the top level, 7:1. |
| 108 | chart symbols: 3:1 on every light chart, 4.5:1 on both High Contrast charts | Every line and symbol stands out from the water and the plot paper on light charts and on High Contrast. |
| 109 | dark charts: the known weak spots on pale shallow water are not getting worse | The known hard-to-see spots on dark charts (Standard 14, Grayscale 14, Cool Blue 6) don’t grow. |
| 110 | Grayscale: no colour anywhere, and the same brightness as Standard | Grayscale really is grey, and as readable as Standard (within 1%). |
| 111 | High Contrast keeps its accent colours apart for colour-blind players | Simulating colour blindness (Machado 2009), High Contrast’s orders, contacts, caution and danger colours stay further apart than Standard’s. |
| 112 | every sonar colour map gets steadily brighter from quiet to loud | On every palette, a louder sound never looks dimmer than a quieter one. |
| 113 | Standard’s page colours in palettes.ts match index.html’s style sheet | The two written copies of Standard’s colours can’t drift apart. |
| 114 | sonar screens and instruments draw only with palette colours | No fixed colour is left on the sonar screens or instruments that a palette would miss. |
| 115 | every visit starts dark, on the Standard palette | The game always opens dark, on Standard colours. |
| 116 | Dark Signals runs each sonar map backwards: steadily darker from quiet to loud, same range | With Dark Signals (black hot), a louder sound is always darker, and the screens keep their full range from faint to loud. |
| 117 | marks and numbers on Dark Signals sonar screens are readable | Scale numbers, the cursor, the listening sector and own-ship marks stand out on the light screens (text 4.5:1, 7:1 in High Contrast; marks 3:1, 4.5:1 in High Contrast). |
| 118 | polarity changes only the sonar screens, and every visit starts on Bright Signals | The switch flips the sonar screens and leaves the instrument faces alone; the game always opens on Bright Signals. |
| 119 | Settings opens from the top bar, the Esc menu and the Briefing, and holds the keyboard switches | The Settings window and its three ways in exist, and the keyboard switches live there now (not in the Esc menu too). |

#### playthrough (Mission 2)

| # | Test | What it checks, in plain words |
| --- | --- | --- |
| 120 | a player using only sonar and chart can find the circling sub | A robot player that sees only the sonar, chart and its own estimated position wins Mission 2. |

#### proof-suite (the Tests tab’s list)

| # | Test | What it checks, in plain words |
| --- | --- | --- |
| 121 | the Tests tab lists every test file, each with a description and at least one test | The suite’s test list is complete. |
| 122 | a test run once per seed is listed once per seed (treasure hunt: seeds 1, 7, 42) | Repeated tests are counted the same way the test runner counts them. |
| 123 | test names in single, double or back quotes are all found, and the description is joined into one line | No test is missed because of how its name is written. |
| 124 | text from the test files is made safe before it goes into the page | Test text can’t break the suite page. |
| 125 | the suite’s Manual tab is built from the game’s own Manual text, style sheet and code | The suite’s Manual tab can’t drift from the game’s Manual. |
| 126 | the front page names every suite tab and offers the suite as .html and as text | The front page’s description of the suite and its downloads are complete. |

#### propagation (bent sound paths, milestone 4)

| # | Test | What it checks, in plain words |
| --- | --- | --- |
| 127 | in uniform deep water, sound spreads like the textbook: direct path plus its surface echo | With no layers, the tracer gives the textbook answer within 1 dB (proof 19). |
| 128 | Snell’s law: along a bent path, cos(angle) / sound speed stays the same | Sound bends exactly as Snell’s law says. |
| 129 | deep ocean (Munk profile): a shadow zone, then a convergence zone about 55-70 km out | The standard deep-ocean test gives the real shadow and convergence zones (proof 20). |
| 130 | the surface duct: a shallow source is louder to a shallow listener than to a deep one | Sound trapped near the surface favours shallow listeners (proof 21). |
| 131 | seafloor bounce loss follows the material: sand keeps sound below its critical angle, mud loses more | Each material reflects as Rayleigh’s formula says (proof 22). |
| 132 | bottom bounce carries sound in shallow water, and a hard bottom carries more than mud | Bounces make shallow water louder than open-water spreading. |
| 133 | surface bounce loss grows with sea state and pitch, and calm water loses nothing | Rough seas and high pitches lose more at the surface (proof 23). |
| 134 | a ridge in the way: the straight line is blocked but some sound bends over the crest | A seamount costs over 10 dB but doesn’t make sound vanish (proof 24). |
| 135 | water layers vary by place and time: deeper mixed layer offshore, deepening with wind, afternoon warming | The water changes across the map and through the day (proof 25). |
| 136 | traced paths are kept, and re-traced only when an end moves or time passes | The game doesn’t waste time re-tracing paths that haven’t changed. |
| 137 | reverberation: pings come back from sea life and waves, strongest close in | Pings show reverberation, brightest near the sub (proof 26). |

#### random-maps (random maps from a code, v0.5.5)

| # | Test | What it checks, in plain words |
| --- | --- | --- |
| 138 | the same code always makes the same map, and other codes make others | A map code is all you need to share a map: it gives exactly the same sea every time. |
| 139 | Standard codes make exactly the maps they made in v0.5.5 | Adding Large maps changed nothing for the codes players already have. Since v0.5.8 it leaves out the Database's labels, which are not part of the map. |
| 140 | a Large map is 48 km across: a longer approach to a search box of the same size | Large maps are twice as wide, start 10 to 20 km from the middle of the box, and keep the box the size it was. |
| 141 | map codes are read however people type them, and nonsense is refused | Capitals, spaces and a missing dash don’t matter; a wrong code is refused instead of guessed. |
| 142 | every random map keeps its own rules | Over many codes of every goal: depths, water, weather, ships and the start stay inside the generator’s limits, and the start is in safe water. |
| 143 | a submarine on patrol never hits the bottom, on any of the maps, in 40 minutes | The hidden submarine’s route really is deep enough. |
| 144 | seamounts and ridges are no steeper than measured ones | Slopes stay within what the seamount survey measured (Gevorgian 2023). |
| 145 | the chart is drawn from soundings: close where they were taken, wrong between them | The chart comes only from the pretend survey, so it can miss a peak between two lines. |
| 146 | the fairness check rejects a submarine too quiet and too far away to hear | A map nobody could win is thrown away. |
| 147 | the briefing describes the place but gives no secrets away | The briefing never says where the target is, or whether a freeplay map holds one. |
| 148 | some fishing boats stop to work their gear, and those of the hand-built missions never do | Random maps have boats that stop; Missions 1 to 3 keep their old traffic. |
| 149 | identify every contact: only a complete, correct list wins, and the answer never says which is wrong | You hear how many are right, not which. |
| 150 | freeplay has nothing to win, but a report says whether something is there | A freeplay map never ends by itself, and a report near a wreck or submarine says you found it. |
| 151 | a scripted player wins random wreck maps using only the instruments | A script reads only the instruments and finds the wreck on two maps. |
| 152 | a scripted player wins random submarine maps using only the instruments | The same for the submarine on four maps. |
| 153 | a scripted player wins Large submarine maps too | The same for the submarine on three Large maps. |

#### readable-build (the explained download, v0.5.6)

| # | Test | What it checks, in plain words |
| --- | --- | --- |
| 154 | every note in the game's source files reaches the Standard font download, word for word | No explanation is lost on the way into the file players download. |
| 155 | the download keeps real names, has a banner for every file, and is valid code | The code in the download can be read, searched by file name, and run. |
| 156 | the START HERE guide lists every file and points only to files that exist | The guide at the top can't send a reader to something that isn't there. |
| 157 | type descriptions and fields without a value become notes, with their own notes kept | Descriptions that browsers can't read are kept as notes instead of vanishing. |
| 158 | the Lite layout loses its notes and nothing else | Lite stays small without losing any part of the page. |
| 159 | the browser finds the page's letter setting (charset) before any long note | Symbols such as ° show properly even with the long guide at the top. |

#### replay (the Debrief replay)

| # | Test | What it checks, in plain words |
| --- | --- | --- |
| 160 | a recorded track gives in-between positions and headings, and nothing outside it | The Debrief replay puts each vessel at the right in-between spot and heading. |
| 161 | the track so far stops exactly at the chosen moment | Dragging the replay timeline shows tracks only up to that moment. |
| 162 | world history and the dead-reckoning track are both stamped every 10 s from the start | The true tracks and your estimated track line up in time, so the replay compares like with like. |
| 163 | the Debrief names the vessel a contact really was, and nothing for an empty bearing | The Debrief’s “It really was” column picks the right vessel, and names none for a contact that pointed at nothing (proof 31). |
| 164 | a moment a hair before the first record counts as the first record | In missions over two hours the oldest records are dropped; asking for that very first moment used to stop the Debrief. |

#### sea-life (animals, rain and currents)

| # | Test | What it checks, in plain words |
| --- | --- | --- |
| 165 | a humpback sings separate notes of 0.8 to 1.3 seconds, at its measured loudness | A whale's song has real note lengths, gaps and loudness, and its pitch keeps changing. |
| 166 | a singing humpback's streak never breaks on the waterfall, so it looks like a ship's; the gaps show on LOFAR | A whale can't be named from the waterfall alone, as the Manual tells the player. |
| 167 | a fin whale's pulse comes every 14.5 seconds near 20 Hz: dashes on LOFAR and nothing on the waterfall | The fin whale's pulse keeps its measured 14.5-second beat and stays off the waterfall. |
| 168 | a fish chorus swells after sunset, peaks 2.1 hours later and is 3 dB down an hour either side | The chorus follows the time of day measured off Western Australia. |
| 169 | inside or under a school or a bed the sound is as loud as was measured there | The loudness of a whole school or bed adds up to the level measured there (checked by adding 200,000 rings). |
| 170 | a school fills more bearings the closer you are, and all of them from inside | A crowd looks wider close up, and surrounds you from inside. |
| 171 | a snapping shrimp bed is a wide band on the waterfall, centred on the bed | Shrimp show as a wide band, in the right place. |
| 172 | no animal gives a DEMON line or a steady LOFAR line | The rule the player is taught holds: no propeller lines from anything alive. |
| 173 | by ear, whales are only notes and shrimp are separate clicks; ships stay a steady hiss | The sound you hear matches what each animal is; ships sound as before. |
| 174 | a whale echoes a ping where it really is: strongest side-on, and weaker than a submarine | A whale is a real false contact on active sonar, with the echo strength its source gives. |
| 175 | a fish school echoes as a faint patch as wide as the school | The school shows as brighter haze over its own area and nowhere else. |
| 176 | whales are played at their real pitch; machinery hums stay raised for small speakers | Only machinery is played two octaves up. |
| 177 | a singing humpback leaves rests between its notes | The song has sound for 30-50% of the time, as a real recording does, instead of one long wail. |
| 178 | fish pops ring near 2,200 Hz for the measured 4.7 ms, shrimp snaps die faster, and no stretch repeats | The pops you hear have the measured length and pitch, and the sound never loops. |
| 179 | rain noise follows the measured rule and hides contacts only while the shower is overhead | Rain is as loud as its source says, and only while the shower passes. |
| 180 | wind drift turns right and fades with depth as the published spiral does | Wind-driven current follows the textbook spiral. |
| 181 | Mission 3's current differs by place and depth, and going deep cuts the drift | The current really differs by place and depth, and a deep sub drifts less. |
| 182 | Missions 1 and 2 have no sea life with a voice, no rain and one steady current | The new sea is only in Mission 3. |
| 183 | the same seed sings the same song, and another seed a different one | A seed gives the same sea every time. |
| 184 | the contact database and the Debrief both know the sea life | The Database describes every animal on its own Sea Life page, apart from the ships, and the Debrief can name one. |
| 185 | Mission 3 can still be won with every ship, animal and shower in it | A scripted player finds the submarine with whales, fish, shrimp, rain and all the ships present. |

#### sensors (passive sonar, navigation, mission rules)

| # | Test | What it checks, in plain words |
| --- | --- | --- |
| 186 | decibels add by power: two equal sounds are 3 dB louder | Sounds combine by the real decibel rule. |
| 187 | Thorp absorption at 1 kHz is about 0.07 dB per km | Seawater absorption matches Thorp’s published formula. |
| 188 | a contact gets quieter with range: about 6 dB per doubling up close | Sound spreads out with distance; further out, bent paths and bounces take over. |
| 189 | the layer hides a deep contact from a shallow listener (at range) | At 4 km the layer bends sound away, so a deep contact is quieter to a shallow listener. |
| 190 | terrain between the subs cuts the signal | A ridge in the way blocks sound. |
| 191 | going fast deafens your own sonar | Your own flow noise drowns out faint contacts. |
| 192 | the sonar is nearly deaf directly behind (the baffles) | The hull and propeller blank out the arc behind you. |
| 193 | the waterfall’s brightest slice points at the contact | The waterfall shows the contact at its true bearing. |
| 194 | from the start position the enemy is faint, and only below the layer | Mission 2 is fair: you must dive to hear the enemy. |
| 195 | dead reckoning drifts with the current it cannot sense | Your estimated position drifts away from the truth, as on a real sub. |
| 196 | a report counts only if it’s close to where the enemy really is | A wrong guess doesn’t win; a close one does. |
| 197 | giving up ends a running mission, and only a running one | Give Up and Debrief only works once a mission is under way, and ends it. |

#### sonar-audio (what the headphones hear)

| # | Test | What it checks, in plain words |
| --- | --- | --- |
| 198 | Doppler: closing raises pitch, opening lowers it, by speed / sound speed | The sound’s pitch shift matches the Doppler formula exactly. |
| 199 | far sounds are duller: the absorption cutoff falls with range | Distance takes the treble out of a sound, as seawater does. |
| 200 | off the listening beam a contact fades; all round has no beam boost | Pointing the beam matters for what you hear. |
| 201 | the merchant is loudest when the beam points at it, and beats at its blade rate | The merchant pulses at 7.5 beats a second and carries its 60 Hz hum (proof 12). |
| 202 | speeding up raises your own background hiss | You hear your own speed as rising hiss. |
| 203 | echo trace: an echo from 1.5 km comes back 2 seconds after the ping | Echoes return at the real speed of sound (3 km round trip at 1,500 m/s). |

#### sources (the shared source list)

| # | Test | What it checks, in plain words |
| --- | --- | --- |
| 204 | source ids are unique, lowercase with hyphens, and sorted | Every source has its own short name the Manual can cite. |
| 205 | every source has the required fields in the agreed form | Each source has a title, how the game uses it, a check result, and a proper year and link. |
| 206 | sourceById finds a source and returns undefined for an unknown id | Looking up a source by its name works, and a wrong name is caught. |
| 207 | no source is another game | The game is built only on real-world sources. |

#### standalone-manual (the Manual on its own on the front page, v0.5.4)

| # | Test | What it checks, in plain words |
| --- | --- | --- |
| 208 | the standalone Manual is built from the suite's Manual page, with the built-in font, and its text from the same Manual | The front page's Manual is the same page as the suite's Manual tab, with the game's font, and its text download is written from the same Manual, so neither can drift from the game's. |
| 209 | the front page offers the Manual on its own: Open, Download .html, Download as Text, and its size | The front page has the Read the Manual box with all three links and both sizes. |
| 210 | the website publishes the standalone Manual and its text copy | Both Manual files are copied to the website when it updates. |
| 211 | the game keeps its own Manual (the standalone page is an extra copy) | The Manual inside the game is still there, with its Close button. |
| 212 | the Manual's text download is its words as readable plain text: every topic, footnote, picture and source | Every section and topic title, every footnote number and ? mark, every picture caption and every source's details and citation are in the text, with no page code left over. |
| 213 | plain text: lists, numbered steps, tables, science links and character codes come out readable | A small made-up Manual comes out with bullets, indented sub-points, numbered steps, table rows, science links and characters like & written out properly. |

#### theme (dark and light mode, v0.4.3)

| # | Test | What it checks, in plain words |
| --- | --- | --- |
| 214 | page text colours meet WCAG AA (4.5:1) on every background, in both modes | All text on the page is readable in dark and in light mode. |
| 215 | light mode keeps the instrument faces dark (the .console block uses the dark colours) | Sonar screens and instrument faces stay dark in light mode. |
| 216 | light chart symbols meet WCAG AA for non-text marks (3:1) on paper and every water depth | Every line and symbol on the light chart stands out from the water and the plot paper. |
| 217 | dark chart: the known low-contrast shallow-water cases are unchanged (none added) | No new hard-to-see dark chart colours creep in. |
| 218 | every visit starts dark, and nothing reads the computer’s dark/light setting | The game always opens dark and never looks at your computer’s setting. |

#### towed-array (the towed array and Mission 3, v0.5.1)

| # | Test | What it checks, in plain words |
| --- | --- | --- |
| 219 | streaming takes the cable's length over the winch speed, and reeling in puts it away | It takes about 5 and a half minutes either way, and reeling in stops its trackers (proof 48). |
| 220 | the array can't be streamed too slow or too fast, and droops deaf when you stop | The speed limits are real, and a drooping array hears next to nothing. |
| 221 | with the array aboard, everything you hear is exactly as without one | Leaving the array aboard changes nothing you hear. |
| 222 | the array lies along the track you made, behind you, at the depth you had there | It isn't dragged along stiffly: it goes where you went, as deep as you were. |
| 223 | a turn reaches the array minutes later, bends it deaf, then leaves it straight on the new course | The bend travels down the cable, deafens the array, and passes. |
| 224 | every contact shows on both sides of the array, and only the real one stays put when you turn | The mirror image is real behaviour, and turning really does tell you which side is true. |
| 225 | the sound and narrowband hear a contact just as well on its mirror bearing | All three ways of listening agree about the mirror image. |
| 226 | beam width and gain follow the published rules for a line of hydrophones | The array's sharpness and gain come from its length, by published rules. |
| 227 | flow noise rises 2 dB per knot and sits just above sea state 1 at 15 knots | Water noise on the array matches the published sea trials. |
| 228 | the array hears past your own noise: at 12 knots it gains far more over the hull array than at 4 | The faster you go, the more it helps to have the hydrophones far from your own noise. |
| 229 | bearings from the towed array are kept from where the array is, not the sub | Bearing lines and trackers start from the array, several hundred metres behind you. |
| 230 | Mission 3: hearing the submarine clearly takes both the layer and the towed array | The training mission really needs both tools it teaches. |
| 231 | a player using only the probe, the towed array and the chart can win Mission 3 | A robot player wins Mission 3 using only what the player sees. |

#### traffic (civilian ships)

| # | Test | What it checks, in plain words |
| --- | --- | --- |
| 232 | merchant ship holds a steady course along its lane and never dives | The merchant behaves like a ship in a shipping lane. |
| 233 | merchant ship turns back at the end of the lane | It reverses at the lane’s end instead of leaving the map. |
| 234 | fishing boats stay near their patch and change course | Fishing boats wander their fishing ground, as real ones do. |
| 235 | ship noise matches the published levels used in hulls.ts | Each ship’s loudness matches the published measurements for its class (within 2.5 dB, since ships now vary). |
| 236 | the merchant ship shows on the waterfall at its true bearing | Civilian ships are heard where they really are (proof 13). |

#### treasure-hunt (Mission 1)

| # | Test | What it checks, in plain words |
| --- | --- | --- |
| 237 | a player using only pings and the chart can find the wreck (seed 1) | A robot player wins Mission 1 using only what the player sees. |
| 238 | a player using only pings and the chart can find the wreck (seed 7) | The same, with different random sonar noise, so a win isn’t luck. |
| 239 | a player using only pings and the chart can find the wreck (seed 42) | The same, with a third set of random noise. |

#### vessel-classes (vessel classes, milestone 4)

| # | Test | What it checks, in plain words |
| --- | --- | --- |
| 240 | every ship’s values sit inside its class ranges, for several seeds | Every ship’s own values (loudness, shaft speed, hums) stay inside its class’s published ranges (proof 27). |
| 241 | the same seed gives the same ships; a different seed gives different ones | Ships vary from mission to mission seed, but the same seed always rebuilds the same ships. |
| 242 | the twin-shaft ferry turns two shafts at slightly different, constant rates | The ferry’s two controllable-pitch propellers turn at a steady speed, 1 to 2 % apart. |
| 243 | engine cylinders vary from ship to ship, and never overlap between the two cargo classes | Container ships have 7 or 8 cylinders and bulk carriers 5 or 6, about half each; the training missions keep the engines they had (proof 56). |
| 244 | DEMON shows the ferry’s two shaft lines a little apart | A twin-shaft ship shows two sets of propeller lines on DEMON. |
| 245 | the quiet state silences the enemy’s pump and lowers its machinery floor | Going quiet switches off the pump hum and lowers the machinery noise by 6 dB, leaving the generator (proof 28). |
| 246 | every class cites at least one source from the shared list | Every vessel class names its sources from the shared source list, which the Database shows as numbers. |
| 247 | the contact database lists every class with its LOFAR lines | The in-game Database lists every class, what to expect on LOFAR and DEMON, and has no clickable links. |
| 248 | the contact database marks every assumed value, and no sourced one | Each number with no source has a ? beside it, and no sourced number does (proof 55). |
| 249 | a ? on a card opens the Manual's Not Sourced Yet topic, and both pages explain it | Every ? is a button that leads to the explanation, and both Database pages say what it means. |

#### water-probe (water probes and Mission 3's layer report, v0.5.0)

| # | Test | What it checks, in plain words |
| --- | --- | --- |
| 250 | a probe falls by the published formula: 760 m in about two minutes | A probe sinks as fast as real ones do (proof 47). |
| 251 | the temperature probe reports the true water, within the errors real probes have | Five different probes: every reading is the hidden water, wrong by no more than a real probe is. |
| 252 | the sound-speed probe measures sound speed directly and gives no temperature | The second kind of probe reads the speed of sound itself. |
| 253 | a probe stops at the seafloor, or at the end of its wire in deep water | It can’t measure below the bottom, or deeper than 760 m or 850 m. |
| 254 | the layer read off a probe follows the real layer from place to place and hour to hour | Measure somewhere else, or later, and the graph changes with the real water. |
| 255 | one probe in the water at a time, and the stock comes from the map and runs out | Probes are limited, and each map decides how many you carry. |
| 256 | a probe's chart mark is where you thought you were, not where you were | The chart doesn’t give away your true position. |
| 257 | Mission 3 ends only when both the layer and the submarine are found, in either order | Both jobs must be done; the order is up to you. |
| 258 | the graph's scales use round steps | The graph’s numbers are easy to read. |
| 259 | the graph says which lines were measured and which were calculated | A temperature probe’s sound speed is worked out, not measured, and the graph shows that with a dashed line. |

#### world (the hidden ocean)

| # | Test | What it checks, in plain words |
| --- | --- | --- |
| 260 | sound speed matches Mackenzie’s published check value | Sound speed from temperature, saltiness and depth matches Mackenzie (1981). |
| 261 | water pressure grows about 1 bar per 10 m of depth | Pressure rises with depth as in real seawater. |
| 262 | water has a mixed layer, a thermocline, and sound speed peaks at the layer | The water column has the real layered shape. |
| 263 | the same seed always builds the same seafloor | A map can be rebuilt exactly. |
| 264 | a different seed changes the small bumps but keeps the big features | Random detail varies; the ridge, seamount and canyon stay put. |
| 265 | seafloor features are where the scenario puts them | The map matches its description. |
| 266 | a ridge or seamount blocks a straight line; open water does not | Line-of-sight through the seafloor works. |
| 267 | the enemy sub keeps driving its circle for two hours | The enemy stays on its circle for a whole mission. |
| 268 | a sub turns, changes depth and speed toward its orders at realistic rates | Subs can’t turn, dive or speed up instantly. |
| 269 | a fixed rudder turns the sub at a rate set by rudder angle and speed | More rudder or more speed turns faster. |
| 270 | left and right rudder turn equally fast | Turning is symmetrical. |
| 271 | diving planes change depth both ways at a rate set by angle and speed | Planes work like the rudder, up and down. |
| 272 | the rudder and planes swing to their orders at 2.5° per second, not instantly | The control surfaces take time to move. |
| 273 | on autopilot the rudder and planes also lag, and a 90° turn still ends without overshoot | The autopilot steers smoothly with real lag. |
| 274 | holding a steady course, the autopilot leaves the rudder still (no hunting) | No needless rudder swinging on a steady course. |
| 275 | the current pushes a stopped sub along | Currents move everything in the water. |
| 276 | driving into the seamount runs aground and logs it | The seafloor is solid. |
| 277 | going faster is louder, and deep water delays cavitation | Speed makes noise, and depth pressure delays propeller cavitation, as on real subs. |
| 278 | sound path reports bearing, range, layer and travel time | The sensors get complete sound-path answers. |
| 279 | simulation runs identically regardless of how time is chopped up | Running at 1× or 300× gives the same result. |
| 280 | a snapshot is plain data that survives a trip through JSON | The world can be saved and restored exactly (for replays later). |

#### writes-nothing (privacy)

| # | Test | What it checks, in plain words |
| --- | --- | --- |
| 281 | no page stores or exports anything (no browser storage, cookies, downloads or clipboard) | No page in the game or the suite stores anything on your computer or offers a save or export. |
