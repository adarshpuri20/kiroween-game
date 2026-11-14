# Implementation Plan

Command notes: the shell is Windows PowerShell. Run commands one per call, or separate them with `;`. Never use `&&`. Do not start or stop the dev server on port 5173. Use `npx vitest --run <file>` for single test files, never watch mode.

- [x] 1. Write bug condition exploration test (parity on unfixed wiring)
  - **Property 1: Bug Condition** - Local plans use the real street names and equal the server plan
  - **CRITICAL**: This test MUST FAIL on unfixed code. Failure confirms the bug exists.
  - **DO NOT attempt to fix the test or the code when it fails**
  - **NOTE**: This test encodes the expected behavior. It validates the fix when it passes after implementation.
  - **GOAL**: Show that the Game builds no labels and that server and local plans differ only in `intent`
  - **Scoped PBT Approach**: Scope the property to the concrete failing case: Gaslamp, Wolfy, Drac, Mummie and Franky at the start state, plus Wolfy's first Beat
  - Create `tests/game/street-names-parity.test.ts`. Use `gaslampAvailable` and `gaslampName` from `tests/support/gaslamp.ts` and skip with the existing reason when the preset is missing.
  - `buildStageLabels` does not exist yet. Use a temporary harness in the test file that reproduces the unfixed wiring (`labels` undefined) to compute the Local_Plan with `planMonster(PERSONALITY_OF[name], index, self, snapshot, undefined)`.
  - Server side: `createPresetSource()`, then `planMove({ monster, snapshot, self }, { presets })`, parsing JSON from `content[0].text`. Build snapshots with `worldAt` and `heldMonsters` from `tests/support`.
  - Assert `monsterPlansEqual(local, server)` for all four monsters, and that the local `intent` is not "the next junction" form (from isBugCondition: planner = local, names file exists, Junction has a known street name)
  - Add a coordinator wiring check: the `createCoordinator` call made from `startRound` receives `labels` that is not `undefined`
  - Add an unnamed-Junction control: both sides give "the next junction" (this one should pass on unfixed code)
  - Run: `npx vitest --run tests/game/street-names-parity.test.ts`
  - **EXPECTED OUTCOME**: Tests FAIL (this is correct and proves the bug exists)
  - Document counterexamples: equal `plan`, `mode`, `charging`, `intentKind`, unequal `intent` (for example "tracking scent to 5th Avenue & Market Street" vs "tracking scent to the next junction"). If routes also differ, stop and re-hypothesize the root cause.
  - Mark the task complete when the test is written, run, and the failure is documented
  - _Requirements: 1.1, 1.2, 1.3, 1.4_

- [x] 2. Write preservation property tests (BEFORE implementing fix)
  - **Property 2: Preservation** - Everything outside named-junction local planning is unchanged
  - **IMPORTANT**: Follow observation-first methodology
  - Record a baseline first: run `npm test` on the unfixed code and note the test file and test counts. Task 1's new file is expected to fail; record that separately.
  - Observe on unfixed code: a Junction with no known name gives "the next junction" on both sides; a Maze with no labels plans without throwing; Intent length is at most 40 and equal for equal arguments; Game_States are equal after every Tick with the server on, off and slow; `plan_move` and `describe_maze` output for Gaslamp
  - Write property-based tests (`fast-check`, `propConfig`, at least 100 runs) in `tests/game/street-names-preservation.test.ts`:
    - for any Junction id without a label, `labelFor` gives "the next junction" and planning does not throw
    - for any generated snapshot and personality, local `intent.length <= 40` and two calls with equal arguments give equal plans
    - for any generated snapshot, route, step and mode content of the local plan is identical with and without labels (labels change only `intent`)
    - for a Maze with an empty label map, planning gives the fallback and does not throw
  - Reuse the existing suites as the rest of the preservation evidence: `tests/game/agents/*`, the plan-ahead server on/off/slow tests, `tests/planner/labels-build.test.ts`, `tests/mcp-server/*`, `tests/game/browser-graph.test.ts`
  - Run the new file and the existing suites on UNFIXED code
  - **EXPECTED OUTCOME**: Tests PASS (this confirms the baseline behavior to preserve)
  - Mark the task complete when the tests are written, run, and passing on unfixed code
  - _Requirements: 3.1, 3.2, 3.3, 3.4, 3.5, 3.6, 3.7_

