# Submarine Field Guide

Dec 11, 2026

_Snapshot of the project's working document, published with the code. Kept in step by hand, so the working copy may be newer._

A player's guide to running the submarine, based on real procedures. It will become the in-game manual and the source for hints and training missions.

## Navigating your submarine

You never see where you are. You know where you *think* you are, and you keep checking that guess against the chart and your sonar.

**Your instruments**

| Instrument | What it tells you |
| --- | --- |
| Compass | Your heading. Bearings are true (0° = north) unless you switch to relative (0° = your bow). |
| Speed log | Your speed through the water, not over the ground. Currents make these differ. |
| Depth gauge | How deep your sub is. |
| Fathometer | How much water is under your keel. |
| Clock | Time, which you need for dead reckoning and for plotting bearings. |
| Chart | Known seafloor features. It never shows your true position, other vessels, or anything uncharted. |

**Dead reckoning: your best guess of position**

1. Start from a known point.
2. Every time you change course or speed, mark the time and your new heading and speed.
3. Distance = speed × time. Plot each leg on the chart from where the last one ended.
4. Expect drift. Currents push you off your plotted track, and the error grows the longer you go without a check.

**Checking your position**

- Match the fathometer depth to depths on the chart. A sudden change in depth can show where you are along a ridge or canyon.
- Ping a charted feature, such as a seamount or ridge, and compare its bearing and range to the chart.
- Under ice there are no satellite fixes, so these checks are all you have.

**Depth and the layer**

- The layer is a depth where the water temperature changes sharply. It bends sound.
- Above the layer, you hear surface ships and shallow contacts well. Below it, you're harder to hear from above, and you may hear deep contacts better.
- When a contact fades, ask first: did *I* change depth?

## Listening

The **waterfall** tells you *where* a sound comes from. The **narrowband display** tells you *what* is making it.

**Reading the waterfall** (direction across, time scrolling down)

- A straight vertical line is a contact holding the same bearing. It may be heading straight toward or away from you, or be very far away.
- A slanting line is a contact whose bearing is changing. The steeper the slant, the faster it's crossing your view.
- A line that fades may mean a longer range, a quieter target, terrain in the way, or the layer between you.
- A sudden bright smear across many bearings is often a loud event: cavitation, a ping, or a transient.

**Reading the narrowband display** (pitch across, time scrolling down, locked on one bearing)

- Thin, steady lines are machinery tones, like a fingerprint. Compare them with the contact database.
- Two contacts on the same bearing can be told apart by their different tone sets.
- Tones that drift up mean the contact's closing speed is rising; tones that drift down mean it's falling. A sudden drop means it just passed its closest point to you.
- DEMON shows the propeller's beat: number of shafts, shaft rate and blade rate. With the database, that gives an estimated speed.

**Remember your baffles.** Your bow array can't hear directly behind you. Turn now and then to clear them.

## Pinging

Active sonar gives you direction *and* distance, but everyone nearby hears your ping, often from farther away than you can get an echo back. Ping when you need to, not by habit.

**Choosing a ping**

| Setting | Low / small | High / large |
| --- | --- | --- |
| Pitch | Travels far, blurry detail | Sharp detail, short range |
| Power | Quieter, shorter reach | Reaches farther, heard farther |
| Rate | Fewer updates, fewer chances to be heard | Faster updates, more exposure |
| Beam width | Narrow: stronger, harder to detect, covers less | Wide: covers more, weaker |

**Reading echoes on the circular display**

- Your sub is at the center. Direction is around the circle; distance is out from the center.
- Rock gives a strong, hard echo. Mud and sand give weak, soft ones. Metal gives a sharp, bright one.
- Long straight edges and right angles are rarely natural. They're worth a closer look.
- Sweep a wide area with low pitches, then switch to high pitches to see the shape.
- Compare echoes with the chart. Something sharp where the chart shows flat seafloor may be uncharted, or may be what you're hunting.

## Finding range by listening

Passive sonar gives you a direction, not a distance. To find where a contact is without pinging, you work it out over time.

1. **Hold a steady leg.** Keep course and speed steady for a few minutes and record the contact's bearing regularly.
2. **Turn.** Change course to start a new leg, then keep recording. Without a turn, range can't be solved.
3. **Add sound clues.** Doppler hints whether the contact is closing or opening. DEMON gives an estimated speed.
4. **Fit a track.** Adjust a guess of the contact's range, course and speed until it matches every bearing at the time it was taken.
5. **Keep checking.** If new bearings stop fitting, the contact has probably turned. Start a new solution.

The answer is always a best estimate that improves with more legs, never a certainty.

## Staying quiet

Other subs hear you the same way you hear them.

- **Go slow.** Noise rises with speed, and fast water past your array makes you deafer too.
- **Mind cavitation.** Above a certain speed your propeller forms bubbles that collapse loudly, your loudest normal noise. The deeper you are, the faster you can go before it starts.
- **Avoid transients.** Hard rudder, sudden speed changes and pings are short, loud and easy to notice.
- **Use the layer.** Below a shallow layer you're much harder to hear from above it.
- **Use terrain.** A ridge between you and a listener blocks your sound, and theirs.

## Under the ice

- Sound bends up and bounces off the rough underside of the ice, so it fades faster than in open water.
- Ice keels hang down 40 m or more. Watch the upward-looking sonar and give them room.
- Ice cracks and grinds, especially near ridges and the ice edge. That noise can hide contacts, and hide you.
- You can only surface where the ice is thin or open. Find those spots on the upward-looking sonar before you need them.
- There are no satellite fixes, so keep your dead reckoning careful.

## Quick hints

Short tips the game can show as loading-screen hints or crew advice.

- Doppler doesn't tell you a contact's speed. It hints whether it's closing or opening.
- A sudden drop in a contact's tones means it just passed its closest point to you.
- Bearing lines from a moving target don't cross at one point. Find the track that fits them all.
- One leg is never enough. Turn to find range.
- A fading contact may mean *you* changed depth.
- A surface ship can't cross the layer. If it fades, something else changed.
- The layer bends sound; it isn't a wall. Some sound always leaks through.
- Cavitation bubbles are water boiling from low pressure. Go deeper to go faster quietly.
- Heard on the towed array but not the bow? The contact may be deep, or just far away.
- The towed array can't tell left from right until you turn.
- Every ping is heard farther than its echo comes back.
- Silent things like wrecks need active sonar. Noisy things are found by listening.
- Charts can be wrong. Trust your fathometer, then check.
- Clear your baffles: turn now and then to listen behind you.
