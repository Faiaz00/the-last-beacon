# The Last Beacon

Third-person 3D samurai game drawn entirely in coloured ASCII. TypeScript, Vite, Three.js (WebGL2), Web Audio.

**Start of every session:** read `docs/PROGRESS.md`, then the relevant section of `docs/SPEC.md`. `docs/DECISIONS.md` overrides the spec where they differ.

## How to work

1. Follow the milestones in SPEC section 11 in order. Do not start one until the previous one passes its checks.
2. Stop and ask the user to play at the three **PLAY STOP** points. Say exactly what to open, which keys to press and what to judge. Otherwise keep going without asking.
3. Commit after each working feature with a clear message, then push to `origin main` straight away. The user asked for a push after every update. Never commit or push a broken build. The repository is public: no private details, secrets or personal email in files or commits.
4. After each milestone, update `docs/PROGRESS.md`: done, next, known bugs. A new session must be able to continue from that file alone.
5. Look at your own work. Capture hero shots with Playwright, open the images, criticise them against SPEC 4.8. If a shot is flat, noisy, unreadable or not clearly 3D, fix it before moving on.
6. No placeholder text, stub functions or TODOs in finished milestones. Dialogue, levels and enemies are real content.
7. If something in the spec does not work in practice, choose the better option, add one line to `docs/DECISIONS.md` and continue.
8. If scope must shrink, cut side content first. Never cut the 3D look, shadows, moving world, third-person camera, combat feel or the ending.
9. After every change to the game, send in the playtesters whose area it touches (`.claude/agents/play-*.md`, shared rules in `docs/PLAYTEST.md`, tool `tools/tester.mjs`), with a line on what changed. The user asked for one specialist per area. Give each a frozen built copy and its own port from 5191, three at a time at most, `play-performance` alone. They write bugs on the board (`node studio/note.mjs`). Check their findings yourself, fix what is real, move the bugs along the board, and send them in again when the fixes touched how the game plays. Tell the user what they found and what was done about it.
10. The workshop (`npm run studio`, http://localhost:5180) is where the user watches the work. Keep it true: say what you do (`node studio/note.mjs doing director "..."`), keep its tasks and bugs current, and commit `studio/log.jsonl` with each push.

## Never break these

- Real 3D meshes, lighting and shadow maps. Third person for the whole game.
- Every visible thing is a printable ASCII character (codes 32 to 126) in JetBrains Mono. The plain 3D picture is never shown.
- Nothing on screen is ever static. Movement is real, never flickering characters.
- Meshes, textures and sound are generated in code. No image, video or audio files.
- Everything is original. Do not reference or imitate existing samurai games or films.
- Fully offline after loading. No network calls, accounts or tracking.
- Simulation runs at a fixed 60 Hz, uses only the seeded random generator, and never reads the renderer.
- Content lives in `src/content/`, never hard-coded in systems.
