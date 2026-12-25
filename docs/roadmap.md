# Submarine Simulator: Roadmap

Dec 17, 2026

_Snapshot of the project's working document, published with the code. Kept in step by hand, so the working copy may be newer._

This is the one place that says what gets built when. Read it by milestone, M1 to M10. What each feature is lives in the [Design doc](design-doc.md); how the physics works and its sources live in [Sources and Proofs](sources-and-proofs.md#physics).

Inside every milestone, items are sorted into three groups (decided 2026-12-15):

- **Gameplay updates** are the front end: what the player sees and does, including every new feature or gameplay loop, big or small.
- **Physics updates** are the back end: how realistically the hidden world, sound and ships are simulated.
- **Patches** are small fixes and tweaks to things already built, usually ones noticed while playing. A major change to a feature or gameplay loop is a Gameplay update, not a patch.

## M1 Prototype (built)

**Gameplay updates**

- Mission 2: find a circling sub by listening.
- Passive waterfall, navigation instruments and chart.
- Graduated rudder dial, diving-planes lever, clear-pin button.

**Physics updates**

- Hidden 3D world: seafloor, water layer, vessels.
- Straight-line sound paths with a fixed loss across the layer; straight-line terrain shadowing.

**Patches**

- Rudder and planes show ordered vs. actual position and swing at 2.5° per second.

## M2 Active sonar (built)

**Gameplay updates**

- Mission 1: treasure hunt for a wreck, plus the mission menu.
- Pinging controls, circular active scope, fathometer.
- Choose the bearing the waterfall centres on; optional relative-bearing setting (true bearing stays the default).

**Physics updates**

- Seafloor materials change echoes; echoes return with real travel delay.
- Imperfect chart with uncharted rocks; current drift.

**Patches**

- Chart-depth gauge no longer reveals hidden rocks.
- Map edge warning.

## M3 Narrowband and stealth (released as v0.3.0 and v0.3.1)

**Gameplay updates**

- Narrowband display, DEMON and contact database.
- Hearing sonar through speakers or headphones.
- Neutral traffic (merchant ships, fishing boats) to sort through.
- Tabbed layout with an always-on mini chart and picture gauges on the status strip; listening sector on the waterfall; auto-ping interval.
- In-game Manual, separate from the mission Briefing.
- Two offline builds: Lite and Built-in font.

**Physics updates**

- Own-ship noise, cavitation and baffles.
- Doppler shift on tones.
- Shipping noise from real source levels.
- Pressure-based depth gauge; tides.

**Patches**

- Playtest fixes, versioned file names, clearer on/off buttons.

## M4 Sound physics and target motion analysis (released: physics in v0.4.0, gameplay in v0.4.1)

**Build order (decided 2026-12-17):** Physics first, as its own step. Then Gameplay and Patches.

**Built for generation later (decided 2026-12-17):** every environment system from M4 on (layers, seafloor materials, sea state, sea life, currents) reads its values from map data, never hard-coded, so the map generator (M5, step 4) can drive it without a rebuild. Each new system also gets a view in the proofing suite.

**Physics updates**

- Real sound bending through the layered water (traced paths), replacing straight lines and the fixed 10 dB layer loss.
- Surface duct and shadow zones.
- Layers that vary by place and time.
- Bottom bounce: loss depends on seafloor material; now for passive listening too, not just pings.
- Surface bounce: loss grows with sea state.
- Terrain shadowing along the bent paths.
- Convergence zones (deep water only).
- Reverberation on active pings: bottom, surface and volume (sea life) clutter. (This item and the ones above it are built in v0.4.0. Convergence zones show on the deep test in the proof suite, since today’s maps are too shallow for them.)
- More vessel classes, including twin-shaft ships, with sourced parameter ranges.
- Per-ship random variation within class ranges, seeded per mission so it’s repeatable. (Vessel classes and per-ship variation are built with the gameplay step, together with a machinery “quiet state”: a ship can shut down noisy machinery, which changes its tones.)
- Realistic fathometer: a 30° beam that shows the nearest echo anywhere in its footprint (slopes read shallow; a rock or wreck slightly to the side shows up early), as real single-beam echo sounders do (decided 2026-12-18).

**Gameplay updates**

- Switchable side panel (Chart or Contacts; Combat helm joins in M6). Contacts shows the contact log with trackers and labels (S-1, S-2...) and your classification; each contact is also shown on the chart; mark a trace on the waterfall or narrowband display to start or add to a contact.
- Time-bearing and combined plots; target motion analysis (range, course and speed from bearings over several legs) with fitted solutions. These sit in a new Plot tab.
- More interactive chart: draw your own search area from the brief, and mark suspected objects with real plotting marks.
- Contact database lists class ranges for identification.
- Debrief after each mission (decided 2026-12-17: in M4): switch between the chart you played on and the true map, with true terrain and bottom types, hidden features and where every vessel really went. Your chart marks carry over, and a timeline replays the mission. It lives inside the game and uses that mission’s own world; it reuses the proofing suite’s map drawing but none of its developer tools. Nothing is saved: the replay lives only in the open tab. A Give up and debrief button in the Briefing opens it without winning.

**Patches**

- Manual: put “Running a sub and a mission” before “The real science”.
- Manual: show sections as tabs, one at a time.
- Missions menu: a way back to the mission you’re in (Back button, Esc, or click outside); picking a mission mid-mission needs a second click.
- Waterfall starts centred on 000.
- Status strip: Under keel folded into the Depth box as a small second reading; the newest-contact line removed.
- Front page: each build offered as a ready-to-play .html and as plain text (.txt); the download table stacks on phones.

## Between M4 and M5: Keyboard controls and accessibility (v0.4.2, released)

**Gameplay updates**

- Every action gets three keys: a left-hand set (WASD area), its mirror image for the right hand (IJKL area), and a complete number-pad set for players with no mouse or one hand. Esc menu for the Manual, Database, Controls and more. Keyboard ways to do what only the mouse could do (sonar cursor, narrowband pick, chart marks). Shortcuts on/off and ignore-held-key switches. Hover text on buttons lists their keys. Plan: [Keyboard controls and accessibility plan](https://claude.ai/artifact/FuW2oYx4iN4wmpGsE3f91p).

**Patches**

- Later patch: player remapping of keys, for one visit, with a controls code to type back in next time (nothing saved to the browser).

## Between M4 and M5: Dark and light mode (v0.4.3, released)

**Gameplay updates**

- Light mode: "Start in Light Mode" under Take command in the briefing (switchable mid-mission from Briefing). Panels, buttons, charts, Plot and Debrief turn light with a paper-chart look; sonar screens and instrument faces stay dark, as on real consoles. Every visit starts dark and nothing is saved. Colours checked against WCAG 2.2 AA contrast.

**Patches**

- To discuss: in dark mode, chart lines are hard to see over the palest shallow water (below the 3:1 contrast guideline; true before light mode too).

## Between M4 and M5: Colour palettes (v0.4.11, released) and Settings (v0.4.15)

**Gameplay updates**

- Palette list in the Briefing: Standard, Grayscale, Cool Blue and High Contrast (colour-blind friendly), each in dark and light mode. Sonar screens, charts, panels and the Manual's pictures follow it. High Contrast meets WCAG AAA (7:1) text contrast with Okabe & Ito colours and the cividis sonar map. Never saved.
- Settings window (v0.4.15): Display (mode, palette, sonar polarity), Keyboard (Keyboard Shortcuts and Ignore Held Keys, moved from the Esc menu) and Sound (the top bar's controls). Opens from the top bar, the Esc menu or the Briefing; the game pauses while it is open. Never saved.
- Sonar display polarity (v0.4.15): Bright Signals ("white hot", default) or Dark Signals ("black hot"), as real sonar displays offer (Humminbird "Inverse" and "Structure ID", Raymarine "Invert colors"). Only sonar screens flip.
- **History (23 Dec 2026):** the polarity line first named SonarWiz and Triton Isis as examples; their manuals weren't re-checked, so the Humminbird and Raymarine manuals that were read are cited instead.

**Patches**

- On hold until all looks have been played: chart symbols over the palest shallow water on dark Standard, Grayscale and Cool Blue charts are below 3:1.

## M5 Ocean environment and random maps (all four steps built)

**Build order (decided 2026-12-23):** four steps, with a release after each. 1 Water probes, plus a new training mission. 2 Towed array. 3 Sea life, weather and currents. 4 Random maps (moved here from the Map editor milestone). Missions 1 and 2 stay as they are, apart from the Mission 2 briefing no longer giving away the layer’s depth.

**Gameplay updates**

- Step 1 (built, v0.5.0): temperature and sound-speed probes the player launches, in limited supply, with a graph of sound speed by depth on a new Water tab.
- Step 1 (built, v0.5.0): Mission 3, Below the Layer, a new training mission for the new tools; the towed array joined it in step 2.
- Step 2 (built, v0.5.1): towed array controls: stream and stow, listen with the hull or the towed array, and contact trackers on either. Mission 3 now needs the array, and teaches telling left from right by turning.
- Step 3 (built, v0.5.2): whales, snapping shrimp and fish to tell apart from vessels, listed in the contact database.
- Step 4 (built, v0.5.5): procedurally generated maps from a seed, with fairness checks (the start is safe, and the target can be heard or seen from more than one place). Press a button for a new random map, as often as you like, until you find one to play.
- Step 4 (built, v0.5.5): four goals: find the wreck, find the submarine, identify every contact, and freeplay with no goal (decided 2026-12-25).
- Step 4 (built, v0.5.5): each new map uses a fresh random seed, shown on screen as a map code; type in a code to replay or share a world. Hand-built missions stay fixed as training. No save files: a seed recreates the world, not the player’s actions.
- Step 4 (built, v0.5.5): the seed also sets surface vessels’ tracks and behaviour, varying by type: little for container ships (steady lanes), much more for fishing boats.

**Physics updates**

- Step 2 (built, v0.5.1): towed array behaviour: longer range, left/right ambiguity, deaf while a turn bends it, flow noise, 2 to 18 knots.
- Step 3 (built, v0.5.2): sea life that makes sound, and currents that vary by place and depth, in Mission 3. (Missions 1 and 2 keep one steady current.) Whales and fish schools also echo pings.
- Step 3 (built, v0.5.2): the sea-life layer rises and sinks at its measured speed (decided 2026-12-23).
- Step 3 (built, v0.5.2): rain noise at the surface, from showers that cross the map.
- Step 4 (built, v0.5.5): generated seafloor from real feature types sized from survey data; water layers within realistic ranges.
- Step 4 (built, v0.5.5): chart made from sparse survey soundings, so it’s imperfect.

**Patches**

- LOFAR fix: released early. The display evens out the background noise so a loud ship’s tones stand out (v0.4.6), and the gain follows its published source (v0.4.8).
- The Debrief no longer stops working after missions longer than two hours (v0.5.5).
- Briefings open at the top on phones and short windows, not scrolled to the bottom (v0.5.5).
- The Standard font download explains all of its code in plain language, with a guide at the top. Lite stays compact (v0.5.6).
- Keys pressed on the Random Map screen no longer reach the paused mission behind it (v0.5.6).
- A ping now gets an echo from seafloor higher than your own submarine, so islands and high hills show their near slope on the scope, and the Manual explains how to identify an island (v0.5.11).

**Larger maps with islands (plan approved 2026-12-25)**

1. **Large maps, no islands yet (built, v0.5.7).** The Random Map screen has a size choice: Standard (24 km) or Large (48 km). The code shows the size, for example SUB-L-482913, and Standard codes keep making the same maps as before. A Large map has room for more kinds of seafloor in one sea, and more ships. The training missions stay at 24 km.
2. **Islands on Large maps (built, v0.5.10).** About half of Large maps get one to three islands, with sizes and slopes taken from published surveys. Islands block sound and pings, so a ship can be hidden behind one. The chart shows the coastline, and running into the shallows puts you aground. Ships steer around them.
3. **Check and tune (done with step 2, proof 57).** The scripted player plays hundreds of Large maps, to show they can be won and never start you, the target or a ship on land. Missions 1 to 3 must come out identical to before. The Manual gets an Islands topic, and the proofs and other docs are updated.

| Choice | Decided | Why |
| --- | --- | --- |
| Size of the search box on Large maps | Keep it at 7 km (wreck) and 10 km (submarine) | A bigger box mostly adds waiting. |
| How far away you start | Up to about 20 km from the box | A longer approach, without too long a trip. |
| How often islands appear | About half of Large maps | Open-ocean maps stay possible. |
| Standard maps | No islands | An island takes up a lot of a 24 km map. |

- A possible later project of its own: a 100 km deep-ocean map, big enough for convergence zones.

## M6 Weapons

**Gameplay updates**

- Torpedoes and fire control.
- Mission 4: hunt a surface ship guarded by an enemy sub (Mission 3 is now the layer training mission, M5 step 1).
- Combat helm as a third choice in the switchable side panel (the switch itself comes in M4).
- The enemy listens back (moved here from M3, where it was listed but never built): the enemy hears your noise and your pings through its own sonar, by the same sonar equation the player’s sonar uses. First step: an enemy that patrols, and goes silent if it detects you. Hunting back comes later.
- Practice choice for Mission 2 once the enemy can listen (decided 2026-12-17, held until then): “target practice” (the enemy just patrols) or “stealth practice” (find it without being detected). Mission 2 stays as it is until then.

**Physics updates**

- Torpedo runs and seeker behaviour.
- Surface ships and escorts with their own noise.

**Patches**

- None yet.

## M7 Threats from above

**Gameplay updates**

- Periscope depth and masts.
- Occasional satellite position fix (designed now, built later).

**Physics updates**

- Radar detection of masts.
- Aircraft and sonobuoys hunting the player.

**Patches**

- None yet.

## M8 Surface ASW hunter (future, approved)

**Gameplay updates**

- Play a surface warship with the same instruments-only screens.
- Draw a search area and pick a real pattern, plus quick orders (buoy line, attack).
- Finite bank of sorties, sonobuoys and weapons per mission.

**Physics updates**

- Sonobuoys, dipping sonar and magnetic detectors.
- Aircraft time on station and fuel limits.

**Patches**

- None yet.

## M9 Map editor

**Gameplay updates**

- Layered map editor; one-file maps players can share; reveal test. Not needed for now (decided 2026-12-23): random maps come first, in M5.
- Idea for sharing edited maps without saving files: a map code, meaning the seed plus the edits as text the player copies and pastes by hand.
- Generated maps and seeds moved to M5 step 4.

**Physics updates**

- Real seafloor import from a local file.

**Patches**

- None yet.

## M10 Under the ice (last)

**Gameplay updates**

- Upward-looking sonar; finding surfacing spots.
- Oil platforms (decided 2026-12-18): a charted landmark for bearing fixes, supply-boat traffic, and 500 m safety zones. May need a bigger map.

**Physics updates**

- Ice canopy, keels (ice ridges hanging below the ice, often 40 m or more) and ice noise; no satellite fixes under ice.
- Oil platform sound: a fixed, loud low-frequency source that can mask a sub, from measured platform levels; echoes from legs, risers and pipelines.

**Patches**

- None yet.

## Later, not yet placed

- Multiplayer: solo first, then co-op (no fixed roles; everyone can use the whole suite), then PvP. Online build separate from the offline builds.
- Passive ranging without maneuvering (wide-aperture array, multipath).
- Engine plant (RPM, prop pitch, reactor): Maybe.
- Convergence zones in play: decide later (decided 2026-12-17). For now they come only from the real physics (M4), proven on a deep-ocean test in the proofing suite; today’s maps (about 1 km deep, 24 km wide) are too shallow for them. Later options: a bigger, deep map, or scaled physics if that would add a lot to gameplay.
