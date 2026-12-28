# The Last Beacon: plan

Source of truth: [SPEC.md](SPEC.md). This file says how it gets built, in what order, and what could go wrong.
Choices that change or interpret the spec are listed in [DECISIONS.md](DECISIONS.md).

## 1. Order of work

| Milestone | Delivers | Gate |
|---|---|---|
| M0 Plan | Documents, then an empty project that builds and tests | Your yes |
| M1 The 3D look | Full render pipeline, living field and river, posed Toma, shots 1, 3, 9, 11 | **PLAY STOP 1** |
| M2 The body | Animation, cloth, foot IK, camera collision, all character models | Turntable and silhouette test |
| M3 The duel | Long sword combat, two enemies, first cut, combat sound | **PLAY STOP 2** |
| M4 The arsenal | All weapons, skills, enemies, group tactics | Training ground |
| M5 The world | Traversal, stealth, patrols, dialogue, choices, saving | One area, three ways to finish |
| M6 Vertical slice | Missions 1 to 6, Naidan | **PLAY STOP 3** |
| M7 to M9 | Missions 7 to 14, Masanari, Arslan, endings | Each playable from the title screen |
| M10 | 10 encounters, journal, full music, settings, accessibility | Keyboard-only and gamepad-only runs |
| M11 | Balance, bugs, performance, README, build, hosting guide | Spec section 12 |

M1 is the largest risk in the project, so nothing about combat or story starts before you agree it looks right.

### M0, after your yes
1. Vite, strict TypeScript, Vitest and Playwright, with pinned versions and a lockfile.
2. Fixed 60 Hz loop, seeded random generator, event bus, WebGL2 check with a clear failure message.
3. One lit cube, to prove multiple render targets, texture arrays and depth textures work in the pinned Three.js.
4. Playwright capture of that cube on the real GPU. Unit tests for loop timing and the random generator.

### M1, in build order
Each step ends with a capture that I open and criticise.

1. **Glyphs.** Atlas from JetBrains Mono, ink measurement of 95 characters, lookup layers.
2. **ASCII pass on a plain test scene** (sphere, box, ground). Tune contrast, colour and temporal hold here, before any art exists.
   Then build surface letters on a curved, moving shape and compare them side by side with grid letters (decision 16, [REFERENCE.md](REFERENCE.md)).
3. **Light.** Sun and moon, 3 cascades, stepped diffuse, cool shadows, rim light.
4. **Occlusion and edges.** Contact shadows, outlines with direction.
5. **Materials.** 16 procedural patterns, distance fading.
6. **Wind field**, then grass, trees, falling leaves, clouds and their shadows, all reading from it.
7. **Water.** Flow map, streaks, foam, reflections, floating leaves. Then rain, snow and mist.
8. **Fire.** Flame, smoke, embers, lamp shadows, bloom and light shafts.
9. **Toma**, as a skinned mesh in fixed poses with breathing, wind-driven cloth and a second fighter for shot 3.
10. **Orbit camera and movable sun**, then hero shots 1, 3, 9 and 11, then performance.

### M2 onward
- **M2:** skeleton and pose blending, foot IK, sword hand locks, rope and cloth, locomotion set, three guards, the losing-characters effect, camera rig and collision, silhouettes for all 14 characters.
- **M3:** combat logic as pure functions first, with tests, then animation, sound and enemies on top. Scripted bot that can win and lose.
- **M4:** one weapon at a time, finished completely (moves, finisher, stance, sound, trail, switch strike, skills) before the next. Then enemies, then the group director.
- **M5:** one test area containing every world system, which later missions reuse.
- **M6 to M9:** maps are built once and revisited, see section 4.

## 2. File layout

As in SPEC section 3. Ownership rules that keep it manageable:

```
src/
  core/        loop, input (rebinding, 8-frame buffer), rng, events, save, math
  render/      pipeline.ts runs the passes in order; one file per pass; glsl/ for shaders
  materials/   material table (id, pattern, character family, light response)
  camera/      rig, modes, lock-on, collision, cinematic moves
  world/       wind.ts is the single wind source; terrain, foliage, water, fire, sky, buildings
  actors/      mesh parts, skeleton, ik, cloth, animation, one folder per actor
  combat/      pure logic, no Three.js scene objects, fully unit tested
  stealth/     pure logic, same rule
  story/       dialogue runner, cutscenes, choices, flags
  audio/       synth voices, music layers, ambience, sfx
  ui/          authored glyph grid, menus, hud, map scroll
  content/     typed data only: missions, dialogue, enemies, moves, palettes, props
  debug/       hero shots, training ground, turntable (stripped from production)
tests/  tools/  docs/
```

- The simulation never reads the renderer. The renderer reads two simulation states and interpolates.
- `combat/` and `stealth/` run without a browser, which is what makes the bot and the tests possible.

## 3. Render pipeline

