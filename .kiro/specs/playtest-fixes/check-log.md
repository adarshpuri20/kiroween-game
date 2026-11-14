# playtest-fixes check log

Each row: date, command, expected, actual. Dates are the session date (2026-11-14).

| Date | Command | Expected | Actual |
|------|---------|----------|--------|
| 2026-11-14 | `npx vitest run tests/game/ui/shell-model.panel.test.ts tests/game/ui/shell.dom.test.ts tests/game/ui/styles.test.ts tests/game/render/sizes.test.ts tests/game/render/sizes.prop.test.ts tests/game/render/sprite-size.test.ts tests/game/render/overlays.test.ts tests/game/render/attribution.single.test.ts tests/game/render/renderer-fit.test.ts` (first run) | all fail on unfixed code except the `renderer-fit` baseline | 16 failed, 12 passed. Two of my own tests were broken (see "Test-file corrections"). |
| 2026-11-14 | `npx vitest run tests/game/ui/shell.dom.test.ts tests/game/ui/styles.test.ts` (after corrections) | fail for the bug reasons | 8 failed, 2 passed (see per-file results) |

## Task 1: bug condition exploration results (unfixed code)

| File | Result | Failure reason |
|------|--------|----------------|
| `tests/game/ui/shell-model.panel.test.ts` (3 tests) | FAIL 3/3 | `panel` is undefined on `ShellModel`. fast-check counterexamples: `["countdown",0]` (panel hidden) and `[0,0,0]` (game over). |
| `tests/game/ui/shell.dom.test.ts` (4 tests) | FAIL 4/4 | After countdown/playing/paused the `#panel` stays displayed (`hidden` is false). Game-over and stage-cleared panels show only the title "Woody's Maze Chase" and the buttons: no "Game over", no "Stage cleared", no score. Attribution: `#attribution.hidden` is `true` once a round runs (expected `false`). |
| `tests/game/ui/styles.test.ts` (6 tests) | FAIL 4/6 | No global `[hidden]` rule; `.panel:not(:has(...))` rule present; `main` has no `100dvh`; `canvas` has `aspect-ratio: 3 / 2`. Passing as baseline: `.attribution` has `right` and `bottom`; `html, body` use `var(--bg)`. |
| `tests/game/render/sizes.test.ts` | FAIL (suite) | `Cannot find module '../../../game/render/sizes'`. |
| `tests/game/render/sizes.prop.test.ts` | FAIL (suite) | Same missing module. |
| `tests/game/render/sprite-size.test.ts` (2 tests) | FAIL 1/2 | 1280 × 720: Woody arc radius is 7 (expected >= 8). 1080 × 1729 PASSES on unfixed code: the maze fits the 1080 px width at a large scale, so the radius is already >= 8 there. The 1280 × 720 case alone reproduces bug 1.6. |
| `tests/game/render/overlays.test.ts` (new describe, 2 tests) | FAIL 2/2 | `drawOverlay` still issues `fillText` for gameOver ("Game over", "Final score 120", "High score 500", "Gaslamp") and stageCleared ("Stage cleared!", "Score 120", "Gaslamp"). The 9 existing overlay/HUD tests pass. |
| `tests/game/render/attribution.single.test.ts` (5 tests) | FAIL 5/5 | Renderer draws `© OpenStreetMap contributors` on every screen (countdown, playing, paused, stageCleared, gameOver). |
| `tests/game/render/renderer-fit.test.ts` (1 property) | PASS (baseline) | Buffer already equals `round(css × dpr)`; size and dpr follow `resize`. Acceptable per task 1. |

Root causes confirmed by these failures: missing panel model, no global `[hidden]` rule (the dead `:has()` rule is still present), fixed aspect-ratio canvas CSS, actor radius `max(7, 6 × scale)`, canvas overlay duplicating result text, canvas drawing the attribution, app hiding the HTML attribution during a round.
Not reproduced: `display` computed style of `#stage-picker-group` (the DOM test checks the `hidden` flag path only; the CSS side is covered by `styles.test.ts`).

## Test-file corrections made while writing task 1 (not code fixes)

- `shell.dom.test.ts`: `new URL(..., import.meta.url)` throws "The URL must be of scheme file" under happy-dom. Changed to `resolve(process.cwd(), ...)`.
- `styles.test.ts`: the `ruleBody` helper missed `.attribution` because a CSS comment precedes it. The regex now accepts `*/` before the selector.

## Forest's decisions applied to the tests (2026-11-14)

- Attribution is shown once: the HTML element stays in the bottom-right corner on every screen including during a round, and the canvas draws no attribution. Tests: `attribution.single.test.ts` (renderer draws no attribution text) and the last case in `shell.dom.test.ts` (`#attribution` never hidden).
- No maximum canvas size, letterbox uses the page background, paused keeps its current text, stage cleared keeps the auto-continue with no button.

## Existing tests that assert the old attribution behaviour (must change in the fix phase)

