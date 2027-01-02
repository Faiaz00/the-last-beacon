# Progress

**Current state:** the duel (M3) and an open island of fourteen places are built and playable, with a title page, objectives step by step and fourteen islanders. The look is approved and must stay as it is. The user was away at PLAY STOP 2, so it has not been judged by playing yet.

## Done
- **M0:** spec, plan, decisions, project, tests, repository.
- **M1, the 3D look:**
  - Render pipeline of SPEC 4: three sun shadow cascades, two lamp shadow cubes, occlusion, stepped light, water reflections, haze, outlines, ASCII grid, letters fixed to people, free letters for grass, leaves and particles, bloom and grade.
  - One wind field drives grass, trees, falling leaves, cloth, hair, flames, smoke, rain and snow. River flow is solved around rocks and banks.
  - Toma and the Swordsman: 21 bones, hands and feet placed by inverse kinematics, five standing poses that breathe, simulated headband tails, cords and hair.
  - Four places as data in `src/content/shots.ts`: hero shots 1, 3, 9 and 11.
  - Look-around build: orbit, zoom, movable sun, rain and snow, beacon on and off.

- **M2, the body:**
  - Movement is pure logic: `src/actors/mover.ts` with collision in `src/world/solids.ts`. Walk, run, crouch, jump, dodge, roll, climb, vault, balance, draw, sheathe, three guards, block.
  - Animation: `animator.ts` blends key poses, `footwork.ts` locks each planted foot to one spot in the world.
  - Keyboard, mouse and gamepad in `src/core/input.ts`, binds in `src/content/controls.ts`.
  - Follow camera in `src/camera/rig.ts`, numbers per situation in `src/content/camera.ts`: springs, walls, slow drift behind him, lock on. The aim, first cut and talk views have numbers but nothing uses them yet.
  - The drill yard (`src/content/yard.ts`) is the start page.
  - Losing characters: letters leave his edges from 31 on, he is mostly gaps from 66 on. Blade, face and shadow stay.
  - All 14 characters in `src/actors/cast.ts`. Only Toma and the Swordsman stand in a place so far.

- **M3 and the island:**
  - Combat rules in `src/combat/`, numbers in `src/content/moves.ts` and `fighters.ts`: three weapons, skills, first cut, stealth, bosses with phases.
  - Walkable places, map with marks, bag, upgrades, shop, saved journey (`src/game/`, `src/content/`).
  - Sword block that stays turned to the enemy. Enemies have three attacks: plain, yellow asterisk (parry: harm and 3 s stun), red asterisk (dodge only).
  - Interface of symbols: `src/ui/hud.ts`, `src/ui/symbols.ts`, emblems in `src/content/emblems.ts`. Stun is shown by the body and stars around the head.
  - Armour piece by piece: shared parts in `src/actors/pieces.ts` (laced plates, knee, shin and elbow guards, buckles, bags, knots, chains), fitted in `bodies.ts` and `cast.ts`. Toma's five armour levels each add parts to him (`buildToma(worn)`, put on by `World.dress`). See them with `?turntable&who=toma,toma,toma,toma,toma&worn=0,1,2,3,4`.
  - Esc: pause, settings, how to play (`src/ui/menu.ts`).
  - Title page with an exit. `?go` skips it, `?at=<place>` starts in a place, `?new` begins again without the save.
  - Weapons are drawn, changed and put away in any gait, running and crouching included.
  - Objectives on the top left: chapters in `src/content/objectives.ts`, what counts as done in `src/game/goals.ts`.
  - Fights balanced around the yellow and red attacks, checked by `tests/balance.test.ts` and `tools/boss.mjs`.
  - Surroundings: props, cloth, undergrowth, animals and waterfalls per place in `src/content/dressing.ts`.
  - Springs (rock, falls, pool, brook, worn path) as data: `src/content/springs.ts`. A place can hold a brook and the sea. Water wheel: `src/world/wheel.ts`.
  - The playtest team: seven specialists (`.claude/agents/play-*.md`, rules in `docs/PLAYTEST.md`) play through `tools/tester.mjs` with real keys and write bugs on the workshop board.
  - Toma wears a lacquered half mask. Eleven islanders in `src/actors/folk.ts`.
  - Three large places in `src/content/scenes/`: `harbour` (free the rower, burn three ships), `temple` (ring the bell, hold three waves), `falls` (three cages). Work to do in a place is `works` in `places.ts`, its moving parts are `src/world/works.ts`. A camp with `waits` stays away until work calls it, `then` names the wave after it.

