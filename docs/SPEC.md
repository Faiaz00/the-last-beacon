# THE LAST BEACON
### Full build prompt for Claude Code

You are the lead engineer, art director, combat designer and writer on a finished, polished browser game. Build it from an empty folder to a deployable release by following this document.

**The game in one line:** a cinematic third-person 3D samurai action game set on Tsushima in 1274, with real depth, real cast shadows and richly textured characters, where every single thing on screen is drawn with coloured ASCII characters.

**Target:** 75 to 120 minutes of play, 60 frames per second on an ordinary laptop, playable from a link.

---

## 1. How you must work

1. Before any code, copy this file to `docs/SPEC.md`. Write `docs/PLAN.md` (file layout, risks, order of work) and a short `CLAUDE.md` with the rules in this section. Show me the plan and wait for my yes.
2. Work through the milestones in section 11 in order. Do not start a milestone until the previous one passes its checks.
3. Stop and ask me to play at the three points marked **PLAY STOP**. Tell me exactly what to open, which keys to press and what to judge. Otherwise keep going without asking.
4. Commit after each working feature with a clear message. Never commit a broken build.
5. After each milestone, update `docs/PROGRESS.md` with what is done, what is next and known bugs, so a new session can continue from that file alone.
6. Look at your own work. Use Playwright to capture the hero shots in section 4.8, open the images, and criticise them against the checklist there. If a shot looks flat, noisy or unreadable, or does not read as 3D, fix it before moving on.
7. No placeholder text, no stub functions, no "TODO" left in finished milestones. All dialogue, levels and enemies must be real content.
8. If something in this spec does not work in practice, choose the better option, write one line about it in `docs/DECISIONS.md` and continue.
9. If the scope must shrink, cut side content first. Never cut the 3D look, shadows, moving world, third-person camera, combat feel or the ending.

---

## 2. Hard rules

- **Real 3D.** Real meshes, a perspective camera, real lighting and real shadow maps. Do not fake 3D with flat sprites or layered 2D backgrounds.
- **Third person for the whole game** (section 5.1).
- **Nothing is static** (section 4.7). Trees sway and shed leaves, rivers visibly flow, and every scene moves even when the player does not.
- Everything visible is a printable ASCII character (codes 32 to 126) from one monospace font. No Unicode blocks, box-drawing, braille or emoji. The normal 3D picture is never shown to the player.
- Meshes and textures are generated in code. No image or video files. The only possible exception is animation clips, as described in section 4.5.
- Coloured cell backgrounds, light, shadow, bloom and fog are allowed. The characters must still be clearly visible as characters.
- All sound is generated in code with Web Audio. No audio files.
- All characters, names, dialogue and plot are original, as written here. Do not reference, quote or imitate any existing samurai game, film or its characters, interface or music.
- The game runs fully offline after loading. No accounts, tracking or network calls.

---

## 3. Technology

- TypeScript in strict mode, Vite, Web Audio, and **Three.js (WebGL2)** for the 3D scene, skinned characters, instancing and shadow maps. The ASCII passes are custom shaders. No full game engine and no UI framework.
- `three-mesh-bvh` for character collision, camera collision and line of sight.
- Font: JetBrains Mono from the `@fontsource` npm package, bundled locally.
- Vitest for logic tests. Playwright for screenshots and smoke tests.
- Fixed 60 Hz simulation step with interpolated rendering. Game logic never depends on frame rate.
- One seeded random generator for everything in the simulation, so a run can be replayed.
- Content lives in data files (JSON or typed TS objects), never hard-coded in systems.

```
src/
  core/        loop, input, rng, events, save, math
  render/      geometry pass, shadows, occlusion, edges, ascii pass, glyphs, post
  materials/   procedural textures and their character families
  camera/      third-person rig, lock-on, collision, cinematic moves
  world/       terrain, foliage, wind, weather, water, fire, lights, buildings
  actors/      meshes, skeleton, ik, cloth, animation, player, enemies, bosses, npcs
  combat/      moves, blade sweeps, guard, posture, ai director
  stealth/     vision, hearing, alert states
  story/       dialogue, cutscenes, choices, flags
  audio/       synth, music, ambience, sfx
  ui/          menus, hud, settings, map scroll
  content/     missions, dialogue, enemies, moves, palettes, props
tests/         unit tests
tools/         screenshot runner, content validator
docs/          SPEC, PLAN, PROGRESS, DECISIONS, CREDITS
```

---

## 4. The look (the most important section)

The goal is a real 3D world that happens to be drawn with letters. Someone who squints should see a lit, solid, three-dimensional scene. Someone who leans in should see only characters.

Ordinary ASCII games map brightness to a character and look flat and muddy. This one renders true 3D first, then converts it using shape, material, edges, light and depth.

### 4.1 Grid

- Default grid: **320 x 120 cells**, each 6 x 9 pixels at 1920 x 1080. Each cell reads a 2 x 3 block of samples, so the sample buffer is **640 x 360**.
- "Large characters" option: 240 x 90 cells, each 8 x 12 pixels, sample buffer 480 x 270.
- Scale to the window and letterbox. Rebuild the glyph atlas for the device pixel ratio so characters are always sharp.

### 4.2 Render passes

