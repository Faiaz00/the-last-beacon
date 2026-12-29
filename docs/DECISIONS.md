# Decisions

One entry per place where the spec needed interpreting or did not work as written. Newest at the bottom.
Decisions 1 to 16 were approved by the user on 28 December 2026.

## Look

| # | Issue in the spec | Decision | Status |
|---|---|---|---|
| 1 | Material character families have no outline characters. Armour, for example, cannot draw `/` or `(` along its edge, although 4.2 asks for that | Add an outline layer to the lookup texture. Cells on a strong outline use it, all others use their material | approved |
| 2 | Dropping Toma's cells in the ASCII pass leaves holes, because the scene behind him was never drawn there | Cut the gaps in the geometry pass with noise fixed to his body, then snap them to whole cells. The world shows through, and the shadow pass ignores the gaps, so his shadow stays whole | approved |
| 3 | At 55 degrees Toma is 54 rows tall exploring at 3.6 m and 52 in a duel at 3.8 m. The spec wants 45 to 50 and 55 to 65 | Keep the distances and change the vertical field of view by mode: about 61 exploring, about 48 in duels | approved |
| 4 | A face 60 rows tall is impossible at 55 degrees from 1.6 m | Conversations use a long lens of about 17 degrees, measured from camera to speaker | approved |
| 5 | The draw call and triangle limits do not say whether shadows count | They cover the main view. Shadow maps get their own equal budget | approved |

| 16 | The spec draws all surfaces on one fixed screen grid. The user's visual reference ([REFERENCE.md](REFERENCE.md)) fixes the letters to the figure's body, which reads as more solid and does not crawl | Use three kinds of letters. **Surface letters**, fixed to the mesh and drawn at screen resolution, for people, weapons and key props. **Free letters** for grass, needles and leaves. **Grid letters**, as in SPEC 4.2, for terrain, rock, buildings, water, sky and anything too far away for its letters to be readable. Toma then loses whole letters from his body, which replaces the method in decision 2. Prove it beside the grid-only version at the start of M1 and keep the better one | approved |
| 17 | Flat areas such as sky, sand and distant hills pick the same character in every cell and turn into an even dot pattern | Every surface carries broad and fine marks fixed to the world, sized by distance. The sky has brush strokes that travel with the clouds | done in M1 |
| 18 | A true mirror hides shadows, so fighters would cast none on water | Shadows darken the reflection by half | done in M1 |
| 19 | The hill's own shadow would keep the beacon's light out of the valley | Lamp shadows fade out between 26 and 46 m from the fire | done in M1 |
| 20 | Things between the camera and Toma would hide him | Walls pull the camera in. Trees, posts, fences and grass instead open a gap of missing letters around him | done in M2 |
| 21 | A practice place was not listed for M2, but movement cannot be judged on a plain floor | An old drill yard: steps, crates, a roof, a fence, a log over a stream, slopes, and a partner to lock on to. It is the start page until the title screen exists | done in M2 |
| 22 | The losing-characters effect needs a value before honour exists | `-` and `=` set it by hand in the drill yard. The story will drive it from M5 on | done in M2 |

## Combat and controls

| # | Issue in the spec | Decision | Status |
|---|---|---|---|
| 6 | Space is both dodge and running jump, so a locked-on player could jump by accident | When locked on, Space always dodges, unless Shift is held while moving toward the target. That jump leads into the jumping attack | approved |
| 7 | "Avoiding a hit within its last 5 frames" is ambiguous, and frames 1 and 2 of a dodge are not safe | A dodge is perfect when the hit would have landed on frames 3 to 7 of it | approved |
| 8 | No key is given for calling an enemy out | Interact, when a prompt appears at the right distance | approved |
| 9 | No key is given for choosing arrow types | Hold the tool key while aiming | approved |
| 10 | No keys are given for swimming up and down | Space rises, C dives | approved |
| 11 | Healing has no numbers | 1 resolve restores 35 health, 40 frames, can be interrupted | approved |
| 12 | Riders are listed as enemies but have no silhouette entry | Add one: lance held level, short stirrups, plumed horse | approved |

## Story

| # | Issue in the spec | Decision | Status |
|---|---|---|---|
| 13 | Boats are counted from rescues on Tsushima, but the final card means people leaving Iki | People Toma frees cross ahead in their own boats to carry others off Iki. The beacon tells them all to leave. Rescues set how many boats are waiting | approved |
| 14 | No ending is defined for balanced values when Seo-yun or Masanari is dead | The Ember needs both alive and values within 15 of each other. Otherwise the higher value wins, and choice 4 settles a tie | approved |

## Originality

| # | Issue in the spec | Decision | Status |
|---|---|---|---|
| 15 | Section 2 forbids imitating existing samurai games, but several ideas together sit close to *Ghost of Tsushima*: the same island and beach, wind that guides the player, a standoff before fights, guards matched to enemy types, honour against stealth | Keep the history, which belongs to nobody, and all mechanics. Give the close ones their own identity: guidance is embers from the last lit beacon, never wind lines. First cut is built on stillness and thinning sound. The story stays on the abandoned beacon, and the letters falling off Toma carry the honour theme. No shared names, terms, interface, framing or music | approved |

## Since M3

- Triangle budget per person raised to 19,000 (soldiers 17,000, Toma in full armour 23,000) for the armour pieces. Measured cost: at most 0.3 ms per frame, the busiest place takes 4.6 ms of the 5 allowed.