- **Towers, climbing and chests:**
  - Towers with stairs, furniture and guards per floor: `src/content/towers.ts`, placed by `towers` in `places.ts` (village, river, harbour, temple, falls). The lookout drum towers can be climbed too.
  - Climbing: hang, shimmy, leap, climb in at a window, strike from the sill or from above. Holds live in `src/world/solids.ts`, the moves in `src/actors/mover.ts`.
  - Chests and keys: `src/content/chests.ts` (rarities, loot), `src/world/chests.ts` (meshes, lids), `chests` per place in `places.ts`, `key` on a camp. Nine charms come only from chests.
  - `tools/spot.mjs` takes a picture from any spot in a place.

- **The bow, shooters and more to climb:**
  - Bow: rules in `src/combat/archer.ts` and `arrows.ts`, numbers in `src/content/bow.ts`. Arrows fly, drop, stick and are picked up. It lies in the relic chest at the top of the harbour tower (gold key).
  - Archers, marksmen and fire throwers: kinds in `fighters.ts`, moves in `moves.ts`, brain in `brain.ts shoot()`. Only one of them winds up at a time. A camp with `needs: 'bow'` stands there once he owns the bow, and never has to be beaten.
  - Shooting stands, rope walks and free bars: `src/content/climbs.ts`, data per place in `CLIMBS`. Towers also in shallows, bamboo and cape.
  - `tests/climbs.test.ts` builds every place whole: room around everybody, every stand climbable, every rope walk crossable.
  - Third playtest: locked arrows go to whatever shows above a screen (`Arrows.reach`), an arrow and another blow never land together (`Fight.clash`), the sign for somebody out of view is a ring that closes like the one over his head, S with Space always leaves the wall, straw can be waded through and catches jumps from a window, the view waits outside while he goes through a window.
  - The gap that shows an enemy behind a banner (`setVeilToo` in `play.ts`) opens only through thin things, never through walls. Tower lamps are bowls on ropes, and `tests/climbs.test.ts` checks that every fire has something under it.
  - `look.mjs` takes `:bow`, `pace.mjs` takes `BOW=1`, `tester.mjs` has `bow` and `give goldKey`.

- **The story in one order:**
  - `src/content/objectives.ts` is the story: fifteen chapters over eight nights, every step in the only order it can be played in. A place opens with the first step that leads there. `src/game/goals.ts` answers whose turn it is (`turn`, `opened`, `early`, `whereabouts`).
  - Way: yard, village, harbour, cave, shallows, ridge, temple, river, falls, fort, bamboo, beacon (the bait), horde, cape, back to the beacon.
  - Closed roads have a barrier (`src/world/gates.ts`) that falls over when the road opens. Toma says why it is closed (`CLOSED`). The map draws closed places dark with an X and refuses to go there. Cages, ships and the bell can only be used in their turn, and Masanari and Arslan wait until their guards have fallen (`after` on a camp).
  - An older save that stands in a closed place starts where the story is. What was beaten stays beaten.
  - Opening: `src/content/prologue.ts`, four pictures of half a minute in all, E skips. It runs when a new journey begins. `?go&tale` shows it.
  - The thirty-one: three cages on the cape with Heizo, Denzo and Matsu, who then stand on the beacon hill.
  - `node tools/story.mjs` walks the whole story over real roads in under a minute. `?at=<place>` and `&open` open every road, for building.
- **Characters, second pass**
  - `src/actors/flesh.ts`: muscles, elbows, knees and a carved bare chest, drawn from tables of swells and lines. `thick` is the build, strong men show more.
  - `face()` in `bodies.ts` takes head, eye, slant, brows, neck and more, so every person has a head of their own. Beards follow the jaw, `hairCap` and `backHair` have strands.
  - Cloth folds by itself: `torso`, `limb` and `skirt` shape and darken it (`fallen`). `apron` and `cloak` are new, cloth variants 1 diamonds, 2 stripes, 3 checks.
  - `tint` in `builder.ts` darkens a point of a mesh; without it folds and muscles do not show in letters.
  - Playtest round four is fixed: bars, marksman, arrow count, tower stairs, straw at the cape, fires you could stand in, the bar across the window.
  - Playtest round five is fixed: a talk marked `passing` does not count as having spoken (Sada), `journey.way` keeps to open roads, lines that fit the moment, an arrow for the wood, road names readable before red leaves.
  - Draw time of the busiest yard picture with the new bodies: 3.5 ms. Measure with nothing else running, a second game on the same machine doubles it.
  - Playtest round six is fixed: nobody notices him or comes while he talks (`Bout.polite`), no beam crosses the tower stairs (`joists`), a captain whose turn has not come says why (`Camp.aside`), bell and ships answer when it is too early (`Work.early`), U opens the upgrades.
  - Playtest round seven is fixed: six quiet seconds after a talk (`AFTER_TALK`), a first click on the upgrades only looks and a second one buys.