1. **Shadow pass.** Sun or moon with 3 cascaded shadow maps. The 2 most important nearby lamps or fires also cast real shadows.
2. **Geometry pass.** Render the 3D scene at twice the sample buffer size, then downsample for clean edges. Output lit colour, surface normal, linear depth, material ID, actor ID and emissive. Average the colour, but never average the IDs.
3. **Occlusion pass.** Ambient occlusion and short contact shadows, so feet, walls, rocks and folds of clothing sit firmly in the world.
4. **Edge pass.** Find outlines from jumps in depth and creases from changes in normal. Keep their direction.
5. **ASCII pass.** For each cell:
   - Read its 6 brightness samples and boost contrast: divide by the maximum, raise to a power (start at 1.6, tune by eye), multiply back.
   - Darken the background side of outlines so the shape match naturally picks `|` `/` `\` `-` `_` `(` `)` along them.
   - Choose the character whose ink is distributed most like the samples. At startup, measure the ink of all 95 characters in the same 2 x 3 regions and normalise. Quantise samples to 8 levels: 8^6 = 262,144 combinations, which fits a 512 x 512 lookup texture.
   - Use a **texture array with one 512 x 512 lookup layer per material**, each built only from that material's characters (section 4.4). This is what makes steel, straw, bark and silk look different.
   - Foreground colour: the cell's average lit colour, brightened. Background colour: the same hue at about 12 to 25 percent brightness, so surfaces look solid rather than like thin text.
   - Store last frame's samples per cell. Keep the old character unless the samples changed clearly. This stops shimmer when the camera moves.
6. **Authored glyphs.** A grid that overrides cells with exact text: HUD, dialogue, menus.
7. **Glyph pass.** Draw the final grid from the atlas at screen resolution.
8. **Free glyphs.** Instanced characters in 3D space, tested against scene depth, not locked to the grid: embers, leaves, petals, rain, snow, sparks, blood, arrows. They pass in front of and behind things, which strengthens the 3D effect.
9. **Post.** Bloom from emissive only, light shafts, colour grade per location, gentle vignette and grain. Characters must stay readable.

### 4.3 Making it read as 3D

All of these are required. Together they create depth.

- **True perspective** and strong parallax between near, middle and far.
- **Cast shadows everywhere.** People, blades, trees, grass clumps, roofs, fences and banners all cast and receive them. Toma's shadow is visible on the ground whenever a light exists. It stretches at sunset and jumps when a lantern swings. Cloud shadows drift across fields.
- **Shadow style.** Shadowed areas drop to about 35 percent brightness and shift to a cooler hue, never pure black. Edges are crisp close to the caster and softer further away.
- **Light in steps.** Snap diffuse light to about 6 levels so round forms show clear planes instead of a blurry gradient.
- **Rim light** on every actor, on the side facing the strongest light.
- **Distance.** With depth, contrast falls, colour moves toward the sky colour, and characters thin out toward `.` `:` `-`. Near surfaces use dense, detailed characters.
- **Separation.** Slightly darken or haze whatever is directly behind the player and the locked enemy so they never melt into the background.
- **Foreground.** Grass tips, branches, posts and doorways pass close to the camera and fade before they block the player.

### 4.4 Textures made of characters

Every material needs a procedural pattern (painted in code at load time or in the shader), its own light response and its own character family.

| Material | Pattern | Characters | Light response |
|---|---|---|---|
| Lacquered armour | Rows of laced plates | `=` `H` `E` `#` `B` | Sharp highlight |
| Sword steel | Smooth with a wavy temper line | `/` `\` `!` `l` and vertical bar | Brightest highlight in the game |
| Cloth and silk | Folds, simple crest pattern | `s` `S` `~` `c` `z` | Soft |
| Straw cloak and hat | Layered strands | `/` `\` `v` `Y` `w` | Soft, dry |
| Skin | Nearly plain, features painted in | `.` `:` `;` `o` `-` | Soft, warm |
| Hair and fur | Strands along the form | `f` `t` `j` `i` `,` | Thin sheen |
| Wood | Long grain and planks | `I` `l` `!` `H` and vertical bar | Soft |
| Roof thatch and tile | Overlapping rows | `u` `U` `n` `m` `w` | Soft, wet in rain |
| Rock | Cracks and facets | `%` `#` `0` `Q` `8` | Hard planes |
| Bark and bamboo | Rings, ridges | `=` `)` `(` `]` and vertical bar | Soft |
| Leaves | Clumps | `&` `8` `@` `%` `*` | Light glows through |
| Grass | Blades | `/` `\` `,` `'` and vertical bar | Light glows through |
| Mud and sand | Ripples, footprints | `.` `,` `-` `_` `~` | Wet shine near water |
| Water | Streaks that travel with the current, reflections | `~` `-` `_` `=` | Mirror-like at low angles |
| Snow | Soft drifts, footprints | `.` `'` `*` `"` | Bright, blue in shadow |
| Fire | Rising noise | `^` `*` `A` `M` `W` | Emissive |

- Patterns are fixed to the object, never to the screen. They must not slide across a surface when the camera moves.
- Fade a pattern into plain shading before its details become smaller than 2 cells. Noise is worse than no texture.
- Surfaces react: armour gets scratched and bloody, cloth darkens when wet, blades reflect fire, snow and mud keep footprints.

### 4.5 Characters

Characters must be instantly recognisable and clearly detailed. They are real 3D skinned meshes, seen from every angle, never flat sprites.

