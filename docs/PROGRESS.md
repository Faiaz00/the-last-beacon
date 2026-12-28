# Progress

**Current milestone:** M0, waiting for the user to approve `docs/PLAN.md`.

## Done
- Spec copied to `docs/SPEC.md`, unchanged.
- `docs/PLAN.md`, `docs/DECISIONS.md` and `CLAUDE.md` written.
- All packages from PLAN section 8 installed at exact versions, with a lockfile. Playwright's Chromium 161 is installed too.
- Public repository: https://github.com/Faiaz00/the-last-beacon. Every update is pushed to `main`.
- `docs/REFERENCE.md` records the user's visual reference and what to take from it.

## Next
1. Get approval of the plan and an answer on decisions 15 (originality) and 16 (letters fixed to surfaces).
2. Finish M0: empty project that builds, tests that run, one lit cube proving the needed WebGL2 features.
3. Start M1.

## Known bugs
None. There is no game code yet.

## Environment
- MacBook with Apple M4, 16 GB, Retina display. Node 24.16, npm 11.13.
- Chrome and Safari installed. Firefox and Edge are not.
- Launch Playwright's Chromium with `--use-angle=metal`. Without it, it draws on the CPU (SwiftShader), so captures are slow and frame times mean nothing. With it: Apple M4, 8 draw buffers, half-float targets and GPU timer queries all available.
