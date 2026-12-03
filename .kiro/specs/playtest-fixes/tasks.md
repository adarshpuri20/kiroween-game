# Implementation Plan

Conventions for every task:
- Edit files with the editor tools only. No shell-script file writes (`Set-Content`, `echo >`, `python -c`).
- The shell is Windows PowerShell. Run commands one at a time or chain with `;`. Never use `&&`.
- Do not start or stop the dev server (it runs on port 5173). Do not edit `docs/kiro-usage-log.md`.
- "Recorded" means the command, the date, the pass or fail result and the key failure message are appended to `.kiro/specs/playtest-fixes/check-log.md` (create it in task 1). No "should work".
- Tests live under `tests/game/...`, mirroring `game/...`. DOM tests start with the docblock `// @vitest-environment happy-dom`. happy-dom is already installed at the exact version 21.0.4.

## Decision: shared `NEW_HIGH_SCORE_TEXT`

`NEW_HIGH_SCORE_TEXT` is currently defined in `game/render/overlays.ts` and imported by `tests/game/render/overlays.test.ts`. `shell-model.ts` must not import from `game/render` (design, Fix Implementation). Decision:
- Define the constant once in a new pure module `game/messages.ts` (`export const NEW_HIGH_SCORE_TEXT = "New high score!";`).
- `overlays.ts` imports it from `game/messages.ts` and re-exports it (`export { NEW_HIGH_SCORE_TEXT } from "../messages";`), so the existing `import { NEW_HIGH_SCORE_TEXT } from ".../overlays"` in `overlays.test.ts` keeps working unchanged.
- `shell-model.ts` imports it from `game/messages.ts`.
- The text value stays exactly "New high score!". Existing overlay tests are not edited. They must pass before and after this change.

## Tests first