These pass today and will break when the canvas stops drawing the attribution or the app stops hiding the HTML one. Task 3 must update them, not delete the intent:

1. `tests/game/render/renderer.test.ts`, "sets the DPR transform and draws the attribution" (line ~60): asserts `ctx.texts()` contains `ATTRIBUTION_TEXT`. Change to keep the DPR transform assertion and assert the attribution is NOT drawn.
2. `tests/game/render/attribution.prop.test.ts` (Property 28, "draws the attribution on every Screen"): asserts the canvas draws the attribution on all five screens. Invert it (no attribution text on any screen, Game_State unchanged) or remove it in favour of `attribution.single.test.ts`; the "uses the exact attribution text" case can stay if the constant is kept.
3. `tests/game/app.test.ts` line ~122: `expect(t.els["attribution"]!.hidden).toBe(true)` while a round runs. Change to `false`. Lines ~107 and ~154 (`toBe(false)` on the start screen and after change neighbourhood) stay valid.
4. `tests/game/render/overlays.test.ts`, "draws the attribution bottom-right at 14 px in the palette text colour": passes only while `drawAttribution` exists. Remove or adjust if the function is deleted in the fix.

Also note for the fix: `game/app.ts` `refresh()` sets `attribution.hidden = appState.screen === "running"` with the comment "The canvas draws its own attribution while a round runs". Remove that line and comment.

## Task 2: preservation results (unfixed code)

| Date | Command | Expected | Actual |
|------|---------|----------|--------|
| 2026-11-14 | `npm test` (baseline, before adding preservation files) | only the task 1 exploration failures | Test Files 8 failed, 123 passed (131). Tests 19 failed, 739 passed (758). Failures are the task 1 files only. |
| 2026-11-14 | `npx vitest run tests/game/ui/shell-model.preserve.prop.test.ts tests/game/render/overlays.preserve.test.ts` | all pass | 2 files passed, 13 tests passed (5 + 8). Exit code 0. |

New files:
- `tests/game/ui/shell-model.preserve.prop.test.ts` (5 tests, fast-check): start screen `visibleControls`, `focusTarget`, `liveMessage`, `errorMessage`, `options`, `highScoreLine` (also the empty-registry case); game over controls, focus `playAgain`, live message "Game over"; countdown, playing and paused have no controls and null focus; stage cleared live message "Stage cleared".
- `tests/game/render/overlays.preserve.test.ts` (8 tests): `NEW_HIGH_SCORE_TEXT` exported from `game/render/overlays` and equal to "New high score!"; `drawGameOver` and `drawStageCleared` text; `drawOverlay` countdown (number only, no dim), paused (dim plus text), playing (nothing); `shownHighScore` = max(score, highScore); new-high-score line exactly when `score > highScoreAtStart`.

Not written, by decision: no test locks in the old attribution behaviour (Forest, 2026-11-14). The `game/sim` import check for `game/messages.ts` and `game/render/sizes.ts` is deferred to task 3, as the task says. Determinism: the existing same-seed property tests are in the baseline and pass; no new test added.
Not run: PBT status tool (task 2 has no PBT sub-task ids).

## Notes

- `happy-dom` is exact-pinned at 21.0.4 in `package.json`.

## Task 3.1 results

| Date | Command | Expected | Actual |
|------|---------|----------|--------|
| 2026-11-14 | `npx vitest run tests/game/render/overlays.test.ts tests/game/render/sizes.test.ts tests/game/render/sizes.prop.test.ts tests/game/render/overlays.preserve.test.ts` | sizes and preserve files pass; existing overlay tests pass; only the 2 task 1 `drawOverlay` exploration cases fail until 3.5 | 3 files passed, 20 tests passed. 2 failed: "draws only the dim layer on gameOver" and "on stageCleared" (task 3.5). The 9 existing overlay/HUD tests pass unchanged. |

Added `game/messages.ts` (`NEW_HIGH_SCORE_TEXT`), `game/render/sizes.ts` (`STREET_METRES`, `streetCoreWidth`, `actorRadius`). `overlays.ts` imports and re-exports the constant. IP-name check on the three files: no matches.

## Task 3.6 results

| Date | Command | Expected | Actual |
|------|---------|----------|--------|
| 2026-11-14 | `npx vitest run tests/game/ui/shell-model.panel.test.ts tests/game/ui/shell.dom.test.ts tests/game/ui/styles.test.ts tests/game/render/sizes.test.ts tests/game/render/sizes.prop.test.ts tests/game/render/sprite-size.test.ts tests/game/render/overlays.test.ts tests/game/render/attribution.single.test.ts tests/game/render/renderer-fit.test.ts` | all task 1 files pass | Test Files 9 passed (9). Tests 35 passed (35). Exit code 0. |

Per file: `shell-model.panel` 3, `shell.dom` 4, `styles` 6, `sizes` 2, `sizes.prop` 1, `sprite-size` 2, `overlays` 11 (incl. the 2 former gameOver/stageCleared failures), `attribution.single` 5, `renderer-fit` 1. Every file that failed on unfixed code now passes. No new tests written. Full `npm test` was reported passing (133 files, 774 tests) before this run.