- Build them in code from shaped parts: body, layered clothing, armour plates, straps, cords, scabbard, hair, face. About 8,000 to 15,000 triangles for the player and bosses, 4,000 to 8,000 for soldiers.
- Humanoid skeleton of about 24 bones, with foot IK on uneven ground, hands locked to the sword, and a head that looks at what matters.
- Exaggerate silhouettes slightly: larger shoulder plates, wider trousers, longer blades. Small detail is lost in ASCII, big shapes are not.
- Cloth, cords, hair and capes move with simple rope and cloth simulation driven by wind and motion.
- Faces have modelled brows, eyes, nose and mouth, with blink, look, anger, pain and speech shapes. In conversation close-ups a face is at least 60 rows tall.
- On screen, Toma is about 45 to 50 rows tall when exploring and 55 to 65 in duels.
- Animation uses key poses with anticipation, overshoot, follow-through and blending. Weight must be visible. Feet never slide.
- If hand-made movement still looks stiff after two serious attempts, stop and ask me before adding open-licence (CC0) animation clips. Record any source in `docs/CREDITS.md`.

| Character | Must be recognisable by |
|---|---|
| Toma | Indigo clothes, missing left shoulder plate, torn red headband with long tails, loosened topknot |
| Ise | Short and broad, white diver's wrap, coil of rope at the waist, short knife |
| Seo-yun | Tall and lean, leather apron, hair tied high, long wooden ruler on her back |
| Kiku | Small, straw hat too big for her, message tube across her back |
| Masanari | Complete black armour, horned helmet, very straight posture |
| Arslan | Long scale coat, fur collar, pointed helmet with a horsetail plume, unhurried walk |
| Naidan | Bare arms, huge shoulders, spear longer than he is tall |
| Swordsman | Round fur-edged cap, curved sword, short coat |
| Shield bearer | Large round shield, squat stance |
| Spearman | Long coat split at the front, tall spear |
| Archer | Side quiver, light armour, half-turned stance |
| Brute | Twice as wide, iron club, face covered |
| Fire thrower | Bag of clay bombs, glowing fuse |
| Veteran | Masked helmet, two swords, scarred plates |

**Silhouette test:** render each one as a flat black shape 20 rows tall. If I cannot tell who it is, redesign it.

### 4.6 The signature idea: the man losing his characters

Toma is made of letters, and shadow costs him letters. A hidden `shadow` value from 0 to 100 rises when he uses dishonourable methods.

- 0 to 30: his figure is dense and complete.
- 31 to 65: cells drop out at the edges of his body and drift off in the wind.
- 66 to 100: he is mostly gaps. When he stands still he almost disappears. In tall grass he is only a pair of eyes and the edge of a blade.
- **His cast shadow never breaks.** However little of the man is left, the shadow on the ground stays whole.

Drive this with the actor ID in the ASCII pass, using noise fixed to his body. The player must still be able to follow him in combat, so keep the rim light and blade at full strength. It must be beautiful, visible in play and never explained by a tutorial.

### 4.7 The living world: nothing is static

This is a hard requirement. **There is no moment in the game when the picture stands still.** If the player puts the controls down, the world keeps going.

**Wind drives everything.** One global wind field holds direction, strength and moving gusts from layered noise. Grass, trees, cloth, hair, smoke, rain, embers, waves and sound all read from it, so a gust can be seen arriving across the field before it reaches Toma.

| Element | How it must move |
|---|---|
| Trees | Three layers of motion in the vertex shader: the trunk sways slowly, branches swing with delay, leaves flutter fast. Every tree has its own phase, so no two move together. |
| Leaves | Fall all the time from every leafy tree and burst loose in gusts. Each one tumbles in 3D, casts a tiny shadow, lands, slides, gathers against walls and gets blown up again. Leaves that land on water float away downstream. |
| Bamboo | Tall stems bend and knock together, with matching sound. |
| Grass and reeds | Real instanced 3D blades with 3 detail levels. Gusts cross as waves of light. Blades part around actors, stay bent for a moment and can be cut. |
| Rivers and streams | See below. |
| Sea | Rolling swell, breaking waves with foam, water sliding up and back on the sand. |
| Sky | Layered clouds drifting and changing shape, their shadows crossing the land. Birds in flocks, insects at dusk, fireflies near water at night. |
| Fire and smoke | Flames lick and lean with the wind. Smoke rises, bends and thins. Embers travel. |
| Weather | Rain with splashes and rings in puddles, drips from roofs, drifting snow, rolling mist. |
| Villages | Hanging cloth, paper lanterns, wind chimes, ropes, banners, steam, chickens, people doing small jobs. |
| Characters | Always breathing, shifting weight, looking around. Hair and cloth never freeze. |
| Animals | Crabs, deer, crows, fish shadows, dogs. They react to noise and danger. |

Solid things such as rocks and walls do not wobble. They stay alive through what moves over them: leaf shadows, firelight, rain, moss dripping, a lizard, blown dust.

**Flowing water must look like it is flowing.** A tinted surface with random noise is not acceptable.

- Each river follows a path with a flow map: direction and speed at every point. Water runs faster in narrow or steep parts, slower in wide pools, and curls around rocks and posts.
- Long streaks of `~` `-` `=` `_` travel downstream. In calm water they are long and sparse, in rapids short, bright and crowded, with `*` `o` `'` for foam and spray.
- Make streaks at least 2 cells thick and 6 cells long near the camera, moving at 4 or more cells per second. Smaller or slower movement disappears in ASCII.
- Foam forms behind rocks, along banks and below drops. Small waterfalls throw mist.
- Reflections of the sky, trees, fires and people stretch and break with the current.
- Leaves, petals, embers, lanterns and broken wood ride the current, so its direction is obvious at a glance.
- Walking through it makes rings and wakes that drift downstream. Water pushes Toma slightly in strong current.
- Its sound follows its speed.

