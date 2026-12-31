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
- Q dashes and Space only jumps, so nobody jumps by accident. This replaces decision 6. F is the heavy attack, T the next enemy, Tab the weapon wheel, the mouse wheel changes weapons and G the guard.
- The view turns with the mouse alone, without a button or a lock.
- The block is a sword block, not a shield: it has a limit, needs time to come back, and turns to the enemy by itself. A parry is a tap in time, works from any side, hurts and stuns. A second tap too soon does not count.
- Enemies have three attacks: plain, yellow asterisk (parry it, 3 s stun), red asterisk (dodge only). Once the asterisk shows, the swing is not called off.
- Enemies who are not attacking wait at 5.6 m, so the one who is can be read.
- Bosses are not ended by one finisher. They have a composure of their own to wear down.
- Nunchucks and daggers join the sword. Coins buy upgrades and healing. Every place has a danger that scales its enemies, and beaten patrols come back.
- The island is open and walkable instead of a chain of levels. The beacon needs the three captains only. The larger places are worth doing but never required, and old saves keep working.
- The interface is always visible but made of symbols, because the user found the words too many. The corners were made smaller on request.
- PLAY STOP 2 was passed without an answer because the user was away. It is still open.
- Drawing, changing and putting away a weapon never stops his feet.
- Objectives are listed step by step on the top left, and point at the next place.
- The title page has an exit. A browser does not let a page close itself, so it goes dark and says the tab can be closed.
- Toma wears a half mask of our own drawing. His eyes stay free, so his face still speaks.
- Every place has undergrowth, animals and things left lying about, and all but the harbour have a waterfall. The springs of the village, ridge, shallows, cape and beacon are laid over the land only when a place is played, so the approved pictures stay as they are.
- Big objectives are work with the hands (cages, ships, a bell), and the enemies come because of it, in waves.
- Lamp shadows leave out the face that looks up and people the light cannot reach. A lamp far from Toma refreshes six times less often. This pays for the fuller places.
- Towers can be entered, with stairs and enemies on every floor. They are optional: clearing them never blocks the three captains or the beacon, and old saves keep working.
- Climbing uses set holds (rods, sills, edges) that glint when near, not every wall, so a player can always tell what can be climbed. Falls hurt from a height, straw heaps catch them.
- The parry window for a yellow blow is wider than for a plain one, because the sign asks the player to react.
- Chests have four rarities, each with its own light and column of letters. Bronze and gold keys are carried by leaders of groups, and there are always at least as many keys as locks.
- While somebody speaks, both stand still, the weapon is put away and the objectives are hidden.
- The bow is a find, not a starting weapon. Enemies who shoot come only after he has it, as the user asked, and they too are optional.
- Every shot is announced: yellow can be parried back, red has to be dodged, also from off screen. Only one enemy draws at a time.
- W under a window goes on up. Only E goes in, because players climbed into rooms by accident. Space alone climbs on, S with Space lets go of the wall.
- Up to 21 people stand in a place instead of 15.
- An enemy waits with an arrow, or with a blow, when both would land within half a second. After a hit nobody shoots for a moment, and shots are two seconds apart.
- An attacker behind a wall keeps his sign, so nothing hits without a warning.
- The island is no longer open. The user wanted one story in one order, so every road stays closed until its turn, also in older saves. This replaces walking freely between the places.
- The order follows the story, not the danger marks of the first map: the harbour comes before the first captain, and the beacon is seen once before the cape, because it is the bait.
- The signal fire is lit after the third captain and the freed men, never earlier.
- The opening is four moving pictures of the real places with short lines, not a text page. It is shown once and can be skipped.
- Muscles and folds are painted darker than the light alone would make them, because soft shading disappears between letters.
- Toma in the first approved pictures looks slightly different now (mask, folds). The user asked for more detailed characters.
- Bag and upgrades: symbols alone were not understood in a playtest, so each bar has a single word beside it.
- Several men take turns: a second man cannot hurt Toma right after a hit. The user asked for the usual way of the genre.
- With mouse and keys only the hand turns the view, or the man he watches. The spec let it drift behind him; in play that felt like losing the camera. A stick keeps the drift.
- The arrow keys look around instead of walking, and J, K, L strike, block and lock on, so the game can be played on a trackpad.
- When the window loses the keyboard or the mouse, the game pauses.
- The ending is a last stand: the wood is lit with E, and three groups have to be held off while the fire grows. Lighting it alone ended the story without a fight.
- A red blow falls where he stood when he dashed. The ring turns white 12 frames before it lands: an earlier dash is safe, one on white also slows time.
- Three levels of challenge (calm, even, fierce) and a second, harder journey after the ending. The spec had one level.
- **Tools (SPEC 6.3).** One tool, the smoke ball, on one key (B), in place of four: it fits fights against several men and stealth, and keeps the screen quiet. Clay fire pots stay with the enemies who throw them.
- **Switch strikes** come only after a combo blow that has landed, and one never opens the way for the next, so that changing weapons without end is not the best way to fight.
- **The bow is aimed by hand.** No lock-on, no pull toward the nearest man, no foresight for runners: the arrow goes where the small mark in the middle points, lower when the string is hardly pulled. A head takes 2.6 times the harm. Arrows stay where they land until he leaves the place, and come back to the quiver when he walks near. The user found the old help felt like the game aiming for him.
- **He begins with the sword and nothing else.** Every other weapon is won, in the order of its key: from beaten men (`gives` on a camp) and from chests. The bag, the wheel, the upgrades and his body show only what he owns. Journeys from before keep a weapon that was paid for or whose owner is already beaten.
- **Seven weapons, each better than the last at something.** Daggers from the village (their four cuts now do more than the sword's three), the bow from the harbour tower, Naidan's spear, the iron club from the ridge, nunchucks from the temple, the headsman's blade from the falls. Only one long weapon hangs on his back at a time; three of them would have looked like a rack.
- **Iron that stops a sword.** Enemies wear armour that keeps a share of a plain cut, more with every step of danger (up to 74 percent). Each weapon goes through some of it: the sword none, the club all. Whoever is stunned, unaware or hit on the head has no armour, so timing still wins with any weapon. Grey H marks over a man show how much of it stops the weapon in hand. Soldiers also last longer, wait less and hit harder deeper in.
- **Eight bosses instead of three.** Sorgan (two knives, village), Dorben (a ship's oar, harbour), the iron face (club, ridge), Juntei (nunchucks, temple) and Kharga (great blade, falls) stand where a plain soldier stood. The three captains of the spec keep their part in the story: only they count for the hill. River and falls are as dangerous as their place in the order now, not as in the first map.
- **Three more places, and a boss in each.** The drowned cave (Yesui, an archer who keeps her distance) lies between harbour and shallows, the broken fort (Qadan, who fights behind a door) between falls and grove, the riders' camp (Bayan with the banner) between beacon and cape. The road from one place to the next leads through them, so the story stays in one order. Fifteen chapters, still eight nights.
- **Steep rock has layers.** All cliffs show tilted beds, cracks and wet streaks (`terrain.ts`), because a high wall in one colour looked flat in letters.
- **A captain who cannot reach him throws stones.** From an archers' stand or a roof a boss could be shot without an answer. Now he comes nearer under his guard, never in a straight line, and throws stones with a red mark. He lies open only while he throws.
- **Wide spins reach less far at somebody who dashed on the red mark.** Otherwise a dash to the side would never have been enough, and only the one away from him.
- **The bow turns nothing.** Right button and K aim it, so with a bow in his hands he cannot block or parry, and yellow marks are neither shown nor sounded. He dashes, moves away or takes another weapon. The crosshair is one small X.
- **No key for the sound.** N sat beside B and M and switched everything off by accident, and the choice was kept. Sound is switched in the settings only, and a journey from before starts with it on.
- **The music has no holes.** A low breath and shorter pauses fill the calm, and a breath stays after a death. Only the first cut is silent.
- **The cages at the falls open in any order.** The user asked for it. The story waits for all three and for Kharga before Sada tells what she knows.
- **High bridges and stands have ropes that hold.** Nobody falls because he did not walk straight. Only a jump leads over them.
