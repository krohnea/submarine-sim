# Submarine Simulator: Simulation Plan

Dec 10, 2026

_Snapshot of the project's working document, published with the code. Kept in step by hand, so the working copy may be newer._

This plan turns real-world submarine, sonar and oceanography concepts into a browser-based simulation. You command a submarine from inside, using only its instruments, and learn to read the ocean the way real crews do. The [design doc](design-doc.md) covers the game side: vision, missions and teaching.

## Goal and rules

- **Inside only.** No outside camera and no map of the sea. Everything comes from instruments and an imperfect nautical chart.
- **Real-world only.** Every concept, technology and piece of physics is based on real submarines, sonar and oceanography, checked against real sources.
- **Scaled for pace.** Real physics and procedures, but distances, times and workloads are shrunk so a mission takes minutes, not hours.
- **Many data streams, cross-checked.** No single instrument tells the whole story. The player compares several to build a picture.
- **Original.** Vessel classes and weapons are fictional but behave like real ones.

Each section below lists the real-world concept, how we simulate it and what we simplify, the milestone it arrives in, and a source. Milestone numbers are explained under Milestones.

## How the simulation works

Under the hood is a real 3D ocean: seafloor, surface, water layers, your sub, other vessels and sea life. It is never drawn. Sensors query it with math, and only their readouts reach the screens.

```
hidden world  -->  sensors  -->  player's screens  -->  player's orders  -->  hidden world
```

No 3D graphics are drawn, so the work is sound-path math plus flat 2D displays, which a browser handles well. A developer-only debug map shows true positions to check that sensors tell the truth. The world simulation is kept separate from the screens so it can later run on a server for multiplayer.

## 1. Ocean environment