- [x] 1. Write bug condition exploration tests
  - **Property 1: Bug Condition** - Panel, canvas and sprites are wrong on playtest inputs
  - **CRITICAL**: These tests MUST FAIL on unfixed code. Failure confirms the bug exists.
  - **DO NOT attempt to fix the tests or the code when they fail.**
  - **GOAL**: Surface counterexamples and confirm or refute the root causes in the design.
  - **Scoped PBT approach**: the bug is deterministic, so scope each property to the concrete failing inputs (screens countdown, playing, paused, gameOver, stageCleared; Gaslamp maze at 1080 × 1729 and 1280 × 720).
  - Start by creating `.kiro/specs/playtest-fixes/check-log.md` with a heading and an empty table (date, command, expected, actual).
  - Write these tests, one file per concern:
    - `tests/game/ui/shell-model.panel.test.ts`: `shellModel` returns `panel.visible = false` with an empty title and no lines for countdown, playing and paused (fast-check over `AppState`); game-over title "Game over", lines `Final score N`, `High score max(highScore, score)` and `NEW_HIGH_SCORE_TEXT` exactly when `score > highScoreAtStart`; stage-cleared title "Stage cleared!", lines `Score N` and the stage label, empty `visibleControls`. Import `NEW_HIGH_SCORE_TEXT` from `game/render/overlays` for now (valid on current code, still valid after the re-export).
    - `tests/game/ui/shell.dom.test.ts` (happy-dom): load the real `game/index.html`, drive `createShell` or `createApp`; after Play, `#panel` and `#stage-picker-group` are hidden; on game over the panel text contains "Game over", the final score and the high score, and the picker is hidden; on stage cleared the panel shows the message, score and stage name. Use the real computed `display` where happy-dom supports it, and also assert the `hidden` flag.
    - `tests/game/ui/styles.test.ts`: read `game/styles.css` as text. Assert a `[hidden]` rule with `display: none !important`, no `:has(`, `100dvh` on `main`, no `aspect-ratio` on `canvas`, `.attribution` anchored with `right` and `bottom`.
    - `tests/game/render/sizes.test.ts` and `.prop.test.ts`: `streetCoreWidth` and `actorRadius` from `game/render/sizes` (fast-check, scale 0 to 10: `2 × actorRadius >= 16` and `2 × actorRadius >= 2 × streetCoreWidth`). This file fails on unfixed code because the module does not exist.
    - `tests/game/render/sprite-size.test.ts`: run the real renderer on the real Gaslamp maze with a recording context at 1080 × 1729 and 1280 × 720. Assert Woody's head arc radius is at least 8 and Wolfy's polygon spans at least 16 px.
    - `tests/game/render/overlays.test.ts` (add a new `describe`, do not change existing cases): `drawOverlay` for `gameOver` and `stageCleared` issues no `fillText` call and still fills the dim layer.
    - `tests/game/render/attribution.single.test.ts` (Forest's decision: attribution shown once): the renderer draws no attribution text on any of the five screens. Also the last case of `shell.dom.test.ts`: `#attribution` is not hidden at start, after Play, or during frames of a round.
    - `tests/game/render/renderer-fit.test.ts`: for canvas sizes from 320 × 240 to 3840 × 2160 and `devicePixelRatio` 1 to 3, the buffer equals `round(css × dpr)` and the fit stays inside the margins. This one may already pass on unfixed code, which is acceptable: record it as a baseline instead of a failure.
  - Run each new file with `npx vitest run <file>` on UNFIXED code.
  - **EXPECTED OUTCOME**: all files fail except possibly `renderer-fit`. Record each failure reason in `check-log.md` (for example "`#stage-picker-group` display stays `flex`", "actor radius 7 to 8", "`panel` is undefined", "`game/render/sizes` not found").
  - List in `check-log.md` the existing tests that assert the old attribution behaviour and must be updated in task 3: `renderer.test.ts` "sets the DPR transform and draws the attribution", `attribution.prop.test.ts` (Property 28), `app.test.ts` hidden check while running, and `overlays.test.ts` "draws the attribution bottom-right…" (if `drawAttribution` is removed). Do not edit them in task 1.
  - Mark the task complete when the tests are written, run, and the failures are recorded.
  - _Requirements: 1.1, 1.2, 1.3, 1.4, 1.5, 1.6, 1.7_

- [x] 2. Write preservation property tests (BEFORE implementing the fix)
  - **Property 2: Preservation** - Start screen, controls, overlays and gameplay stay unchanged
  - **IMPORTANT**: Follow the observation-first method. Read the current behaviour first, then assert it.
  - Run the full existing suite on unfixed code first (`npm test`) and record the result as the baseline.
  - Observe on UNFIXED code, then write tests that assert the observed values:
    - `tests/game/ui/shell-model.preserve.prop.test.ts` (fast-check): for any registry, selection and error on the start screen, `visibleControls`, `focusTarget`, `options`, `highScoreLine` and `errorMessage` equal the current values. For game over, `visibleControls` is `playAgain`, `changeNeighbourhood`, `focusTarget` is `playAgain` and `liveMessage` is "Game over". For countdown, playing and paused, `visibleControls` is empty and `focusTarget` is null.
    - `tests/game/render/overlays.preserve.test.ts`: `drawGameOver` and `drawStageCleared` still draw their text; countdown and paused overlays are unchanged; `shownHighScore` is unchanged; `NEW_HIGH_SCORE_TEXT` is still exported from `game/render/overlays` and equals "New high score!".
    - A test that no source file under `game/sim` is imported by the new modules (a text check that `game/messages.ts` and `game/render/sizes.ts` have no imports from `game/sim`), added after the fix in task 3 if the file does not yet exist. Skip it now.
    - Determinism: confirm the existing same-seed property tests still pass (no new test needed).
  - Run these tests on UNFIXED code.
  - **EXPECTED OUTCOME**: all PASS. Record the results and the baseline `npm test` count in `check-log.md`.
  - Mark the task complete when the tests are written, run and passing on unfixed code.
  - _Requirements: 3.1, 3.2, 3.3, 3.4, 3.5, 3.6, 3.7_

## Fix

- [x] 3. Fix the playtest defects (panel, canvas fit, sprite size, attribution)

  - [x] 3.1 Add the shared text module and the sizes module
    - Create `game/messages.ts` exporting `NEW_HIGH_SCORE_TEXT = "New high score!"` (see the Decision section).
    - In `game/render/overlays.ts`, import the constant from `../messages` and re-export it. Remove the local definition. Do not change any other overlay behaviour yet.
    - Create `game/render/sizes.ts`: `STREET_METRES = 9`, `streetCoreWidth(scale) = max(6, STREET_METRES × scale)`, `actorRadius(scale) = max(8, streetCoreWidth(scale))`.
    - Run `npx vitest run tests/game/render/overlays.test.ts` and confirm the existing overlay tests pass unchanged. Record it.
    - _Bug_Condition: isBugCondition(input) where spriteScreenSize(input, Woody or Wolfy) < 16_
    - _Expected_Behavior: expectedBehavior(result) from design, sprite diameter is max(16, 2 × street core)_
    - _Preservation: existing overlay tests and the `NEW_HIGH_SCORE_TEXT` import path stay valid_
    - _Requirements: 2.6, 3.5_

  - [x] 3.2 Use the sizes in the renderer
    - `game/render/static-layer.ts`: use `streetCoreWidth(t.scale)` in place of its own `max(6, STREET_METRES × t.scale)`.
    - `game/render/renderer.ts`: use `actorRadius(fit.scale)` in place of `max(7, 6 × fit.scale)`, and `streetCoreWidth` for the pickup `core`. Keep `RENDER_MARGIN`, `resize` and the `devicePixelRatio` scaling unchanged.
    - `game/render/renderer.ts`: remove the `drawAttribution(ctx, size)` call from `draw` (attribution is shown once, as HTML; Forest's decision). Update `renderer.test.ts` "sets the DPR transform and draws the attribution" to keep the DPR assertion and assert no attribution text. Update or replace `attribution.prop.test.ts` (Property 28) to assert the canvas draws no attribution on every Screen with the Game_State unchanged. If `drawAttribution` is deleted, remove its case in `overlays.test.ts`.
    - _Bug_Condition: isBugCondition(input) where spriteScreenSize(input, Woody or Wolfy) < 16_
    - _Expected_Behavior: expectedBehavior(result) from design_
    - _Preservation: treat, pumpkin, frightened Wolfy and den-wait shapes change only through the shared radius; maze and HUD drawing unchanged_
    - _Requirements: 2.6, 2.7, 3.5_

  - [x] 3.3 Add the panel model
    - `game/ui/shell-model.ts`: add `PanelModel { visible; title; resultLines }` and `panel: PanelModel` on `ShellModel`. Import `NEW_HIGH_SCORE_TEXT` from `../messages`. Do not import from `game/render`.
    - Start: visible, title "Woody's Haunted Run", no lines. Game over: visible, title "Game over", `Final score N`, `High score max(highScore, score)`, and `NEW_HIGH_SCORE_TEXT` when `score > highScoreAtStart`. Stage cleared: visible, title "Stage cleared!", `Score N` and the stage label, `visibleControls` empty. Countdown, playing, paused: not visible, empty title and lines.
    - Leave `visibleControls`, `focusTarget`, `liveMessage`, `options`, `highScoreLine` and `errorMessage` as they are.
    - _Bug_Condition: isBugCondition(input) where screen is countdown, playing, paused, gameOver or stageCleared and the panel or result text is wrong_
    - _Expected_Behavior: expectedBehavior(result) from design_
    - _Preservation: start-screen and game-over control values unchanged_
    - _Requirements: 2.1, 2.2, 2.3, 3.1, 3.6_

  - [x] 3.4 Wire the panel into the HTML shell
    - `game/index.html`: give the `<h1>` the id `panel-title`, add `<div id="result-lines"></div>` after it, remove the canvas `width` and `height` attributes only after confirming `resize` sets the buffer on first call (record the check). Keep `id="game"`, `role`, `aria-label` and `#attribution` inside `.stage`.
    - `game/ui/shell.ts`: add `panel`, `panelTitle` and `resultLines` to `SHELL_IDS`; `createShell` returns null if one is missing. In `apply`, set `panel.hidden = !model.panel.visible`, set the title, and rebuild the `<p>` lines only when they change (same caching pattern as `renderOptions`). Keep the focus logic.
    - _Bug_Condition: isBugCondition(input) where the panel is displayed during countdown, playing or paused_
    - _Expected_Behavior: expectedBehavior(result) from design_
    - _Preservation: start-screen content, focus moves and live-region messages unchanged_
    - _Requirements: 2.1, 2.2, 2.3, 2.4, 3.1, 3.6_

  - [x] 3.5 Fix the CSS and the canvas overlay
    - `game/styles.css`: add `[hidden] { display: none !important; }` near the top; remove the `.panel:not(:has(:not([hidden])))` rule; `html, body { height: 100%; }`; `main` as a flex centre at `100dvh`; `.stage` at `position: relative; width: 100%; height: 100%`; `canvas` at `width: 100%; height: 100%; display: block` with no `aspect-ratio`; keep `.attribution` at `right: 12px; bottom: 8px`; add `.result-lines p { margin: 0 }` and a larger title style. Use no OS-specific syntax.
    - `game/render/overlays.ts`: export `drawDim`. `drawOverlay` draws only the dim layer for `gameOver` and `stageCleared`. Keep `drawGameOver`, `drawStageCleared` and `shownHighScore`. Countdown and paused unchanged.
    - `game/app.ts`: remove the line in `refresh()` that sets `attribution.hidden` and its comment, so `#attribution` stays visible on every screen including during a round. Update `app.test.ts` line ~122 to expect `hidden` false while running. Keep `#attribution` inside `.stage` at `right: 12px; bottom: 8px`.
    - Decisions applied here: no maximum canvas size (fill the window, keep the maze aspect); letterbox uses the page background `--bg`; paused keeps its current canvas text; stage cleared keeps the automatic continue and gets no button.
    - _Bug_Condition: isBugCondition(input) where canvasSize != fit(windowSize, mazeAspect) or the panel covers the countdown or the result text is drawn twice_
    - _Expected_Behavior: expectedBehavior(result) from design_
    - _Preservation: canvas HUD, countdown, paused overlay and attribution drawing unchanged_
    - _Requirements: 2.1, 2.4, 2.5, 2.7, 3.5_

  - [x] 3.6 Verify bug condition exploration tests now pass
    - **Property 1: Expected Behavior** - Panel, canvas and sprites are correct on every screen
    - **IMPORTANT**: Re-run the SAME tests from task 1. Do NOT write new tests.
    - Run each file from task 1 with `npx vitest run <file>`.
    - **EXPECTED OUTCOME**: all PASS. Record the results in `check-log.md`.
    - _Requirements: 2.1, 2.2, 2.3, 2.4, 2.5, 2.6, 2.7_

  - [x] 3.7 Verify preservation tests still pass
    - **Property 2: Preservation** - Start screen, controls, overlays and gameplay stay unchanged
    - **IMPORTANT**: Re-run the SAME tests from task 2. Do NOT write new tests, except the deferred `game/sim` import check noted in task 2.
    - Run the preservation files, then `npm run test:prop`. Record the results.
    - **EXPECTED OUTCOME**: all PASS, no regressions against the baseline count from task 2.
    - _Requirements: 3.1, 3.2, 3.3, 3.4, 3.5, 3.6, 3.7_

## Final checks

- [x] 4. Run the full verification and record each result
  - Run `npm test`. Record the pass count against the baseline from task 2.
  - Run `npm run typecheck`. Record the result.
  - Run `npm run build`. The output must contain no warnings. Record the output summary. Do not start or stop the dev server on port 5173.
  - _Requirements: 2.1, 2.2, 2.3, 2.4, 2.5, 2.6, 2.7, 3.1, 3.2, 3.3, 3.4, 3.5, 3.6, 3.7_

- [x] 5. Verify a clean `npm ci` in Docker for the happy-dom devDependency
  - Confirm `package.json` pins `happy-dom` at exactly `21.0.4` (no `^` or `~`) and `package-lock.json` is committed with it. Record the lines.
  - Build the image from the `Dockerfile` (`docker build -t woody-ci .`), then run `npm ci` followed by `npm test` inside it (the Docker base image is the pinned Node version, which must agree with `.nvmrc` and `engines`). Run the commands one at a time, with no `&&`.
  - Confirm the lock file still contains the Linux optional packages (for example the Linux entries for rollup and esbuild), since npm on Windows has dropped them before. Record the check.
  - **EXPECTED OUTCOME**: `npm ci` and `npm test` pass in Docker. If `npm ci` fails, do not commit; record the error and report it.
  - _Requirements: 3.7_

- [x] 6. Checkpoint - Ensure all tests pass
  - Ensure `npm test`, `npm run typecheck`, `npm run build` and Docker `npm ci` all passed and are recorded in `check-log.md`. Ask the user if questions arise.
  - Forest decided on 2026-11-14: no maximum canvas size, letterbox uses the page background, paused keeps its current text, stage cleared keeps the automatic continue with no button, and the attribution is shown once (HTML only, always visible). No open questions remain; see `bugfix.md` and `design.md`.

## Notes

- Task 1 must fail on unfixed code (except the baseline `renderer-fit` test) and task 2 must pass on unfixed code. Do not start task 3 until both results are recorded in `check-log.md`.
- Dependency change: happy-dom 21.0.4 needs the clean Docker `npm ci` in task 5 before commit.
- Do not start or stop the dev server (port 5173). Do not edit `docs/kiro-usage-log.md`.

## Task Dependency Graph

```json
{
  "waves": [
    { "id": 0, "tasks": ["1"] },
    { "id": 1, "tasks": ["2"] },
    { "id": 2, "tasks": ["3.1"] },
    { "id": 3, "tasks": ["3.2", "3.3"] },
    { "id": 4, "tasks": ["3.4", "3.5"] },
    { "id": 5, "tasks": ["3.6", "3.7"] },
    { "id": 6, "tasks": ["4"] },
    { "id": 7, "tasks": ["5"] },
    { "id": 8, "tasks": ["6"] }
  ]
}
```