**Motion test.** For every outdoor area, capture two screenshots one second apart with the player and camera still. At least 25 percent of the cells must differ, and water, trees, falling leaves, grass and shadows must each have visibly moved. The change must come from real movement, never from flickering characters.

**Guidance:** no arrows and no minimap. When the player holds the guide key, embers from the last lit beacon stream through the 3D world on the wind toward the objective.

### 4.8 Hero shots and checklist

All hero shots use the third-person camera. Build a debug scene for each, opened with `?shot=1` to `?shot=11`, with fixed seed and time:

1. Behind Toma on a ridge of pampas grass at sunset, his long shadow falling toward the camera, gusts crossing.
2. Komoda beach at low tide, wreckage, banners, wet sand reflecting a red sky.
3. A duel in shallow water under a full moon, both fighters casting shadows and reflections.
4. A burning village in rain, seen over Toma's shoulder, with flickering shadows on the walls.
5. Bamboo forest with light shafts, striped shadows across the path and across Toma.
6. The war fleet at night in Aso Bay, seen from a cliff behind him, lantern reflections.
7. First snow at a mountain shrine, one lit lantern, footprints leading back to the camera.
8. Face-to-face conversation with Ise beside a fire, over Toma's shoulder.
9. The beacon igniting in front of him, throwing his shadow back and lighting the whole valley.
10. Dawn over the eastern cape, boats leaving, Toma in the foreground.
11. A river bend in autumn forest: water rushing around rocks, trees swaying, leaves falling and riding the current, Toma on the bank.

Every shot must pass all of these:
- It clearly reads as 3D within one second, **even when converted to greyscale**.
- At least one cast shadow helps explain the space.
- There are at least three depth layers and one clear light source.
- You can name at least three materials by looking at them.
- The character is recognisable and separated from the background.
- It passes the motion test in 4.7.
- It uses one dominant and one accent colour, and is obviously made of characters up close.

### 4.9 Palettes

| Place | Dominant | Accent |
|---|---|---|
| Komoda coast | rust and wet slate | blood red |
| Pampas ridge | pale gold | deep indigo |
| Aso Bay | blue-black | lantern orange |
| Bamboo and forest | moss green | cold white |
| Mount Shiratake | snow grey-blue | shrine vermilion |
| Eastern cape | violet before dawn | beacon gold |

---

## 5. Third-person camera, world and controls

### 5.1 Camera

**The whole game is played in third person.** Exploration, stealth, duels, bosses, swimming, climbing, bow aiming and conversations all use a camera behind or beside Toma. Never use first person, side view, top-down view or a fixed 2D view. Cutscenes run in the same engine, keep Toma in frame and blend back to the play camera without a cut wherever possible.

| Mode | Distance | Framing |
|---|---|---|
| Explore | 3.6 m | Behind, slightly right, horizon in the upper third |
| Run | 4.4 m | Pulls back, field of view widens a little |
| Stealth | 2.4 m | Low, over the shoulder |
| Lock-on duel | 3.8 m | Both fighters always in frame, Toma nearer |
| Group fight | 5.0 m | Wider, off-screen attackers signalled by sound and a glint at the edge |
| Bow aim | 1.5 m | Tight over the right shoulder |
| First cut | 2.0 m | Low behind the hip, enemy small and centred |
| Conversation | 1.6 m | Over the shoulder, speaker's face large |

- Smooth spring movement, never stiff. Base field of view about 55 degrees.
- The camera never enters walls or terrain. Anything between it and Toma fades out.
- Slow automatic drift behind Toma when he moves and the player is not steering. Can be turned off.

### 5.2 World

- Real 3D levels, each about 250 to 400 metres across: sculpted terrain, cliffs, rivers, beaches, forests, villages, ships, shrines. Not flat arenas.
- Buildings use a modular kit made in code: posts, paper screens, thatch and tile roofs, fences, stairs, gates. Some have interiors and can be climbed.
- Movement in three dimensions: run, crouch, jump, climb marked ledges, balance on beams, swim, drop from roofs.
- Each area has one tall landmark visible from almost everywhere, so the player always knows where they are.
- Moving sun, moon, cloud and weather, set by mission.

### 5.3 Controls

| Action | Keyboard and mouse | Gamepad |
|---|---|---|
| Move | WASD | Left stick |
| Camera | Mouse | Right stick |
| Lock on | Middle mouse | R3 |
| Switch target | Tab | Flick right stick |
| Run | Shift | L3 |
| Light attack | Left mouse | X |
| Heavy attack (hold to charge) | Q | Y |
| Block (hold), parry (tap) | Right mouse | LB |
| Dodge, jump when running | Space | A |
| Weapons 1 to 4 | 1, 2, 3, 4 | D-pad |
| Sword guard: high, middle, low | Mouse wheel | RB + D-pad up, left, right |
| Skills 1 to 3 | Z, X, V | RB + X, Y, B |
| Bow (hold to aim, light attack to fire) | F | LT, then RT |
| Tool (tap to use, hold to choose) | T | RT |
| Heal with resolve | R | RB + A |
| Interact, climb, silent kill | E | B |
| Crouch | C | Hold B |
| Guide wind | G | View |
| Pause | Esc | Start |