| Real-world concept | How we simulate it (and what's simplified) | Milestone | Source |
| --- | --- | --- | --- |
| Temperature, salinity and pressure set sound speed by depth | Each area has a sound speed profile built from temperature and salinity by depth. Stored as horizontal layers, not a full 3D grid. | 1 (built) | [NOAA](https://oceanexplorer.noaa.gov/technology/xbts/xbts.html) |
| The layer (thermocline): a sharp temperature change below a mixed surface layer | One main layer per area at first. Later it can be sharp, fuzzy or missing, and shift with weather and season. | 1 (built), varied in 5 | [Underwater sound propagation](https://www.arc.id.au/UWAcoustics.html) |
| Seafloor terrain and materials | Ridges, canyons, seamounts and wrecks. Rock, mud, sand and metal each have their own echo strength. | 1 (terrain), 2 (materials) | General knowledge |
| Sea surface | Reflects sound and adds wave and weather noise. | 1 (built), weather in 5 | [Underwater sound propagation](https://www.arc.id.au/UWAcoustics.html) |
| Currents | Steady currents per area push your sub off its estimated track. | 5 | General knowledge |
| Sea life | Whales, shrimp beds and fish schools as sound sources with typical pitches and patterns. They create false contacts. | 5 | General knowledge |
| Imperfect charts | The chart shows known features only; some ridges, rocks and wrecks are missing. | 2 | General knowledge |
| Tides and chart datum | Chart depths are measured from low water; the main lunar tide (12.42 h period, 2 m range) raises the sea surface on top, so real depth = chart depth + tide. One tide for the whole map, no tidal currents. | 3 (built) | [NOAA Tidal Datums](https://tidesandcurrents.noaa.gov/datum_options.html), [NOAA chart tutorial](https://oceanservice.noaa.gov/education/tutorial_nautical_charts/nautical_charts07_hydrography_7a.html) |

## 2. Sound propagation

| Real-world concept | How we simulate it (and what's simplified) | Milestone | Source |
| --- | --- | --- | --- |
| Spreading and absorption: sound fades with distance, high pitches faster | Standard textbook loss formulas, with distances scaled down for pace. | 1 (built) | General knowledge |
| Refraction: sound bends toward slower water | Sound paths bend through the layered profile. The layer bends and leaks sound; it is not a mirror. Not built yet: today sound travels in straight lines and crossing the layer costs a fixed 10 dB (checked 10 Dec 2026). | 5 (planned) | [Underwater sound propagation](https://www.arc.id.au/UWAcoustics.html) |
| Surface duct and shadow zones | Near-surface sound can stay trapped above the layer; some depth bands get almost no sound. Precomputed per area. Not built yet: there is no duct or shadow zone today (checked 10 Dec 2026). | 5 (planned) | [Underwater sound propagation](https://www.arc.id.au/UWAcoustics.html) |
| Going below the layer to avoid detection | A sub below a shallow layer is much harder to hear from above it. One rule of thumb is layer depth plus 100 m. | 1 (built) | [FAS](https://man.fas.org/dod-101/sys/ship/deep.htm) |
| Terrain shadowing | Ridges and seamounts block sound; a contact behind one goes silent. Line-of-sight check with a fixed 20 dB loss when blocked. Adjusting it for bending comes with refraction. | 1 (built, straight line), 5 (bending) | General knowledge |
| Reflection at the seafloor, surface and hulls | Echo strength depends on material: rock is strong, mud weak, metal sharp. A few material types. | 2 | General knowledge |
| Doppler shift | A contact's tones shift up while it closes and down while it opens, changing fastest near its closest point. Useful once you know its normal tone. | 3 | [Tonal signal study](https://pmc.ncbi.nlm.nih.gov/articles/PMC10422508/) |

## 3. Sonar systems and displays

Terms: "waterfall" means the broadband bearing-time display; "narrowband display" means the frequency-time display.

| Real-world concept | How we simulate it (and what's simplified) | Milestone | Source |
| --- | --- | --- | --- |
| Passive bow array and broadband bearing-time display (BTR) | Waterfall with direction across and time scrolling down. Shows where sound comes from and how that changes. | 1 (built) | [JHU APL](https://secwww.jhuapl.edu/techdigest/Content/techdigest/pdf/V16-N03/16-03-Allensworth.pdf) |
| Baffles: the blind arc behind your own sub | The bow array can't hear directly astern; you turn to clear it. | 3 | General knowledge |
| Active sonar and the circular display (PPI) | Ping, then time the echo. Controls for pitch, power, rate and beam width. Echoes show at their direction and distance on a 360° scope. | 2 (in progress) | General knowledge |
| Fathometer (echo sounder) | Readout of water depth under the keel. | 2 | General knowledge |
| Counter-detection | Others hear your ping farther away than you get echoes back. Simple range rule. | 3 | General knowledge |
| Narrowband display (LOFAR) (built in milestone 3: `src/sensors/narrowband.ts`) | Locks on one bearing (or a sector the player drags across the waterfall; a wider sector hears everything in it but its directional boost drops by 10 log10(width / beam width) dB) and shows pitch across, time down. Machinery tones appear as steady lines that identify subs, ships and sea life. Core display for most missions. A few tones per vessel type. | 3 | [LOFAR](https://en.wikipedia.org/wiki/Low_Frequency_Analyzer_and_Recorder) |
| DEMON processing | Pulls out the propeller's beat to show shaft count, shaft rate and blade rate. A class database turns that into an estimated speed, with error. Built in milestone 3: shaft, blade and twice-blade lines (the class database and speed estimate come later). | 3 | [LOFAR and DEMON](https://yaoqs.github.io/20240410/lofar-and-demon-analysis-technical-description) |
| Contact database | Reference book of fictional vessel classes and their sound signatures. | 3 | General knowledge |
| Towed array | A long cable behind the sub. Hears farther and away from own-ship noise, can hang below the layer, can't tell left from right until you turn, and limits speed and turning. | 5 | [Towed array](https://en.wikipedia.org/wiki/Towed_array_sonar), [JHU APL](https://secwww.jhuapl.edu/techdigest/Content/techdigest/pdf/V16-N03/16-03-Allensworth.pdf) |
| Submarine-launched temperature probe (SSXBT) | Launched from a signal tube, floats up, then profiles temperature from the surface to 760 m over a thin wire. The game turns it into a sound speed graph, with salinity assumed. Limited supply. | 5 | [Lockheed Martin SSXBT](https://www.lockheedmartin.com/content/dam/lockheed-martin/rms/documents/oceanographic-instrumentation/20050053_SSXBT_Aug2013.pdf), [NOAA](https://oceanexplorer.noaa.gov/technology/xbts/xbts.html) |
| Sound velocity probe (SSXSV) | Same launch, measures sound speed directly to 850 m. Could be an upgrade to the temperature probe. | 5 | [Lockheed Martin SSXBT](https://www.lockheedmartin.com/content/dam/lockheed-martin/rms/documents/oceanographic-instrumentation/20050053_SSXBT_Aug2013.pdf) |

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

**Simplified:** many real machinery tones are too low for laptop speakers, so the game plays them two octaves higher (4 times the pitch). Multiplying keeps their ratios, so harmonics still line up and a Doppler shift stays the same percentage. The hiss (300-3,000 Hz) is already audible and plays at its real pitch; the 25 kHz high ping is mixed down to a 6 kHz whistle, as real sonar sets do for their operators. Headphones are recommended. Built in milestone 3 (`src/sensors/sonar-audio-model.ts`, `src/game/sonar-audio.ts`).

**Milestone (confirmed):** with milestone 3 (narrowband), since audio and the narrowband display share the same tone data.

## 4. Own ship: noise and engineering

| Real-world concept | How we simulate it (and what's simplified) | Milestone | Source |
| --- | --- | --- | --- |
| Radiated noise | Every source on your sub adds to a noise level that other vessels can hear, just as you hear them. | 3 | [FAS](https://man.fas.org/dod-101/sys/ship/deep.htm) |
| Self-noise and flow noise | Your own noise and water rushing past the array make your sonar deafer at higher speed. | 1 (basic), 3 | [FAS](https://man.fas.org/dod-101/sys/ship/deep.htm) |
| Cavitation | Fast propellers form vapor bubbles that collapse loudly; it's a sub's loudest normal noise. Lower pressure near the surface makes it start at lower speeds, so your quiet top speed rises with depth. Other subs cavitate too. | 3 | [FAS](https://man.fas.org/dod-101/sys/ship/deep.htm), [TU Delft](https://ocw.tudelft.nl/wp-content/uploads/Chapter_4.pdf) |
| Tactical speed vs. burst speed | A quiet speed for hunting and a maximum speed that ignores noise. | 3 | [FAS](https://man.fas.org/dod-101/sys/ship/deep.htm) |
| Transients | Sudden sounds (a hatch, a hard rudder, a ping) are short, loud and easy to notice. | 3 | General knowledge |
| Machinery tones | Pumps and other equipment hum at fixed pitches that show on an enemy's narrowband display. | 3 | [LOFAR](https://en.wikipedia.org/wiki/Low_Frequency_Analyzer_and_Recorder) |
| Depth and pressure limits | Pressure rises about 44.45 psi per 100 ft of seawater. Operating, safe excursion and crush depths. | 1 (depth gauge), later (limits) | [FAS](https://man.fas.org/dod-101/sys/ship/deep.htm) |
| Pressure depth gauge | Depth is worked out from sea pressure with the UNESCO 1983 formula (Fofonoff and Millard), at the middle of the hull; keel depth = gauge + 6 m. The formula assumes a standard ocean, so the gauge is slightly off (about 0.4 m at 250 m). Depth orders are held on the gauge. | 3 (built) | [NOAA NODC depth formula](https://www.nodc.noaa.gov/archive/arc0022/0001155/1.1/data/0-data/docs/common/depthCTD-calculated.htm) |
| Engine plant | Propeller RPM, power, temperatures and limits. Pushing it raises noise or causes faults. | Not yet placed | General knowledge |

## 5. Navigation

| Real-world concept | How we simulate it (and what's simplified) | Milestone | Source |
| --- | --- | --- | --- |
| Standby instruments | Compass, depth gauge, speed log and clock. True bearing by default; relative bearing as an option. | 1 (built) | General knowledge |
| Dead reckoning | Estimated position from heading, speed and time. Currents slowly make it wrong. | 1 (built), drift in 5 | General knowledge |
| Nautical chart | Known depths, ridges and charted wrecks. Never shows your true position or other vessels; you plot yourself on it. | 1 (built) | General knowledge |
| Position fix at periscope depth | Coming shallow corrects dead-reckoning drift, at the risk of being detected from above. | 7 | General knowledge |

## 6. Target motion analysis (milestone 4)

Passive sonar mostly gives only a direction. Range can't be worked out from bearings alone unless your own sub maneuvers ([bearing-only tracking paper](https://arxiv.org/abs/2002.09183)). The game follows the real loop:

1. **Hold a steady leg** and record bearings to the contact over a few minutes. Each bearing is drawn from where your sub was at that moment.
2. **Turn to a new leg.** Seeing the contact from a new angle is what makes range solvable.
3. **Add sound clues.** Doppler hints whether the contact is closing or opening, and DEMON gives an estimated speed.
4. **Fit a solution.** Drag a target track (range, course, speed) until it fits every bearing at its time. The target keeps moving, so the answer is a fitted track, not a single crossing point. A fit score shows how good it is.
5. **Watch for staleness.** If the target turns, the solution goes wrong and you start again.

**Simplified:** a visual fit score instead of the full math, and a contact icon that goes from dotted to solid as confidence grows. A solution is always a best estimate.

### Passive ranging without maneuvering (later, after milestone 4)

Some real methods estimate range from listening alone, without turning. These are advanced tools for later:

| Real-world concept | How we simulate it (and what's simplified) | Milestone | Source |
| --- | --- | --- | --- |
| Wide-aperture array: wavefront curvature | Sensors spread along the hull hear a nearby sound arrive at slightly different times. The curve of the wavefront gives range at once, with no maneuver. Works best on closer contacts. | Later | [Acoustics Today](https://acousticstoday.org/issues/2019AT/Spring2019/files/basic-html/page14.html) |
| Multipath ranging | The same sound arrives by direct, surface-bounced and seafloor-bounced paths. The time gaps between them give range and depth. Rough seas weaken it. | Later | [US patent 7315488](https://patents.google.com/patent/US7315488) |

## 6b. Contact management

Real crews don't keep contacts in their heads. Every new sound gets a tracker and a label, and the team keeps a running picture.

| Real-world concept | How we simulate it (and what's simplified) | Milestone | Source |
| --- | --- | --- | --- |
| Trackers | Marking a sound on the waterfall puts a tracker on it, which records its bearing history automatically. | 3 (proposed) | [Navy.mil](https://www.navy.mil/Press-Office/News-Stories/Article/2265525/submarine-sonar-technicians-detect-track-classify/), [The War Zone](https://www.twz.com/35603/veteran-submariner-on-how-sonar-crews-tirelessly-hunt-enemies-they-cant-even-see.md) |
| Contact designations | Each sonar contact gets a label like S-1, S-2 (S for Sierra, a sonar contact). | 3 (proposed) | [Naval Submarine League](https://archive.navalsubleague.org/?p=3882) |
| Contact log | A list of every contact: label, current bearing, bearing trend, classification, and (once known) range, course and speed. Linked to the chart. | 3 (proposed) | [The War Zone](https://www.twz.com/35603/veteran-submariner-on-how-sonar-crews-tirelessly-hunt-enemies-they-cant-even-see.md) |
| Classification in steps | First a quick call (biologic, merchant, warship, sub), then a closer look that confirms or corrects it. | 3 (proposed) | [The War Zone](https://www.twz.com/35603/veteran-submariner-on-how-sonar-crews-tirelessly-hunt-enemies-they-cant-even-see.md) |
| Time-bearing plot | Each contact's bearing plotted against time. A steady course gives a recognizable curve; a change in shape means the contact maneuvered. | 4 | [Naval Submarine League](https://archive.navalsubleague.org/?p=3882) |
| Combined plot | All contacts from all arrays on one picture, used by the team building solutions. | 4 | [The War Zone](https://www.twz.com/35603/veteran-submariner-on-how-sonar-crews-tirelessly-hunt-enemies-they-cant-even-see.md) |

**Simplified:** the player does the jobs of the sonar team and the tracking team alone. Busy scenes can overwhelm even real operators, so the log is what keeps the picture manageable.

## 7. Weapons

| Real-world concept | How we simulate it (and what's simplified) | Milestone | Source |
| --- | --- | --- | --- |
| Wire-guided heavyweight torpedo | Steered by wire after launch, then the wire is cut and the torpedo's own active/passive sonar homes in. Programmed search and depth settings; can reattack after a miss. Fictional weapon with fewer settings. | 6 | [FAS Mk 48](https://man.fas.org/dod-101/sys/ship/weaps/mk-48.htm) |
| Fire control | Turns your target motion solution into torpedo orders. | 6 | General knowledge |

## 7b. Surface vessels

| Real-world concept | How we simulate it (and what's simplified) | Milestone | Source |
| --- | --- | --- | --- |
| Surface ship noise | Ships are loud: engines and propellers near the surface, often cavitating. Always at the surface, so they can never go below the layer. | 6 | [FAS](https://man.fas.org/dod-101/sys/ship/deep.htm) |
| Hull-mounted active sonar | Escorts ping to search. You hear their pings far beyond the range at which they can detect you, which is your warning. Going below the layer can hide you in their shadow zone. | 6 | [Underwater sound propagation](https://www.arc.id.au/UWAcoustics.html) |
| Ship-launched torpedoes | Surface ships, helicopters and aircraft can launch torpedoes at a submarine. | 6 | [FAS Mk 48](https://man.fas.org/dod-101/sys/ship/weaps/mk-48.htm) |
| Depth charges | Explosives set to go off at a depth. Mainly a historical weapon; modern navies rely mostly on torpedoes. Could appear in historical scenarios. Needs a source before it's built. | Maybe | General knowledge |
| Escort screens | A valuable ship protected by escorts and subs. The core of Mission 3. | 6 | General knowledge |

### Neutral traffic

Ordinary ships clutter the sonar picture, so the player has to sort harmless contacts from real threats.

| Real-world concept | How we simulate it (and what's simplified) | Milestone | Source |
| --- | --- | --- | --- |
| Shipping noise | Merchant ships, tankers and fishing boats are loud and mostly low-pitched (roughly 20–500 Hz). Distant ships add to the background hum. | 3 | [DOSITS](https://dosits.org/science/sounds-in-the-sea/how-does-shipping-affect-ocean-sound-levels/) |
| Each ship sounds different | Noise depends on ship type, size, hull, propulsion, speed and load. Each traffic type gets its own tone set and propeller beat in the contact database. | 3 | [DOSITS](https://dosits.org/science/sounds-in-the-sea/how-does-shipping-affect-ocean-sound-levels/) |
| Sorting contacts | The player uses narrowband tones, DEMON blade counts and movement (steady merchant course, slow wandering fishing boats) to decide what each contact is. A warship or sub can hide among them. | 3 | [LOFAR](https://en.wikipedia.org/wiki/Low_Frequency_Analyzer_and_Recorder) |
| Traffic as cover | Busy shipping lanes mask your own noise, and an enemy's. | 3 | [DOSITS](https://dosits.org/science/sounds-in-the-sea/how-does-shipping-affect-ocean-sound-levels/) |
| Measured ship noise levels (built) | One merchant ship (about 161 dB in our 300-3,000 Hz band at 12 kn) on a lane through the area and two fishing boats (about 141 dB at 8 kn). Levels: the RANDI model's per-hertz levels at 300 Hz (merchant 137, fishing 117 dB re 1 µPa²/Hz at 1 m), summed over the band assuming the usual fall of about 20 dB per tenfold rise in pitch. | 3 | [NRC, Ocean Noise and Marine Mammals (2003), Table 2-3](https://www.nationalacademies.org/read/10564/chapter/4); [McKenna et al. 2012](https://www.cetus.ucsd.edu/docs/publications/McKennaJASA2012.pdf) |
| Operating area edge (built) | The map is the sub's assigned patrol area; warnings 2 km and 1 km out, and the sub can't cross it. | 3 | [Hydro International: prevention of mutual interference](https://www.hydro-international.com/content/article/the-prevention-of-mutual-interference-within-the-subsea-littoral) |

Confirmed for milestone 3, because sorting traffic is exactly what the narrowband display is for.

## 8. Threats from above

| Real-world concept | How we simulate it (and what's simplified) | Milestone | Source |
| --- | --- | --- | --- |
| Radar detection (ESM) | An antenna that warns when radars are nearby while you're shallow. | 7 | General knowledge |
| Anti-submarine aircraft and sonobuoys | Splashes and pings from above make shallow water dangerous. | 7 | General knowledge |

## 9. Under the ice

| Real-world concept | How we simulate it (and what's simplified) | Milestone | Source |
| --- | --- | --- | --- |
| Upward-refracting water under ice | Cold surface water makes sound bend up toward the ice, then bounce back down, over and over. | 8 | [DOSITS](https://dosits.org/science/movement/sea-ice) |
| Rough ice underside | Each bounce off the rough ice scatters energy, so sound fades faster than in open water, especially high pitches. | 8 | [DOSITS](https://dosits.org/science/movement/sea-ice) |
| Ice keels (pressure ridges) | Piled-up ice blocks hang down 40 m or more. They are obstacles to steer around, block and scatter sound, and give false echoes. | 8 | [Physics Today](https://physicstoday.aip.org/news/submarines-afford-a-view-from-below-the-arctic), [DOSITS](https://dosits.org/science/movement/sea-ice) |
| Upward-looking sonar | Measures ice thickness overhead and shows keels, level ice and open water (leads). | 8 | [NSIDC](https://nsidc.org/data/g01360) |
| Surfacing through ice | You can only surface where the ice is thin enough or open. Finding a spot becomes a mission goal. | 8 | [Physics Today](https://physicstoday.aip.org/news/submarines-afford-a-view-from-below-the-arctic) |
| Ice noise | Ice fracturing, shearing and grinding make transient noises, more often near ridges and much louder near the ice edge. A noisy background that can hide contacts. | 8 | [Arctic ambient noise study](https://arxiv.org/pdf/1702.01356) |
| No position fixes | Satellite navigation doesn't reach under ice, so dead reckoning and sonar matter even more. | 8 | [MIT Climate](https://climate.mit.edu/posts/navigating-beneath-arctic-ice) |

## Left out on purpose

- **Full wave-physics sound simulation.** Too heavy for a browser and invisible to the player. The layered model teaches the same lessons.
- **Real vessel and weapon names.** Fictional classes behave like real ones and keep the game original.

## Milestones

Proposed order. Each one builds on the last.

1. **Prototype (built):** hidden world, passive waterfall, navigation instruments, chart. Find a circling sub by listening.
2. **Active sonar (in progress):** pinging, circular display, fathometer, seafloor materials, imperfect charts. Treasure hunt for a wreck.
3. **Narrowband and stealth** (built so far: narrowband display with LOFAR and DEMON, Doppler, audio, neutral traffic, auto-ping interval; still to come: contact database, own-ship cavitation sounds, baffle work, an enemy that listens back): narrowband display, DEMON, contact database, Doppler, own-ship noise and cavitation, baffles, audio (hearing sonar), and neutral traffic to sort through, and the contact log (proposed). The enemy listens back.
4. **Target motion analysis:** legs, bearing plot, fitted solutions.
5. **Ocean environment:** varied layers, temperature probes, towed array, sea life, currents.
6. **Weapons:** torpedoes, fire control, and surface ships with escorts (Mission 3).
7. **Threats from above:** periscope-depth fixes, radar detection, aircraft and sonobuoys.
8. **Under the ice:** ice canopy, keels, upward-looking sonar, ice noise, surfacing spots.
9. **Map editor:** players build and share their own maps (see below).

## Map editor (milestone 9)

A browser page, like a simple paint program for the ocean, that saves a map as one small file anyone can load. The hidden world is already built from separate layers, so the editor lets people change each one.

| Layer | How you edit it |
| --- | --- |
| Seafloor | Paint depth with raise, lower and smooth brushes, or stamp ridges, seamounts and canyons. Paint bottom type (rock, sand, mud), which changes echoes. |
| Real seafloor (optional) | Import a slice of real ocean floor from GEBCO, the free public-domain global seafloor grid at 15 arc-second spacing. ([GEBCO](https://www.gebco.net/data-products/gridded-bathymetry-data)) |
| Water column | Pick a sound speed profile preset (summer, winter, Arctic, tropical) or draw custom temperature and salinity curves. These set where the layer sits. |
| Ice | Draw ice cover, keels and open leads for under-ice maps. |
| Currents | Drag arrows to set direction and strength. |
| Objects | Place wrecks, rocks, sea life areas, and vessels with a route and noise level. |
| Chart | Choose what the player's chart shows or leaves out, so maps can hide uncharted hazards. |
| Mission | Set the start point, search area, goal (find, track, avoid, surface) and win rule. |

**Testing:** a reveal button shows the true world, like the debug map, so creators can check a map before playing it blind. **Sharing:** one file per map; an online map library could come later with multiplayer.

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