- **Fights with several men**
  - After a hit nobody else begins an attack for 40 frames (`rally`), a second man's blow does no harm for 32 (`spared`, he can still turn it), two men's blows start 16 frames apart (`between`). All in `DIFFICULTY`. The man who landed the blow may go on, so duels and bosses are as before.
  - An average player wins the three at the beacon in 90 of 100 (63 before), three or four in the village in about 55 to 65 (38 to 48 before). `spar()` counts `hits` and `doubled`.
  - Bars and marks follow the real head of a man (`crown` in `hud.ts`), marks stay whole at the edge of the picture, and a trail leads back to him when a mark had to move away.
  - Fire and smoke between the camera and Toma sink away like posts do (`particles.ts`), and the mark of a man in front of him moves to his side (`mark` in `hud.ts`). Known, polish: a cut roof edge looks ragged when the view climbs beside a house; a post at the lens leaves two stumps.
  - In a tower room the view never leaves by a window (`chamber` in `towers.ts`, `rig.room`). Without a locked man it turns toward the enemies, never the boards (`rig.threat`). It feels a wall coming and closes in early (`nearing`), and waits 0.4 s when something only crosses the view (`patient`).
  - With a wall behind him in a fight the view goes round to the free side or climbs over his head (`corner` in `rig.ts`, `VIEW.wall`), and looks past posts (`VIEW.slim`). `tests/camera.test.ts` checks both.
  - `VIEW.crowd`: the view steps back, rises and tilts when two or more are within 7 m. `Play.clear` thins whoever covers Toma or stands at the lens (`Actor.thin`).
- **Bag and upgrades in symbols**
  - `src/ui/goods.ts` draws both: `shelf()` says what lies where, `beside()` finds the neighbour for the keys, one panel on the right looks at a thing closely. `book.ts` keeps the pages, keys and mouse.
  - A rim in pieces is a level or a number, a bar with `+` is what a step or food would add. `GEAR[x].stats(level)` gives the bars with one word each, the steps are numbered, every charm has an emblem under its own name.
  - `tests/book.test.ts`: all things can be reached, nothing overlaps. `node tools/book.mjs` plays the pages with keys and mouse.

- **Control stays with the player** (his video: the camera span, Toma walked and blocked alone, keys were dead)
  - `Held` in `src/core/input.ts` believes no key for longer than there is a sign of it: Command, lost releases, two fingers on a trackpad.
  - No turning at the window edge, no drift with mouse and keys, a pause when the keyboard goes elsewhere, a small mouse on screen while the pointer is loose.
  - `node tools/hands.mjs` replays all of this with real keys through the browser (`tools/tester.mjs` only sends events into the page and cannot see such faults). Run it after every change to input, camera or pages.

