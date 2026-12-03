# Implementation Plan: steering-and-home

## Overview

Language: TypeScript. Every task carries its own tests and ends with `npm test` green.

Rules for every task:
- PowerShell only. Run commands one per call or chain with `;`. Never use `&&`.
- Edit files with the editor tools. No `Set-Content`, `echo >` or scripts that write source files.
- Never start, stop or touch the Vite dev server on port 5173.
- Never edit `docs/kiro-usage-log.md`.
- No `Math.random`, `Date.now`, `new Date` or `performance.now` in `/game/sim`.
- Every file in `/game` stays at or under 330 lines (`game/app.ts` is at 329: move code out rather than grow it).
- Do not run git commands that change history or the working tree (no commit, reset, checkout, stash); Claude commits.

## Tasks

- [x] 1. Steering setting and config
  - [x] 1.1 Add `steering: "screen" | "woody"` to `GameConfig` in `game/config.ts` with `DEFAULT_CONFIG.steering = "screen"`
    - Update `tests/game/config.test.ts` to assert the default
    - _Requirements: 1.5_
  - [x] 1.2 Create `game/settings/steering.ts` (storage key `woody.steering`, default `"woody"`, never throws, `bindSteering(doc, steering)` for the checkbox) and `tests/game/settings/steering.test.ts`
    - _Requirements: 1.1, 1.2, 1.3_
  - [x] 1.3 Add the checkbox to `game/index.html`, bind it in `game/main.ts`, pass `steering` to `createApp`, and pass it through `prepareRound` in `game/round-prep.ts` into the round's Game_Config
    - Keep `game/app.ts` at or under 330 lines
    - Run `npm test`
    - _Requirements: 1.1, 1.4_

- [x] 2. Woody's-view steering in the Simulation
  - [x] 2.1 Create `game/sim/woody-frame.ts` with `intoWoodyFrame` and `chooseInWoodyFrame` as in the design, with unit tests in `tests/game/sim/woody-frame.test.ts`
    - _Requirements: 2.3, 2.7_
  - [x] 2.2 Mid-street rule: in `game/sim/apply-events.ts`, `isBackPress` returns `dir === "down"` when `ctx.config.steering === "woody"`
    - Tests: only Down reverses in Woody's view, on a synthetic maze (property test) and on the seven real maps (as in `tests/game/sim/compass-maps.test.ts`, with `steering: "woody"`)
    - _Requirements: 2.1, 2.2_
  - [x] 2.3 Junction rule: in `game/sim/woody.ts`, use `chooseInWoodyFrame` when steering is `"woody"` and the heading is non-zero; skip the portal drop rule in Woody's view
    - Tests: a T-junction gives Left and Right by Woody's own sides for four different approach headings; a property test that rotating the maze does not change the choice; the round start uses the screen compass; the wrap keeps a buffered press
    - Run `npm test`
    - _Requirements: 2.3, 2.4, 2.5, 2.6, 2.7_

- [x] 3. Pause panel with Main menu
  - [x] 3.1 Shell model and shell: `ControlId` gains `resume` and `mainMenu`; the paused branch of `shellModel`; buttons in `game/index.html`; handlers `onResume` and `onMainMenu` in `game/ui/shell.ts`
    - Tests in `tests/game/ui/pause-panel.test.ts` and updated shell tests
    - _Requirements: 3.1_
  - [x] 3.2 `PlayerInput.push` in `game/input/input.ts`; in `game/app.ts` wire `onResume` to push a pause event and `onMainMenu` to `changeNeighbourhood`
    - Tests: Resume resumes; Main menu returns to the start screen with the same neighbourhood selected and a fresh round starts on Play
    - Keep `game/app.ts` at or under 330 lines
    - _Requirements: 3.2, 3.3, 3.6_
  - [x] 3.3 Canvas: the `paused` overlay in `game/render/overlays.ts` dims only; update `tests/game/render/overlays.test.ts` and `tests/game/render/overlays.preserve.test.ts`; check that P and Esc still pause and resume while the Resume button has focus
    - Run `npm test`
    - _Requirements: 3.4, 3.5_

- [x] 4. Final check
  - [x] 4.1 Run `npm test`, then `npx tsc --noEmit -p .`, then `npm run build`, then `npm run check:bundle`; all must pass. Add one line to `README.md` under How to play: "Steering: Up keeps Woody going, Down turns him round, Left and Right are his own left and right (switch to screen arrows on the start panel). Press P or Esc for Resume or Main menu."
    - _Requirements: 1.1, 2.1, 3.1_