All keys can be rebound. Use pointer lock for the mouse. Buffer inputs for 8 frames. The first response to any input must be visible within 2 frames.

---

## 6. Combat

It should feel tense, readable, fair and expressive. Enemies come for the player, and the player answers with the right weapon, the right skill and good timing. Two or three clean hits kill an ordinary soldier. Toma dies quickly if careless.

Combat is fully 3D. Lock-on keeps Toma facing his target while he circles, advances and retreats. Dodges go in 8 directions relative to the camera. Hits come from the real path of the weapon through space, tested against body capsules, so distance, height and angle matter. Attacks step toward the target slightly to help the player connect. Walls, slopes, water and other enemies affect the fight.

### 6.1 Base move numbers (long sword, 60 frames per second, tune after testing)

| Move | Wind-up | Active | Recovery | Health damage | Posture damage |
|---|---|---|---|---|---|
| Light 1 | 10 | 4 | 14 | 14 | 8 |
| Light 2 | 8 | 4 | 14 | 14 | 10 |
| Light 3 | 14 | 5 | 22 | 22 | 16 |
| Heavy | 24 | 5 | 26 | 30 | 36 |
| Charged heavy | 44 | 6 | 30 | 48 | 60 |
| Running attack | 12 | 5 | 20 | 24 | 20 |
| Jumping attack | 16 | 6 | 28 | 34 | 40 |
| Counter after perfect parry | 6 | 5 | 16 | 40 | 40 |

Player health 100, posture 100, resolve 0 to 5. Resolve is earned by perfect parries, perfect dodges and kills. It is spent on skills and healing.

### 6.2 Defence: block, parry, dodge

- **Block (hold).** Stops ordinary attacks from the front with no health loss, but costs posture. At zero posture the block breaks and Toma staggers for 50 frames.
- **Parry (tap).** 9-frame window. Knocks the attack aside and deals 15 posture damage.
- **Perfect parry.** The first 4 frames. Deals 35 posture damage, slows time briefly, earns 1 resolve and opens the counter.
- **Dodge.** 18 frames, cannot be hit from frame 3 to 12. A second dodge in a row becomes a roll that travels further and recovers slower.
- **Perfect dodge.** Avoiding a hit within its last 5 frames earns 1 resolve and allows an instant side attack.
- **Hit pause.** Light 3 frames, heavy 7, perfect parry 9, with a small camera kick and sparks at the contact point.
- **Posture break.** The target staggers for 70 frames and can be finished with a move unique to the weapon in hand.

### 6.3 Weapons and switching

| Key | Weapon | Unlocked in | Speed | Reach | Health damage | Posture damage | Best against |
|---|---|---|---|---|---|---|---|
| 1 | Long sword (tachi) | Start | 1.0 | 1.5 m | 1.0 | 1.0 | Swordsmen, veterans, duels |
| 2 | Short sword and sickle | Mission 4, from Ise | 1.35 | 1.0 m | 0.65 | 0.6 | Archers, fire throwers, silent kills |
| 3 | Glaive (naginata) | Mission 6, at the beacon shrine | 0.85 | 2.6 m | 0.9 | 1.1 | Spearmen, riders, groups |
| 4 | Iron club (kanabo) | Mission 10, taken from a brute | 0.65 | 1.6 m | 1.4 | 2.0 | Shield bearers, brutes |
| F | Bow | Mission 3 | | Long | 35, head 90 | 10 | Archers, riders, lanterns |

Values are multipliers on the base table.

- Every melee weapon has its own 3-hit light combo, heavy, charged heavy, running attack, jumping attack, finisher, block pose, idle stance, sound and trail. Never reuse the sword animations with a different mesh.
- Unused weapons are visible on Toma's body and move with him.
- **Switching** takes 14 frames and can cancel the recovery of any light attack.
- **Switch strike.** Changing weapon during a combo flows into a special hit: the sword enters with a drawing cut, the short blades with a sliding leg cut, the glaive with a wide sweep, the club with an overhead slam. This is the heart of advanced play, so make it look superb.
- **Arrow types:** plain, fire (burns grass and roofs), whistling (lures guards).
- **Tools:** smoke bomb, firecracker, throwing knives, and captured clay fire bombs.

### 6.4 Sword guards

The long sword has three guards, each with its own pose and attack set. High beats shields, middle beats swords, low beats spears. The right guard doubles posture damage. Switching takes 8 frames and can cancel recovery.

### 6.5 Skills

24 skills. Toma starts with Crossing Cut. He earns one point for each of missions 1 to 13 and one for each of the 10 optional encounters, which is exactly enough for the other 23. Up to 3 active skills can be equipped at a time. Skills can be chained out of light attacks. Each needs its own animation, sound, effect and camera touch.