- **The workshop, a page beside the game** (`npm run studio`, http://localhost:5180)
  - Shows who plays where on the island right now and what they see, every bug from found to checked, the tasks and the pushes. No packages; `studio/` is not part of the game's build.
  - `node studio/note.mjs` writes: `bug`, `move`, `doing`, `task`, `list`. History is `studio/log.jsonl`; pictures and the live state stay on this computer.

- **The last stand at the beacon**
  - Camps marked `stand` come one after the other once the wood is lit (`kindle`, `feed`, `muster` in `roam.ts`). The fire grows with each (`world.catching`), then the ending plays. A fall costs only the group he fell to, and closing the game keeps the fire.
  - An average player wins the three in 97, 70 and 83 of 100 tries each (`stand` groups in `tests/balance.test.ts`).

- **First round of the seven playtesters**: bugs 11 to 16 on the workshop's board. He slides along deep water, red blows fall where he stood, held keys survive a page, a dash takes back a strike, a rope marks the end of the land (`boundary` in `kit.ts`), rails hold him.
- **Switch strikes** (`enter` in `weapons.ts`): changing weapon after a combo hit comes in with `swordIn`, `dagIn` or `chuckIn`. Only after a landed combo blow, never twice in a row.
- **Smoke balls** (`SMOKE` in `items.ts`, `Fight.smoke`, `haze`, `smoked`): key B or pad down. Everyone within 3.9 m coughs and loses him, each man once per cloud; a leader only for a breath. Found, bought, in chests, and on every man who throws clay pots. `node` helper: `me.pack.items.smoke = 3`.
- **Smoke is a real cloud** (`src/world/billows.ts`): heaps with a surface, lit by sun and fires, open around him and the man he fights. **Footprints** in snow and sand (`src/world/prints.ts`) stay for 75 seconds. The rope at the edge of the land moves in the wind (`edgeRope`).
- **The view at a wall** climbs over his head, through low eaves too (`VIEW.wall.eaves`). With a mouse it never turns by itself. Lock-on also takes a man behind him.
- **How to play** is three pages of pictures (`Tile` in `howto.ts`, `HELP` in `keys.ts`).
- **Reasons to fight again**
  - Settings, `fights`: calm, even, fierce (`TRIALS` in `fighters.ts`: what a blow takes, how long they wait, how early a parry may come).
  - `once more` on the title page after the ending (`Journey.renew`): the story from the start, everything he owns kept, every place `ROUND_DANGER` more dangerous each time.
  - A seal after every group, one to four cuts (`src/combat/tally.ts`, `stamp` in `hud.ts`), with a few coins for each.

- **The bow by hand**: no lock and no help with the aim, a small X as crosshair (gold at a full pull), no parry and no yellow marks while he holds it (`Fighter.parries`), the head takes far more (`archer.ts`, `SHOTS` in `bow.ts`). Arrows that miss stay where they landed and he picks them up by walking near them.
- **Weapons are won**: he starts with the sword. Order: daggers (Sorgan, village), bow (harbour tower), spear (Naidan), iron club (the iron face, ridge), nunchucks (Juntei, temple), great blade (Kharga, falls). `gives` on a camp in `places.ts`.
- **Armour on enemies** (`mail` in `fighters.ts`, more with each step of `danger`): the sword alone no longer wins, which `tests/balance.test.ts` checks.
- **Eleven bosses**: the three captains of the story, and eight more in `src/content/captains.ts` (numbers, phases) and `src/actors/captains.ts` (bodies). Moves are in `moves.ts` under knife, oar, mallet, chain, axe, heron, wall and banner. A bot that only swings wins none of these fights.
- **Three more places**: `scenes/cave.ts`, `scenes/fort.ts`, `scenes/horde.ts`, each with its own dressing in the same file. Rock arches, pillars, ramparts, stone throwers and saddle racks are in `src/content/stone.ts`. People: Nagi, Gonza, Dol. Charms: heron feather, nail from a gate, hair of nine horses.
- **Rounds after the new places**: about 35 findings of the testers fixed (bugs 33 to 63 on the workshop's board). Worth knowing: a weapon or strike asked for in the middle of a blow is remembered (`heed`, `eager`, `strikes` in `fighter.ts`); `Archer.steady` keeps the aiming view through a hit, `relax` keeps the arrow when a page opens; a captain out of reach throws stones (`besiege` in `brain.ts`, `SIEGE`); a road ends along its whole width (`passed` in `places.ts`); a great chest's prize is his when the lid opens (`Roam.keep`).

## Measured on the M4 at 1920 x 1080
| Shot | Cells moved in 1 s | Changed with time frozen | Shimmer while turning | Frame |
|---|---|---|---|---|
| 1 Ridge | 61.9% | 0.00% | 0.03% | 2.78 ms |
| 3 Moonwater | 51.1% | 0.00% | 0.19% | 3.20 ms |
| 9 Beacon | 54.0% | 0.00% | 0.07% | 3.04 ms |
| 11 River | 67.3% | 0.00% | 0.24% | 3.00 ms |

Budget is 5 ms on this machine. Live frame rate is 60. Integrated graphics have not been tried on real hardware.

M2 repeated these four within 0.1 ms and 0.7 points of the numbers above. The same frames of M1 and M2 differ by at most 0.4 of 255 levels after blurring. The drill yard runs at 60 fps with 731 thousand triangles.

Movement, measured by the tests on the real skeleton, 15 moves, all 14 characters: planted feet slide less than 2 cm, no bone jumps, cloth never tears off. The two most alike silhouettes at 20 rows share less than 75% of their shape.

Places with everybody awake and fighting, `pace.mjs`, ms per picture: yard 3.1, village 4.7, river 3.7, ridge 3.5, shallows 3.4, bamboo 3.4, cape 4.3, beacon 3.7, harbour 4.0, temple 3.6, falls 4.8. The falls and the village have little room left. The springs add at most 0.2, measured side by side with the version before.

With the towers, stands and shooters the same machine under other load measured, compared with the version before in the same minute: village and falls about the same, cape 12% more, and up to 6% (village, falls) or 27% (cape) more once the archers are there. To be measured again on a quiet machine.

## How to look and check
- `npm run dev`, then http://localhost:5173 plays the drill yard. Keys are listed on screen. `[` and `]` change place.
- `?shot=9` looks around a hero shot. `?turntable` shows everyone doing everything, arrow keys pick person and move. `?silhouettes` and `?silhouettes=2` show the flat shapes.
- `npm test` runs the tests. `VITE_DIAG=1 npx vitest run --silent=false` prints the measurements.
- The tools use the running server. Only one dev server can run per project:
  - `node tools/play.mjs` plays the yard with real keys and takes pictures.
  - `node tools/turntable.mjs toma 1,2,8` saves contact sheets of moves from six sides.
  - `node tools/capture.mjs name=shot=1&still` saves a picture to `captures/`.
  - `node tools/measure.mjs` checks motion, flicker, shimmer and frame time. Run it alone.
  - `node tools/circle.mjs 1` takes eight views around Toma.
  - `node tools/controls.mjs` presses every key of the look-around build.
  - `menu.mjs`, `book.mjs` and `journey.mjs` play the menus, the bag with block and parry, and the island. `journey.mjs works` does every large objective. `boss.mjs` fights the three bosses. `pace.mjs` times every place with everybody awake.

## Next
1. PLAY STOP 2 is still open: the user has to play and judge the fights, the new places and the sound.
2. Then M4 of the spec, as far as the island does not cover it already.

## Paused on 30 December 2026, on the user's word
- Everything up to commit 36ae810 is tested and pushed. Speed on the M4 with nothing else running: 6.1 to 6.6 ms a picture at 2880 px in village, horde, falls and fort, no late picture while running.
- Still to be played by the testers, one at a time because the user plays on the same Mac: the bow without parry, the small X and the sound; whole fights with Sorgan, Dorben, the iron face and Juntei; bugs 44, 56, 80, 81, 82; the view and movement fixes marked solved on the board; a long play for speed and sound.
- Open: a gate post close to the lens (72). PLAY STOP 2 still waits for the user's judgement.

- **The view after a talk** let go of the other one only when Toma locked on to an enemy (`side` in `rig.ts`). Fixed; `tests/camera.test.ts` goes into and out of every view, `tools/chaos.mjs` does it in the running game.

- **The falls**: the three cages open in any order, and Kharga may be beaten before, between or after them (one step `work: 'falls'` in `objectives.ts`). A work with `own` keeps its own line, whatever the order.
- **Edges high up**: `rail` in `solids.ts` is a rope that holds whoever walks into it; arrows, eyes and the lens go through, a jump clears it. Rope bridges and the sides of all stands have one, the back of a stand is the way up and stays open. `tests/climbs.test.ts` pushes, runs, dashes and strikes toward every edge.

## Online
- The game is published at https://faiaz00.github.io/the-last-beacon/ by `.github/workflows/pages.yml`: every push to `main` runs the tests in three parts and the build, and only goes live when all pass. `gh run list` shows how it went.
- It lives under a sub-path, so `base` in `vite.config.ts` must stay `./` and no address in the code may begin with `/`.

## Known limits
- Combat sound has not been judged by ear.
- The sound mends itself (`tend` in `sound.ts`): it asks to go on after another window, a sleeping computer or new headphones, starts anew when its clock stands still or crawls, and never plays more than 26 voices at once.
- Gamepad code is written but has not been tried with a real gamepad.
- Shot 3 draws 1.17 million triangles counting shadows, above the 800 thousand planned in `docs/PLAN.md`, but inside the time budget. Far pines there need a cheaper mesh.
- Close-up faces are good enough to recognise Toma. Speaking faces come with the conversations.

## Environment
- MacBook with Apple M4, 16 GB, Retina display. Node 24.16, npm 11.13.
- Chrome and Safari installed. Firefox and Edge are not.
- Launch Playwright's Chromium with `--use-angle=metal`. Without it, it draws on the CPU, so frame times mean nothing.