- [x] 3. Fix for Game missing street-name labels

  - [x] 3.1 Add the shared parser
    - Create `planner/names-parse.ts` (pure, no I/O, no `node:` import, no `Math.random`, no clock). Export `parseNamedWays(text: string): NamedWay[]`: `JSON.parse`, require `ways` to be an array, keep entries with a string `name` and an array `points`, filter points with `isPoint`, return `[]` on any parse error. Import only the `NamedWay` type from `./labels-build`.
    - Export it from `planner/index.ts` next to `buildJunctionLabels`.
    - In `mcp-server/presets.ts`, replace the local `isPoint` and JSON handling in `readNamedWays` with `parseNamedWays(text.value)`. Keep the `readPresetText` call and the missing-file `[]` result.
    - Create `tests/planner/names-parse.test.ts`: valid file, missing `ways`, non-array `ways`, non-string name, missing points, non-finite points dropped, invalid JSON gives `[]`, and a round-trip with `buildJunctionLabels` on the real Gaslamp file equal to the labels `createPresetSource` produces.
    - Run: `npx vitest --run tests/planner/names-parse.test.ts tests/mcp-server`. The server tests must pass without edits.
    - _Bug_Condition: isBugCondition(X) where X.planner = "local" AND namesFileExists(X.neighbourhood) AND junctionHasKnownStreetName(X.neighbourhood)_
    - _Expected_Behavior: server and Game parse the names file with the same function and get the same labels_
    - _Preservation: MCP_Server still loads presets through `maze/node.ts` and answers tools as before_
    - _Requirements: 2.1, 2.5, 3.6_

  - [x] 3.2 Wire labels into the Game
    - Create `game/stage-labels.ts` with `buildStageLabels(maze: Maze, namesText: string): LabelLookup` returning `buildJunctionLabels(maze, parseNamedWays(namesText))`. Empty text gives an empty map. It never throws. Import only `planner/*` and `maze/types`.
    - In `game/stages.ts`, add `loadNamesText?: () => string` to `StageEntry`. Add `loadGaslampNames()` using the literal `import.meta.glob("../maze/presets/gaslamp.names.json", { query: "?raw", import: "default", eager: true })`, returning `""` when absent. Wire it into the Gaslamp `STAGE_REGISTRY` entry. Keep the glob call literal.
    - In `game/app.ts` (`startRound`, `finishStart`): after `buildStageMaze`, compute `labels = buildStageLabels(maze, safeNamesText(entry))`, where `safeNamesText` calls `entry.loadNamesText?.()` inside a `try` and returns `""` on error or when the member is absent. Pass `labels` to `finishStart` and call `createCoordinator({ ctx, labels, ...deps.agents })` with `labels` before the spread. Do not touch `SimContext`, the sim or `createRound`.
    - Leave `game/main.ts` unchanged unless a test needs an optional `labels` field on `AppDeps`.
    - Create `tests/game/stage-labels.test.ts`: empty text gives an empty map, real Gaslamp text gives a non-empty map, the same input twice gives equal maps.
    - Extend `tests/game/stages.test.ts`: Gaslamp `loadNamesText` returns non-empty text; an entry without it is accepted.
    - Extend one `tests/game/app*.test.ts`: on a started Gaslamp round the coordinator receives non-empty `labels`; with a stub entry lacking `loadNamesText` the round still starts without throwing.
    - Run: `npx vitest --run tests/game`. `tests/game/browser-graph.test.ts` must stay green and unchanged.
    - _Bug_Condition: isBugCondition(X) from design_
    - _Expected_Behavior: expectedBehavior(result) from design: labels built from the names file with `buildJunctionLabels` and passed to every local `planMonster` call_
    - _Preservation: no names file or no labels still gives the fallback without throwing; Game_State does not depend on labels_
    - _Requirements: 2.1, 2.2, 2.4, 2.5, 3.1, 3.2, 3.3, 3.4_

  - [x] 3.3 Finalize the parity and property tests
    - In `tests/game/street-names-parity.test.ts`, replace the temporary harness with the fixed wiring: `resolveStage(STAGE_REGISTRY[0])`, `buildStageMaze(preset)`, `buildStageLabels(maze, entry.loadNamesText())`, `buildMazeIndex(maze)`.
    - Setup checks: the Game `stageId` equals the server `LoadedPreset.id`; both Mazes have the same junction ids; `entry.loadNamesText()` equals the names file read from disk with `node:fs` (tests may import `node:`).
    - Case 1, labels equal: same size and same text per Junction id as `LoadedPreset.labels`.
    - Case 2, equal plans: for Wolfy, Drac, Mummie and Franky, `monsterPlansEqual(local, server)`.
    - Case 3, real street name: scan Junctions in id order for the first plan whose label is not "the next junction"; assert the local `intent` contains a distinct trimmed name from the names file (or its `shortenLabel` form when the text would pass 40 characters) and is not "tracking scent to the next junction".
    - Case 4, property test (`fast-check`, `propConfig`, at least 100 runs): for a generated Woody Position and monster placement drawn from existing Junction ids and Corridor lengths, `monsterPlansEqual(local, server)` holds for all four personalities and `intent.length <= 40`.
    - Case 5, negative control: with `labels` undefined the local intent for the case-3 snapshot is not equal to the server plan.
    - Add property tests: labels are deterministic for the same names text and Maze; Game_State after N Ticks is equal with the server on, off and slow, with labels wired.
    - Add an integration test: full `createApp` start on Gaslamp with a fake MCP client returning the server-built plan gives Plan_Source `server` and the badge "Agents: MCP"; the same round without the client gives "Agents: local" and no console errors.
    - _Requirements: 2.2, 2.3, 2.4, 2.5, 3.4, 3.5, 3.7_

  - [x] 3.4 Verify bug condition exploration test now passes
    - **Property 1: Expected Behavior** - Local plans use the real street names and equal the server plan
    - **IMPORTANT**: Re-run the SAME test from task 1 (now finalized in 3.3). Do not write a new test.
    - Run: `npx vitest --run tests/game/street-names-parity.test.ts`
    - **EXPECTED OUTCOME**: Test PASSES (confirms the bug is fixed)
    - _Requirements: 2.1, 2.2, 2.3, 2.4, 2.5_

  - [x] 3.5 Verify preservation tests still pass
    - **Property 2: Preservation** - Everything outside named-junction local planning is unchanged
    - **IMPORTANT**: Re-run the SAME tests from task 2. Do not write new tests.
    - Run: `npx vitest --run tests/game/street-names-preservation.test.ts tests/game/agents tests/planner tests/mcp-server tests/game/browser-graph.test.ts`
    - **EXPECTED OUTCOME**: Tests PASS (confirms no regressions)
    - _Requirements: 3.1, 3.2, 3.3, 3.4, 3.5, 3.6, 3.7_

