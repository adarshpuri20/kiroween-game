# Implementation Plan: play-feel

## Overview

Language: TypeScript. Every task carries its own tests and ends with `npm test` green. Run the tasks in order, tonight: the name, then sound, then movement, then hints.

Rules for every task:
- PowerShell only. Run commands one per call or chain them with `;`. Never use `&&`.
- Edit files with the editor tools. No `Set-Content`, `echo >` or scripts that write source files.
- Never start, stop or touch the Vite dev server on port 5173.
- Never edit `docs/kiro-usage-log.md`.
- No `Math.random`, `Date.now`, `new Date` or `performance.now` in `/game/sim`.
- Every file in `/game` stays at or under 330 lines (`game/app.ts` and `game/render3d/camera.ts` are at 329: add new modules rather than grow them).
- Do not run git commands that change history or the working tree (no commit, reset, checkout or stash); Claude commits.

## Tasks

File names below are from the plan; see "As built" at the top of design.md for where the code ended up. Kiro's credits ran out at 22:25 PT on 2026-12-02, before this spec started. Forest asked Claude to build it from this spec the same night; every task below was done by Claude, test-first where the task names a test. One change from the design: the key-caps are drawn on the HUD canvas at the projected 3D point (both renderers share `game/render/turn-hints-draw.ts`) instead of as 3D sprites, which keeps them a fixed pixel size and sharp at every zoom.

- [x] 0. Name
  - [x] 0.1 Rename the game to **Woody's Haunted Run** as in Requirement 0: the game page title, `#panel-title`, `START_TITLE`, the README heading and text, `docs/KIRO.md`, `docs/demo-script.md`, `deploy/mcp-space/README.md`, `.kiro/steering/product.md`, the `package.json` and devcontainer names and the Docker tag (then `npm install --package-lock-only`). Leave the dated logs and finished specs alone. Update the tests that assert the title, and add the name test from 0.5
    - Run `npm test`
    - _Requirements: 0.1, 0.2, 0.3, 0.4, 0.5_

- [x] 1. Sound
  - [x] 1.1 Change `AudioEngine.unlock()` as in the design: keep listening, resume on every gesture until the context is `running`, then stop listening; tests with a fake context
    - Run `npm test`
    - _Requirements: 1.1, 1.2, 1.3, 1.4_

- [x] 2. Movement
  - [x] 2.1 Steering default: key `woody.steering.v2`, default `"screen"`, checkbox unticked; update `tests/game/settings/steering.test.ts`; add a test that Right takes the screen-right street at a T-junction approached heading down the screen, in screen mode
    - _Requirements: 2.1, 2.2, 2.3_
  - [x] 2.2 `game/sim/grid-yaw.ts` (`gridYawDeg`) with unit and property tests (a maze rotated by α gives a yaw that cancels α; no dominant direction gives 0); add `gridYawDeg` to `GameConfig`, set in `prepareRound`
    - _Requirements: 3.1, 3.2_
  - [x] 2.3 Compass yaw: `toScreen` gains a yaw; thread `config.gridYawDeg` through `assignArrows`, `chooseOutgoing`, the Woody-frame path and `isBackPress`; the existing compass tests pass unchanged with yaw 0
    - _Requirements: 3.4_
  - [x] 2.4 Camera yaw: `fitCameraToPoints` takes the yaw (helpers in a new file, since `camera.ts` is at 329 lines); `gl-renderer.ts` passes `config.gridYawDeg`; the 2D fallback rotates the same way
    - _Requirements: 3.3_
  - [x] 2.5 The key test `tests/game/sim/grid-yaw-camera.test.ts` (projected street direction == compass arrow, all seven stages) and the 85%-within-15° test on Manhattan, Eixample and Gaslamp; then run the existing frame and readability checks with the new yaw and fix any castle, moon, HUD or face-card regressions
    - Run `npm test`
    - _Requirements: 3.4, 3.5, 3.6, 3.7_

- [x] 3. Turn hints
  - [x] 3.1 `game/sim/turn-hints.ts` (`turnHints`) and `turnHintDistance: 30` in `GameConfig`; the property test against real `advanceWoody` steps in both modes with the yaw applied; determinism and no-mutation tests
    - _Requirements: 4.1, 4.2, 4.3, 4.8_
  - [x] 3.2 `game/settings/turn-hints.ts` and the `#turn-hints` checkbox (default on), bound in `game/main.ts`, with tests
    - _Requirements: 4.6_
  - [x] 3.3 `game/render3d/turn-hints.ts`: key-cap sprites, highlight, fade (none under Reduce motion), minimum 18 CSS px, with tests
    - _Requirements: 4.3, 4.4, 4.5_
  - [x] 3.4 2D fallback hints (`game/render/turn-hints-2d.ts`), with a test
    - Run `npm test`
    - _Requirements: 4.7_

- [x] 4. Docs and final check
  - [x] 4.1 README controls section and `docs/KIRO.md` (screen steering, grid-aligned camera, Turn_Hints, the Woody's-view opt-in); add the row for this spec to `docs/KIRO.md`
    - _Requirements: 5.1, 5.2_
  - [x] 4.2 Run `npm test`, then `npx tsc --noEmit -p .`, then `npm run build`, then `npm run check:bundle`; all must pass