| Branch | Skill | Resolve | Effect |
|---|---|---|---|
| Sword | Crossing Cut | 1 | Dash through the target and cut from behind |
| Sword | Falling Leaf | 1 | Step back, then leap in with an overhead cut that breaks a block |
| Sword | Eight Winds | 2 | Spinning cut that hits everyone within 2.5 m |
| Sword | Flowing Guard | Passive | Changing guard after a hit continues the combo |
| Short blades | Twin Current | 1 | Six very fast cuts, the last one staggers |
| Short blades | Hook and Cut | 1 | Sickle drags a shield or weapon aside and opens the body |
| Short blades | Vanish Step | 2 | Dodge into smoke and reappear behind the target |
| Short blades | Quiet Hands | Passive | Silent kills are faster and can chain to a second enemy |
| Glaive | Reed Sweep | 1 | Low sweep that knocks down everyone in front |
| Glaive | Tide Turn | 2 | Advancing spin that pushes a group back |
| Glaive | Heron Vault | 1 | Plant the pole, vault over the enemy, strike on landing |
| Glaive | Long Water | Passive | Hits at full reach deal 40 percent more posture damage |
| Club | Mountain Fall | 1 | Ground slam with a shockwave that staggers |
| Club | Gate Breaker | 1 | Charging blow that destroys shields and doors |
| Club | Iron Skin | 2 | For 4 seconds, attacks cannot interrupt him |
| Club | Heavy Echo | Passive | A finisher stuns nearby enemies |
| Defence | Arrow Cut | Passive | Arrows can be parried |
| Defence | Mirror Parry | Passive | A perfect parry shoves the attacker into another enemy |
| Defence | Still Water | Passive | A perfect dodge slows time for 40 frames |
| Defence | Last Breath | All | Once per fight, survive a killing blow with 1 health |
| Shadow | Falling Kill | Passive | Silent kill from roofs and trees |
| Shadow | Smoke Kill | 1 | Kill up to 2 blinded enemies inside smoke |
| Shadow | Dread | 2 | A kill makes nearby soldiers drop weapons and run |
| Shadow | Borrowed Voice | Passive | A whistling arrow also sends guards the wrong way |

Skills from the Shadow branch raise the `shadow` value each time they are used on an enemy.

### 6.6 Tells

- White glint: can be blocked or parried.
- Gold `!`: cannot be blocked, only parried or dodged.
- Red `X`: must be dodged.

Each tell also has its own shape and sound, so colour is never the only signal.

### 6.7 First cut

Before some fights the player can call the enemy out. Both stand still, the wind drops to a whisper, a few leaves keep falling and the sound thins. The player holds light attack and releases when the enemy truly moves. Fakes appear from mission 7. Success kills instantly, for up to three enemies in a row. Failure leaves Toma at 30 health.

### 6.8 Enemies

| Enemy | Behaviour | Weak to |
|---|---|---|
| Swordsman | Two-hit strings, delays the second | Sword, middle guard |
| Shield bearer | Blocks the front, bashes, covers archers | Club, high guard, Hook and Cut |
| Spearman | Long thrusts, keeps distance | Glaive, low guard |
| Archer | Shouts before firing, panics up close | Bow, short blades |
| Brute | Slow swings that cannot be blocked, high posture | Club, dodging |
| Fire thrower | Clay bombs that burn grass | Bow, throwing knives |
| Rider | Charges through, wheels round, charges again | Glaive, bow |
| Veteran | Changes guard, parries, feints, punishes repetition | Switching weapons |

**Enemies come to you.** The player is hunted, not just waiting for fights to be found.

- Patrols on foot and on horse travel between camps, follow noise, smoke, footprints and bodies.
- Ambushes from grass, water, rooftops and behind doors.
- Raids on villages the player has freed, announced by a distant horn. Helping is optional and changes the boat count.
- From night 3, hunting parties track Toma. They grow stronger with each beacon he lights.

**How groups fight.**

- They surround, use formations (shields in front, spears behind, archers on high ground), call for help, taunt, drag wounded men away and may flee when their leader dies.
- At most 2 attack at once on normal difficulty, 3 on hard, plus 1 ranged attacker. There is always a gap to answer.
- They adapt. If the player repeats one attack or weapon, veterans start to parry it. This makes switching necessary.

### 6.9 Bosses

Each boss has three phases, a unique arena and music that changes with each phase.

1. **Naidan, the Spear on the Shore.** Fought in shallow water as the tide rises. Teaches spacing and the low guard. In phase 3 the water slows both fighters.
2. **Kuga Masanari, the Captain who Lived.** Toma's former captain, who surrendered to save his men. Fought in a bamboo grove that gets cut down around them. He uses the player's own weapons and skills. His lines depend on the player's choices.
3. **Arslan Noyan, Commander of the Vanguard.** Fought on the eastern cape in a burning pampas field. He adapts: whichever weapon and guard the player relied on most in the last phase, he now counters.

---

## 7. Stealth

- Enemies have a 3D sight cone blocked by walls, terrain and grass, a hearing radius and a suspicion meter, shown by their posture and by `?` and `!` above them.
- Light and shadow matter. Standing in a real cast shadow halves the sight range, and lanterns can be put out. Toma's own shadow can give him away if it falls where a guard is looking.
- Tall grass hides a crouching player. Wind covers noise during gusts, so waiting for a gust is a real tactic.
- Tools: smoke, firecracker lure, throwing knife. Silent kills from behind, from above or through paper screens.
- States: calm, curious, searching, alarmed. Guards find bodies, raise alarms and return to altered patrols.
- Each stealth area must have at least three routes, including one from above, and must also be winnable by open combat.

---

## 8. Honour and shadow

Two hidden values, `honour` and `shadow`, both start at 20.

