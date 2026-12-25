<!--
  manual.md - the text of the in-game Manual (the "Manual" button, or the Esc menu).

  Plain-language summary:
    This is the words the player reads in the Manual. At build time,
    scripts/build.mjs turns it into HTML (with src/manual/markdown.ts) and
    pastes it into the game file, so the Manual works with no internet.
    Edit this file to change the Manual; nothing else needs changing.

  Rules for this file:
    - "## " starts a section (How to Play, Running a Sub and a Mission, The
      Real Science, Sources); the Manual shows one section
      at a time, as tabs, in this order. "### " starts a topic that opens and
      closes with a click. Write the topic's text under it.
    - Headings (## and ###) use Title Case, like the game's buttons and tabs:
      small words (a, the, and, of, in, with...) stay lower case unless first.
    - Allowed inside topics: paragraphs, "- " bullet lists, "1. " numbered
      lists, tables (| a | b |), **bold**, *italic*, `code`, [text](url).
      Links are shown as text plus the address, never as clickable links,
      so the offline game never connects to the internet.
    - Start each topic with its one-line takeaway as a paragraph that is
      all **bold**; it is styled to stand out. Keep the rest short:
      bullets, numbered steps or tables, paragraphs of at most 3 sentences.
    - Mark features the game doesn't have yet with **(not in the game yet)**.
    - Sources, two levels: in The Real Science, put [^id] after a claim
      (id from src/sources/sources.ts) for a numbered footnote. In How to
      Play and Running a Sub, link to the science instead with
      [[science: Exact Real Science Topic Title]] (end a topic with a line
      "Why it works: [[science: ...]]"). The line [[sources]] in the
      Sources section is replaced by the whole numbered source list. A
      wrong id or title stops the build. Put [?] after a claim no source
      backs yet (a game choice, or a source used by analogy), in any
      section, with a sentence saying what is unproven; it links to "Not
      Sourced Yet" at the end of the Sources tab.
    - The working copy, which is the one reviewed, is the Claude Doc
      "Submarine Manual (in-game text)". Keep the two in step by hand.
-->

# Submarine Manual

- **The same in every mission.** Each mission's own instructions are in its briefing (the **Briefing** button).
- **Find things fast:** pick a section with the tabs at the top, click a topic to open it, or type in the search box to search every section.
- **Pictures use fixed example seas, not your current mission.** They show the same thing every time, whatever map you are playing.
- **(not in the game yet)** marks real equipment or science the game will add later.
- Every science claim is backed by a source listed under **Sources**, or marked **?** where no source has been found yet.

## How to Play

You command a submarine you can never see from outside. Everything you know comes from the instruments on this screen, the same way a real crew works.

### Starting a Mission

**Pick a mission, read its briefing, then press Take Command.**

- Pick a mission from the **Missions** menu. Its briefing tells you the goal, the area and any special advice.
- Press **Take Command** to start. You can reread the briefing any time with **Briefing**.
- Open this **Manual** any time with the Manual button or from the **Esc** menu. The game pauses while it's open and carries on when you close it.
- Opening **Missions** mid-mission is safe: **Back to Your Mission** (or Esc, or a click outside the menu) returns you to it. Picking a mission while one is under way asks you to click it twice, because it throws away the mission you're in.
- To stop and see what was really there, open **Briefing** and press **Give Up and Debrief** (twice, to be sure).

### Random Maps

**A new sea every time: roll maps until you like one, or type a code to get one back.**

Choose **Random Map** from the **Missions** menu and pick a goal:

| Goal | What to do |
| --- | --- |
| **Find the wreck** | Search the dashed box with active sonar. Report within 500 m. |
| **Find the submarine** | Listen for a submarine patrolling somewhere in the dashed box. Report within 1 km. |
| **Identify every contact** | Start a contact on every trace, choose what each one is in the contact log, then press **Report My Contacts**. You hear how many are right, but not which. |
| **Freeplay** | No goal, and nothing to win or lose. A wreck or a submarine may be there, or not. A report tells you whether you found one. End it from the **Briefing** with **End and Debrief**. |

Then pick a size:

| Size | What changes |
| --- | --- |
| **Standard map** | 24 km across, like the training missions. You start 6 to 11 km from the middle of the search box. |
| **Large map** | 48 km across, with two kinds of seafloor side by side and more ships. About half have islands. The search box is no bigger, but you start 10 to 20 km from its middle. At 8 knots the longest approach takes about an hour and a half of mission time, or under 6 minutes at 16×. |

- **New Map** makes another map, as often as you like. The picture is your chart, with your starting place and the box to search.
- **Play This Map** opens its briefing.
- **The code is the map.** A code such as SUB-482913 always makes the same sea, ships and target. Type one in and press **Get Map** to play it again, or read it out to a friend. A Large map has an L in its code, such as SUB-L-482913. The code is on this screen, in the briefing and in the Debrief.
- **Use the same version of the game.** Another version may make a different map from the same code, so note the version beside it.
- **Nothing is saved.** A code brings back the map, not what you did in it.
- **Every map is checked before you see it.** The game makes sure you can sail there, and that what you are looking for can be heard or seen from more than one place. Maps that fail are thrown away.
- **The chart has gaps.** It is drawn from depths measured along survey lines, shown as dots on the **Chart** tab. A peak between the lines isn't on it, so keep the fathometer on.
- **Islands are always on the chart,** with their coastline. Stay out of the shallows round them. **Identifying Islands** shows what one looks like on the scope.

Why it works: [[science: The Shape of the Seafloor]] [[science: Islands]] [[science: How Charts Are Made]]

### The Screen at a Glance

**The strip on top shows your ship; the tabs below show one screen at a time; the side panel is always in view.**

- **Top bar:** mission name, sound controls, the mission clock, pause and time speed, Briefing, Manual, Database and Missions.
- **Ship's condition strip:** always in view, whatever tab is open. It shows how your ship is moving right now.
- **Tabs:** Passive sonar, Active sonar, Narrowband, Fathometer, Chart, Plot, Helm and Water. Only one is open at a time.
- **Side panel (right side):** always in view. Switch it between **Chart** (a small chart, so you can drive and plot at the same time) and **Contacts** (your contact log).
- **On a phone:** the strip shrinks to heading, speed, depth and under keel, and the panels stack.

### Dark and Light Mode, and Palettes

**Always starts dark on Standard colours; pick Light Mode or another palette in the briefing.**

- The game always starts in **dark mode**, like a control room at night.
- For **light mode**, tick **Start in Light Mode** under **Take Command** in the briefing. Mid-mission, open **Briefing** and tick or clear **Light Mode**. It switches at once.
- Light mode turns the panels, buttons, charts, Plot and Debrief light, like a paper chart on a lit plotting table: shallow water is tinted blue and deep water is white, as on printed nautical charts.
- The sonar screens (waterfall, scope, narrowband, fathometer) and the instrument faces (compass, rudder dial, planes indicator, the small bars in the strip) stay dark in both modes, as real consoles and gauges do: faint echoes and thin needles are easiest to see on a dark face.
- The **Palette** list under it recolours everything, sonar screens and the Manual's pictures included. Each palette works in dark and light mode:

| Palette       | What It Looks Like                                                                                                                                                        |
| ------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Standard      | The game's own colours: sea-green panels, teal sonar, lime orders, coral warnings.                                                                                        |
| Grayscale     | Standard with the colour taken out, each colour turned into a grey just as bright. Warnings are told apart by their shape and label.                                      |
| Cool Blue     | Navy and ice-blue panels and sonar screens. A matter of taste.                                                                                                            |
| High Contrast | Black and white with colours picked to stay apart for colour-blind players. Text contrast is at least 7:1, well above the usual 4.5:1 minimum. Sonar runs blue to yellow. |

- **Settings** (top bar, Esc menu or briefing) has the same mode and palette choices, plus **Sonar Polarity**:
  - **Bright Signals** ("white hot", how every visit starts): loud sounds bright on a dark screen.
  - **Dark Signals** ("black hot"): loud sounds dark on a light screen. Only the sonar screens (waterfall, scope, LOFAR, DEMON, fathometer) flip; the instrument faces stay dark.
- Your choices last until you close the tab. The game never saves them and doesn't look at your computer's own dark or light setting.

Why it works: [[science: Colours Anyone Can Read]] [[science: Bright or Dark Signals]]

### The Ship's Condition Strip

**One glance tells you how your ship is moving and how loud it is.**

| Gauge                | What It Shows                                                                                                                                                                                                                                                                                                                                                                                 |
| -------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Heading              | Your compass heading, with a small dial, and whether the autopilot or you are steering.                                                                                                                                                                                                                                                                                                       |
| Rudder               | Actual rudder angle (bar) and the angle ordered (lime mark).                                                                                                                                                                                                                                                                                                                                  |
| Speed                | Speed through the water, and the engine order.                                                                                                                                                                                                                                                                                                                                                |
| Depth                | Depth of the middle of the hull, from the pressure gauge, and the depth ordered. Below it, smaller: **under keel**, the water under your keel from the fathometer. The bar is the whole water column, surface to seafloor: white is your depth, the coloured right end is the water under your keel (teal, amber under 50 m, coral under 20 m). Empty, and "off", until the fathometer is on. |
| Planes               | Actual diving-plane angle and the angle ordered.                                                                                                                                                                                                                                                                                                                                              |
| Own noise            | How loud your own ship is. Amber from 115 dB, coral from 135 dB. The cavitation lamp lights when your propeller is cavitating.                                                                                                                                                                                                                                                                |
| Sonar deafened by    | How much your own noise is drowning your sonar. When it rains overhead, a line below says how much louder the rain makes the sea.                                                                                                                                                                                                                                                             |
| Position (estimated) | Where dead reckoning thinks you are, and the sea pressure outside.                                                                                                                                                                                                                                                                                                                            |

Warnings appear at the end of the strip: **AGROUND**, and map-edge warnings 2 km and 1 km before the edge of the operating area.

Why it works: [[science: Where Ship Noise Comes From]] [[science: Pressure and Depth]]

### Helm: Course and Rudder

**Order a course and the autopilot steers, or take the rudder yourself.**

- **Order a course** with the buttons (−10°, −1°, +1°, +10°) or the keys A and D, J and L, Num 4 and Num 6, or the left and right arrows (5° a press). The autopilot steers to it and holds it.
- **Take the rudder yourself** by clicking or dragging the rudder dial, or with L 20, L 10, 0, R 10, R 20, or the keys Z and C, or M and . (5° a press). The ship then turns until you order something else.
- **Hold Current Course** hands steering back to the autopilot on the heading you're on now.
- The rudder takes time to swing: 2.5° a second, so from 30° one side to 30° the other takes about 24 s. That rate comes from the rule for merchant ships' steering gear, used for the submarine too as a gameplay choice.[?] The lime mark is the order; the white needle is where the rudder really is.
- The rudder only works while you're moving. The faster you go, the harder it bites.

### Helm: Speed, Depth and Planes

**Pick an engine speed, then order a depth or work the planes yourself.**

- **Engine Order:** Stop, ⅓ (4 kn), ⅔ (8 kn), Std (12 kn), Full (18 kn), Flank (25 kn). The keys W and S, I and K, Num 8 and Num 2, or the up and down arrows step through them. The ship takes time to speed up and slow down.
- **Order a depth** (50, 100, 150, 250 m, or ±10 m) and the autopilot works the planes to reach and hold it. **Hold Current Depth** keeps the depth you're at.
- **Work the planes yourself** with the planes lever: up to rise, down to dive. They swing at 2.5° a second, like the rudder.
- Planes need speed to work. At a stop, only slow ballast changes move you up or down.
- Depth is measured at the middle of the hull. Your keel is 6 m deeper.

### Passive Sonar: The Waterfall

**Bearing across, time down, loud is bright: a steady streak is something making noise.**

[[figure: waterfall | Drawn live by the game in a made-up sea: the last 4½ minutes of waterfall while you lie stopped. A bulk carrier passing 1 km to the east draws a streak that leans as its bearing changes, fastest as it passes closest (090). A stopped fishing boat to the north-west stays a straight streak near 315°. The coral strip at the top is your baffles.]]

- **Across:** true bearing (0° = north), with the bearing you choose in the middle. **Down:** time, newest at the top. **Brightness:** loudness.
- Random speckle is sea noise. A steady bright streak is something making noise on that bearing.
- The **coral strip** is your baffles: the area behind you where your own sonar can't hear.
- **Centre on** sets which bearing sits in the middle (000, north, at the start): type one, pick 000, 090, 180 or 270, the cursor, or your heading.
- **Relative bearing** puts your bow in the middle instead, so the picture shifts as you turn. True bearing is the default.

Why it works: [[science: Arrays, Beams and Baffles]] [[science: The Sonar Equations]]

### Passive Sonar: Cursor, Marks and Listening Sector

**Click a streak, then mark it on the chart or start tracking it.**

- **Click a streak** to put the cursor on it, or move the cursor 1° at a time with Q and E, U and O, or Num 7 and Num 1. The cursor bearing shows below the waterfall.
- **Mark Bearing** (or T, P, Num 0) draws a line on the chart from your estimated position along the cursor bearing. **Undo Mark** removes the last one.
- **New Contact** (or B, N, Num Enter) puts a tracker on the cursor bearing and logs it as a new contact (S-1, S-2...). See _Contacts: Your Contact Log_.
- **Drag sideways** across the waterfall to shade a listening sector (up to 120°). The sound and the narrowband displays then listen to that whole sector. A wider sector hears more contacts but each one stands out less. **Clear Sector** goes back to the cursor. Without dragging: put the cursor on one edge, press **Start Sector at Cursor**, move the cursor to the other edge and press it again.

### Towed Array

**A long line of hydrophones you trail far behind you. It hears farther than the hull, but shows every contact twice.**

- **Stream Towed Array** (under the waterfall) pays it out. That takes about 5 and a half minutes, at 2 to 18 knots. **Stow Towed Array** reels it back in just as slowly.
- **Hull Array** and **Towed Array** choose what you listen with. The waterfall, the narrowband displays, the sound, your marks and new contacts all follow that choice. A tracker already running stays on the array it was started on.
- **Every contact shows twice:** on its real bearing, and as a mirror image on the other side of the array. The short bar at the top of the waterfall shows which way the array points, and the dotted line shows the cursor's mirror image.
- **To find the real one, turn.** The real streak stays near its bearing. The mirror image jumps by twice your turn.
- **Turns make it deaf for a while.** The array follows the path you took, so the bend reaches it minutes later. The strip at the top turns coral while it's bent, and the words beside the buttons count down to when it's straight again. At 4 knots that is about 5 and a half minutes after you finish turning, at 8 knots about half that.
- **Slower than 2 knots** it droops and hears next to nothing. **Faster than 18 knots** isn't allowed while it's out: Flank is refused until you stow it.
- The bright streak dead ahead of the array is your own submarine. Contacts close to dead ahead or dead astern of it are blurred.
- Bearings start from the array, not from you: both charts draw it as a line behind your position.

Why it works: [[science: Towed Arrays]] [[science: Arrays, Beams and Baffles]]

### Active Sonar: The Scope

**Ping, and echoes paint in around you; but everyone nearby hears the ping.**

[[figure: scope | Drawn live by the game in a made-up sea: one low-pitch ping, 4 km range. A rock to the north-east, a wreck to the north-west and the flank of an undersea hill to the south-east each return an echo. The glow in the middle is echoes from sea life and the seafloor close by.]]

- You're at the centre, north up. Direction is around the circle; distance is out from the centre.
- Press **Ping** (or P). Echoes paint in as they return: distant ones arrive later. Older pings fade.
- A dark streak behind a bright echo is its shadow: something standing up off the seafloor. A wide black area behind a bright slope is an island or a high hill (see **Identifying Islands**).
- **Click an echo** to read its bearing and range. **Pin Here on Chart** puts the report pin there.
- **Every ping can be heard** by anyone listening, often farther away than you can get an echo back.

Why it works: [[science: Echoes: What Active Sonar Sees]]

### Active Sonar: Settings

**Low pitch reaches far, high pitch shows detail; louder reaches farther but is heard farther.**

| Setting   | Choices                     | What It Changes                                                                                       |
| --------- | --------------------------- | ----------------------------------------------------------------------------------------------------- |
| Pitch     | Low 3.5 kHz, High 25 kHz    | Low reaches 8 km and more but is blurry. High is sharp but fades within about 2 km.                   |
| Power     | Low, Medium, High           | Louder reaches farther, and is heard farther.                                                         |
| Beam      | Wide, Narrow, Aim at Cursor | Wide lights all round. Narrow squeezes the ping into 30°, 6 dB stronger. Aim points it at the cursor. |
| Range     | 1, 2, 4, 8 km               | How long the sonar listens for echoes. 8 km means about 11 s between pings.                           |
| Auto ping | Echo Time, 15, 30, 60 s     | Pings again on its own at that interval. Never faster than the echoes can come back.                  |

Why it works: [[science: Spreading and Absorption]]

### Narrowband: Identifying a Contact

**LOFAR shows a contact's machinery hums; DEMON shows its propeller beat.**

[[figure: lofar | Drawn live by the game: LOFAR listening toward a fishing boat closing from 3 km to 2 km away (newest at the top). Three steady lines stand out from the noise and brighten as it nears: its propeller's blade rate near 16 Hz, its 50 Hz generator and its diesel engine's firing rate near 76 Hz.]]

[[figure: demon | DEMON on the same boat: the shaft rate line near 3.9 Hz and the blade rate line near 15.6 Hz. 15.6 ÷ 3.9 = 4, so it has a 4-bladed propeller.]]

- The narrowband tab listens on the waterfall cursor bearing, or on your listening sector.
- **LOFAR (0-250 Hz)** shows machinery hums as thin steady lines: generators, pumps, engines. Each kind of vessel has its own set, like a fingerprint.
- **DEMON (0-30 Hz)** shows how fast the noise pulses with the propeller. The strongest line is the blade rate; a weaker line to its left is the shaft rate. Blade rate ÷ shaft rate = number of blades.
- **Raw / Evened** (LOFAR): a loud ship's hiss brightens every pitch at once. **Evened**, the normal setting, takes that background away so the lines stand out. **Raw** shows the sound as received, so you can see how loud the hiss is.
- **Gain** darkens or brightens the picture; **Contrast** sets how quickly it goes from dark to bright. **Reset** puts them back. They change only the picture, not what the sonar hears.
- A quiet vessel on the same bearing as a loud ship can still be hidden by the ship's hiss, whatever the settings.
- Click a line to read its pitch.
- Lines slide right while a contact closes on you and left as it moves away (Doppler).
- **New Contact on This Bearing** starts tracking what you're listening to.
- Compare what you see with the **Database** (or I): its **Ships** page lists the tones and propeller ranges of each class of vessel, and its **Sea Life** page says what each animal looks like. A small **?** there marks a value the game assumes.

Why it works: [[science: LOFAR: Reading Machinery Tones]] [[science: DEMON: Reading the Propeller]] [[science: Doppler]]

### Fathometer and Depth

**Measured depth should equal chart depth plus tide; if not, check your position.**

[[figure: fathometer | Drawn live by the game: 5 minutes at 8 knots over an undersea ridge. The seafloor rises from about 400 m to 150 m and falls away again; the dashed line is your keel.]]

- **Turn Fathometer On** to ping straight down every 2 s. It's quiet, but someone close could hear it.
- Its ping spreads in a **30° cone**, so it hears a circle of seafloor about half as wide as the water under you (100 m of water: a circle about 54 m across). It shows the **nearest** echo in that circle, like a real echo sounder: on a slope it reads the shallow side, and a rock or wreck just off to one side shows up before you're over it.
- The trace shows the seafloor under you over the last 5 minutes, with your keel as a dashed line.
- **Water depth (measured)** = keel depth + water under the keel.
- **Chart depth here** is what the chart says at your estimated position, measured from low water. **Chart + tide** should match the measured depth. If it doesn't, you're not where you think you are, or the chart is wrong.

Why it works: [[science: Pressure and Depth]] [[science: Tides and Currents]]

### Water Probes

**Launch a probe to find out how deep the layer is, here and now.**

- **Launch Temperature Probe** measures temperature down to 760 m and works out sound speed from it. **Launch Sound-Speed Probe** measures sound speed itself, down to 850 m, but you carry fewer. The buttons show how many are left.
- The probe first floats up to the surface, then sinks and draws its line on the graph. That takes 2 to 3 minutes. Only one can be in the water at a time.
- **Finding the layer:** depth runs down the side. From the surface the sound-speed line creeps to the right, then turns back sharply to the left. That turning point is the layer. **Top 200 m** gives a closer look.
- **Click the graph** to put your layer mark there. The game never marks the layer for you. Under the graph you can see how far above or below your mark you are.
- **Solid or dashed:** a solid line was **measured** by the probe. A dashed line was **calculated**: a temperature probe measures only temperature, so its sound speed is worked out from that. The key in the corner of the graph lists each probe.
- Old probes stay on the graph as faint lines, and the chart shows where you launched each one (P1, P2...). **Taken** says how old and how far away the reading is: the layer changes with time and place.
- If a probe hits the seafloor it stops there, which also tells you how deep the water is.

Why it works: [[science: Water Probes and Sound Speed Profiles]] [[science: Layers in the Water]]

### The Chart and Reporting

**The chart shows where you think you are, never where you really are.**

- The chart shows the charted seafloor, your **estimated** position and track, and your bearing lines. It never shows your true position, other vessels, or anything uncharted.
- The **Chart** tab has a bigger chart with a 1 km grid, and labels each bearing line with its bearing and time.
- **Click the chart** to place the report pin (or pin an echo from the scope). **Report Contact at Pin** sends your report. **Clear Pin** removes it.
- A report close enough to the target wins the mission. The briefing says how close.
- Your contacts show on both charts: the latest bearing line (dashed once the tracker has lost it), and, once you've worked one out on the Plot tab, the contact's position and a short line along its course.

### The Chart: Plotting Marks and a Search Area

**Mark fixes, estimated positions, suspected objects and your search area, as navigators do.**

The tool buttons on the Chart tab decide what a click on the big chart does. Each mark is labelled with the mission time in four digits, as real navigators do.

| Tool        | What a Click Does                                                                           |
| ----------- | ------------------------------------------------------------------------------------------- |
| Pin         | Places the report pin (the normal click).                                                   |
| Fix ◯       | A circle: a position you're sure of, for example from a depth that matched the chart.       |
| DR ◠        | A half circle: a dead-reckoning position. **Plot DR Now** puts one where you think you are. |
| EP ▢        | A square: an estimated position, DR corrected by what else you know.                        |
| Object ✕    | A cross for a suspected object, with the words in **Object note** beside it.                |
| Search Area | Adds a corner. After three or more, **Finish Area** closes it.                              |
| Move        | Click a mark to pick it up, then click where it should go.                                  |
| Erase       | Removes the mark or search-area corner you click.                                           |

Marks show on the small chart too. They last until you change mission or close the page: nothing is saved.

### Contacts: Your Contact Log

**Start a contact, and a tracker follows its bearing for you.**

- Start a contact with **New Contact** (or T) on the waterfall, or **New Contact on This Bearing** on the narrowband tab. It gets the next name: S-1, S-2 and so on.
- A tracker then follows the trace on its own and records a bearing every sweep. If the trace fades for a minute, the contact is marked **lost**.
- Open the log with **Contacts** at the top of the side panel. For each contact you can:
  - pick its **classification** (Merchant, Container ship, Ferry, Fishing, Submarine, Biologic, False contact or Unknown);
  - **Plot** it on the Plot tab;
  - **Stop** tracking it, or **Remove** it;
  - after it's lost, click its trace on the waterfall and press **Track Picked Contact Here** to pick it up again.
- Click a row to pick the contact. It's drawn brighter on the charts.

### Plot: Finding Range, Course and Speed

**Move the sliders until the line runs through the bearing dots; you need two legs for range.**

The Plot tab helps you do target motion analysis (see _Finding Range by Listening (TMA)_ under Running a Sub and a Mission).

- Pick a contact. The plot shows its bearings over time: dots are what you heard, newest at the top.
- Set a **solution**: the range now, and the contact's course and speed. The line shows the bearings that solution would give. **From Newest Bearing** starts again from the latest bearing.
- **Fit** tells you how far, on average, your line misses the dots. Move the sliders until the line runs through the dots.
- **Legs** counts how many steady courses you've held while tracking. With one leg, many different solutions fit equally well, so range can't be known. Turn at least 20° and hold the new course for a few minutes.
- **Use This Solution** draws the contact on the charts. It's drawn solid once the fit is within 1.5° over two or more legs, dotted before that.

Why it works: [[science: Bearings-Only Ranging]]

### The Debrief

**After a mission, see what was really there next to what you thought.**

When you finish the mission, or end it from the **Briefing**, the Debrief shows what really happened.

- **True Map** shows the real seafloor, rocks missing from your chart, wrecks, every vessel's real track, sea life and rain showers. Tick **Bottom types** to colour the seafloor mud, sand or rock. Your own plot is drawn faintly on top, so you can see how far off it was. Ships beyond the operating area are shown at its edge.
- **Your Chart** shows only what you had: the chart, where you thought you were, your bearing lines, contacts, marks and reports.
- **Your Contacts** lists each contact, what you called it, and which vessel or animal it really was.
- The **timeline** replays the mission: drag it, or press **Play** (30×, 60× or 120× speed).
- Nothing is saved. **Play Again** starts the same mission with the same conditions.

### Sound

**Turn the sound on and listen with headphones: you hear what the sonar hears.**

- Press **Turn Sound On**. Headphones are best. The lamp beside it lights when sound is on.
- **Beam** listens on the waterfall cursor bearing or your listening sector. **All Round** listens in every direction at once.
- Everything you hear is made live from the simulation: sea hiss, machinery hums, propeller beat and pings with echoes at their real travel time.
- Machinery hums are played two octaves higher than real, so ordinary speakers can reproduce them. Whales are played at their real pitch.
- Speed up and your own noise drowns everything else.
- Rain overhead makes the hiss louder too. Whales sound as separate notes; fish patter and shrimp crackle.

Why it works: [[science: Where Ship Noise Comes From]]

### Time Controls

**Speed time up for long transits; slow down when something appears.**

- **Pause** (or Space, Num .) freezes the game. The clock shows mission time: note it whenever you change course or speed, or mark a bearing, because dead reckoning and range-finding both depend on knowing when things happened.
- **1×, 4×, 8×, 16×** speed up time for long transits. Slow down again when something interesting appears: at 16× a contact can cross the waterfall before you notice it.

### Keyboard

**Every action has a key for each hand and on the number pad; Esc opens the menu.**

All the key sets work at once, so there's nothing to set up. Keep your left hand on W A S D and the mouse in your right, or your right hand on I J K L and the mouse in your left, or play from the number pad alone. Keys go by where they sit on the keyboard: on a French, German or other layout, press the keys in the same places (US letters shown). **Esc** opens a menu with this same list (Controls).

| Action                              | Left Hand | Right Hand | Number Pad | Also           |
| ----------------------------------- | --------- | ---------- | ---------- | -------------- |
| Engine Order Up / Down              | W / S     | I / K      | Num 8 / 2  | ↑ / ↓          |
| Course 5° Left / Right              | A / D     | J / L      | Num 4 / 6  | ← / →          |
| Depth Order 10 m Shallower / Deeper | R / F     | Y / H      | Num 9 / 3  | Page Up / Down |
| Sonar Cursor 1° Left / Right        | Q / E     | U / O      | Num 7 / 1  |                |
| Rudder 5° Left / Right              | Z / C     | M / .      |            |                |
| Keyboard Pointer On/Off             | X         | ,          | Num /      |                |
| Ping                                | G         | ;          | Num 5      |                |
| Mark Bearing                        | T         | P          | Num 0      |                |
| New Contact on the Sonar Cursor     | B         | N          | Num Enter  |                |
| Next Display Tab                    | V         | /          | Num +      |                |
| Display Tabs 1 to 8                 |           |            |            | 1 to 8         |
| Pause / Carry On                    |           |            | Num .      | Space          |
| Menu / Close a Window               |           |            | Num −      | Esc            |

### One-Handed and Keyboard-Only Play

**The whole game works from the keyboard alone, with one hand.**

- **No mouse needed.** In a window (Briefing, Missions, Manual, Database, Settings, the Esc menu, Debrief), the direction keys move between its buttons and **T**, **P** or **Num 0** presses the one picked. Tab and Enter work as on any web page.
- **The keyboard pointer** (X, comma or Num /) is a crosshair for everything a mouse click does: place chart marks and the report pin, pick an echo on the scope, set the narrowband frequency cursor, press any button. The direction keys move it (hold for faster), **T**, **P** or **Num 0** clicks, **Esc** puts it away.
- **Nothing needs two keys at once, a key held down, or quick timing.** Holding a key only repeats a step you could press again. Pause, or slow time down, whenever you need to.
- **Keyboard Shortcuts: Off** (Settings) turns every game key off except Esc, for speech-control software that might "type" letters by accident.
- **Ignore Held Keys: On** (Settings) counts each press once however long it's held, which helps with tremors.
- These switches last until you close the tab: the game saves nothing on your computer.
- Number pad keys work with Num Lock on or off. On a laptop without one, use the left- or right-hand set.

### The Operating Area

**You can't leave the square area; you're warned before the edge.**

- Each mission takes place in a square area, like the patrol areas real submarines are assigned. It is 24 km across, or 48 km on a Large random map.
- You're warned 2 km and 1 km before the edge, and you can't cross it. Other ships can.
- If you run aground, order a shallower depth to float free. On an island's shore there is no water to rise into, so the crew stops and backs out by itself, for at least 600 m. Then turn away before you go ahead again.

## Running a Sub and a Mission

These are the habits real submarine crews build. The game rewards them for the same reasons the sea does.

### Build a Picture, Then Check It

**Never trust one clue: cross-check every display against the others.**

- You never see the truth. You build a best guess from many sources and keep testing it.
- Cross-check every clue: a bearing on the waterfall, a set of tones on narrowband, an echo on the scope, a depth on the fathometer, a line on the chart.
- When two sources disagree, one of your assumptions is wrong. Find out which before acting.
- Write things down: marks on the chart, the time of each change. A picture you can't remember is no picture.

### Dead Reckoning

**Your position is a guess from speed, heading and time, and it drifts.**

1. Start from a known point.
2. Each time you change course or speed, note the time, heading and speed.
3. Distance = speed × time. Plot each leg from where the last one ended.
4. Expect drift. Currents push you off your plotted track, and the error grows the longer you go without a check.
5. The current isn't the same everywhere. It is usually weaker deeper down, and can change within a few kilometres, so a drift you worked out in one place may not hold in the next.

The game keeps the dead-reckoning plot for you: it's your estimated position on the chart. It can't sense the current, so it drifts from the truth just as a real one does.

Why it works: [[science: Tides and Currents]]

### Checking Your Position

**Compare measured depth and pinged features with the chart.**

- **Compare depths.** Measured water depth should match chart depth plus tide. Crossing a ridge, canyon or slope gives a depth pattern you can match to the chart.
- **Ping a charted feature.** The bearing and range of a seamount, ridge or island should match the chart from where you think you are. **Identifying Islands** has the steps.
- **Trust measurements over the chart.** Charts come from old surveys and miss things. The fathometer measures what is really under you.
- **Satellite fix:** at periscope depth, raising a mast gives an exact position, at the risk of being seen. **(not in the game yet)**

Why it works: [[science: Tides and Currents]]

### Staying Quiet

**Slow, deep and steady is quiet.**

Other ships hear you the same way you hear them.

- **Go slow.** Noise rises with speed, and fast water over your sonar deafens you too.
- **Avoid cavitation.** Watch the cavitation lamp. Go deeper if you need to go faster quietly.
- **Avoid sudden noises.** Hard rudder, sudden speed changes and pings are short, loud sounds that are easy to notice.
- **Use the layer.** Below it you're much harder to hear from above it.
- **Use terrain.** A ridge between you and a listener blocks your sound, and theirs. Some sound still bends over the crest, so a ridge level with you hides less than one towering above you. An island hides far more than a ridge, because no sound passes over land.
- **Remember it works both ways.** A quiet bearing with an island on it may only mean that you can't hear past the island. Sail round until you can.

Why it works: [[science: Where Ship Noise Comes From]] [[science: How Sound Bends]] [[science: Islands]]

### Using the Layer

**The layer changes what you can hear more than almost anything else.**

- **Find it first.** Launch a water probe when you arrive, and again if you've travelled far or hours have passed. At least 100 m below the layer is a good place to listen for a deep contact.
- Above the layer you hear surface ships and shallow contacts well.
- Below it you're harder to hear from above, and you may hear deep contacts better.
- **When a contact fades, first ask: did I change depth?** Crossing the layer changes what you can hear more than almost anything else.
- A surface ship is always above the layer. If one fades while you stay on the same side, something else changed: its range, terrain in the way, or its own speed.

Why it works: [[science: Layers in the Water]] [[science: How Sound Bends]] [[science: Water Probes and Sound Speed Profiles]]

### Searching

**Listen first, clear your baffles, and try both sides of the layer.**

- **Listen first.** Passive sonar costs nothing and gives nothing away.
- **Clear your baffles.** You're deaf behind you, so turn now and then to listen there. A turn of 30-60° for a few minutes is enough.
- **Sprint and drift.** To cover distance, go fast for a while, then slow right down to listen. Searching while fast mostly hears your own noise.
- **Try both sides of the layer.** If the waterfall is empty, the contact may be on the other side. Change depth and listen again.
- **Search where targets are likely:** shipping lanes, near features, along the bottom of a channel.

Why it works: [[science: Arrays, Beams and Baffles]] [[science: Layers in the Water]]

### Using the Towed Array

**Stream it early, go slow, turn on purpose.**

- **Stream it before you need it,** on a steady course at 4 knots or so.
- **Put it below the layer** if that's where the contact may be. The array rides at the depth you passed through, so it follows you down.
- **Plan your turns.** Write down both bearings first, turn, wait until the array is straight, then see which streak stayed. That turn also gives you the second leg you need to find range.
- **Keep contacts off to the side.** The array hears bearings most sharply at right angles to itself.
- **Use the hull array while the towed one is bent.** It works through any turn.
- It has no baffles, so it also hears what is following you.

Why it works: [[science: Towed Arrays]] [[science: Bearings-Only Ranging]]

### Reading the Waterfall

**A straight line holds its bearing; a leaning line is moving across you.**

The waterfall shows _where_ a sound comes from. Time runs down the screen, so each contact draws a line.

- **A straight up-and-down line** is a contact holding the same bearing. It may be heading straight toward or away from you, or be far away.
- **A line that leans sideways** is a contact whose bearing is changing. The more it leans, the faster the bearing is changing, which usually means it's close or crossing fast.
- **A line that fades** may mean a longer range, a quieter target, terrain in the way, or the layer between you.
- **A brief bright smear across many bearings** is a short loud sound: a ping, cavitation starting, or a transient such as a hatch or a dropped tool.

Why it works: [[science: Arrays, Beams and Baffles]]

### Reading the Narrowband Display

**Each vessel has its own set of tones, and Doppler shifts them as it moves.**

Narrowband tells you _what_ is making a sound.

- Thin, steady lines are machinery tones, like a fingerprint. Compare the set with what you know about each kind of vessel.
- Two contacts on the same bearing can be told apart by their different sets of tones.
- Tones drifting up mean the contact is closing on you faster; drifting down, it's closing more slowly or opening.
- A quick drop in all of a contact's tones means it has just passed its closest point to you.
- On DEMON, the shaft rate and blade count, together with what you know about the vessel's propeller, give an estimated speed.

Why it works: [[science: LOFAR: Reading Machinery Tones]] [[science: DEMON: Reading the Propeller]] [[science: Doppler]]

### Telling Sea Life from Ships

**Animals have no propeller: no DEMON line means it may be alive.**

Mission 3 has whales, fish and shrimp in the water. They show on the sonar like any other sound.

| Sound           | Waterfall                             | LOFAR                                      | What Gives It Away                                |
| --------------- | ------------------------------------- | ------------------------------------------ | ------------------------------------------------- |
| Humpback whale  | A steady, bright streak like a ship's | Short marks at changing pitches, repeating | By ear or on LOFAR: separate notes                |
| Fin whale       | Nothing                               | A dash near 20 Hz every 14.5 seconds       | A line on LOFAR with no streak to match it        |
| Fish chorus     | A wide but dim smudge                 | Nothing                                    | Grows after sunset and fades later in the evening |
| Snapping shrimp | A wide band that never fades          | Nothing                                    | Sits over a shallow bank on the chart             |

- **Check DEMON first.** A ship's propeller gives a shaft line and a blade line. An animal gives neither.
- **A very loud sound leaks into other bearings.** A whale's notes or the fin whale's 20 Hz dash can show on LOFAR wherever you listen. Turn the beam until they're brightest to find where they come from.
- **The waterfall alone can't name a whale.** Each line adds up 2 seconds of sound, so the gaps between its notes don't show. Listen, or train Narrowband on it.
- **Width alone can't name a ship.** A loud ship makes a wide streak too. Wide _and dim_ is a crowd of animals.
- **A smudge can hide a ship behind it.** Move, so the ship and the smudge are on different bearings.
- **Whales and fish echo a ping too.** A whale is one blip, like a small submarine; a school is a faint, wide patch at most, and the haze of the sea-life layer can hide it. An echo alone doesn't make it a submarine: listen on that bearing before you decide.
- On the towed array, sea life shows on both sides like everything else.
- Set the contact's classification to **Biologic**.

Why it works: [[science: Voices in the Sea]] [[science: DEMON: Reading the Propeller]]

### Handling a Contact

**Detect, classify, localize, track: every contact, every time.**

Crews work every contact through the same steps:

1. **Detect:** something on the waterfall. Note the bearing and time.
2. **Classify:** what is it? Use narrowband tones, propeller beat and how it moves. Merchant, fishing boat, submarine, sea life or nothing?
3. **Localize:** where is it? Work out range from bearings over time, or ping if you can afford to.
4. **Track:** keep updating course, speed and range, and notice when it changes.

Real crews give every contact a name (in many navies, "Sierra" plus a number for a sonar contact) and keep a log. The game names contacts S-1, S-2 and so on, in the **Contacts** log.

### Finding Range by Listening (TMA)

**Bearings over time plus a turn of your own give range, course and speed.**

Passive sonar gives a direction, not a distance. Target motion analysis (TMA) works out range, course and speed from bearings taken over time.

1. **Hold a steady leg.** Keep course and speed steady for a few minutes and mark the bearing regularly.
2. **Turn.** Start a second leg on a different course and keep marking. Without a change in your own motion, range can't be solved.
3. **Add sound clues.** Doppler hints whether it's closing or opening. DEMON gives a speed estimate from the shaft rate.
4. **Fit a track.** Find the straight-line track whose bearings would match every mark at the time it was taken.
5. **Keep checking.** If new bearings stop fitting, the contact has probably turned. Start again.

Bearing lines from a moving contact don't cross at one point. Crossing lines only work well for a slow or nearly stationary contact. Use the **Plot** tab to fit a track to a tracked contact's bearings.

Why it works: [[science: Bearings-Only Ranging]] [[science: Doppler]]

### When to Ping

**Ping only when being heard matters less than the answer.**

- A ping gives range and bearing at once, and finds silent objects like wrecks.
- But anyone listening hears it, usually from farther away than you can get an echo back. It tells them you're there and roughly where.
- **Ping when** the target is silent, when nobody is listening, or when you need a range right now and being heard no longer matters.
- **Keep it short:** a narrow beam aimed at the bearing you care about, the lowest power that does the job.

Why it works: [[science: The Sonar Equations]]

### Searching with Active Sonar

**Sweep wide with low pitch, then sharpen with high pitch.**

- **Sweep, then sharpen.** Cover a wide area with the low pitch first, then switch to the high pitch to see the shape of anything interesting.
- **Compare echoes with the chart.** Something sharp where the chart shows flat seafloor is uncharted. It may be a rock, or it may be what you're hunting.
- **Look again from another side.** A rock looks about the same from every direction; a ship's hull flashes brightest when you see its side square-on.

Why it works: [[science: Echoes: What Active Sonar Sees]] [[science: Spreading and Absorption]]

### Identifying Islands

**A bright slope that stops at an edge, with solid black behind it, is land or a high hill. The chart tells you which.**

[[figure: island | Drawn live by the game in a made-up sea: one low-pitch ping from 60 m deep, 4 km range, with a small island to the north-east. The dashed line is its true coast, drawn on for this picture only; your scope never shows it. The echoes stop close to the near shore. The black covers the land and the water hidden behind it.]]

**What to look for on the scope**

- **A brighter slope.** The seafloor climbing toward an island faces you, so it returns more sound than flat seafloor at the same distance.
- **An edge.** The echoes stop at the shore, or a little short of it. That edge is the nearest thing to a coastline you will see.
- **Black behind.** No sound passes through land, so nothing comes back from beyond it. The black is wider than the island, because the shallows round it swallow sound too.

**Is it an island or an undersea hill?**

A hill that rises higher than you also leaves black behind it. To tell them apart:

1. **Look at the chart.** On random maps every island is on it, with its coastline.
2. **Go shallower and ping again.** Behind a hill whose top is now below you, haze starts to fill the black. Behind an island it stays black, and so it does behind a hill that almost reaches the surface.

**Which settings to use**

- **Low pitch first.** High pitch may fade before it reaches the shore: in the picture's sea it loses most of the slope beyond about 1 km.
- **Shallow is better.** On four test maps, pinging from 25 m deep put the edge within about 50 m of the shore. From 100 m deep it could stop anywhere from close in to more than a kilometre short, because less sound reaches the shallows.

**Use the island to check your position**

1. Click the edge on the scope where it is nearest to you, then press **Pin Here on Chart**.
2. On the **Chart** tab, compare the pin with the island's coast on the same bearing.
3. If the pin is on the coast, your estimated position is good. If it is well off, your position is wrong by about the same distance, the opposite way. A pin 500 m east of the coast means that you are really about 500 m west of where the chart shows you.
4. Do this from as shallow as you safely can. From deep, the edge can be short of the shore, which looks like a position error and isn't.

**Other signs of an island**

- **Passive sonar:** a stretch of bearings that stays quiet, where ships fade as they pass behind it.
- **Fathometer:** the depth keeps falling as you approach. Turn away before the shallows; your keel is 6 m below the depth gauge's reading.

Why it works: [[science: Islands]] [[science: Echoes: What Active Sonar Sees]]

### Keeping the Ship Safe

**Watch the water under your keel and leave a margin.**

- **Watch the water under your keel**, especially on unfamiliar ground. Uncharted rocks show up on the fathometer before they hit you.
- **Keep a margin.** Your keel is 6 m below the depth gauge's reading.
- **Slow down near the seafloor.** Planes and rudder take time to swing; a fast ship covers a lot of ground while they move.
- **Know your area.** Stay clear of the operating area's edge.

Why it works: [[science: Pressure and Depth]]

### Running a Mission

**Plan, transit, search, close in, report.**

1. **Plan.** Read the briefing. Look at the chart: where's the target likely to be, where are the hazards, where's the layer?
2. **Transit.** Move toward the area at a sensible speed, clearing baffles and checking position as you go.
3. **Search.** Slow down. Listen, then ping only if the job needs it.
4. **Close in.** Build the picture: classify, localize, track.
5. **Report** when you're confident. A report too far from the truth doesn't count.

### Quick Hints

**Short reminders worth keeping in mind.**

- Doppler doesn't tell you a contact's speed. It hints whether it's closing or opening.
- A quick drop in a contact's tones means it just passed its closest point to you.
- Bearing lines from a moving contact don't cross at one point. Find the track that fits them all.
- One leg is never enough. Turn to find range.
- A fading contact may mean _you_ changed depth.
- If every contact fades at once, look for rain on the ship's condition strip. Showers pass.
- No DEMON line? It may be an animal.
- The layer bends sound; it isn't a wall. Some sound always leaks through.
- Cavitation bubbles are water boiling from low pressure. Go deeper to go faster quietly.
- Every ping is heard farther away than its echo comes back.
- Silent things like wrecks need active sonar. Noisy things are found by listening.
- Charts can be wrong. Trust your fathometer, then check.
- Clear your baffles: turn now and then to listen behind you.
- Heard on the towed array but not the hull array? The contact may be far away: the towed array is longer and trails away from your own noise.
- The towed array can't tell left from right until you turn.

## The Real Science

The game simulates real ocean physics, simplified and sped up for play. This section explains the science so you know _why_ the displays look the way they do. Where the game simplifies something, the topic says so.

### Sound in the Sea

**Sound is the only thing that travels far underwater, so submarines see with their ears.**

- Light and radio waves die out within metres to tens of metres in seawater. Sound travels kilometres, sometimes thousands of kilometres. That's why submarines see with their ears.[^urick-1983]
- Sound is a pressure wave: water is squeezed and stretched very slightly as the wave passes.
- **Frequency** (pitch) is how many waves pass each second, in hertz (Hz). 1 kHz = 1,000 Hz. Low frequencies travel farther; high frequencies carry finer detail.
- Sound travels about 1,500 m/s in seawater, roughly four and a half times faster than in air.[^dosits-speed-tutorial]

### Decibels

**Every +10 dB is ten times the power.**

- Sound levels are measured in decibels (dB), a scale that counts ratios instead of amounts.
- **+3 dB** doubles the sound power. **+10 dB** is ten times the power. **+20 dB** is a hundred times.
- Underwater levels are measured against 1 micropascal (dB re 1 µPa). Levels in air use a different reference, so an underwater "160 dB" can't be compared directly with a "160 dB" in air.[^urick-1983]
- Sonar work is mostly adding and subtracting decibels: how loud the source is, how much is lost on the way, how much noise is in the background.

### The Speed of Sound

**Warmer, saltier or deeper water carries sound faster.**

[[figure: sound-speed | Drawn live by the game (the same chart as its testing tools): temperature, salinity and sound speed against depth in the water of Missions 1 and 2. The dashed line is the layer depth; the dot is a sub at 60 m, just above it. Below the layer the temperature drops (the thermocline) and sound slows.]]

Sound speed in seawater depends on three things:[^dosits-speed-tutorial]

| Factor           | Effect on Sound Speed                                                     |
| ---------------- | ------------------------------------------------------------------------- |
| Temperature      | About +4 m/s per 1 °C warmer. The biggest effect near the surface.        |
| Salinity         | About +1.4 m/s per unit of salinity. Usually small in the open ocean.     |
| Pressure (depth) | About +17 m/s per 1,000 m deeper. The biggest effect in deep, cold water. |

How it changes as you go down:

1. **Near the surface:** warm water, so sound is fast.
2. **Going down:** the water cools, so sound slows.
3. **Deeper still:** temperature stops changing and pressure takes over, so sound speeds up again.
4. **The slowest point** is at about 1,000 m in mid-latitudes.[^dosits-speed-tutorial]

The game works out sound speed at every depth with the Mackenzie (1981) equation that oceanographers use.[^mackenzie-1981][^npl-sound-speed]

### Layers in the Water

**The sea is layered by temperature, and the layers steer sound.**

- **Mixed layer:** the top tens to hundreds of metres, stirred by wind and waves until its temperature is nearly the same top to bottom.
- **Thermocline:** below it, temperature drops quickly with depth.
- **Deep water:** cold and nearly constant in temperature.
- The bottom of the mixed layer is called **the layer** or **layer depth**. It changes with season, weather and place: deep and well mixed in winter, shallow with a strong thermocline after summer heating.[^stewart-ipo]
- In the game the layer is a little deeper in the east of each area than in the west, and each mission has its own. The wind keeps stirring, so it slowly deepens, by about 4 m an hour. Measure it with a water probe (see Water Probes in How to Play).
- **Afternoon effect:** on sunny days the sun warms the top few metres. Warm water is faster, so near-surface sound bends down instead of staying trapped: the surface duct weakens in the afternoon and returns at night. Every mission starts in the evening, after it has faded.[^urick-1983] **Differs from its source:** the game warms the top 15 m by 0.8 °C, while the source gives 1-2 °C in the top few metres, so the game's warming is milder and spread deeper.[^dosits-history-1930s]
- A throwaway sensor called an expendable bathythermograph (XBT) measures the temperature profile, so a crew knows where the layer is. The next topic explains how.

### Water Probes and Sound Speed Profiles

**A probe falls at a known speed, so the time since it left the surface gives its depth.**

- **From a submarine**, the probe leaves through the signal ejector. A float carries it to the surface and lets it go, and it sinks while sending its readings back along a thin wire.[^lockheed-ssxbt-2013]
- **Temperature probe (XBT):** the submarine version measures temperature down to 760 m.[^lockheed-ssxbt-2013] Sound speed is then worked out from it, assuming ordinary saltiness (the game assumes 35 parts per thousand).
- **Sound-speed probe (XSV):** measures the speed of sound itself. The submarine version reaches 850 m.[^lockheed-ssxbt-2013]
- **Depth comes from a clock.** The probe has no depth sensor. The game uses the published formula: depth = 6.691 t − 0.00225 t², with t in seconds since it left the surface. That takes about 2 minutes to 760 m.[^hanawa-1994][^kizu-2011]
- **Errors:** up to 0.1 °C, 0.25 m/s and 2% of depth.[^lockheed-xbt-xsv-2013] Each probe in the game gets its own small errors inside those limits, so two probes in the same water differ slightly. **Differs from its source:** independent tests quote 0.2 °C and at least 5 m of depth error, so real readings near the surface can be a little worse than the game's.[^kizu-2011]
- **Our guesses:** the float rises at 3 m/s,[?] and the sound-speed probe falls just like the temperature probe.[?] No published figure was found for either.
- Left out: the sound the launch makes, and wires that break early.

### How Sound Bends

**Sound bends toward slower water, which makes ducts and shadow zones.**

[[figure: layer | Traced live by the game's own sound model: a source 30 m deep, inside the mixed layer, sounding at 3.5 kHz across 12 km of 400 m deep sea. Bright is loud, dark is quiet. Above the layer (dashed line) the sound stays trapped and carries far. Below it, a few kilometres out, it is 10-15 dB quieter: the shadow zone.]]

[[figure: deep | The same sound model in 5,000 m of open ocean (a standard deep-sea sound-speed profile, 300 Hz, 100 km across): sound dives, bends back up, and comes back near the surface about 55-60 km away. That's a convergence zone.]]

- Sound bends (refracts) toward water where it travels more slowly, the same way light bends in a lens.[^collins-arc]
- **Surface duct:** in the mixed layer, sound speed rises slightly with depth (pressure), so sound bends back up and gets trapped near the surface. Surface ships and shallow contacts carry far inside it.
- **Shadow zone:** sound that leaves the duct steeply bends down into the thermocline and leaves a region below the layer that it never reaches. A submarine there can be very hard to hear from above. That's why "go below the layer" is a classic tactic.[^collins-arc]
- **Deep sound channel:** sound near the slowest-speed depth (about 1,000 m) bends back toward it from above and below and can travel thousands of kilometres.[^munk-1974]
- **Convergence zones:** in deep ocean, sound that dives deep bends back up and reaches the surface again in rings about 50-70 km away.[^collins-arc]
- **In the game now:** every contact's sound, and every ping, follows real bent paths traced through the water (a few hundred paths at a time, updated as things move).[^jensen-2011][^porter-bucker-1987] The surface duct, shadow zones and sound bending over or under ridges all come out of that.[^itu-r-p526-16] Sound bending over a ridge uses a formula made for radio waves: the same wave physics, but not yet checked against measurements of sound.[?]
- The layer hides sound **at range**. Up close (a kilometre or so) there's still a direct path through it; a few kilometres out, a deep contact may be 5-10 dB quieter to a listener above the layer, or gone.
- Today's mission areas are under 1 km deep, too shallow for convergence zones. The game's physics makes them, though, and they will appear once a deep-water map exists.

### Spreading and Absorption

**Sound weakens with distance, and high pitches weaken fastest.**

[[figure: absorption | Drawn from the game's own formulas: loss with distance from spreading alone (dashed), and with Thorp absorption added at 1, 3.5 and 25 kHz. The low pitches barely notice absorption; at 25 kHz it dominates within a few kilometres.]]

- **Spreading:** sound spreads out over a growing sphere. Every time the distance doubles, the level drops 6 dB (written 20 log r). In shallow water or a duct, sound is trapped between surface and bottom and spreads more slowly (about 3 dB per doubling).[^collins-arc]
- **Absorption:** seawater turns a little sound energy into heat. It's negligible at low frequencies and grows roughly with the square of frequency: about 2 dB per km at 15 kHz, and much more above that.[^collins-arc]
- That's why low-frequency sonar reaches far but sees blurry shapes, and high-frequency sonar sees sharp shapes but only close by. The game's 3.5 kHz and 25 kHz pings show exactly this trade-off.
- The game doesn't pick a spreading rule: it comes out of the traced paths. Close in it's spherical; in shallow water, sound bouncing between surface and seafloor spreads more slowly. Absorption uses Thorp's formula.[^thorp-1967]
- **Differs from its source:** Thorp's formula fades 10-23% more than later measurements at sea (1-10 kHz). Over 24 km that is under 0.3 dB extra at 1-2 kHz, but about 5.4 dB at 10 kHz.[^francois-garrison-1982]

### Bounces off the Seafloor and Surface

**Hard seafloor reflects sound well; mud soaks it up.**

[[figure: bounce | Traced live by the game's own sound model: the same 120 m deep sea twice, with a source 90 m down sounding at 1 kHz across 8 km. Top: over sand. Bottom: over mud. The dashed line is the layer; the thin lines are sound paths bouncing between surface and seafloor. Mud swallows more at every bounce, so 4 km out the sound over mud is about 9 dB quieter.]]

- **Bottom bounce:** a path that hits the seafloor loses some sound into it. How much depends on the material and how steeply it hits.[^tu-delft-seafloor]
  - **Sand** keeps almost all of it at shallow angles (below about 30°), and loses a lot above that.
  - **Mud** is soft and slow and soaks up sound at almost every angle.[^hamilton-1980]
  - **Rock** is hard, but it also carries shear (twisting) waves that steal some energy at moderate angles.[^duncan-2009] The formula the game uses for this hasn't been checked against its original source yet.[?]
- In shallow water a lot of what you hear has bounced off the bottom, sometimes several times. Over a hard bottom, contacts carry farther than over mud.
- **Surface bounce:** the sea surface is almost a perfect mirror in calm weather. Waves scatter the reflection, more at higher pitch and in rougher seas.[^tu-delft-seafloor]

### The Noise of the Sea

**Wind, waves, rain, ships and sea life make a background every contact must beat.**

The sea is never silent. This background noise is what every contact must stand out against.[^dosits-noise-budgets]

| Source                  | Main Frequencies                | Notes                                                                         |
| ----------------------- | ------------------------------- | ----------------------------------------------------------------------------- |
| Distant shipping        | 20-500 Hz                       | The main background at low frequencies in much of the ocean.                  |
| Wind and breaking waves | 500 Hz to 100 kHz               | Rises with wind speed. A storm can add 30 dB or more.                         |
| Rain                    | A few hundred Hz to over 20 kHz | Heavy rain can add up to 35 dB.                                               |
| Sea life                | Varies                          | Whales, snapping shrimp, fish choruses. Can dominate some places and seasons. |

The game models wind noise from a 2021 model built on 291 long ocean recordings, set by the wind speed of each sea state,[^hildebrand-2021] plus the hum of distant shipping.[^wenz-1962]

**Rain** in the game follows a measured rule: the noise at 5 kHz is 42.4 dB plus 15.4 dB for every tenfold rise in rainfall (in millimetres per hour). It is nearly the same at every depth, so diving doesn't help.[^zhao-dasaro-2023] A 30 mm-an-hour downpour straight overhead raises the sea noise in your listening band by 4 to 5 dB at sea state 3. The game holds rain noise level from 1 to 10 kHz; how it falls off below and above that is the game's own choice.[?]

### Voices in the Sea

**Whales sing in notes, fish call in crowds, shrimp crackle without a pause.**

- **Humpback whales** sing for hours, 15-25 m down. A song is made of notes about 1 or 2 seconds long, in patterns that come round every 7-16 seconds.[^mercado-2016] Half the notes are between 169 and 176 dB,[^guazzo-2020] louder than a cargo ship. The game makes up its own notes in that style, and how strong their overtones are.[?]
- **Fin whales** repeat one deep pulse, sweeping between about 15 and 29 Hz, every 14.5 seconds. At about 190 dB, it carries for tens of kilometres.[^garcia-2018]
- **Fish choruses:** large schools call together after dark. Off Western Australia a chorus around 2,200 Hz peaks about 2 hours after sunset and lasts about 2 hours, from small fish 70-160 m down over a 430-490 m seabed.[^mccauley-cato-2016] Choruses can raise the noise of a place by 20 dB or more.[^nrc-2003] **Differs from its source:** the real chorus covered tens of kilometres; the game's school is 2.4 km across, so that it has a bearing.
- **Snapping shrimp** live on the bottom in mild water less than 60 m deep. Each snaps a claw shut so fast that it makes a loud click, strongest at 2-5 kHz.[^dosits-marine-life] A whole bed is about 105 dB in winter and 120 dB in summer, close above it.[^bohnenstiehl-2016]
- **Simplified:** whales in the game never stop for breath.

### Where Ship Noise Comes From

**Machinery hums, propeller blades, rushing water and cavitation.**

- **Machinery:** engines, generators, pumps and gears vibrate the hull and push steady tones into the water. A generator on a 60 Hz electrical system hums at 60 Hz; on a 50 Hz system, at 50 Hz.[^urick-1983]
- **Propeller:** each blade passing makes a pulse. Blade rate = shaft turns per second × number of blades.[^hashmi-raza-2023]
- **Flow noise:** water rushing past the hull. It grows quickly with speed and also deafens your own sonar.[^ross-1976]
- **Cavitation:** above a certain speed, low pressure behind the propeller blades makes the water boil into tiny bubbles that collapse loudly. It's the loudest normal noise a ship makes. Deeper water pushes harder on the blades, so the deeper you are, the faster you can go before cavitation starts.[^ross-1976]
- **How loud, and how it grows with speed:** big merchant ships are far louder than fishing boats, and ships of one type vary by a couple of dB.[^nrc-2003][^mckenna-2012] The game raises propeller and flow noise 60 dB for every tenfold rise in speed, the standard model;[^macgillivray-dejong-2021] measured merchant ships grow a little more slowly than that.[^veirs-2016]
- **Engines and propellers:** the container ship's and the ferry's shaft speeds, blade counts and engine firing rates come from engine makers' data and published ship studies.[^man-2021-engines][^man-2019-feeder][^korlak-2021] The ferry's two shafts turning 1-2% apart is the game's own guess, and so are most of these numbers for the other classes.[?] The Database puts a ? beside each one.
- **Going quiet:** a submarine can shut down machinery it doesn't need, which is called silent running.[^vote-1985] In the game a quiet submarine switches off its pump and its machinery drops 6 dB; the 6 dB is the game's own figure.[?]

### The Sonar Equations

**Hearing something is a sum: loudness, minus losses, minus noise.**

[[figure: sonar-budget | Worked out by the game itself for a stopped fishing boat 4 km away: its source level, minus the loss along the bent paths, plus your sonar's array and processing gains, compared with the background noise. The difference (the signal excess) is how bright it shows on the waterfall.]]

Whether you hear something comes down to one sum:

**Passive:** source level − transmission loss − (background noise − array gain) must beat the detection threshold.

**Active:** source level − 2 × transmission loss + target strength − (background noise − array gain) must beat the detection threshold. The loss counts twice because the sound goes out and comes back.[^urick-1983]

- **Source level:** how loud the target (or your ping) is.
- **Transmission loss:** everything lost on the way: spreading, bending, bounces off the seafloor and surface, ridges in the way, and absorption. The game traces it along real bent paths.
- **Target strength:** how well the target reflects sound.
- **Array gain:** how much your sonar's many hydrophones (underwater microphones) help by listening in one direction.
- The game runs these equations for every contact. The waterfall's brightness is how far a contact beats the background.

### Arrays, Beams and Baffles

**Many hydrophones together listen in one direction, but not behind you.**

[[figure: baffles | Seen from above: your sonar hears all round except the baffles, a 60° arc astern where your own hull and propeller are in the way.]]

- A sonar array is many hydrophones working together. By combining them with tiny time delays, the sonar listens in one direction at a time: a **beam**.[^urick-1983]
- A narrow beam hears less of the background noise, so a faint contact stands out more. Listening over a wide sector lets in more noise, so each contact stands out less.
- The hull array can't hear directly behind the submarine: the hull and the propeller's noise are in the way. That blind area is the **baffles**.
- **Towed array:** a long line of hydrophones trailed far behind the submarine, away from its own noise. It can't tell left from right on its own until the submarine turns. See _Towed Arrays_, next.

### Towed Arrays

**Longer and farther from your own noise, so it hears more; a plain line, so it can't tell left from right.**

- **Length gives gain.** The game's array is 156 m long, the size of a published research array.[^felisberto-jesus-1996] Its beams are 51 × wavelength ÷ length degrees wide, looking straight out to the side.[^barbagelata-2008] By the same rule the hull array's 5° beam is that of a line only 16 m long, so the towed array's gain is 10 log₁₀(156 ÷ 16) = 10 dB more.
- **Beams widen toward the ends.** 30° away from dead ahead or dead astern a beam is twice as wide as out to the side, and right at the ends it is widest of all.[^orfanidis-ewa]
- **Distance keeps your own noise away.** Your noise spreads out on its way down the cable, so a longer cable means less of it at the array.[^barbagelata-2008] The game's cable is 500 m,[?] which takes about 55 dB off.
- **Water rushing past makes its own noise:** about 2 dB more for every knot. In sea trials it was a little above a calm sea's noise (sea state 1) at 15 knots, and much stronger at low pitches.[^beerens-tno]
- **Left or right?** A straight line of hydrophones hears exactly the same from both sides, so a contact and its mirror image look alike until the array points another way.[^barbagelata-2008]
- **Bends make it deaf.** The array follows the ship's track, a delayed copy of its course.[^felisberto-jesus-1996] While it is bent, the hydrophones' signals no longer line up when they are added together. The game adds them up along the array's real curve, so the loss comes from its shape: up to about 20 dB in the middle of a 60° turn, and less at low pitches. Published arrays are useful only while straight.[^barbagelata-2008]
- **Speed limit:** a present-day towed array's maker gives 18 knots.[^general-dynamics-towed]
- **Our guesses:** the winch runs at 2 m/s,[?] and below 2 knots the array droops and hears next to nothing.[?]
- **Simplified:** the array keeps the depth you had when you passed each spot, where a real one also hangs a little lower when slow. Its hydrophones are taken to be close enough together at every pitch. Your listening beam for the narrowband displays and the sound is 5° wide with either array.

### LOFAR: Reading Machinery Tones

**LOFAR splits sound into pitches, so machinery shows as lines.**

- LOFAR (low-frequency analysis and recording) splits the sound from one direction into its individual pitches and plots them over time.[^wikipedia-lofar]
- Broadband noise fills the picture evenly. Steady machinery tones stand out as thin vertical lines.
- Each type of vessel has its own set of lines: 50 or 60 Hz electrical systems, engine firing rates, pumps. Comparing them with known vessels is how a contact is classified.
- A loud ship's hiss would light up the whole picture. Sonar processing compares each pitch with the pitches either side of it and removes that background, which is called **normalization**. The game's **Evened** setting uses a published method, the two-pass split window.[^lampert-2010][^fernandes-2022][^zhu-2021] Its settings (comparing 12 Hz either side, skipping the nearest 1 Hz) are the game's own.[?]
- Normalization changes the picture, not the sound: a tone that is quieter than the hiss covering it stays hidden.
- Real passive-listening software lets the operator set the brightness range of its pitch picture; the game's **Gain** and **Contrast** sliders do the same.[^pamguard-spectrogram]
- The steps on the game's Gain and Contrast sliders are the game's own choice.
- The game's LOFAR covers 0-250 Hz in 0.5 Hz steps. Narrow steps help tones stand out: each time the step is halved, a tone rises 3 dB above the noise, because half as much noise falls in the same step.[^smith-2011]
- Averaging over time doesn't make a tone louder. It makes the background steadier, so a faint line is easier to see. Give a faint line a minute to build up.

### DEMON: Reading the Propeller

**DEMON measures how the noise pulses, which counts shaft turns and blades.**

- DEMON (demodulation of envelope modulation) looks at how the noise _pulses_, not at its pitch.
- A propeller doesn't make a steady hiss: the noise swells each time a blade passes. DEMON measures the rate of that swelling.
- The lowest strong line is the **shaft rate** (turns per second). Lines at whole multiples of it come from the blades. The **blade rate** line divided by the shaft rate gives the number of blades.[^hashmi-raza-2023]
- DEMON fades faster than the waterfall. When a faint ship gets 10 dB fainter, its DEMON lines drop about 20 dB, because DEMON works on the square of the sound.[^zhang-2025][^vishnu-chitre-2017] A louder ship on the same bearing weakens them too.
- With a vessel's known propeller and its shaft rate, you can estimate its speed.
- How strongly the game's DEMON lines show (how deep the pulsing is, and how bright the shaft and blade lines are) is the game's own setting.[?]

### Doppler

**Pitch rises while a contact closes and falls as it opens.**

- When a sound source moves toward you, its waves bunch up and its pitch rises. Moving away, the pitch falls.
- The shift depends on how fast the distance between you is closing or opening, not on the contact's full speed.
- A contact passing by shows its tones sliding down, fastest at its closest point of approach.
- The game shifts every tone by the real Doppler formula, using both your motion and the contact's.[^urick-1983]

### Bearings-Only Ranging

**Bearings alone can't give range until your own boat changes course or speed.**

- A passive bearing says where a sound comes from, not how far away it is.
- While you and the contact both hold steady, many different tracks at different ranges give exactly the same bearings over time.
- Once your own boat manoeuvres, those tracks start to give different bearings, so one fits better than the rest. Tracking theory proves this: without a manoeuvre, range can't be found.[^sonmez-hocaoglu-2020]
- That's why the Plot tab counts your legs and only draws a solution solid after two.

### Echoes: What Active Sonar Sees

**Metal and rock echo strongly; flat sides flash when seen square-on.**

- **Target strength** depends on material, size and angle. Metal reflects strongly; rock well; sand less; mud weakly.
- A flat side seen square-on gives a bright flash (a glint). Seen end-on, the same ship is much fainter.[^urick-1983]
- Anything standing up off the seafloor casts an **acoustic shadow** behind it where the ping can't reach.
- **Ground higher than you echoes too.** Its slope faces you like a wall, so it returns sound all the way up, to the top of a hill or the shore of an island. Beyond that there is only shadow.
- A ping's sound bends through the layers just like a contact's noise, so the ping has shadow zones too: parts of the seafloor that stay dark however hard you ping.
- **Reverberation:** the sea surface, the seafloor and life in the water all scatter some of every ping back. It fills the scope with grainy clutter, strongest close in, and can hide a weak echo.
  - **Bottom:** the seafloor's own echoes, everywhere the ping reaches it.
  - **Surface:** waves echo the ping, more in strong wind.[^chapman-harris-1962]
  - **Volume:** tiny animals with gas-filled swim bladders and other plankton. They gather in a **deep scattering layer**: a few hundred metres down by day, rising near the surface at night.[^dosits-scattering-layers][^smailes-1975] Pings into the layer come back hazier.[^morency-2022] The faint haze outside the layer, how fast haze grows with pitch, and the layer's night depth (80 m) and thickness (100 m) are the game's own choices.[?] The layer rises and sinks at 5 cm a second, the speed measured for a move of about this length, so it takes nearly 2 hours around sunset and sunrise.[^dosits-scattering-layers]
- **Whales echo.** A humpback about 14 m long returns 6 to 8 dB from the side and about -4 dB head-on.[^geoffroy-2016] A submarine in the game returns 10 to 22 dB. The game gives its fin whale the same strength, uses it at both pitches, and doesn't weaken it as the whale dives.[?]
- **Fish schools echo.** One small fish with a swim bladder returns only about -55 dB,[^irigoien-2014] but a dense shoal can hold more than 10 fish in every square metre.[^gong-2010] Together they make a faint patch. **Differs from its source:** the shoal that was counted was herring, a bigger fish; the game puts 10 small fish in each square metre.
- Natural features are rounded and irregular. Long straight edges and right angles usually mean something man-made.

### Pressure and Depth

**Pressure rises one atmosphere every 10 m; the depth gauge reads pressure.**

- Pressure rises by about one atmosphere for every 10 m of seawater. At 250 m it's about 26 times surface pressure.[^noaa-pressure-depth]
- A submarine's depth gauge actually measures pressure and converts it to depth with a standard formula (UNESCO 1983). Real seawater density varies, so the conversion is very slightly off. The game reproduces that small error.[^fofonoff-millard-1983] The seawater density formula it uses for this has no source yet.[?]
- Depth is measured at a fixed point on the hull. The keel sits deeper, which matters near the seafloor.

### The Shape of the Seafloor

**Shelf, slope, plain, hills and mountains each have their own size and steepness.**

Random maps are built from the main kinds of real seafloor:

| Seafloor | What it's like | In the game |
| --- | --- | --- |
| Shelf | The flooded edge of a continent. Almost flat: about a tenth of a degree.[^miracosta-shelf] | Often sand, 100-175 m deep |
| Shelf edge and slope | The shelf ends at about 135 m deep, then drops away at about 4 degrees.[^webb-margins] | Down to 700-1,500 m, or 900-2,400 m on Large maps |
| Submarine canyon | A valley cut into the slope, several kilometres wide.[^harris-macmillan-lawler-2015] | About 1.5-4.5 km wide |
| Seamount | An old volcano. Bell-shaped, steepest at about 14 degrees.[^gevorgian-2023] | 420-2,500 m high |
| Ridge | A mountain chain more than 1,000 m high.[^chamberlin-seafloor] | Crosses the map, with a lower pass |
| Abyssal hills | Rough, deep seafloor with hills 300-1,000 m high.[^chamberlin-seafloor] | 2,000-3,200 m deep |

A Standard map has one of these. A Large map joins two that are found side by side: a shelf that runs down to the deep sea, banks beside a drop-off, a chain of seamounts over hills, or a ridge with seamounts beside it. Which ones are joined is the game's own choice.[?]

**Differs from its source:** real deep seafloor often lies deeper than on these maps. The depths of the deep plains, and of the deep shelf some maps use, are the game's own choice.[?]

**The water** follows the season. At mid-latitudes the stirred top layer is about 20 m deep in summer and 150 m in winter.[^deboyer-montegut-2004] The surface is 8 to 15 °C warmer in summer than in winter.[^webb-temperature] How deep the thermocline reaches, and how cold it is there, are the game's own estimates.[?]

**Traffic** differs by type. Cargo ships hold a steady lane. Fishing boats tow slowly, at 2.5 to 5.5 knots for a trawler, and some lie almost still while they work their gear.[^desouza-2016] How many ships and animals a map has is the game's own choice.[?]

### Islands

**An island is a wall to sound. Behind it lies a quiet shadow, with a little sound bending in round the ends.**

About half of Large random maps have islands; how often, and how many, is the game's own choice.[?] There are two sorts:

| Island | Where it stands | In the game |
| --- | --- | --- |
| Shelf island | On a shallow shelf, on the land side of its edge | One to three, low, 0.8-5 km across |
| Volcanic island | A volcano that grew out of deep water | One, higher, 1.4-6 km across |

- **Small ones are common.** Of about 85,000 islands on one list, more than three quarters are smaller than 1 square kilometre.[^weigelt-2013] Here too small ones come up more often.
- **A shelf rings the coast.** Round Santa Maria in the Azores it is 0.6 to 8.7 km wide, and its edge lies 50 to 170 m deep.[^ricchi-2020] The game's are at most 3.5 km wide.
- **Then it drops away.** Over 47 volcanic islands the slope under water averages 2.7 to 10.9 degrees, and the land 4.3 to 13.1.[^klein-2023] The game uses 5.7 to 10.9 under water. How low shelf islands lie is its own choice.[?]
- **Sound can't pass through land.** Ships, pings and echoes all stop at the shore, so a ship behind an island can't be heard straight through it.
- **Some sound bends round the ends.** This was measured at sea, round a real island.[^lin-2022] Low notes bend further than high ones, and the shadow is weakest near its edges. The game works out how much with the same edge rule as for a ridge, laid on its side.[^itu-r-p526-16]
- **Ships steer round islands.** A shipping lane bends to pass one in deep water, and whales and fish stay clear of the shallows.

**Left out:** sloping seafloor also turns sound sideways, away from the shore.[^lin-2022] The game's sound bends up and down, and round an island's ends, but not sideways over a slope.

### How Charts Are Made

**A chart is a set of measured depths joined up by guesswork.**

- For most of history, surveyors measured depth one spot at a time: first with a weighted line, later with an echo sounder looking straight down. Both left gaps between the survey ship's lines.[^noaa-survey-age-2015]
- Many charts still mix old and new surveys, so one part can be far better than another.[^noaa-survey-age-2015]
- An international standard says how far apart the lines may be. In its 1998 edition, offshore lines could be 4 times the water depth apart, with positions good to 150 m plus 5% of the depth.[^iho-s44-1998]
- On random maps the game does the same. A pretend survey ship runs its lines over the hidden seafloor, with errors of that size, and your chart is drawn only from what it measured. In hand-built missions the chart is the true seafloor with some rocks left out.

**Differs from its source:** lines on random maps are never more than 2.5 km apart, even in deep water where the standard allows more.

### Tides and Currents

**Real water depth is chart depth plus tide, and currents push you off your plot.**

- The sea surface rises and falls with the tide, twice a day in most places. The main lunar tide repeats every 12.42 hours.
- Charts give depths at a low-water level called the **chart datum**. Real water depth = chart depth + the current height of the tide.[^noaa-tidal-datums]
- **Currents** carry the whole submarine with them. Your speed log measures speed through the water, not over the ground, so a current pushes you off your plotted position without any instrument noticing.
- **Currents change with place.** Slowly turning eddies from a few hundred metres to 10 km across are common in the upper ocean,[^mcwilliams-2016] so the current here may not be the current over there.
- **Currents change with depth.** Wind drags the surface along, 45° to the right of the wind in the northern half of the world. Each slice of water below turns further right and moves more slowly, until the drag is gone.[^stewart-ipo-ekman] In a moderate breeze that takes about 60 m.
- The game has a 2 m tide. Missions 1 and 2 have one steady current. Mission 3 and the random maps have a current that fades with depth and wind drift, and often an eddy; the eddy's shape and speed, and how fast the current fades, are the game's own choices.[?] Tidal currents come later.

### Colours Anyone Can Read

**About 1 man in 12 of European descent sees red and green as nearly the same colour, so the game never relies on colour alone.**

- About 1 in 12 men of European descent (8%), 1 in 20 Asian men and 1 in 25 African men have red-green colour blindness.[^okabe-ito-2008]
- Readable text needs contrast between its brightness and the background's. The web's accessibility standard asks for a contrast ratio of at least 4.5:1 for text and 3:1 for lines and symbols, and 7:1 for its highest level. Every look in the game meets 4.5:1 for text; High Contrast meets 7:1.[^wcag-22]
- The same standard says never to tell things apart by colour alone. On the charts each mark has its own shape, and contacts and vessels carry labels, so they work in every palette, even Grayscale.[^wcag-22]
- **High Contrast** uses Okabe and Ito's colour-blind-safe set: sky blue, bluish green, yellow, vermillion and reddish purple. Each one is made lighter or darker only as far as needed for 7:1 text.[^okabe-ito-2008][^wong-2011]
- Its sonar screens use **cividis**, a dark-blue-to-yellow colour map designed so people with and without red-green colour blindness see it nearly the same way, and so that it brightens evenly.[^nunez-2018]
- To check the palettes, the game's tests simulate how each colour looks with each kind of colour blindness, using a published model of the eye's colour cones. In High Contrast the warning and marker colours stay further apart than in Standard for every kind tested: in dark mode about 3 to 4 times as far for red-green colour blindness.[^machado-2009]

### Bright or Dark Signals

**Real sonar screens can show loud echoes as light or as dark; neither is the "right" way.**

- A sonar screen turns loudness into brightness, and real equipment lets the operator choose which way round. One fish-finder manual offers both: **Inverse** shows weak returns dark and strong returns light, and **Structure ID** shows weak returns light and strong returns dark.[^humminbird-561]
- Marine displays call it a colour inversion: Raymarine's sonar settings have an **Invert colors** option beside the choice of palette.[^raymarine-lighthouse-4]
- The game's Dark Signals runs each palette's sonar colour scale backwards. How loud a sound is never changes, only which way round it is shaded, so pick whichever lets you see faint traces best.

### Under the Ice (not in the game yet)

**Ice adds a rough ceiling, loud noise and no satellite fixes.**

- Ice covers the surface with a rough ceiling. Sound bends up toward the cold surface and scatters off the ice, so it fades faster than in open water.
- Ice keels (ridges of piled ice) can hang down tens of metres. Submarines watch them with upward-looking sonar.
- Moving ice cracks and grinds loudly, especially near ridges and the ice edge. That noise can hide contacts, and it can hide you too.
- Surfacing needs thin ice or open water. Find those spots on the upward-looking sonar before you need them. There are no satellite fixes under the ice, so careful dead reckoning matters even more.

## Sources

Every source behind the game's science and numbers, numbered in the order The Real Science cites them; sources used only by the game's code come last. Open one to see the full reference, what the game takes from it, anything changed for gameplay, and how well it has been checked. **Cited in** buttons take you back to the topics that use it. Addresses are shown as text only: the game never goes online. Claims marked **?** have no source yet; they are listed under **Not Sourced Yet** at the end.

[[sources]]
