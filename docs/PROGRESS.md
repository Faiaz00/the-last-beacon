# Progress

**Current milestone:** M2 is built. PLAY STOP 1 is passed: the look is approved and must stay as it is. Next is M3, the duel, which ends at **PLAY STOP 2**.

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

## How to look and check
- `npm run dev`, then http://localhost:5173 plays the drill yard. Keys are listed on screen. `[` and `]` change place.
- `?shot=9` looks around a hero shot. `?turntable` shows everyone doing everything, arrow keys pick person and move. `?silhouettes` shows the flat shapes.
- `npm test` runs the tests. `VITE_DIAG=1 npx vitest run --silent=false` prints the measurements.
- The tools use the running server. Only one dev server can run per project:
  - `node tools/play.mjs` plays the yard with real keys and takes pictures.
  - `node tools/turntable.mjs toma 1,2,8` saves contact sheets of moves from six sides.
  - `node tools/capture.mjs name=shot=1&still` saves a picture to `captures/`.
  - `node tools/measure.mjs` checks motion, flicker, shimmer and frame time. Run it alone.
  - `node tools/circle.mjs 1` takes eight views around Toma.
  - `node tools/controls.mjs` presses every key of the look-around build.

## Next
1. M3, the duel: combat rules as pure functions with tests, then attacks, enemies, first cut and combat sound. Then PLAY STOP 2.

## Known limits
- Attack keys do nothing yet except draw the sword: that is M3. The partner in the yard does not move.
- Gamepad code is written but has not been tried with a real gamepad.
- Shot 3 draws 1.17 million triangles counting shadows, above the 800 thousand planned in `docs/PLAN.md`, but inside the time budget. Far pines there need a cheaper mesh.
- Close-up faces are good enough to recognise Toma. Speaking faces come with the conversations.

## Environment
- MacBook with Apple M4, 16 GB, Retina display. Node 24.16, npm 11.13.
- Chrome and Safari installed. Firefox and Edge are not.
- Launch Playwright's Chromium with `--use-angle=metal`. Without it, it draws on the CPU, so frame times mean nothing.