- [x] 4. Bundle size check and report
  - Run `npm run build`. Do not start or stop the dev server on port 5173.
  - Run the bundle check with the project script (`scripts/check-bundle.ts`, through its npm script or `npx tsx scripts/check-bundle.ts`; read `package.json` for the exact command).
  - Record in this task's notes: entry chunk gzip, lazy `render3d` chunk gzip, total gzip, the 250 KB (256,000 bytes) budget, the difference from the previous build (entry chunk was 337,027 bytes raw, `render3d` chunk 580,407 bytes raw), and the measured gzip size added by the names file (design expects about 8 KB; report the actual figure).
  - Also add the figures to `docs/` only if a bundle report file already exists there. Do not edit `docs/kiro-usage-log.md`.
  - If the total is over 250 KB, switch to the lazy-chunk fallback from the design (non-eager glob awaited in `startRound`), then rebuild, recheck and report that change.
  - **EXPECTED OUTCOME**: total gzip at or below 256,000 bytes, with the new figure recorded
  - _Requirements: 2.5_

- [x] 5. Run the full test suite
  - Run `npm test`. Run `npm run test:prop` as a separate command.
  - Record the pass, fail and skip counts for test files and tests, and compare them with the baseline from task 2 (the difference should be the new tests only).
  - Check that no console errors appear during the integration tests.
  - _Requirements: 3.4, 3.5, 3.7_

- [x] 6. Docker check
  - Run `docker build -t woody-ref .` as one command.
  - Then, as a separate command, run `docker run --rm woody-ref npm test`. Use an explicit long timeout. Use `;` or separate calls, never `&&`.
  - Report the counts from the container output: test files passed, tests passed, failed and skipped, and whether they match the host run from task 5.
  - Because no dependency changed, no lock file change is expected. If `package.json` or `package-lock.json` changed for any reason, a clean `npm ci` must pass in Docker before commit.
  - If Docker is unavailable, report that plainly and do not mark this task as verified.
  - _Requirements: 3.7_

