# Submarine Simulator: Design Doc

Dec 9, 2026

_Snapshot of the project's working document, published with the code. Kept in step by hand, so the working copy may be newer._

## Summary

This is a browser game where you command a submarine using only its instruments. You never see the sub or the sea. You see sonar screens, gauges and controls, and you work out what is around you the way a real crew does: by listening and interpreting.

This doc describes what the game is, feature by feature, with the milestone (M1 to M10) each feature belongs to. What gets built when is in the [Roadmap](roadmap.md). How the physics is simulated, and the real-world sources, are in [Sources and Proofs](sources-and-proofs.md#physics).

## Vision and rules

The game is a submarine simulator played entirely from the control room. The fun is in reading imperfect sensor data and making good decisions with it.

- **Inside only.** No outside camera, no third-person view, no map of the sea. Everything you know comes from instruments and a nautical chart.
- **Real principles, scaled for pace.** The systems follow real-world physics and procedures, but distances, times and workloads are shrunk so a mission takes minutes, not hours.
- **Learning is the progression.** A new player hears noise. An experienced player hears a sub turning, a whale passing, or the echo off a ridge. The game rewards understanding real ocean acoustics.
- **Granular control.** You choose how to listen and how loud to be. Every choice has a trade-off.
- **Stealth matters.** Your own noise can give you away. Hunting and hiding are about who hears whom first.

The game, its look and its missions are original.

**Reference rule.** Every concept, technology and piece of physics in this game is based on real-world submarines, sonar and oceanography, checked against real sources. Other games are never used as technical references.

**Offline rule (decided 2026-12-15).** Offline versions of the game never need the internet. All data is built into the game file and nothing is downloaded while playing. Importing real seafloor loads a file from the player's own computer. Releases ship as two offline builds, **Lite** (uses the computer's own fonts) and **Built-in font** (carries its font inside the file), plus a future online build for multiplayer.

**Decided: science, physics and technology come first; setting and visual style come later (no fixed era: see below).** The control panel stays plain and functional until then.