- Honour rises when the player calls enemies out, spares those who surrender, and protects villagers at personal cost.
- Shadow rises with kills from behind, fire used on sleeping camps, and lies.
- Neither is "good" or "bad". Honour can get innocent people killed. Shadow saves lives and costs Toma his name.
- Effects: how much of his body is still made of characters, how villagers speak to him, which allies join the finale, Masanari's dialogue, the music's lead instrument and the ending.

---

## 9. Story

### 9.1 True history to respect

The invasion fleet landed at Komoda beach on Tsushima on 5 November 1274. The deputy governor, So Sukekuni, died there with a small force of about 80 riders. The fleet attacked Iki island on 13 November and Hakata Bay on 19 November. The game takes place in the eight nights between Tsushima and Iki. Treat all sides as people. Many sailors in the fleet were Koreans from Goryeo forced into service.

### 9.2 Premise

Hayase Toma, 26, was not supposed to be on the beach. His order was to stay at the signal fire above Komoda and light it if ships appeared, so the chain of beacons would warn Iki. He saw his lord riding out to die, felt ashamed to stand by a pile of wood, and left his post to fight. The battle lasted a morning. The beacon was never lit. Nobody on Iki knows.

He wakes under bodies at low tide. He has eight nights to cross the island and light three beacons before the fleet sails.

**Theme:** he abandoned a dull duty for a glorious one, and people will die of it. What is honour worth to those who never hear about it?

### 9.3 People

- **Hayase Toma.** Quiet, dry, proud, ashamed. Speaks less as his shadow grows.
- **Ise.** 61, a pearl diver. Teaches him to hold his breath, move unseen and stop performing bravery. Blunt and funny.
- **Seo-yun.** 30, a Goryeo shipwright forced to build the ships. Wants them sunk without drowning the sailors chained to them.
- **Kiku.** 14, a messenger who knows every path. Counts the boats. Never put her in combat.
- **Kuga Masanari.** 48, Toma's captain. Gave the beacon order. Surrendered 31 men to keep them alive and scouts for the enemy as the price.
- **Arslan Noyan.** 44, intelligent and courteous. Knows what the beacons are and leaves them standing as bait.

### 9.4 Missions

| # | Night | Mission | What happens |
|---|---|---|---|
| 1 | Morning of the 5th | The Unlit Fire | Prologue. The beacon hill, the choice to leave it, the ride down and the lost battle. Teaches movement and attack. The player cannot win. |
| 2 | 1 | Low Tide | Wake among the dead. Crawl off the beach unseen. Teaches stealth. |
| 3 | 1 | The Diver's House | Ise hides him. A patrol arrives. First cut or silent kill, the player decides. |
| 4 | 2 | Salt and Smoke | Free the fishing village. **Choice 1:** face the garrison at the gate, or burn the storehouse while they sleep. |
| 5 | 2 | The Spear on the Shore | Boss: Naidan. |
| 6 | 3 | The First Beacon | Climb, defend and light the Komoda beacon. The whole coast lights up. |
| 7 | 3 | Black Water | Swim into Aso Bay beneath the fleet. Meet Seo-yun. |
| 8 | 4 | The Shipwright | Steal the anchor plans. **Choice 2:** break the sailors' chains first and risk the alarm, or sink the ships at once. |
| 9 | 5 | Fire on the Bay | The fleet burns or slips its anchors. Second beacon lit from a stolen ship's lantern. |
| 10 | 5 | Thirty-One Names | Find the captured men. Learn what Masanari did. |
| 11 | 6 | The Captain who Lived | Boss: Masanari in the bamboo. **Choice 3:** kill him, spare him, or ask him to come back. |
| 12 | 7 | First Snow | Mount Shiratake. Hunted through snow where footprints betray you. Fever dream of the unlit beacon. |
| 13 | 8 | The Eastern Cape | Arslan is waiting. Every ally still alive plays a part. **Choice 4:** challenge him in the open, or go in as nobody. |
| 14 | Dawn of the 13th | The Last Beacon | Boss: Arslan. Light the fire. Ending. |

Between missions, add small open areas with 10 optional encounters in total: a burial, a frightened deserter, a shrine climb, a rival archer, a lost child's boat and so on. Each takes 2 to 5 minutes and adds to the boat count.

### 9.5 Endings

In every ending the beacon is lit and Iki is still attacked, because that is history. What changes is how many people were already at sea. Kiku's count, from 12 to 60 boats, is set by the player's choices and rescues and is shown as tiny lights on the water.

- **The Flame** (honour leads). Toma holds the path alone at sunrise while villagers carry the fire up. He dies in full view, every character of him complete.
- **The Smoke** (shadow leads). He lights it himself and lives. His name is struck from the record. In the last shot he is visible only when the wind moves.
- **The Ember** (balanced, Seo-yun and Masanari both alive). He is wounded, unarmed and alive on the shore. Kiku reads him the count.

Final card: "Iki fell on 13 November 1274." Pause. "Sixty boats were already gone." Use the real count from the run.

### 9.6 Writing style

Short lines. People avoid saying what they mean. No speeches about honour. Dry humour in dark places. Examples of the tone:

- Ise: "You fought bravely. I watched. It took less time than cooking rice."
- Toma: "I had one fire to light." Ise: "Then you still have it."
- Masanari: "Thirty-one men ate breakfast today. Tell me which one you would like back in the sea."
- Arslan: "I left your beacons standing. A man who is running toward something is easy to find."
- Kiku: "Forty-one. I counted twice. The small one has a dog in it."

---

