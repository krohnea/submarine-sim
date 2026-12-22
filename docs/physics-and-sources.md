# Submarine Simulator: Physics and Sources

Dec 10, 2026

_Snapshot of the project's working document, published with the code. Kept in step by hand, so the working copy may be newer._

This doc explains how real-world submarine, sonar and ocean science is simulated in the game, what is simplified, and the real source for each piece. It is organized by real-world topic. What each feature is lives in the [Design doc](design-doc.md); what gets built when lives in the [Roadmap](roadmap.md).

## Goal and rules

- **Inside only.** No outside camera and no map of the sea. Everything comes from instruments and an imperfect nautical chart.
- **Real-world only.** Every concept, technology and piece of physics is based on real submarines, sonar and oceanography, checked against real sources.
- **Scaled for pace.** Real physics and procedures, but distances, times and workloads are shrunk so a mission takes minutes, not hours.
- **Many data streams, cross-checked.** No single instrument tells the whole story. The player compares several to build a picture.
- **Original.** Vessel classes and weapons are fictional but behave like real ones.

Each section below lists the real-world concept, how we simulate it and what we simplify, and a source. Which milestone (M1 to M10) builds each piece is in the Roadmap.

## How the simulation works

Under the hood is a real 3D ocean: seafloor, surface, water layers, your sub, other vessels and sea life. It is never drawn. Sensors query it with math, and only their readouts reach the screens.


No 3D graphics are drawn, so the work is sound-path math plus flat 2D displays, which a browser handles well. A developer-only debug map shows true positions to check that sensors tell the truth. The world simulation is kept separate from the screens so it can later run on a server for multiplayer.

## Ocean environment