**Decided (2026-12-11): no fixed era or tone.** The guide is balanced mechanics for fun play. Capabilities are picked for balance, not to match a year. For example, an occasional satellite position fix for the sub is helpful but must not make navigation trivial. It is designed now and built later (see [Sources and Proofs](sources-and-proofs.md#physics)).

**Decided: the first missions aim for about 15 minutes each.** Distances, speeds and time compression are tuned to fit.

**Built for generation later (decided 2026-12-17).** Procedural maps come as the last step of M5 (moved from the Map editor milestone on 2026-12-23), and every environment system built before then is made ready for them. Water layers, seafloor materials, sea state, sea life and currents all read their values from the map’s data instead of being written into the code. That way the generator can drive each of them without rebuilding it. Every new environment system also gets a view in the proofing suite, so it can be checked against the truth.

### Core principle: many data streams, cross-checked

No single instrument tells the whole story. Each one answers part of the question and has blind spots, so the player builds a picture by comparing several at once, just as a real crew does.

| Data stream | What it tells you | What it can't tell you | Milestone |
| --- | --- | --- | --- |
| Broadband waterfall | Which direction sounds come from, and how that changes over time | Distance, or what the source is | Built |
| Circular active scope (PPI) | Direction and distance of echoes all around | It gives you away, and silent objects look alike | Active sonar (M2) |
| Fathometer (echo sounder) | Water under your keel: the nearest echo inside a 30° beam, so slopes read shallow and a rock or wreck slightly to the side shows up early (M4) | Anything ahead or to the side | Active sonar (M2) |
| Nautical chart | Known seafloor, depths and charted wrecks | Your true position, other subs, anything uncharted | Built |
| Navigation instruments (compass, speed, depth, dead reckoning) | Your own heading, speed, depth and estimated position | How far currents have pushed you off | Built |
| Narrowband display (LOFAR, DEMON) | What a contact is, from its machinery and propeller sounds | Where it is | Later |
| Water probes and sound speed profile | Where the layer is, and how sound will bend | Anything about contacts | v0.5.0 |
| Target motion analysis plot | A contact's range, course and speed, from bearings over time | Anything, until you've run at least two legs | Later |

Example of a cross-check: a soft echo on the active scope lines up with a ridge on the chart, so it's probably rock. A sharp echo where the chart shows flat seafloor is worth a closer look: maybe the wreck.

## The hidden world

Yes, this runs in a web browser. Under the hood there is a real 3D ocean with a surface, a seafloor, water layers and moving submarines. It is never drawn on screen. The sensors "look" into it with math, and only their readouts are shown.

What the world holds:

- **Seafloor terrain**: depths, ridges, canyons, wrecks. Hard rock echoes loudly; mud absorbs sound.
- **The surface**: reflects sound and adds wave and weather noise.
- **The water itself**: temperature, salinity (saltiness) and pressure by depth, which bend sound (see the next section).
- **Things that move**: your sub, other subs, torpedoes, sea life, currents.


The world is real, but you only experience it through the sensors. Your choices move your sub and change its noise, which changes what everyone else hears.

**Why it's light enough for a browser.** The heavy part of most 3D games is drawing millions of pixels every frame. This game skips that completely. What's left is math about where sound travels, which a typical laptop should handle comfortably. We'll measure this in step 2 rather than assume it. The screens are flat 2D displays, the cheapest thing a browser draws.

**A developer-only debug map.** While building, we'll have a hidden top-down view that shows the true positions of everything. It lets us check that the sonar is telling the truth. Players never see it.&#32;

**After-action replay (idea).** Once a mission ends, the player can watch a simple, lightweight replay of what really happened: true positions, paths and sound, for example a collision with terrain or being sunk by another sub. It reuses the debug map's view, so it adds little work, and it teaches players how their sonar picture matched reality.

**Debrief (M4, decided 2026-12-17).** A screen that opens when a mission ends and shows the true world: where every vessel really went, the terrain and what each part is made of, and hidden features such as uncharted rocks. It lives inside the game file and uses that mission’s own world, so it works offline. It reuses the proofing suite’s map drawing. The player can switch between two maps to compare them:

- **Your chart:** the imperfect nautical chart you played on. It is made together with the world and is “accurately inaccurate”. Its mistakes follow real survey limits: depths come from scattered soundings, gaps between survey lines hide small features, and some data is old.
- **The true map:** everything that was really there, including seafloor types and hidden features.

The marks you drew on your chart during the mission carry over onto both maps, so you can see how close your plot came. Your contact log carries over too: each S-number is drawn beside the vessel it really was. A timeline under the map replays the mission (play, pause, drag to any moment), so this is where the after-action replay above is shown.

**Nothing is saved.** The mission recording, contact log and marks live only in the open browser tab and are gone when it closes. There is no save, export or download. To replay the same conditions, players share the mission seed.

**Developer tools stay in the back room (decided 2026-12-17).** The Debrief is for players and is kept separate from the developer tools. The audio tuning bench, the test lists and other tuning tools stay in the proofing suite. The Debrief reuses only the map and replay views.

## Ocean and sound (M1, M4, M5)

Sound is the main way a submarine senses the world, and the ocean bends, blocks and muddies it. The game models the effects a player can learn and use, and simplifies the math behind them.

| Effect | What it means in the game | How it's simplified |
| --- | --- | --- |
| Temperature and salinity layers | Sound speed changes with depth, so sound bends up or down | Water is a stack of horizontal layers, not a full 3D grid |
| Thermocline (sharp temperature change) | A sub below the layer can be hard to hear from above it; hiding under it is a real tactic | One main layer per area at first; its depth can vary by mission |
| Sound channels and shadow zones | Sound can carry very far in some depth bands and barely at all in others | Precomputed per area, not recalculated every moment |
| Spreading and absorption | Sounds get quieter with distance; high pitches fade faster than low ones | Standard textbook formulas, distances scaled down for pace |
| Terrain shadowing | Ridges and seamounts block sound, so a target behind one goes silent | Straight-line check against the seafloor, adjusted for bending |
| Seafloor and surface echoes | Active pings bounce off rock, mud, the surface and metal hulls differently | A few surface types, each with its own echo strength |
| Metal objects | Hulls and wrecks return strong, sharp echoes | Treated as strong reflectors with a size and shape |
| Sea life | Whales, shrimp beds and fish schools add noise and false contacts | Sound sources with measured pitches, loudness and patterns (built in v0.5.2) |
| Currents | Push your sub off course; flow noise hurts your own hearing at speed | One steady current per map; from v0.5.2 also eddies, wind drift and fading with depth |
| Doppler (pitch shift) | A moving source sounds higher when closing and lower when leaving | Real formula, used to tell if a contact is approaching |

Anything a player could notice and reason about gets modeled. Anything they could never notice gets left out.

**Fuller sound physics (M4, decided 2026-12-17).** Sound will follow bent paths through the water layers instead of straight lines. Paths that hit the seafloor lose energy by material (rock reflects well, mud poorly), and paths that hit the surface lose more in rough seas. Ridges block only the paths that really hit them. In deep water, sound comes back up in convergence zones tens of kilometres away. After a ping, reverberation (scatter from the bottom, the surface and sea life) can hide a real echo. Sources and the browser-cost plan are in [Sources and Proofs](sources-and-proofs.md#physics).

**Measuring the water: probes (M5, built in v0.5.0).** The player can launch a small expendable probe (an XBT, or expendable bathythermograph) from a signal tube. The submarine version floats up to the surface, sends readings back along a thin wire, and measures water temperature as it sinks (to 760 m for the real one). The game turns that into a sound speed profile: a graph of sound speed by depth. It shows where the layer line is, so the player can decide to hide below it or listen across it. Two kinds: temperature (4 aboard) and sound speed (2 aboard, measured directly, to 850 m). The graph is on the Water tab. The game never marks the layer: the player reads it off the bend and places their own mark. The chart shows where each probe was launched.

**Mission 3, Below the Layer (M5, built in v0.5.0, towed array added in v0.5.1).** A training mission for the new tools. The player measures the layer (about 100 m there), reports it within 15 m, then dives below it and streams the towed array to hear a slow, quiet submarine, turns to tell its real bearing from the mirror image, and reports its position within 1 km. Hand-built and fixed, like Missions 1 and 2.

**Sea life, rain and currents (M5, built in v0.5.2).** Mission 3 has a singing humpback, a distant fin whale, an evening fish chorus and a bed of snapping shrimp. Each sounds as its sources measured it, and the player tells them from ships by three signs: no propeller beat on DEMON, no steady line on LOFAR, and a wide but dim smudge where a crowd is. Whales and the fish school also echo a ping, so an active contact can be alive: a whale is one blip, a school a faint wide patch. The contact database has a page for sea life beside the ships, with a card for each, and the Debrief shows where they were. A rain shower passes overhead and hides faint contacts for a while. The current changes with place and depth, so dead reckoning drifts less when deep. Missions 1 and 2 have none of this.

**Cavitation works both ways.** Your own sub cavitates if it goes too fast, especially when shallow (see Own noise). Other subs do too: a sudden wash of broad hissing noise on the display means a contact is sprinting near the surface, which can be heard from far away.

## Sonar: listening and pinging (M1 to M3)

Sonar is the heart of the game. There are two kinds, and choosing between them is the core decision.

- **Passive sonar (listening).** Silent and safe. You hear what others emit: engines, propellers, pumps, whales. It tells you direction well but distance poorly.
- **Active sonar (pinging).** You send a sound pulse and time the echo. It gives distance and shape, but everyone nearby hears your ping and knows roughly where you are.

The controls the player gets:

| Control | What it does | Trade-off |
| --- | --- | --- |
| Frequency (pitch) | Choose low or high pings and listening bands | Low travels far but is blurry; high is sharp but short-range |
| Ping power | How loud each ping is | Louder reaches farther and gives you away from farther |
| Ping rate | How often you ping | Faster updates, more chances to be heard |
| Ping width | Wide sweep or narrow beam in one direction | Narrow is stronger and harder to detect, but covers less |
| Listening filters | Focus on a pitch band, e.g. propeller blade rate | Cuts clutter, can hide things outside the band |
| Scanning / steering | Point the array's attention at a bearing | Better on that bearing, worse elsewhere |
| Towed array (M5, built in v0.5.1) | A long line of hydrophones behind the sub | Hears farther, but shows every contact on both sides, is deaf while a turn bends it, and limits speed to 18 knots |

### Displays

The sonar station has three main screens. Each answers a different question.

| Display | Question it answers | How it reads | Milestone |
| --- | --- | --- | --- |
| Circular display (PPI, plan position indicator) | Where are things around me? | A 360° circle with your sub in the center, like a radar scope. Active pings show echoes at their direction and distance. | Active sonar (M2, built) |
| Broadband waterfall (bearing over time) | Where is sound coming from, and how is that changing? | Direction across, time scrolling down. A steady line is a source holding its bearing; a slanting line is something crossing your view. | Built in the first prototype |
| Narrowband frequency display (LOFAR and DEMON) | What is making this sound? | Locks onto one direction and shows pitch across, time scrolling down. Machinery hums appear as thin, steady lines at exact pitches, like a fingerprint. DEMON processing pulls out the propeller's beat, so you can count shafts and blades. | M3; a core display needed in most missions |

In plain words: the broadband waterfall says **where** a sound is coming from; the narrowband display says **what** is making it. Players find a contact on the first and identify it on the second.

**A note on the word "waterfall".** It means any display that scrolls with time. Real sonar systems have two kinds: a broadband bearing-time display (often called a BTR, bearing-time recorder) and a narrowband frequency-time display (a LOFARgram). Some sources call only the second one "the waterfall". In this doc, "waterfall" on its own means the broadband bearing-time display, and "narrowband display" means the frequency-time one.

**Decided: players can hear sonar.** It arrives with M3 (narrowband and stealth). Most sound is generated live from the simulation, with recordings only for natural sounds like whales and ice. Details are under "Listening by ear" in [Sources and Proofs](sources-and-proofs.md#physics).

**Neutral traffic (M3).** Fishing boats, merchant ships and tankers fill the sonar picture. They're harmless, but they hide the real threats, and they can hide you too. The player sorts them out by their tones, propeller beat and movement. A busy shipping lane makes the escort hunt in Mission 4 much harder.

## Contacts and target motion analysis (M4)

### Finding range by listening: target motion analysis

Passive sonar mostly gives only a direction, called a line of bearing. To work out where a contact actually is, the player runs the same loop real crews use. This is M4.

1. **Hold a steady course (a "leg")** and record how the contact's bearing changes over a few minutes.
2. **Turn to a new leg.** Seeing the contact from a different angle is what makes range solvable; one leg alone cannot.
3. **Watch the frequency.** A Doppler shift on the narrowband display hints whether the contact is closing or opening.
4. **Fit a solution.** A plotting tool lets the player try a range, course and speed for the contact and check it against every bearing recorded. More legs give a better fit.
5. **Use the solution** to close in, avoid the contact, or (in later combat missions) feed a fire control computer.

The first prototype already asks players to move and listen again, which is the first step of this loop.

**Later: passive ranging without turning.** Two real methods will come as advanced tools: a wide-aperture array that reads range from the curve of the arriving sound, and multipath ranging that uses the time gaps between direct, surface-bounced and seafloor-bounced arrivals. Details and sources are in [Sources and Proofs](sources-and-proofs.md#physics).

**Contact log (M4).** Like a real crew, the player puts a tracker on each sound, gives it a label (S-1, S-2...), and keeps it in a contact log. The log shows its bearing, bearing trend, best-guess classification, and range, course and speed once known, and it's linked to the chart. It arrives together with the time-bearing plots and target motion analysis.

**Where it lives: the side panel and a Plot tab (M4, decided 2026-12-17).** The panel on the right, today the small chart, becomes switchable: **Chart** or **Contacts** (and **Combat helm** once weapons arrive in M6). The choice stays while you change tabs, so you can watch the narrowband display on the left with the contact log beside it. This mirrors a real boat, where sonar operators report contacts and a separate plotting team builds the picture.

- **Contacts view (side panel):** the contact log, one line per contact: S-number, bearing and its trend, classification, and range, course and speed once solved. Picking a contact highlights it on the charts and in the Plot tab.
- **Plot tab:** a new tab beside the sonar tabs for the work that needs room: the time-bearing plot of the picked contact and the target motion analysis that fits a solution to it.
- **Chart:** each contact is drawn on both charts with its S-number and latest bearing line.
- **Marking a trace** on the waterfall or narrowband display offers “new contact” or “add to S-n”.
- **Water under the keel** sits as a small second reading in the Depth box of the status strip (decided 2026-12-18: no separate newest-contact line; the Contacts panel shows contacts).

On narrow windows (under about 900 px wide) the side panel already sits below the tabs instead of beside them; its switch comes with it. On phones it stays below too.

**Vessel variety (M4, decided 2026-12-15).** More vessel classes, including twin-shaft ships, each with parameter ranges taken from real sources. Every ship is randomly a little different within its class ranges, using a mission seed so the same seed always gives the same ships. The contact database lists each class's ranges, and the player identifies a contact by checking that what they measure fits a class. Details are in [Sources and Proofs](sources-and-proofs.md#physics).

**Machinery quiet state (M4).** Real crews cut noise by shutting down machinery they can spare (pumps, fans, a second generator). In the game a vessel class lists which tones belong to machinery that can be secured. When a ship goes quiet those tones drop out of the narrowband display, and the broadband level falls a little. A contact can therefore change its signature mid-mission, which is a real reason classification is hard.

## Own ship: noise, helm and instruments (M1 to M3)

### Own noise

Everything your sub does makes sound, and other subs hear it the same way you hear them. The player sees a "noise level" readout and learns what drives it:

- **Speed and propeller.** Faster is louder. Above a certain speed the propeller starts *cavitating* (forming tiny collapsing bubbles), which is very loud.
- **Machinery.** Pumps, reactor cooling and other equipment hum at fixed pitches that a trained listener can pick out.
- **Transients.** Sudden sounds like a hatch closing, a fast rudder change or a ping give you away instantly.
- **Depth.** Deeper water raises the cavitation speed, so you can go a bit faster quietly.

### Standby instruments

Compass (heading), depth gauge, hull pressure, speed log, clock, and a dead-reckoning plot (your best guess of position, from speed and heading). Currents slowly make that guess wrong, which the player has to correct with sonar and terrain.

**Nautical chart.** Like a real navigator's chart, it shows known depths, ridges, canyons and charted wrecks. It never shows your true position or other subs: you plot your estimated position on it yourself and check it against what sonar hears. Charts can be incomplete or slightly wrong, so an uncharted ridge or wreck is a real surprise, and a good mission hook.

**Plotting on the chart (M4).** The chart becomes a working plot, using the marks real navigators use ([Bowditch, ch. 9](https://thenauticalalmanac.com/2019_Bowditch-_American_Practical_Navigator/Volume-_1/04-%20Part%202-%20Piloting/Chapter%209-%20Dead%20Reckoning.pdf)):

- **Search area:** draw the box or polygon the brief describes, and work through it.
- **Fix** (small circle), **dead-reckoning position** (half circle) and **estimated position** (small square), each labelled with its time.
- **Bearing line** from where you were when you heard or pinged a contact.
- **Suspected object** mark, for an echo or sound you want to come back to, with a short note.

Marks can be moved or deleted. They are kept only in the open tab and carry over into the Debrief.

### Engine plant (not yet placed)

Optional for the first prototype, planned for later: propeller RPM, prop pitch (blade angle), and a simple power plant with temperatures and limits. Pushing it too hard makes noise or causes faults.

## Weapons (M6)

Torpedoes are steered by a wire after launch, then home on their own using a search depth and pattern the player sets. A fire control panel turns the player’s target solution into torpedo orders. Mission 4 (hunt a surface ship guarded by an enemy sub; called Mission 3 before 2026-12-23) is the first mission that fights back. Depth charges appear only in historical scenarios. The right-side panel can switch from the mini chart to a combat helm.

## Threats from above (M7)

Coming up to periscope depth to fix your position corrects drift but risks being seen. A radar warning receiver tells you when a radar is nearby while you’re shallow. Aircraft and sonobuoys hunt you from above. An occasional satellite position fix needs an antenna up for a couple of minutes; how often fixes come and how long the antenna must stay up are balance settings. Real basis and sources are in [Sources and Proofs](sources-and-proofs.md#physics).

## Teaching players and the Manual (M3)

A brand-new player should be able to learn everything inside the game, with no prior knowledge of submarines or acoustics. Teaching happens in layers, from gentle to hands-off:

1. **Guided orientation.** A short first session in calm, safe water. An instructor voice or text walks through each station one at a time, highlighting it: "This is your depth gauge. Try diving to 50 meters."
2. **Labels everywhere.** Hover over or tap any display, dial or control to get a plain-language explanation of what it shows and why it matters.
3. **Training missions in order.** Mission 1 (treasure hunt) teaches active sonar and the seafloor. Mission 2 (circling sub) teaches passive sonar and stealth. Each new skill gets its own mission before it's combined with others.
4. **Reveal mode for practice.** In training, the player can briefly reveal the truth (a simple view like the debug map) to see what a sonar blip really was. This connects the screen to reality fast.
5. **After-action replay.** After each mission, the replay shows what really happened next to what the sonar showed.
6. **Sound field guide.** A reference library where players can hear and see examples: a whale, a fishing boat, a sub's propeller, a rock echo, a metal echo.
7. **Optional hints.** A "crew member" can point things out ("Contact on bearing 090, sounds mechanical"). Hints can be turned down or off as players improve.

**In-game Manual.** The player’s guide is the in-game Manual ([text doc](../src/manual/manual.md)), which the player can open at any time, even mid-mission, with the Manual button or H. It absorbed the earlier Submarine Field Guide, including its Quick hints, which can also feed crew hints and loading-screen tips.

**In the prototype (step 3):** every display and control gets a hover label, plus a short on-screen guide explaining the mission and how to read the waterfall display. The rest comes later.

**Manual patches (M4, decided 2026-12-15).** Two changes to the in-game Manual, released as patches alongside M4: (1) put "Running a sub and a mission" before "The real science", so the order is How to play, Running a sub and a mission, The real science, Sources; (2) show the sections as tabs, one section at a time, instead of stacked one above another. Topics inside each tab still open and close with a click, and search still finds topics in every tab.

## Controls and accessibility (v0.4.2, after M4)

The whole game can be played with one hand on the keyboard and the other on the mouse, either way round, or with the number pad alone.

- **Three key sets, all live at once.** Left hand: the WASD area. Right hand: its mirror image around IJKL. Number pad: a complete set for players with no mouse or one hand. Keys go by where they sit on the keyboard, so other keyboard layouts get the same shape.
- **Esc menu** holds the Manual, Database, Controls card, Briefing, Missions, keyboard pointer, side panel and time speed.
- **Nothing is mouse-only:** keys move the sonar cursor; a keyboard pointer clicks anything (chart marks, scope echoes, the narrowband cursor, any button); a listening sector can be set without dragging.
- **No chords, no holds, no timed presses.** Pause and time speed stay available.
- **Switches:** keyboard shortcuts on/off (for speech-control users, WCAG 2.2 criterion 2.1.4) and ignore held-key repeats (for tremors). They last for the visit, like everything else.
- **Hover text** on every button lists its keys, generated from the same key list as the handlers so it can't drift.
- **Later patch:** remapping, kept between visits only by a controls code the player types back in. The game still saves nothing.

Grounded in the Game Accessibility Guidelines (basic and intermediate motor guidelines), Xbox Accessibility Guideline 107 (Input) and WCAG 2.2.

## Missions

### Mission 1: Sunken ship treasure hunt

The opening training mission, teaching active sonar. Search a stretch of seafloor for a wreck. It makes no noise, so passive sonar is useless and active sonar is the main tool. The challenge is telling a metal hull from rocks and ridges by the shape and strength of its echo. A later version could add a rival sub searching for the same wreck, so pinging becomes a risk.

What the player learns along the way:

- **Materials sound different.** Rock returns a hard, strong echo; mud and sand return weak, soft ones; a metal hull returns a sharp, bright one.
- **Frequency is a tool.** Low pings sweep wide areas to find something; high pings show its shape up close.
- **Shapes give things away.** Long straight edges and right angles are rarely natural.
- **Charts aren't perfect.** Comparing echoes against the nautical chart reveals what's uncharted, including the wreck.

**Build order note:** the first prototype (step 3) used the circling-sub mission, because passive listening was simpler to build. The treasure hunt is the milestone (M2) and is now built.

### Mission 2: Find the circling sub (the first prototype)

An enemy sub drives a steady circle somewhere in the area, making constant noise. You start some distance away with passive sonar, compass, depth, speed, throttle and rudder.

- **Goal:** get within a set distance of it and report its position.
- **What it proves:** the hidden world works, sound travels through it believably, the waterfall display shows a real contact, and a player can turn a bearing line into a location by moving and listening again.
- **Deliberately left out:** active sonar, layers, sea life, weapons, the engine plant. Each gets added once the basics feel right.

**Full version: the stealth and passive sonar mission.** In the finished game this becomes the second training mission. Active sonar is off-limits, because a ping would alert the target. The enemy listens too: if your noise rises above what it can hear (too fast, cavitating, sudden sounds), it detects you, breaks its circle and slips away. The player learns to track by listening alone, close in slowly and quietly, and use the waterfall display to judge the target's movement.

**Decided: Mission 2 stays a training mission.** Threats that fight back start in Mission 4 (Mission 3 is the layer training mission).

## Map editor (M9) and generated maps (M5)

Players can build their own maps in a browser editor, like a simple paint program for the ocean: paint the seafloor or import real seafloor data, choose the water profile, draw ice, set currents, place wrecks and vessels, decide what the chart hides, and set up the mission. A reveal button lets creators test the true world before playing blind. Each map is one shareable file. Full details are in [Sources and Proofs](sources-and-proofs.md#physics).

**Procedurally generated maps (M5, decided 2026-12-15; moved from the Map editor milestone on 2026-12-23).** The game can also build a fresh map from a random seed. It combines real seafloor features (shelf, slope, ridges, seamounts, canyons, plains) sized from published survey data, and varies the water layers inside realistic ranges. The player's chart is made from sparse simulated soundings, so it's imperfect like a real one. The same seed always gives the same map. Fairness checks make sure objectives are reachable and missions fit about 15 minutes. All of it runs offline.

**Seeds (decided 2026-12-17).** A seed is a number that the generator turns into a world. The same seed always makes the same world.

- **New game:** picks a fresh random seed by default, so each game is a new world. The seed is shown on screen.
- **Replay or share:** a box lets the player type in a seed to play that world again, or share the number with a friend.
- **Training missions:** the hand-built missions stay fixed and never change.
- **No save files:** to share a world, you share its seed. A seed recreates the world (seafloor, layers, vessels, chart), not what the player did in it.

**What was built (v0.5.5).** The seed is shown as a map code: the goal and a number, for example SUB-482913. There are four goals (decided 2026-12-25): find the wreck, find the submarine, identify every contact, and freeplay, which has nothing to win or lose. The hand-built missions teach the basics; random maps are where the skills get used. The New Map screen shows the chart, the start and the search box before you play. A code belongs to one version of the game, because a later version may roll the same seed differently. Since v0.5.7 there are two sizes: Standard (24 km) and Large (48 km, code SUB-L-482913), where the approach is longer but the search box stays the same. Since v0.5.10 about half of Large maps have islands. They block sound and pings, the chart shows their coast, and ships steer round them.

**Generated vessel tracks and behaviour (decided 2026-12-18).** Once surface traffic comes from the generator, the seed also sets where each vessel goes and how it behaves, not only its sound. How much varies depends on the type. A container ship keeps to its shipping lane at a steady speed, so it changes little between worlds. A fishing boat changes much more: where it works, when it stops, and how it moves while fishing.

## Surface ASW hunter (M8)

A later mode where the player commands a surface warship hunting submarines, with the same instruments-only interface. Support comes from patrol aircraft and helicopters that lay sonobuoys, lower dipping sonar and use magnetic detectors. Satellites have a small role. They can't see a submerged sub. Their main job is the sub's own position fix when it surfaces or raises a mast, which corrects drift and current but risks being seen. Weapons include torpedoes, with depth charges only in historical scenarios, plus a towed torpedo decoy. It pairs naturally with PvP: one player hunts from above while another hides below. Real-world details and sources are in [Sources and Proofs](sources-and-proofs.md#physics).

**Decided (2026-12-11): aircraft control.** The surface player draws a search area or line on the chart and picks a real search pattern (for example a sonobuoy line, a field, or a spiral of dipping-sonar dips). The aircrew, run by the game, flies it. A fixed menu of quick orders sits alongside it, such as "lay a buoy line here" or "attack this contact". The player does not fly the aircraft. This mirrors real practice: the ship asks for support where it is needed, and the aircrew decides how to fly the search.

**Decided: a finite bank.** Each mission gives the surface player a limited stock: one or two aircraft sorties, a set number of sonobuoys, and a set number of weapons. Real aircraft carry a fixed load and only have a few hours on station, so every drop is a choice.

**Building the picture.** Like the sub player, the surface player never sees the enemy. They build the picture from hidden data with the same tools: the contact log, bearing plots and the chart, fed by their own sonar and by sonobuoy and aircraft reports. These picture-building tools matter as much as the sensors themselves.

**Room for co-op and PvP.** This menu-plus-drawing setup is the starting point. Later, several players on the surface team could share the work.

## Under the ice (M10)

Operate beneath an Arctic ice canopy. Ice keels hang down like upside-down ridges, ice noise crackles in the background, and there are no position fixes. The goal is to find thin ice or open water to surface through, or to hunt a contact using the ice noise as cover. Real-world details are in [Sources and Proofs](sources-and-proofs.md#physics).

## Multiplayer (later, not yet placed)

### Keeping multiplayer possible

Multiplayer is not in the prototype, but one early choice keeps the door open: the world simulation is kept separate from the screens. Today the world runs inside your browser. Later the same world code can run on a shared server, with each player's browser showing only their own sub's instruments. Because players already only see sensor data, nobody can cheat by seeing the map.

**Order:** solo first, then co-op, then PvP. Each station is built as its own screen so it can later be handed to a different player.

**Co-op options:** online play, or friends in the same room, each on a phone or tablet running one station and talking out loud like a real crew. Because the game runs in a browser, a phone could join by opening a link. That means stations should also work on small touch screens.

**Decided: solo first, with separate stations (helm, sonar, engineering) the player switches between.** Co-op and PvP come after the game is fleshed out.

**Co-op idea (decided 2026-12-11): no fixed roles.** Every teammate can use the whole instrument suite at once, and the team divides and re-divides the work among themselves as the situation changes.

### Chosen approach

| Option | What it is | Why / why not |
| --- | --- | --- |
| **Plain web code (chosen)** | The game is written in TypeScript (the browser's language, with extra error checks). Screens are drawn as flat 2D graphics. Sonar can also be *heard* through the browser's built-in audio. | Light, opens with a link, free to host, nothing to install. Suits a game with no 3D view. |
| Game engine exported to web | Build in a full game engine, then export a browser version | Big tools and downloads for 3D graphics we won't use |
| Desktop app | A program you download and install | Harder to share and test; the web version can be wrapped as a desktop or Steam app later |

With the recommended option, you'll play each new version by opening a web page. The code will be kept in a private GitHub repository (an online folder that tracks every change, so nothing is lost and any step can be undone).

### Mission 4 idea: Hunt an escorted surface ship

The first mission where the enemy fights back. Find and track a surface ship protected by an escorting enemy sub. The ship is loud and easy to hear; the escort is quiet and listening for you. The player has to stay hidden from the escort while closing on the ship, using the layer, terrain and slow speed. This opens the door to surface vessels and their anti-submarine weapons. Real-world details are in [Sources and Proofs](sources-and-proofs.md#physics).

## Next steps

**What’s next:** see the [Roadmap](roadmap.md), which lists every milestone (M1 to M10) and what each one builds.

## Appendix: fact check of early notes

The notes behind this section came from an AI chat. Each claim below was checked against the sources listed underneath. Most of the core ideas hold up; the main fixes are about Doppler, the layer, cavitation bubbles and TMA crossing points.

| Claim from the notes | Verdict | What's actually true | Source |
| --- | --- | --- | --- |
| The circular display (PPI) shows all 360° at once; active echoes give direction and distance | Correct | Standard sonar and radar display. Not separately sourced; general knowledge. | General knowledge |
| "The waterfall" is the frequency-versus-time display | Partly right | Real systems have both a broadband bearing-time display (BTR) and frequency-time spectrograms. Both scroll like a waterfall. | [JHU APL](https://secwww.jhuapl.edu/techdigest/Content/techdigest/pdf/V16-N03/16-03-Allensworth.pdf), [LOFAR](https://en.wikipedia.org/wiki/Low_Frequency_Analyzer_and_Recorder) |
| Machinery and propeller tones identify a vessel (narrowband / LOFAR) | Correct | Steady tones form a signature used to identify ships and subs. | [LOFAR](https://en.wikipedia.org/wiki/Low_Frequency_Analyzer_and_Recorder) |
| DEMON reveals propeller shafts, shaft rate and blade rate | Correct | Confirmed. | [LOFAR and DEMON](https://yaoqs.github.io/20240410/lofar-and-demon-analysis-technical-description) |
| DEMON gives exact RPM, so you know exact speed | Partly right | It gives rates, not speed. Turning that into speed needs a table for that vessel class, so it's an estimate. | [LOFAR and DEMON](https://yaoqs.github.io/20240410/lofar-and-demon-analysis-technical-description) |
| Doppler shows as tone lines bunching together (closing) or spreading apart (opening) | Wrong | Each tone shifts in frequency as the contact's closing speed changes, changing fastest near the closest point. Lines don't bunch or spread. | [Tonal signal study](https://pmc.ncbi.nlm.nih.gov/articles/PMC10422508/), [LOFAR](https://en.wikipedia.org/wiki/Low_Frequency_Analyzer_and_Recorder) |
| You must turn (change legs) to get range from bearings alone | Correct | Range can't be solved unless your own sub maneuvers. | [Bearing-only tracking paper](https://arxiv.org/abs/2002.09183) |
| Where old and new bearing lines cross is the target's position | Partly right | The target keeps moving, so the answer is the one track that fits all bearings at their times, not a single crossing. | [Bearing-only tracking paper](https://arxiv.org/abs/2002.09183) |
| An XBT sinks to the seafloor and transmits back | Partly right | A ship's XBT falls on thin copper wire to a preset depth (e.g. 760 m) and measures temperature only. The submarine version (SSXBT) launches from a signal tube, floats to the surface, then profiles 0–760 m. A sound-speed version (SSXSV) measures sound speed directly to 850 m. | [NOAA](https://oceanexplorer.noaa.gov/technology/xbts/xbts.html), [Lockheed Martin SSXBT](https://www.lockheedmartin.com/content/dam/lockheed-martin/rms/documents/oceanographic-instrumentation/20050053_SSXBT_Aug2013.pdf) |
| Sound speed comes from temperature, salinity and depth | Correct | XBT temperature plus an assumed salinity gives the sound speed profile. | [NOAA](https://oceanexplorer.noaa.gov/technology/xbts/xbts.html) |
| The layer acts like a mirror | Wrong | The layer bends (refracts) sound; true reflection happens only at the surface and seafloor. It still traps sound in a surface duct and leaves shadow zones. | [Underwater sound propagation](https://www.arc.id.au/UWAcoustics.html) |
| Going below the layer helps a sub avoid detection | Correct | Below a layer, sound from above bends away, leaving a shadow zone. | [DOSITS shadow zone](https://dosits.org/glossary/shadow-zone/), [DOSITS 1930s history](https://dosits.org/people-and-sound/history-of-underwater-acoustics/between-world-war-i-and-world-war-ii-the-1920s-and-1930s) |
| A surface ship's line fades because it crossed the layer | Wrong | A ship stays at the surface. More likely you changed depth, the range grew, it slowed, or terrain blocked it. | Logic |
| Cavitation makes air bubbles near the surface | Partly right | They are vapor bubbles (the water boils from low pressure). Cavitation is a sub's loudest normal noise, and lower pressure near the surface makes it start at lower speeds. | [TU Delft](https://ocw.tudelft.nl/wp-content/uploads/Chapter_4.pdf), [MIT OCW 2.611 cavitation notes](https://ocw.mit.edu/courses/2-611-marine-power-and-propulsion-fall-2006/b5483b7eff2776524737db0929227a26_04cavitation.pdf) |
| A towed array hears farther, can hang below the layer, and sits away from own-ship noise | Correct | Confirmed. It also limits speed and turning, and a single line can't tell left from right at any moment. | [Towed array](https://en.wikipedia.org/wiki/Towed_array_sonar), [JHU APL](https://secwww.jhuapl.edu/techdigest/Content/techdigest/pdf/V16-N03/16-03-Allensworth.pdf) |
| Heard on the towed array but not the bow array means the target is deep | Partly right | One possible reason. The towed array's longer range means it may simply be far away. | [Towed array](https://en.wikipedia.org/wiki/Towed_array_sonar) |

**Corrections to my own earlier notes:** I said an XBT measures temperature only; the sound-speed version (SSXSV) measures sound speed directly. I also said real torpedoes take a search ceiling and floor; the sources I opened confirm search depth settings but not ceiling and floor, so that is unverified.