- [x] 7. Checkpoint - Ensure all tests pass
  - Ensure all tests pass on the host and in Docker, and that the bundle report is recorded. Ask the user if questions arise.
  - Report: files changed, new tests, bundle figures, host counts, Docker counts.
  - Do not edit `docs/kiro-usage-log.md`.

## Notes

- Task 1 must fail on unfixed code and task 2 must pass on unfixed code. Record both results before starting task 3.
- No dependency changes are planned, so no Docker `npm ci` run is needed beyond the Docker check in task 6.
- Do not start or stop the dev server (port 5173). Do not edit `docs/kiro-usage-log.md`.
- Shell is Windows PowerShell: no `&&`; run commands separately or chain with `;`.
- Implementer records here: bundle gzip figures (task 4), host test counts (task 5), Docker test counts (task 6).
- Task 4 bundle figures (`npm run build`, then `npm run check:bundle`; the script reports KiB = 1024 bytes):
  - Entry chunk `index-DGbjWNH8.js`: 368.89 kB raw (Vite, 1000 bytes), 56.03 kB gzip by Vite, 55.0 KB gzip by check-bundle.
  - Lazy `render3d-Bci4Cami.js`: 580.40 kB raw, 147.88 kB gzip by Vite, 143.4 KB gzip by check-bundle.
  - Total: 198.3 KB gzip by check-bundle (about 203,000 bytes), against the 250 KB budget (256,000 bytes). Within budget, about 52 KB of headroom.
  - Difference from the previous build: entry chunk 337,027 to about 368,890 bytes raw (about +31.9 KB raw, which matches the 30,787-byte names file plus the new code). `render3d` chunk unchanged at 580,407 bytes raw.
  - Names file gzip: `maze/presets/gaslamp.names.json` is 30,787 bytes raw and 3,520 bytes gzipped on its own (PowerShell GZipStream, optimal), so the entry gzip grows by about 3.5 KB, under the 8 KB the design expected. The previous entry gzip was not recorded, so this is the standalone figure, not a before/after build diff.
  - The lazy-chunk fallback was not needed. No code was changed. No bundle report file exists in `docs/`, so none was updated.
- Task 5 host test counts (Windows, vitest 5.1.0, no code changed):
  - `npm test`: 222 test files passed, 0 failed, 0 skipped; 1285 tests passed, 0 failed, 0 skipped. Duration about 31 s.
  - `npm run test:prop`: 84 test files passed, 0 failed; 243 tests passed, 0 failed, 0 skipped. Duration about 19 s. (These files are a subset of the `npm test` run.)
  - Baseline from task 2 (unfixed): 217 files / 1259 tests with 5 expected failures in the parity file. Difference: +5 files, +26 tests, all from the new tests (names-parse, stage-labels, parity, preservation, and the stages/app extensions). The previously failing parity tests now pass.
  - `tests/game/street-names-parity.test.ts` (8 tests) and `tests/game/street-names-preservation.test.ts` (5 tests) re-run alone: 13/13 passed.
  - Console errors: a scan of the full `npm test` output for `stderr`, `console.error`, `console.warn`, `Unhandled`, `FAIL` and `skipped` found no matches, so the integration tests logged no console errors.
- Task 6 Docker counts (Docker Desktop 4.55.0, engine 29.1.3, linux/amd64, no code changed):
  - `docker build -t woody-ref .` succeeded (exit 0), image `woody-ref:latest`.
  - `docker run --rm woody-ref npm test`: 222 test files passed, 0 failed (skipped count not shown in the summary line, so none were reported); 1285 tests passed, 0 failed. Duration about 25 s.
  - Matches the host run from task 5 (222 files / 1285 tests).
  - `package.json` and `package-lock.json` were not changed, so no extra `npm ci` run was needed.

## Task Dependency Graph

```json
{
  "waves": [
    { "id": 0, "tasks": ["1"] },
    { "id": 1, "tasks": ["2"] },
    { "id": 2, "tasks": ["3.1"] },
    { "id": 3, "tasks": ["3.2"] },
    { "id": 4, "tasks": ["3.3"] },
    { "id": 5, "tasks": ["3.4", "3.5"] },
    { "id": 6, "tasks": ["4"] },
    { "id": 7, "tasks": ["5"] },
    { "id": 8, "tasks": ["6"] },
    { "id": 9, "tasks": ["7"] }
  ]
}
```