## Task 3.7 results

| Date | Command | Expected | Actual |
|------|---------|----------|--------|
| 2026-11-14 | `npx vitest run tests/game/ui/shell-model.preserve.prop.test.ts tests/game/render/overlays.preserve.test.ts tests/game/render/overlays.test.ts tests/game/app.test.ts` | preservation files and the existing overlay and app suites pass | Test Files 4 passed (4). Tests 31 passed (31). Exit code 0. |
| 2026-11-14 | `npm run test:prop` | all property tests pass | Test Files 55 passed (55). Tests 133 passed (133). Exit code 0. |

Per file: `shell-model.preserve.prop` 5, `overlays.preserve` 8 (same counts as task 2), `overlays` 11, `app` 7. The updated `app.test.ts` attribution assertion and `overlays.test.ts` pass. No regressions against the task 2 baseline: the task 1 files that failed then now pass (see 3.6), and nothing that passed then fails now. No new tests written, and the deferred `game/sim` import check was not added.

## Task 4 results (full verification)

| Date | Command | Expected | Actual |
|------|---------|----------|--------|
| 2026-11-14 | `npm test` | all pass; compare with the task 2 baseline (131 files, 758 tests, 19 failing) | PASS. Test Files 133 passed (133). Tests 774 passed (774). Exit code 0. Baseline had 131 files and 758 tests (739 passing, 19 failing); the 2 new files are the task 2 preservation files, and the 19 former failures now pass. |
| 2026-11-14 | `npm run typecheck` (`tsc --noEmit`) | no errors | PASS. No output besides the script header. Exit code 0. |
| 2026-11-14 | `npm run build` (`vite build --config game/vite.config.ts`) | no warnings | PASS, no warnings. vite v8.3.8, 64 modules transformed, `dist/index.html` 1.41 kB (gzip 0.60), `dist/assets/index-P4Sucrlj.css` 1.42 kB (gzip 0.65), `dist/assets/index-Bj48oO73.js` 311.99 kB (gzip 43.35), built in 144ms. Exit code 0. Dev server on 5173 not touched; `dist` not deleted by hand. |

## Task 5 results (clean `npm ci` in Docker)

| Date | Command | Expected | Actual |
|------|---------|----------|--------|
| 2026-11-14 | `package.json` check (read-only grep) | `happy-dom` exact `21.0.4`, no `^` or `~` | PASS. Line 25 of `devDependencies`: `"happy-dom": "21.0.4"`. Pins agree: `.nvmrc` 24.11.1, `engines.node` 24.11.1, `Dockerfile` base `node:24.11.1-slim`, `packageManager` npm@11.6.2. |
| 2026-11-14 | `Select-String package-lock.json '"node_modules/happy-dom"'` | entry present at 21.0.4 | PASS. `package-lock.json` line 1464 `node_modules/happy-dom`, `"version": "21.0.4"`, resolved `https://registry.npmjs.org/happy-dom/-/happy-dom-21.0.4.tgz`, integrity present. |
| 2026-11-14 | `Select-String package-lock.json` for `@esbuild/linux-*` and `@rolldown/binding-linux-*` entries | Linux optional packages present | PASS. `@esbuild/linux-arm`, `-arm64`, `-ia32`, `-loong64`, `-mips64el`, `-ppc64`, `-riscv64`, `-s390x`, `-x64` (lines 194 to 330). `@rolldown/binding-linux-arm-gnueabihf`, `-arm64-gnu`, `-arm64-musl`, `-ppc64-gnu`, `-s390x-gnu`, `-x64-gnu`, `-x64-musl` (lines 645 to 747). No `@rollup/*` entries: Vite 8 uses rolldown. |
| 2026-11-14 | `docker version --format '{{.Server.Version}}'` | Docker available | 29.1.3. |
| 2026-11-14 | `docker build --progress=plain -t woody-ci .` | `npm ci` step passes on Linux | PASS, exit code 0. Step 5/6 `RUN npm ci` ran fresh (not cached): "added 57 packages, and audited 58 packages in 11s", "found 0 vulnerabilities". Only notice: a newer npm is available (not acted on). Host `node_modules` not used (`COPY` of `package.json` and lock only before `npm ci`). |
| 2026-11-14 | `docker run --rm woody-ci npm test` | all tests pass on Linux | PASS, exit code 0. Test Files 133 passed (133). Tests 774 passed (774). Same counts as the host run in task 4. |

Notes: the first attempt of `docker build -t woody-ci .` was intercepted by a pre-tool hook before running; the second run added `--progress=plain` to show the step output. Nothing was written to `package-lock.json`. No port was bound from Docker (port 5173 untouched). `docs/kiro-usage-log.md` not edited. Result: task 5 expected outcome met, `npm ci` and `npm test` pass in Docker.