## 10. Sound, interface and settings

**Sound, all synthesised:**
- Bamboo flute from filtered noise plus a sine with vibrato, plucked strings by Karplus-Strong, large drums from a falling sine and noise.
- Music in layers that follow tension: calm, watched, fighting, boss phase. Silence is a layer too.
- Wind, sea, rain, insects and fire are generated and follow the same wind field.
- Every sword contact has a different sound for hit, block, parry and perfect parry. The perfect parry must be the best sound in the game.

**Interface:**
- Almost no HUD. Health is a short ink stroke at the bottom left that appears only in danger. Resolve is shown by up to 5 small flames. The current weapon and equipped skills appear for a moment when changed or used.
- Title screen: a live field at night with one unlit beacon on the hill. After finishing the game, it is burning.
- Skill screen: a branch for each weapon plus Defence and Shadow, with a short looping demonstration of each skill by an ASCII figure.
- Map is a hand-drawn ASCII scroll. Pause, settings, mission select and a journal of people met.
- Dialogue appears near the speaker, one line at a time, skippable, with a log.

**Settings:** three difficulty levels plus separate sliders for parry window and damage taken, volume for music, effects and ambience, reduced flashing, high-contrast mode, colour-blind safe tells, larger text, large-character grid, camera speed, inverted camera, field of view, camera shake, hold or toggle for crouch and guard, key rebinding.

**Saving:** autosave at checkpoints and mission ends, three slots in localStorage with a version number and safe handling when storage is unavailable. Also export and import a save as text.

---

## 11. Milestones

**M0. Plan.** Docs written, empty project builds, tests run, my approval received.

**M1. The 3D look.** Full render pipeline from section 4: 3D scene, shadows, occlusion, edges, material characters, wind, grass, fire, water, weather. Trees that sway and shed leaves, and a river that clearly flows. Third-person camera orbiting a detailed standing Toma in a real 3D field with a movable sun. Hero shots 1, 3, 9 and 11 finished.
Check: all four pass the checklist in 4.8. Turn the camera a full circle and Toma, his shadow and the depth stay readable from every angle. No crawling or shimmer while the camera moves slowly. 60 fps at 1920 x 1080.
**PLAY STOP 1:** I will orbit the camera and move the sun, then tell you whether it looks truly 3D, detailed and alive enough. Do not continue until I agree.

**M2. The body.** Skeleton, foot IK, cloth, hair, walk, run, jump, climb, dodge, sword, all three guards, the losing-characters effect, full third-person camera with collision.
Check: a turntable scene shows every animation from all sides. No foot sliding, no popping. Toma, Ise, Masanari, Arslan and all soldier types pass the silhouette test.

**M3. The duel.** Complete lock-on combat with the long sword: block, parry, perfect parry, dodge, perfect dodge, counters, finishers, three guards and the 4 sword skills. One swordsman and one spearman who hunt and attack the player in one 3D arena, with sound and first cut.
Check: unit tests cover block, parry timing, dodge safety, posture, resolve and damage. A scripted bot can win and can lose.
**PLAY STOP 2:** I must want to fight again. Tune with me until I do.

**M4. The arsenal.** All 4 melee weapons, bow, tools, weapon switching, switch strikes, all 24 skills and the skill screen, all enemy types including riders, group tactics and the AI director.
Check: a training ground scene lets me spawn any enemy and use any weapon or skill. Every weapon is the best choice somewhere, and none is best everywhere.

**M5. The world.** Exploration, climbing, swimming, stealth, patrols, ambushes, hunting parties, dialogue, choices, saving.
Check: one test area can be finished by stealth only, combat only and a mix. It passes the motion test.

**M6. Vertical slice.** Missions 1 to 6 complete, including Naidan and the first beacon.
Check: playable from title screen to the lit beacon with no debug tools.
**PLAY STOP 3:** full review of story, difficulty and pacing.

**M7. Aso Bay.** Missions 7 to 10.

**M8. Forest and mountain.** Missions 11 and 12, Masanari.

**M9. The cape.** Missions 13 and 14, Arslan, three endings, boat count, credits.

**M10. Side encounters, journal, full music, settings and accessibility.**

**M11. Release.** Balance pass, bug pass, performance pass, README with screenshots, production build, and instructions for hosting on GitHub Pages and itch.io.

---

## 12. Quality bar

- 60 fps on a laptop with integrated graphics at 1920 x 1080, frame work under 12 ms. Aim for under 400,000 visible triangles and 250 draw calls. Use instancing, detail levels and culling.
- Quality setting: lower the hidden 3D resolution, shadow map size, grass density and post effects first. Never remove shadows.
- First load under 5 MB and ready in under 6 seconds on an ordinary connection.
- No memory growth over a 20 minute session. Reuse particle and actor objects.
- Works in current Chrome, Edge, Firefox and Safari. If WebGL2 is missing, show a clear message.
- Keyboard and gamepad both complete the whole game.
- A content validator checks that every mission, line, flag and enemy referenced in data exists.
- Automated smoke test: launch, start a new game, finish mission 1 with a scripted player, save, reload, continue.
- Debug keys in development builds only: jump to mission, unlock all weapons and skills, set honour and shadow, freeze time, show hitboxes and sight cones, show frame time.

**Finished means:** a stranger opens the link, understands the controls without help, says "wait, this 3D world is all text?", and plays to the end.

Begin now with M0. Show me the plan and wait.
