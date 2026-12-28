# Progress

**Current milestone:** M1 is built. Waiting at **PLAY STOP 1** for the user's verdict. Do not start M2 before they agree.

## Done
- **M0:** spec, plan, decisions, project, tests, repository.
- **M1, the 3D look:**
  - Render pipeline of SPEC 4: three sun shadow cascades, two lamp shadow cubes, occlusion, stepped light, water reflections, haze, outlines, ASCII grid, letters fixed to people, free letters for grass, leaves and particles, bloom and grade.
  - One wind field drives grass, trees, falling leaves, cloth, hair, flames, smoke, rain and snow. River flow is solved around rocks and banks.
  - Toma and the Swordsman: 21 bones, hands and feet placed by inverse kinematics, five standing poses that breathe, simulated headband tails, cords and hair.
  - Four places as data in `src/content/shots.ts`: hero shots 1, 3, 9 and 11.
  - Look-around build: orbit, zoom, movable sun, rain and snow, beacon on and off.

## Measured on the M4 at 1920 x 1080
| Shot | Cells moved in 1 s | Changed with time frozen | Shimmer while turning | Frame |
|---|---|---|---|---|
| 1 Ridge | 61.9% | 0.00% | 0.03% | 2.78 ms |
| 3 Moonwater | 51.1% | 0.00% | 0.19% | 3.20 ms |
| 9 Beacon | 54.0% | 0.00% | 0.07% | 3.04 ms |
| 11 River | 67.3% | 0.00% | 0.24% | 3.00 ms |

Budget is 5 ms on this machine. Live frame rate is 60. Integrated graphics have not been tried on real hardware.

## How to look and check
- `npm run dev`, then http://localhost:5173. Keys are listed on screen. `?shot=9` opens a place directly.
- The tools use the same running server. Only one dev server can run per project:
  - `node tools/capture.mjs name=shot=1&still` saves a picture to `captures/`.
  - `node tools/measure.mjs` checks motion, flicker, shimmer and frame time.
  - `node tools/circle.mjs 1` takes eight views around Toma.
  - `node tools/controls.mjs` presses every key and reads the frame rate.

## Next
1. PLAY STOP 1: apply what the user says about the look.
2. M2, movement and camera.

## Known limits
- Nobody can walk yet: that is M2. Poses are standing poses only.
- Shot 3 draws 1.17 million triangles counting shadows, above the 800 thousand planned in `docs/PLAN.md`, but inside the time budget. Far pines there need a cheaper mesh.
- Close-up faces are good enough to recognise Toma. Speaking faces come with the conversations.

## Environment
- MacBook with Apple M4, 16 GB, Retina display. Node 24.16, npm 11.13.
- Chrome and Safari installed. Firefox and Edge are not.
- Launch Playwright's Chromium with `--use-angle=metal`. Without it, it draws on the CPU, so frame times mean nothing.