| Pass | Size | Output |
|---|---|---|
| Shadows | 3 cascades plus 2 lamps | Depth |
| Geometry | 1280 x 720 | Lit colour and emissive (half float), normal, material ID, actor ID, masks, depth |
| Downsample | 640 x 360 | Colour averaged. IDs taken from the nearest sample, never averaged |
| Occlusion | 640 x 360 | Ambient and contact occlusion |
| Edges | 640 x 360 | Outline strength and direction |
| ASCII | 320 x 120 | Character, foreground, background, plus last frame's samples |
| Authored | 320 x 120 | HUD, dialogue and menu cells override the picture |
| Glyphs | Screen | Final grid drawn from the atlas |
| Free glyphs | Screen | Embers, leaves, rain and sparks, tested against scene depth |
| Post | Screen | Bloom, shafts, grade, vignette, grain |

- Three.js handles the scene graph, instancing and culling. Skinning uses our own bone matrices, because each pass needs them in its own shader. Lighting and shadows use our own shared shader, because stepped light, cool shadows, rim and multiple outputs do not fit its built-in materials.
- The lookup texture has **20 layers**: one per material (17 with sky and fire), one for outlines, one with all 95 characters, one for far haze. It is generated on the GPU at startup, so load time stays short.
- The character grid can be read back as text. Tests compare real cells instead of guessing from pixels.

## 4. Content map

Fourteen missions share eight maps, so the art time goes into depth instead of quantity.

| Map | Missions | Landmark |
|---|---|---|
| Komoda hill and beach | 1, 2, 5 | Unlit beacon |
| Diver's cove and fishing village | 3, 4 | Drying tower |
| Komoda headland | 6 | Beacon shrine |
| Aso Bay | 7, 8, 9 | Command ship mast |
| Prison camp in the hills | 10 | Watchtower |
| Bamboo forest | 11 | Giant cedar |
| Mount Shiratake | 12 | White twin peak |
| Eastern cape | 13, 14 | Last beacon |

## 5. How the work gets checked

- **Hero shots:** `?shot=1` to `?shot=11`, fixed seed and time, captured in colour and greyscale, each scored against SPEC 4.8.
- **Motion test:** two grids one second apart must differ in at least 25 percent of cells, with separate counts for water, trees, leaves, grass and shadows.
- **Flicker test:** the same capture with world time frozen must differ in almost no cells. This proves the change above is movement and not noise.
- **Shimmer test:** slow camera orbit, counting cells that flip back and forth.
- **Silhouette sheet:** all 14 characters in flat black at 20 rows tall.
- **Combat:** unit tests for block, parry timing, dodge safety, posture, resolve and damage, plus the bot.
- **Content validator and smoke test**, as in SPEC section 12.
- **Performance:** frame time recorded for every hero shot and compared between commits.

## 6. Risks

| Risk | Why it matters | Answer |
|---|---|---|
| The picture turns to noise at 6 x 9 pixel characters | This is the whole idea of the game | Tune on simple shapes first. Fade patterns early. Large-character grid is the fallback |
| Slow on integrated graphics | This Mac has an M4, much faster than an ordinary laptop, so it will hide problems | Budget of 5 ms per frame here to leave room for the 12 ms target. Far cascades update less often. **Needs a real test on a weaker laptop before release** |
| Hand-made animation looks stiff | Combat feel depends on it | Two serious attempts, then I ask you about CC0 clips, as the spec says |
| Shadow passes multiply the triangle count | 400,000 triangles drawn into several maps | Simplified shadow meshes, grass shadows only near the camera |
| Water does not read as flowing | Hard requirement | Follow the minimum streak size and speed in the spec, verify with the motion test |
| Scope: 14 missions, 24 skills, 3 bosses | The most likely way to end up unfinished | Data-driven content, shared maps, cut order below |
| Context lost between sessions | Work spans many sessions | PROGRESS.md always complete, small commits |

**What I cannot check alone:** how combat feels in the hand, a physical gamepad, Windows, and weak graphics hardware. I will ask you for these at the play stops.

**Cut order if scope must shrink:** optional encounters, then animal variety, then journal extras, then looping skill demos. Never the 3D look, shadows, moving world, camera, combat feel or ending.

## 7. Budgets

| Item | Budget |
|---|---|
| Frame | 12 ms on integrated graphics, 5 ms on this Mac |
| Main view | 400,000 triangles, 250 draw calls |
| All shadow maps together | 400,000 triangles, 250 draw calls |
| First load | 5 MB, 6 seconds |
| Memory | Flat over 20 minutes |

## 8. Packages

Bundled in the game: `three` 0.188.0, `three-mesh-bvh` 0.10.1, `@fontsource/jetbrains-mono` 6.0.1.
Development only: `vite` 8.4.6, `typescript` 7.1.2, `vitest` 5.1.2, `@playwright/test` 1.66.1, `@types/three` 0.188.0.

Captures use Playwright's Chromium, launched with `--use-angle=metal` so it draws on the real GPU. Playwright's Firefox and WebKit builds are needed later for browser checks.