| Real-world concept | How we simulate it (and what's simplified) | Source |
| --- | --- | --- |
| Temperature, salinity and pressure set sound speed by depth | Each area has a sound speed profile built from temperature and salinity by depth. Stored as horizontal layers, not a full 3D grid. | [NOAA](https://oceanexplorer.noaa.gov/technology/xbts/xbts.html) |
| The layer (thermocline): a sharp temperature change below a mixed surface layer | One main layer per area at first. Later it can be sharp, fuzzy or missing, and shift with weather and season. | [Underwater sound propagation](https://www.arc.id.au/UWAcoustics.html) |
| Seafloor terrain and materials | Ridges, canyons, seamounts and wrecks. Rock, mud, sand and metal each have their own echo strength. | General knowledge |
| Sea surface | Reflects sound and adds wave and weather noise. | [Underwater sound propagation](https://www.arc.id.au/UWAcoustics.html) |
| Wind and wave noise | Sea noise follows the 2021 measured wind-noise model: its 1 kHz level by wind speed and listening depth (louder near the surface), flat below 400 Hz and falling 15 dB per tenfold rise in pitch above 1 kHz. Since v0.4.5; before that the game used Knudsen's 1948 table. Simplified: one smooth curve, no low-frequency peak shape. | [Hildebrand et al. 2021](https://pubmed.ncbi.nlm.nih.gov/34241440/) |
| Currents | Steady currents per area push your sub off its estimated track. | General knowledge |
| Sea life | Whales, shrimp beds and fish schools as sound sources with typical pitches and patterns. They create false contacts. | General knowledge |
| Imperfect charts | The chart shows known features only; some ridges, rocks and wrecks are missing. | General knowledge |

## Sound propagation

| Real-world concept | How we simulate it (and what's simplified) | Source |
| --- | --- | --- |
| Spreading and absorption: sound fades with distance, high pitches faster | Standard textbook loss formulas, with distances scaled down for pace. | General knowledge |
| Refraction: sound bends toward slower water | Sound paths bend through the layered profile. The layer bends and leaks sound; it is not a mirror. Built in v0.4.0 by ray tracing (see Bending, bouncing and scattering below). | [Underwater sound propagation](https://www.arc.id.au/UWAcoustics.html) |
| Surface duct and shadow zones | Near-surface sound can stay trapped above the layer; some depth bands get almost no sound. Built in v0.4.0: they come from the traced paths. | [Underwater sound propagation](https://www.arc.id.au/UWAcoustics.html) |
| Going below the layer to avoid detection | A sub below a shallow layer is much harder to hear from above it. One rule of thumb is layer depth plus 100 m. | [FAS](https://man.fas.org/dod-101/sys/ship/deep.htm) |
| Terrain shadowing | Ridges and seamounts block sound; a contact behind one goes silent. Since v0.4.0 the traced paths go over or bounce past obstacles, with a knife-edge diffraction loss at the crest. | General knowledge |
| Reflection at the seafloor, surface and hulls | Echo strength depends on material: rock is strong, mud weak, metal sharp. A few material types. | General knowledge |
| Doppler shift | A contact's tones shift up while it closes and down while it opens, changing fastest near its closest point. Useful once you know its normal tone. | [Tonal signal study](https://pmc.ncbi.nlm.nih.gov/articles/PMC10422508/) |

### Bending, bouncing and scattering (M4, built in v0.4.0, approved 2026-12-17)

These replace today’s straight-line sound with the real ways sound bends, bounces and scatters. They are built first in M4, as their own step, before the M4 gameplay.

| Real-world concept | How we simulate it (and what’s simplified) | Source |
| --- | --- | --- |
| Refraction through layers | A fan of 241 paths is traced from each source through the sound-speed profile using Snell’s law (rays bend toward slower water), in a flat vertical slice between source and listener. Loudness comes from Gaussian beams around each path (Porter and Bucker 1987), summed. Checked against textbook spreading (within 1 dB) and Snell’s law (within 0.02 %). Simplified: no sideways bending around islands. | [Underwater sound propagation](https://www.arc.id.au/UWAcoustics.html) |
| Surface duct and shadow zones | Fall out of the traced paths: sound trapped above the layer, and depth bands the paths skip. Mission 2, 8 km: a 30 m source is 6.9 dB louder at 30 m than at 250 m. Deep test: no direct path at all from about 12 to 40 km. | [Underwater sound propagation](https://www.arc.id.au/UWAcoustics.html), [FAS](https://man.fas.org/dod-101/sys/ship/deep.htm) |
| Layers that vary by place and time | The mission’s map data sets how the mixed layer deepens across the map and with wind over time, and how much the sun warms the top in the afternoon (8:00 to 18:00). Mission 2: 51 m in the west to 69 m in the east, deepening 4 m per hour; 0.8 °C afternoon warming over 15 m, which breaks up the surface duct (the afternoon effect, Urick). Data-driven so the M8 generator can fill it. | [NOAA](https://oceanexplorer.noaa.gov/technology/xbts/xbts.html) |
| Bottom bounce | Each bounce loses energy by the Rayleigh reflection formula for that spot’s material: mud (clayey silt), fine sand (Hamilton’s values) and limestone rock with shear waves. Sand loses almost nothing below its 30° critical angle; mud loses 7.6 dB at 10°; rock loses most at moderate angles. Applies to passive listening and pings. A few material types, not full sediment layers. | [Underwater sound propagation](https://www.arc.id.au/UWAcoustics.html), [Jensen, bottom effects in shallow water](https://www.ioa.org.uk/system/files/publications/FB%20JENSON%20THE%20EFFECT%20OF%20THE%20OCEAN%20BOTTOM%20ON%20SOUND%20PROPAGATION%20IN%20SHALLOW%20WATER.pdf) |
| Surface bounce | Each surface bounce loses energy by the Kirchhoff rough-surface rule from wave height, pitch and angle, capped where a rough sea scatters as much as it can (10.7 dB). Mission sea state: 0.9 m waves. Not a wave model, and no bubbles yet. | [Jones et al. 2014, surface reflection loss](https://espace.curtin.edu.au/handle/20.500.11937/52018?show=full) |
| Terrain shadowing on bent paths | A path is stopped only where the bent path hits the seafloor, so sound arcs over ridges or bounces past them. Sound that grazes a crest gets a knife-edge diffraction loss (ITU-R P.526). Mission 2: the seamount costs 15.3 dB at 6 km instead of the old fixed 20 dB. | General knowledge (follows from the traced paths) |
| Convergence zones | In deep water only, deep paths curve back up to the surface in rings roughly 50 to 70 km apart, so a far contact can be heard while closer ones are not. Real physics, not scaled: today’s maps are at most about 1,000 m deep, so convergence zones appear only on the 5 km deep test in the proof suite (Munk profile: loudest at 60 to 65 km, about 12 dB above straight spreading). Bigger maps vs scaled physics is a later decision. | [Underwater sound propagation](https://www.arc.id.au/UWAcoustics.html), [JHU APL convergence zone study](https://secwww.jhuapl.edu/techdigest/Content/techdigest/pdf/V03-N01/03-01-Boyles.pdf) |
| Reverberation | After a ping, scattered sound comes back from the seafloor, the surface and the water itself (mostly sea life, strongest in the deep scattering layer), and can hide a real echo. Surface: Chapman and Harris backscatter from wind speed. Volume: −72 dB per cubic metre in the deep scattering layer (80 m at night, 400 m at noon), −90 dB elsewhere. Bottom: from each spot’s material. Worked out once per ping. Under ice comes later. | [DOSITS: reverberation](https://dosits.org/science/movement/how-does-sound-move/reverberation), [DOSITS: scattering layers](https://dosits.org/science/movement/sound-scattering-layers) |

**Performance (browser cost).** Ray tracing is the heavy part. Each source-listener pair is traced once (about 4 ms) and kept; it is traced again only when an end moves more than 75 m or 2 % of the range sideways, 5 m in depth, or after 30 game seconds. Pings trace one energy field per sector and work out reverberation once. Measured in Chromium at 16×: Mission 2 unchanged at 16.7 ms a frame; Mission 1 with auto ping 67 to 73 ms average (it was already slow from pinging). Each ping takes about 90 to 175 ms.

## Sonar systems and displays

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
| Towed array | A long cable behind the sub. Hears farther and away from own-ship noise, can hang below the layer, can't tell left from right until you turn, and limits speed and turning. | [Towed array](https://en.wikipedia.org/wiki/Towed_array_sonar), [JHU APL](https://secwww.jhuapl.edu/techdigest/Content/techdigest/pdf/V16-N03/16-03-Allensworth.pdf) |
| Submarine-launched temperature probe (SSXBT) | Launched from a signal tube, floats up, then profiles temperature from the surface to 760 m over a thin wire. The game turns it into a sound speed graph, with salinity assumed. Limited supply. | [Lockheed Martin SSXBT](https://www.lockheedmartin.com/content/dam/lockheed-martin/rms/documents/oceanographic-instrumentation/20050053_SSXBT_Aug2013.pdf), [NOAA](https://oceanexplorer.noaa.gov/technology/xbts/xbts.html) |
| Sound velocity probe (SSXSV) | Same launch, measures sound speed directly to 850 m. Could be an upgrade to the temperature probe. | [Lockheed Martin SSXBT](https://www.lockheedmartin.com/content/dam/lockheed-martin/rms/documents/oceanographic-instrumentation/20050053_SSXBT_Aug2013.pdf) |

### Listening by ear (audio)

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

## Own ship: noise and engineering

| Real-world concept | How we simulate it (and what's simplified) | Source |
| --- | --- | --- |
| Radiated noise | Every source on your sub adds to a noise level that other vessels can hear, just as you hear them. Propeller and flow noise rises 60 dB for every tenfold rise in speed (sound power grows with the sixth power of speed), the standard ship-noise model. Since v0.4.5; before that the game used 50 dB. | [FAS](https://man.fas.org/dod-101/sys/ship/deep.htm), [MacGillivray & de Jong 2021](https://www.mdpi.com/2077-1312/9/4/369), Ross 1976 |
| Self-noise and flow noise | Your own noise and water rushing past the array make your sonar deafer at higher speed. | [FAS](https://man.fas.org/dod-101/sys/ship/deep.htm) |
| Cavitation | Fast propellers form vapor bubbles that collapse loudly; it's a sub's loudest normal noise. Lower pressure near the surface makes it start at lower speeds, so your quiet top speed rises with depth. Other subs cavitate too. | [FAS](https://man.fas.org/dod-101/sys/ship/deep.htm), [TU Delft](https://ocw.tudelft.nl/wp-content/uploads/Chapter_4.pdf) |
| Tactical speed vs. burst speed | A quiet speed for hunting and a maximum speed that ignores noise. | [FAS](https://man.fas.org/dod-101/sys/ship/deep.htm) |
| Transients | Sudden sounds (a hatch, a hard rudder, a ping) are short, loud and easy to notice. | General knowledge |
| Machinery tones | Pumps and other equipment hum at fixed pitches that show on an enemy's narrowband display. | [LOFAR](https://en.wikipedia.org/wiki/Low_Frequency_Analyzer_and_Recorder) |
| Depth and pressure limits | Pressure rises about 44.45 psi per 100 ft of seawater. Operating, safe excursion and crush depths. | [FAS](https://man.fas.org/dod-101/sys/ship/deep.htm) |
| Engine plant | Propeller RPM, power, temperatures and limits. Pushing it raises noise or causes faults. | General knowledge |

## Navigation

| Real-world concept | How we simulate it (and what's simplified) | Source |
| --- | --- | --- |
| Standby instruments | Compass, depth gauge, speed log and clock. True bearing by default; relative bearing as an option. | General knowledge |
| Dead reckoning | Estimated position from heading, speed and time. Currents slowly make it wrong. | General knowledge |
| Nautical chart | Known depths, ridges and charted wrecks. Never shows your true position or other vessels; you plot yourself on it. | General knowledge |
| Position fix at periscope depth | Coming shallow corrects dead-reckoning drift, at the risk of being detected from above. | General knowledge |

## Target motion analysis

Passive sonar mostly gives only a direction. Range can't be worked out from bearings alone unless your own sub maneuvers ([bearing-only tracking paper](https://arxiv.org/abs/2002.09183)). The game follows the real loop:

1. **Hold a steady leg** and record bearings to the contact over a few minutes. Each bearing is drawn from where your sub was at that moment.
2. **Turn to a new leg.** Seeing the contact from a new angle is what makes range solvable.
3. **Add sound clues.** Doppler hints whether the contact is closing or opening, and DEMON gives an estimated speed.
4. **Fit a solution.** Drag a target track (range, course, speed) until it fits every bearing at its time. The target keeps moving, so the answer is a fitted track, not a single crossing point. A fit score shows how good it is.
5. **Watch for staleness.** If the target turns, the solution goes wrong and you start again.

**Simplified:** a visual fit score instead of the full math, and a contact icon that goes from dotted to solid as confidence grows. A solution is always a best estimate.

### Passive ranging without maneuvering (later, not yet placed)

Some real methods estimate range from listening alone, without turning. These are advanced tools for later:

| Real-world concept | How we simulate it (and what's simplified) | Source |
| --- | --- | --- |
| Wide-aperture array: wavefront curvature | Sensors spread along the hull hear a nearby sound arrive at slightly different times. The curve of the wavefront gives range at once, with no maneuver. Works best on closer contacts. | [Acoustics Today](https://acousticstoday.org/issues/2019AT/Spring2019/files/basic-html/page14.html) |
| Multipath ranging | The same sound arrives by direct, surface-bounced and seafloor-bounced paths. The time gaps between them give range and depth. Rough seas weaken it. | [US patent 7315488](https://patents.google.com/patent/US7315488) |

## Contact management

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

### Vessel classes and random variation (M4)

Decided 2026-12-15. Real ships of the same class are never quite identical, so the game makes each ship a little different.

- **More classes.** Add more vessel classes, including twin-shaft ships (two propellers, so two shaft-rate lines that may sit close together on DEMON). Every parameter range (blade count, shaft rate, machinery tones, noise level, speed) cites a published source.
- **Per-ship variation.** Each ship picks its exact values at random from inside its class ranges. A mission seed makes the picks repeatable: the same seed always gives the same ships, so replays and bug reports match.
- **Contact database.** The in-game database lists each class's ranges, not single numbers. The player identifies a contact by checking that what they measure fits inside a class's range, as real crews do.
- **Offline.** Class data is built into the game file.

Built in M4 (src/world/vessel-classes.ts). Each ship’s values are picked from these ranges using the mission seed and the ship’s name. Levels are in the game’s 300–3,000 Hz passive band, at 5 knots. The civilian levels at 5 knots are worked back from each type's measured level at its normal speed with the 60 dB rule (v0.4.5), so each ship is still as loud as measured at its normal speed.

| Class (fictional name, real type) | Shafts and blades | Shaft rate | Engine and generator lines | Hiss at 5 kn | Sources |
| --- | --- | --- | --- | --- | --- |
| Bulk carrier, about 190 m | 1 shaft, 5 blades, fixed pitch | 80–100 rpm at 12 kn | 6-cylinder two-stroke bolted to shaft (firing = 6 × shaft rate); 60 Hz | 136–140 dB | [NRC 2003](https://nap.nationalacademies.org/catalog/10564/ocean-noise-and-marine-mammals), [McKenna 2012](https://www.cetus.ucsd.edu/docs/publications/McKennaJASA2012.pdf), [MAN engine programme](https://man-es.com/docs/default-source/document-sync-archive/marine-engine-programme-eng.pdf) |
| Container ship, about 250 m | 1 shaft, 5 blades, fixed pitch | 85–108 rpm at 21 kn | 7-cylinder two-stroke bolted to shaft; 60 Hz | 122–126 dB | [McKenna 2012](https://www.cetus.ucsd.edu/docs/publications/McKennaJASA2012.pdf), [MAN 2,200–3,000 TEU study](https://man-es.com/docs/default-source/document-sync/propulsion-of-2-200---3-000-teu-container-vessels-eng.pdf) |
| Ro-pax ferry, about 200 m | 2 shafts, 4 blades, variable pitch | constant 110–120 rpm; second shaft 1–2 % faster (assumed) | geared medium-speed diesel, firing about 38 Hz; 50 Hz | 122–126 dB | [Finnstar propulsion study](https://hrcak.srce.hr/file/381875), [McKenna 2012](https://www.cetus.ucsd.edu/docs/publications/McKennaJASA2012.pdf) |
| Fishing boat, about 25 m | 1 shaft, 4 blades, geared | 32–38 rpm per knot | diesel firing 70–80 Hz; 50 Hz | 127–131 dB | [NRC 2003](https://nap.nationalacademies.org/catalog/10564/ocean-noise-and-marine-mammals) |
| Type A attack submarine (older) | 1 shaft, 5 blades | 8.6–9.4 rpm per knot | 60 Hz generator; 204–216 Hz coolant pump (securable) | 134–136 dB | [Silent running](<https://en.wikipedia.org/wiki/Silent_running_(submarine)>) |

**Quiet state.** Real submarines cut noise by shutting down nonessential machinery ([silent running](<https://en.wikipedia.org/wiki/Silent_running_(submarine)>)). A class marks which machinery lines are securable. In the quiet state those lines stop and the machinery floor drops; for the Type A submarine the drop is 6 dB, an assumed figure. The broadband hiss only falls when the boat is slow enough for machinery, not flow, to set it.

**Ship-to-ship spread.** Levels vary about ±2 dB within a type, the spread McKenna et al. measured. The submarine’s ranges are kept narrow (±1 dB) so the missions keep the difficulty they were balanced for.

## Weapons

| Real-world concept | How we simulate it (and what's simplified) | Source |
| --- | --- | --- |
| Wire-guided heavyweight torpedo | Steered by wire after launch, then the wire is cut and the torpedo's own active/passive sonar homes in. Programmed search and depth settings; can reattack after a miss. Fictional weapon with fewer settings. | [FAS Mk 48](https://man.fas.org/dod-101/sys/ship/weaps/mk-48.htm) |
| Fire control | Turns your target motion solution into torpedo orders. | General knowledge |

## Surface vessels

| Real-world concept | How we simulate it (and what's simplified) | Source |
| --- | --- | --- |
| Surface ship noise | Ships are loud: engines and propellers near the surface, often cavitating. Always at the surface, so they can never go below the layer. | [FAS](https://man.fas.org/dod-101/sys/ship/deep.htm) |
| Hull-mounted active sonar | Escorts ping to search. You hear their pings far beyond the range at which they can detect you, which is your warning. Going below the layer can hide you in their shadow zone. | [Underwater sound propagation](https://www.arc.id.au/UWAcoustics.html) |
| Ship-launched torpedoes | Surface ships, helicopters and aircraft can launch torpedoes at a submarine. | [FAS Mk 48](https://man.fas.org/dod-101/sys/ship/weaps/mk-48.htm) |
| Depth charges | Explosives set to go off at a depth. Mainly a historical weapon; modern navies rely mostly on torpedoes. Could appear in historical scenarios. Needs a source before it's built. | General knowledge |
| Escort screens | A valuable ship protected by escorts and subs. The core of Mission 3. | General knowledge |

### Neutral traffic

Ordinary ships clutter the sonar picture, so the player has to sort harmless contacts from real threats.

| Real-world concept | How we simulate it (and what's simplified) | Source |
| --- | --- | --- |
| Shipping noise | Merchant ships, tankers and fishing boats are loud and mostly low-pitched (roughly 20–500 Hz). Distant ships add to the background hum. | [DOSITS](https://dosits.org/science/sounds-in-the-sea/how-does-shipping-affect-ocean-sound-levels/) |
| Each ship sounds different | Noise depends on ship type, size, hull, propulsion, speed and load. Each traffic type gets its own tone set and propeller beat in the contact database. | [DOSITS](https://dosits.org/science/sounds-in-the-sea/how-does-shipping-affect-ocean-sound-levels/) |
| Sorting contacts | The player uses narrowband tones, DEMON blade counts and movement (steady merchant course, slow wandering fishing boats) to decide what each contact is. A warship or sub can hide among them. | [LOFAR](https://en.wikipedia.org/wiki/Low_Frequency_Analyzer_and_Recorder) |
| Traffic as cover | Busy shipping lanes mask your own noise, and an enemy's. | [DOSITS](https://dosits.org/science/sounds-in-the-sea/how-does-shipping-affect-ocean-sound-levels/) |

Confirmed for M3, because sorting traffic is exactly what the narrowband display is for.

## Threats from above

| Real-world concept | How we simulate it (and what's simplified) | Source |
| --- | --- | --- |
| Radar detection (ESM) | An antenna that warns when radars are nearby while you're shallow. | General knowledge |
| Anti-submarine aircraft and sonobuoys | Splashes and pings from above make shallow water dangerous. | General knowledge |

## Under the ice

| Real-world concept | How we simulate it (and what's simplified) | Source |
| --- | --- | --- |
| Upward-refracting water under ice | Cold surface water makes sound bend up toward the ice, then bounce back down, over and over. | [DOSITS](https://dosits.org/science/movement/sea-ice) |
| Rough ice underside | Each bounce off the rough ice scatters energy, so sound fades faster than in open water, especially high pitches. | [DOSITS](https://dosits.org/science/movement/sea-ice) |
| Ice keels (pressure ridges) | Piled-up ice blocks hang down 40 m or more. They are obstacles to steer around, block and scatter sound, and give false echoes. | [Physics Today](https://physicstoday.aip.org/news/submarines-afford-a-view-from-below-the-arctic), [DOSITS](https://dosits.org/science/movement/sea-ice) |
| Upward-looking sonar | Measures ice thickness overhead and shows keels, level ice and open water (leads). | [NSIDC](https://nsidc.org/data/g01360) |
| Surfacing through ice | You can only surface where the ice is thin enough or open. Finding a spot becomes a mission goal. | [Physics Today](https://physicstoday.aip.org/news/submarines-afford-a-view-from-below-the-arctic) |
| Ice noise | Ice fracturing, shearing and grinding make transient noises, more often near ridges and much louder near the ice edge. A noisy background that can hide contacts. | [Arctic ambient noise study](https://arxiv.org/pdf/1702.01356) |
| No position fixes | Satellite navigation doesn't reach under ice, so dead reckoning and sonar matter even more. | [MIT Climate](https://climate.mit.edu/posts/navigating-beneath-arctic-ice) |

## Play the other side: surface ASW hunter (future)

The player commands a surface warship hunting submarines, with the same instruments-only interface: chart, compass, sonar displays and a contact picture, no outside view. It reuses the surface vessel, aircraft and sonobuoy pieces from M6 and M7, seen from the hunter's side.

| Real-world concept | How we simulate it (and what's simplified) | Source |
| --- | --- | --- |
| Ship sonar | Hull-mounted active and passive sonar, plus a towed array. Same displays the sub uses. | [Towed array](https://en.wikipedia.org/wiki/Towed_array_sonar) |
| Sonobuoys | Dropped in patterns. Passive buoys listen, directional (DIFAR) buoys give bearings, active buoys ping, special buoys measure the water. They radio data back, run on limited battery, then scuttle. | [FAS sonobuoys](https://man.fas.org/dod-101/sys/ship/weaps/sonobuoys.htm), [DOSITS DIFAR](https://dosits.org/galleries/technology-gallery/locating-objects-by-listening-to-their-sounds/difar/) |
| Maritime patrol aircraft and helicopters | Support units you task: they lay sonobuoys, helicopters lower dipping sonar, and radar spots periscopes and masts. | [FAS ASW aircraft](https://man.fas.org/dod-101/sys/ac/asw.htm) |
| Magnetic anomaly detection (MAD) | Senses the sub's disturbance of Earth's magnetic field, but only from almost directly overhead and at low altitude. Used for final pinpointing. | [FAS ASW aircraft](https://man.fas.org/dod-101/sys/ac/asw.htm), [IEEE Spectrum](https://spectrum.ieee.org/nuclear-submarine) |
| Satellites | Cannot reliably find submerged submarines. Small role in the game: mainly the sub's position fix when it surfaces or raises a mast (corrects drift and current, risks being seen). Also communications and spotting a sub on the surface. | [IEEE Spectrum](https://spectrum.ieee.org/nuclear-submarine) [Transit (Wikipedia)](<https://en.wikipedia.org/wiki/Transit_(satellite)>) |
| Weapons | Ship- and air-launched torpedoes; depth charges for historical scenarios only. | [FAS Mk 48](https://man.fas.org/dod-101/sys/ship/weaps/mk-48.htm), [FAS ASW aircraft](https://man.fas.org/dod-101/sys/ac/asw.htm) |
| Torpedo countermeasures | A towed decoy behind the ship that mimics ship noise for passive torpedoes and returns pings for active ones. | [AN/SLQ-25 Nixie](https://en.wikipedia.org/wiki/AN/SLQ-25_Nixie) |

**Why it fits:** with PvP later, one player can hunt from the surface while another hides below, each seeing only their own instruments.

**Aircraft tasking (decided 2026-12-11).** The player draws a search area or line on the chart and picks a real pattern; the game's aircrew flies it. A fixed menu of quick orders sits alongside (lay a buoy line, attack a contact). The player never flies the aircraft. Real basis: the ship calls for support, and the aircrew searches the area of uncertainty with set patterns, such as a spiral of dipping-sonar dips around its centre, or a "3-ray" sonobuoy drop spaced by how fast the sub could have travelled. Buoys keep listening after the aircraft leaves. Source: [The War Zone](https://www.twz.com/36885/how-warships-above-the-waves-hunt-for-enemy-submarines-down-below).

**Finite bank (decided).** Each mission sets a stock of 1 or 2 sorties, a number of sonobuoys and a number of weapons. Real basis: a P-8 patrol aircraft has about 4 hours on station at 1,200 nautical miles out and carries a fixed load ([P-8, Wikipedia](https://en.wikipedia.org/wiki/P-8A)). Helicopters trade weapons for fuel: two weapons for a nearby contact, or one weapon plus extra fuel (The War Zone).

**Occasional satellite fix (designed now, built later).** The sub can get a satellite position fix only now and then, and only with an antenna up at the surface or periscope depth. It wipes out built-up drift but exposes the sub while the mast is up. Real basis: the Transit satellite system gave submarines a fix every hour or two, needing the antenna up about 2 minutes ([Transit, Wikipedia](<https://en.wikipedia.org/wiki/Transit_(satellite)>)). The gap between fixes and the exposure time are tuning knobs for balance. Planned to build after the core sub milestones; it pairs with M7 (threats from above).

## Left out on purpose

- **Full wave-physics sound simulation.** Too heavy for a browser and invisible to the player. The layered model teaches the same lessons.
- **Real vessel and weapon names.** Fictional classes behave like real ones and keep the game original.

## Map editor (M8)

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

### Procedurally generated maps (M8)

Decided 2026-12-15. Alongside hand-made maps, the game can build a new map from a random seed.

| Part | How it's generated |
| --- | --- |
| Seafloor | Combines real feature types: continental shelf, slope, ridges, seamounts, canyons and abyssal plains. Sizes and slopes stay inside ranges taken from published survey data (for example GEBCO). |
| Water layers | Layer depth, thermocline strength, temperature and salinity vary inside realistic ranges for the chosen season and region type. |
| Chart | Made from sparse, simulated survey soundings, not the true seafloor, so the chart is imperfect in the same way real charts are, and can miss hazards. |
| Seeds | Same seed gives the same map. Players can share a seed instead of a file. |
| Fairness checks | Before a map is used, the game checks that objectives are reachable and that a mission fits about 15 minutes. Maps that fail are regenerated. |

Everything runs inside the game file with no internet.

## Sources

"General knowledge" in the tables means standard sonar and navigation practice that hasn't been checked against a specific source yet. Those rows get a source before their milestone is built.

- [NOAA Ocean Exploration: XBTs](https://oceanexplorer.noaa.gov/technology/xbts/xbts.html)
- [Lockheed Martin: Submarine-launched expendable bathythermograph](https://www.lockheedmartin.com/content/dam/lockheed-martin/rms/documents/oceanographic-instrumentation/20050053_SSXBT_Aug2013.pdf)
- [Underwater sound propagation (arc.id.au)](https://www.arc.id.au/UWAcoustics.html)
- [Federation of American Scientists: submarine design and operations](https://man.fas.org/dod-101/sys/ship/deep.htm)
- [Federation of American Scientists: Mk 48 torpedo](https://man.fas.org/dod-101/sys/ship/weaps/mk-48.htm)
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
- [Hildebrand, Frasier, Baumann-Pickering & Wiggins 2021: An empirical model for wind-generated ocean noise, JASA 149(6):4516](https://pubmed.ncbi.nlm.nih.gov/34241440/)
- [MacGillivray & de Jong 2021: A reference spectrum model for estimating source levels of marine shipping based on AIS data, JMSE 9(4):369](https://www.mdpi.com/2077-1312/9/4/369)
- Ross, D. 1976: Mechanics of Underwater Noise (book, Pergamon)
