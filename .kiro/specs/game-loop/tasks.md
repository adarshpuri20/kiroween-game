# Implementation Plan: game-loop

## Overview

Build the first playable version of Woody's maze-chase game in TypeScript, bottom-up: the pure planner in `/planner` first, then the pure simulation in `/game/sim`, then the edges (storage, loop, input, renderer, HTML shell) and the final wiring. Each group builds on the one before it, and each module is covered by its tests in the same group. The scope is the MVP: every task below is required, including every property test (Properties 1 to 28 of the design).

Rules for every task:

- Run the tests for the task after finishing it: `npx vitest run <path>` for one file, `npm test` at checkpoints.
- Run PowerShell commands as separate lines or joined with `;`. Never use `&&`.
- Edit files with the editor tools, never with shell scripts that write files.
- Keep every source file under about 300 lines and use one module per concern.
- Pin every new dependency to an exact version (no `^`, `~` or ranges), install each package with its own `npm install --save-exact --save-dev <package>` command, and commit the lock file. Install nothing globally.
- Do not edit the `maze-core` spec files or the `/maze` source and tests. Shared project files (`package.json`, `tsconfig.json`, `vitest.config.ts`, `.gitignore`) get additive changes only, and every existing script and setting stays as it is.
- The `maze-core` modules (`parsePreset`, `generateMaze`, the Maze types) are an existing dependency. Tests that need the real Gaslamp Maze skip with a visible reason until `maze/presets/gaslamp.json` exists (task 13).
- No `Math.random`, `Date.now`, `new Date` or `performance.now` in `/planner` or `/game/sim`. No `console` calls in `/game` or `/planner`.
- Property test files end in `.prop.test.ts`, use the shared `numRuns: 100` config and carry the comment `Feature: game-loop, Property N: <title>`. Unit tests never use that suffix.
- The development server (`npm run dev`) is long running. Do not start it from a task. The final checkpoint asks the user to run it by hand.

## Tasks

- [ ] 1. Project setup and tooling
  - [ ] 1.1 Add Vite, scripts and the `/game` entry skeleton
    - Run `npm install --save-exact --save-dev vite` (check that `vite` appears without `^` or `~` in `package.json`)
    - Add scripts `dev` (`vite --config game/vite.config.ts`) and `build` (`vite build --config game/vite.config.ts`) and keep the existing `test`, `test:prop` and `typecheck` scripts
    - Create `game/vite.config.ts` (root `/game`, `server.fs.allow` includes the repo root so `/maze` and `/planner` import, `assetsInclude` or `?raw` import of the preset allowed)
    - Create `game/index.html` with a `<main>`, a `<canvas>` and a placeholder `game/main.ts` that only imports nothing and does nothing yet
    - Extend `tsconfig.json` `include` with `game`, `planner` and `tests`, and extend the `vitest.config.ts` test `include` so `tests/**/*.test.ts` run under `environment: "node"`
    - _Requirements: 17.1, 17.2, 17.3, 17.4, 17.7, 17.8_

  - [ ] 1.2 Add shared test config and a project conventions test
    - Create `tests/support/prop-config.ts` exporting shared fast-check parameters (`numRuns: 100`, default failure report that prints the test name, shrunk counterexample and seed)
    - Create `tests/project.test.ts` that reads `package.json` and asserts the scripts `dev`, `build`, `test` (`vitest run`) and `test:prop` (`vitest run .prop.test.ts`) exist, that no dependency version contains `^`, `~` or a range, that `package-lock.json` exists, that `numRuns >= 100`, and that the `/game`, `/planner` and `/tests` folders exist
    - Run `npm test` and `npm run typecheck`
    - _Requirements: 17.1, 17.2, 17.3, 17.4, 17.7, 17.9, 18.14, 18.15_

- [ ] 2. Planner foundation: geometry, Maze index and synthetic Mazes
  - [ ] 2.1 Create `planner/types.ts` and `planner/geometry.ts`
    - Types: `Vec`, `Position`, `Traversal`, `Plan`, `PlannerError`, `Result`
    - Geometry: unit vectors, Corridor_End_Heading derivation (skip zero-length segments), polyline interpolation, `headingAt(corridor, d, dir)`, angle by cosine
    - Unit tests in `tests/planner/geometry.test.ts`: first and last non-zero segment, repeated points, self-loop headings, interpolation at 0 and at the Corridor length, `headingAt` at both ends for both directions
    - The planner imports only `Maze` types from `/maze`
    - _Requirements: 4.11, 5.16, 10.15, 17.4, 17.6_

  - [ ] 2.2 Write property test for polyline interpolation
    - File: `tests/planner/geometry.prop.test.ts`
    - **Property 22: Interpolation follows the polyline**
    - **Validates: Requirements 4.11, 14.16**

  - [ ] 2.3 Create `tests/support/synthetic-maze.ts` (Synthetic_Maze_Arbitrary)
    - Build a valid `Maze` object directly from fast-check values: 3 to 7 by 3 to 7 Junction grid, spacing 10 to 80 m, random edge removal that keeps the graph connected, 0 to 3 bends per polyline, parallel Corridors, self-loops, Dead_Ends, Treats at 12 m spacing, 1 to 3 Power_Ups, Puppy_Start and Den
    - Shuffle Junction IDs and Corridor_IDs so array order is random
    - Also export a Position arbitrary (junction, mid-Corridor, same-Corridor pairs) and a shuffle helper for Maze arrays
    - Unit tests in `tests/support/synthetic-maze.test.ts`: generated Mazes are connected, have no zero-length Corridor and keep Treat spacing
    - _Requirements: 18.1, 18.13_

  - [ ] 2.4 Create `planner/maze-index.ts`
    - `buildMazeIndex(maze)` with `Incidence`, `MazeIndex`, `IndexedCorridor`; incidence lists sorted by `(corridorId, end)` in UTF-16 order; self-loops add two incidences; `lengthMm = Math.round(length * 1000)`; `treatsByCorridor` sorted by distance; `powerUpAt`
    - Add `positionToXY` and `canonical(index, pos)` (distance 0 or length becomes the end Junction)
    - Unit tests in `tests/planner/maze-index.test.ts`: small hand-built Maze, self-loop, Dead_End degree 1, sort order independent of array order
    - _Requirements: 4.6, 5.3, 9.12, 10.15_

  - [ ] 2.5 Write property test for the Junction lookup and headings
    - File: `tests/planner/maze-index.prop.test.ts`
    - **Property 21: Junction lookup and headings**
    - **Validates: Requirements 4.6, 5.3, 5.16, 9.12**

- [ ] 3. Planner routing and fleeing
  - [ ] 3.1 Create `planner/heap.ts` and `planner/distances.ts`
    - Binary min-heap ordered by `(distanceMm, junctionId)`
    - `distancesFrom(index, source)` Dijkstra over integer millimetres with seeds from a Position (self-loop keeps the smaller seed cost)
    - Unit tests in `tests/planner/distances.test.ts`: heap order with ties, seeds for a mid-Corridor Position, unknown reference gives a `PlannerError`
    - _Requirements: 10.7, 10.11, 10.12_

  - [ ] 3.2 Create `tests/support/oracles.ts` (planner oracles)
    - Floyd-Warshall all-pairs distances over `lengthMm`, position-to-node expansion to seed costs, and a reference shortest length for any two Positions (including the direct route on a shared Corridor)
    - Unit tests in `tests/support/oracles.test.ts` on a tiny hand-built graph
    - _Requirements: 18.10, 18.13_

  - [ ] 3.3 Create `planner/plan-route.ts` and `planner/path-length.ts`
    - `planRoute(index, start, target)`: backward Dijkstra from the target, best start option (direct route wins an exact tie), forward reconstruction taking the first incidence in canonical order that stays on a shortest route, partial first and last steps, `Plan.length` rounded to millimetres
    - `pathLength(index, a, b)` returning the same value as the Plan length
    - Unit tests in `tests/planner/plan-route.test.ts`: equal Positions give an empty Plan with length 0, unknown Corridor_ID or Junction gives a `PlannerError`, same-Corridor direct route, tie between two routes picks the smaller Corridor_ID sequence, the Maze is unchanged
    - _Requirements: 10.1, 10.4, 10.5, 10.6, 10.7, 10.8, 10.9, 10.10, 10.11, 10.12, 10.14_

  - [ ] 3.4 Write property test for plan validity
    - File: `tests/planner/plan-route.valid.prop.test.ts`
    - **Property 16: Planner plans are valid chains**
    - **Validates: Requirements 10.4, 10.5, 10.6, 10.10, 10.11, 18.10, 18.13**

  - [ ] 3.5 Write property test for plan optimality
    - File: `tests/planner/plan-route.shortest.prop.test.ts`
    - **Property 17: Planner plans are shortest**
    - **Validates: Requirements 10.7, 10.9, 10.11, 18.10, 18.13**

  - [ ] 3.6 Write property test for planner determinism and order independence
    - File: `tests/planner/plan-route.determinism.prop.test.ts`
    - **Property 18: Planner is deterministic and independent of array order**
    - **Validates: Requirements 10.2, 10.3, 10.8, 10.14, 18.10**

  - [ ] 3.7 Write property test for unknown references
    - File: `tests/planner/plan-route.errors.prop.test.ts`
    - **Property 20: Unknown references give an error value**
    - **Validates: Requirements 10.12**

  - [ ] 3.8 Create `planner/plan-flee.ts` and `planner/index.ts`
    - `planFlee(index, from, threat, last)` following the design flee rule: options exclude the arrival Incidence unless it is the only one, mid-Corridor options are the two end Junctions, highest `dW` wins, ties by smaller `(corridorId, end)` or Junction_ID, one-step Plan
    - `planner/index.ts` exports `buildMazeIndex`, `planRoute`, `planFlee`, `pathLength`, `distancesFrom`, `positionToXY` and the types
    - Unit tests in `tests/planner/plan-flee.test.ts`: Dead_End uses the arrival Corridor, tie-break, mid-Corridor choice
    - _Requirements: 9.9, 9.12, 10.15_

  - [ ] 3.9 Write property test for the flee rule
    - File: `tests/planner/plan-flee.prop.test.ts` (oracle built from `tests/support/oracles.ts`)
    - **Property 15: Flee rule picks the farthest option**
    - **Validates: Requirements 9.9, 9.12**

- [ ] 4. Checkpoint - Planner complete
  - Run `npm run typecheck`, `npm test` and `npm run test:prop`. Ensure all tests pass, ask the user if questions arise.

- [ ] 5. Game configuration and Stage registry
  - [ ] 5.1 Create `game/config.ts`
    - `GameConfig` with the default values from the design table (tick rate 60, `WOODY_SPEED` 54 with `WOODY_SPEED_IS_PROVISIONAL = true`, Wolfy ratio 0.9, frightened ratio 0.5, catch radius 3.0, Turn_Tolerance 60, 3 lives, seconds and points, seed 0)
    - `ticks(config, seconds)` using `Math.round(seconds * tickRate)`, `stepMetres(config, speed)`, `assertNoTunnelling(config)`
    - Unit tests in `tests/game/config.test.ts`: 2 s is 120 Ticks, 8 s is 480, 3 s is 180, Wolfy speeds 48.6 and 27 m/s, `assertNoTunnelling` is true for the defaults and false for a catch radius of 0.5, the formula `round(1.25 * 6500 / 150)` is 54
    - _Requirements: 3.1, 4.2, 4.9, 8.8, 9.3, 9.4, 11.3, 11.8, 12.3_

  - [ ] 5.2 Create `game/stages.ts`
    - `StageEntry`, `STAGE_REGISTRY` with the single Gaslamp entry (preset JSON imported as `?raw` from `maze/presets/gaslamp.json`, with a typed fallback so a missing file becomes a `StageError`), `resolveStage`, `buildStageMaze` calling `parsePreset` then `generateMaze(preset, 0)`
    - Map `Preset_Error`, `Invalid_Seed_Error` and `Maze_Too_Small_Error` to a `StageError` with a plain message that names the failure
    - Unit tests in `tests/game/stages.test.ts` with injected preset text: registry has exactly one Stage, the stage id equals the Neighbourhood_ID, a bad preset gives a `StageError` and never throws
    - _Requirements: 1.3, 1.4, 1.5, 1.6, 1.9, 2.1, 17.11_

- [ ] 6. Simulation core
  - [ ] 6.1 Create `game/sim/events.ts` and `game/sim/state.ts`
    - `Dir`, `InputEvent`, direction vectors; `Screen`, `WoodyState`, `WolfyState`, `GameState`, `Effect`, `SimContext`
    - `createRound(ctx, highScore)` (Woody at Puppy_Start with heading (0, 0), Wolfy at the Den, 3 lives, score 0, screen `countdown` with 180 Ticks, grace not started), `restartStage(state, ctx)`, and a `resetPositions` helper that increments `resetEpoch`
    - Plain JSON-serialisable state, no classes or functions
    - Unit tests in `tests/game/sim/state.test.ts`: initial values, restart keeps score and lives and restores Treats and Power_Ups, state round-trips through `JSON.stringify`
    - _Requirements: 3.5, 4.4, 6.1, 7.4, 7.5, 7.6, 8.1, 9.1, 11.1, 15.1_

  - [ ] 6.2 Create `game/sim/turn.ts` and the reference turn oracle
    - `chooseOutgoing(incidences, pressed, heading, arrivedBy, toleranceCos)` with the 1e-9 tie epsilon, buffered-press rule (all Incidences qualify, 60 degree limit), no-press and no-qualifying rule (exclude the arrival Incidence unless only one), stop at a Dead_End
    - Add the reference turn choice (written from Requirements 5.3 and 5.4) to `tests/support/oracles.ts`
    - Unit tests in `tests/game/sim/turn.test.ts`: 59 and 61 degrees, no Corridor within 60 degrees (press stays buffered), tie between two Corridors, no press, Dead_End stop, self-loop Junction
    - _Requirements: 4.6, 4.7, 4.8, 5.3, 5.4, 5.6, 5.16, 18.2_

  - [ ] 6.3 Write property test for the turn choice
    - File: `tests/game/sim/turn.prop.test.ts`
    - **Property 3: Junction turn choice follows the angle rule**
    - **Validates: Requirements 4.6, 4.7, 4.8, 5.3, 5.4, 5.6, 5.16, 18.2**

  - [ ] 6.4 Create `game/sim/woody.ts`
    - `advanceWoody` loop with carry-over across Junctions, Power_Up take at a Junction, new Corridor entry, stop at a Dead_End, leftover budget discarded when stopped
    - Treat sweep over the travelled interval using binary search on `treatsByCorridor`, +10 per Treat, +50 per Power_Up
    - Unit tests in `tests/game/sim/woody.test.ts`: 10 per Treat, 50 per Power_Up, no double award, a fast Tick over several Treats, carry-over through a short Corridor, Dead_End stop
    - _Requirements: 4.1, 4.2, 4.3, 4.5, 4.6, 4.7, 6.2, 6.3, 6.4, 6.5, 8.2, 8.10, 18.4_

  - [ ] 6.5 Write property test for the Treat sweep
    - File: `tests/game/sim/treat-sweep.prop.test.ts`
    - **Property 5: Treat sweep collects exactly the swept Treats**
    - **Validates: Requirements 6.2, 6.3, 6.4, 6.6, 18.4**

  - [ ] 6.6 Create `game/sim/apply-events.ts`
    - `applyEvents(state, ctx, events)`: buffering (newer press replaces older), reversal within 60 degrees of the reverse Heading on a Corridor (same Corridor, same distance, buffer not stored), press while stopped goes into the buffer, `pause` and `blur` toggle, `playAgain` starts a new round, all keys ignored in `stageCleared`, no time passes
    - Unit tests in `tests/game/sim/apply-events.test.ts`: reversal in the same step, non-opposite press kept in the buffer, pause and resume, `blur` pauses only while playing, ignored events on other Screens, input state is not mutated
    - _Requirements: 5.2, 5.5, 5.7, 5.8, 5.9, 5.11, 5.12, 5.14, 7.9, 7.10, 13.3, 15.2, 15.7, 18.3_

  - [ ] 6.7 Write property test for reversal
    - File: `tests/game/sim/reversal.prop.test.ts`
    - **Property 4: Opposite press reverses at once**
    - **Validates: Requirements 5.7, 5.8, 5.9, 18.3**

  - [ ] 6.8 Create `game/sim/catch.ts`
    - `isCatch(index, a, b, radius)`: cheap straight-distance reject, then `pathLength` in millimetres compared with the radius
    - Unit tests in `tests/game/sim/catch.test.ts`: inside and outside the radius, straight distance inside but path distance outside (across two Corridors), exactly at the radius
    - _Requirements: 11.3, 11.4_

  - [ ] 6.9 Write property test for no tunnelling
    - File: `tests/game/sim/catch.prop.test.ts`
    - **Property 11: No tunnelling**
    - **Validates: Requirements 11.3, 11.4, 18.6**

  - [ ] 6.10 Create `game/sim/wolfy.ts`
    - Speed by mode, replan on `timers.replan == 0` (normal uses `planRoute`, frightened uses `planFlee` with `last`), movement along `plan[0]` with leftover budget, `last` recorded, hold at plan end in normal mode, immediate `planFlee` in frightened mode, held states (grace and den wait), `PlannerError` leaves Wolfy in place with an empty plan
    - Unit tests in `tests/game/sim/wolfy.test.ts`: replan every 60 Ticks, first step starts at the exact Position, held at the Den during grace and den wait, planner error handling, no pathfinding code in this module
    - _Requirements: 8.7, 8.8, 9.2, 9.3, 9.5, 9.6, 9.7, 9.9, 9.10, 9.11, 9.12, 9.13, 10.13_

  - [ ] 6.11 Write property test for Wolfy movement
    - File: `tests/game/sim/wolfy.prop.test.ts`
    - **Property 14: Wolfy moves continuously and holds when it should**
    - **Validates: Requirements 9.3, 9.5, 9.6, 9.10, 9.11, 12.4**

  - [ ] 6.12 Write property test for Wolfy reaching a static target
    - File: `tests/game/sim/wolfy-target.prop.test.ts`
    - **Property 19: Wolfy reaches a static target**
    - **Validates: Requirements 10.13, 18.11**

  - [ ] 6.13 Create `game/sim/screens.ts`
    - Countdown handling (3 numbers of 60 Ticks, ends into `playing` and starts the 120 Tick grace), stage clear wait (180 Ticks then `restartStage`), life loss (frightened 0, den wait 0, buffer cleared, reset positions, `countdown`, or `gameOver` at 0 lives), frightened catch (+200, Wolfy to the Den, den wait 180), and the high-score finalize step that emits the `highScore` Effect
    - Unit tests in `tests/game/sim/screens.test.ts`: countdown 3, 2, 1 timing, grace starts after every countdown, three lives lost leads to `gameOver`, frightened catch values, stage clear timing
    - _Requirements: 2.4, 3.10, 7.1, 7.3, 7.4, 7.5, 7.6, 7.7, 7.8, 11.1, 11.2, 11.5, 11.6, 11.7, 11.8, 11.9, 11.10, 11.11, 12.1, 12.2, 12.3, 12.4, 12.5, 12.8, 13.8, 15.1, 15.2, 15.3, 15.4_

  - [ ] 6.14 Create `game/sim/step.ts`
    - `step(state, ctx, events)` in the design order: apply events, paused and game over unchanged, countdown, stage cleared, playing (Woody advance and sweep, last Treat check before Wolfy, Wolfy move, catch test skipped during grace and den wait, timers decremented and clamped, replan forced on mode change and on release), finalize high score, `tick + 1` only when a Tick ran
    - Never mutate inputs; share unchanged arrays; no `throw`, no `try/catch`
    - Unit tests in `tests/game/sim/step.test.ts`: order of one Tick, last Treat wins over a catch in the same Tick, a Power_Up switches Wolfy to frightened in the same Tick, frightened expiry resumes chasing, a frightened catch does not also cost a life
    - _Requirements: 3.5, 3.6, 3.9, 4.12, 5.13, 6.2, 7.1, 8.3, 8.4, 8.5, 8.6, 11.2, 11.13, 11.14, 12.8, 13.8_

- [ ] 7. Simulation properties and scenarios
  - [ ] 7.1 Create `tests/support/sim-run.ts`
    - Event sequence arbitrary (1 to 600 Ticks, 0 to 2 events from `dir`, `pause`, `blur`), a `runSim(ctx, initial, ticks)` helper that returns every intermediate state and effects, a `makeCtx(maze)` helper, and a deep-freeze helper
    - Unit tests in `tests/support/sim-run.test.ts`: helper returns one state per Tick, deep-freeze rejects mutation
    - _Requirements: 3.7, 3.8, 18.1, 18.12, 18.15_

  - [ ] 7.2 Write property test for staying on the Maze
    - File: `tests/game/sim/on-maze.prop.test.ts`
    - **Property 1: Movers stay on the Maze**
    - **Validates: Requirements 4.1, 4.11, 9.5, 9.8, 18.1**

  - [ ] 7.3 Write property test for constant speed
    - File: `tests/game/sim/speed.prop.test.ts`
    - **Property 2: Woody's speed is constant**
    - **Validates: Requirements 4.2, 4.3, 4.5, 4.12, 6.3**

  - [ ] 7.4 Write property test for score accounting
    - File: `tests/game/sim/score.prop.test.ts`
    - **Property 6: Score accounting**
    - **Validates: Requirements 6.2, 6.4, 6.5, 8.2, 8.10, 8.11, 12.1, 12.6, 18.4**

  - [ ] 7.5 Write property test for determinism and purity
    - File: `tests/game/sim/determinism.prop.test.ts`
    - **Property 7: Determinism and purity of the Simulation**
    - **Validates: Requirements 3.5, 3.7, 3.9, 9.13, 18.12**

  - [ ] 7.6 Write property test for stage clear and restart
    - File: `tests/game/sim/stage-clear.prop.test.ts`
    - **Property 8: Stage clear and restart**
    - **Validates: Requirements 7.1, 7.3, 7.4, 7.5, 7.6, 7.7, 7.8, 7.10, 18.5**

  - [ ] 7.7 Write property test for the Frightened timer
    - File: `tests/game/sim/frightened-timer.prop.test.ts`
    - **Property 9: Frightened timer restarts and never stacks**
    - **Validates: Requirements 8.3, 8.4, 8.5, 8.6, 12.5, 18.7**

  - [ ] 7.8 Write property test for a normal catch
    - File: `tests/game/sim/catch-normal.prop.test.ts`
    - **Property 10: Normal catch costs one life and resets**
    - **Validates: Requirements 11.2, 11.3, 11.5, 11.6, 11.7, 11.8, 11.10, 11.11, 11.13, 11.14, 18.6**

  - [ ] 7.9 Write property test for a frightened catch
    - File: `tests/game/sim/catch-frightened.prop.test.ts`
    - **Property 12: Frightened catch scores 200 once**
    - **Validates: Requirements 12.1, 12.2, 12.3, 12.4, 12.5, 12.6, 12.8, 18.7**

  - [ ] 7.10 Write property test for pause and resume
    - File: `tests/game/sim/pause.prop.test.ts`
    - **Property 13: Pause and resume preserve the state**
    - **Validates: Requirements 5.11, 5.12, 5.13, 5.14**

  - [ ] 7.11 Write property test for the live high score
    - File: `tests/game/sim/high-score-live.prop.test.ts`
    - **Property 25: Live high score**
    - **Validates: Requirements 2.4, 2.5, 3.10, 13.7, 18.9**

  - [ ] 7.12 Write scenario unit tests for the gameplay rules
    - File: `tests/game/sim/scenarios.test.ts` on a small hand-built Maze, using no browser and no network
    - Cover Requirement 18 end to end: eating the last Treat leads to `stageCleared` and 180 Ticks later the Stage restarts with score and lives kept; a catch costs a life, resets both movers and starts the 120 Tick grace; the third lost life leads to `gameOver`; Frightened lasts 480 Ticks, a second Power_Up restarts it to 480, a frightened catch scores 200, Wolfy waits 180 Ticks in the Den and is released; the HUD high score updates in the Tick in which the score passes the stored value; Wolfy reaches a static target
    - _Requirements: 18.2, 18.3, 18.4, 18.5, 18.6, 18.7, 18.9, 18.11, 18.15_

- [ ] 8. Checkpoint - Simulation complete
  - Run `npm run typecheck`, `npm test` and `npm run test:prop`. Ensure all tests pass, ask the user if questions arise.

- [ ] 9. High score storage
  - [ ] 9.1 Create `game/storage/high-score-store.ts` and `tests/support/fake-storage.ts`
    - `KeyValueStorage`, `HighScoreStore`, `createHighScoreStore(getStorage)` with key `woody:highscore:v1:<neighbourhoodId>`, in-memory map, `failed` flag, regex check `/^(0|[1-9][0-9]*)$/` plus safe-integer check, `getStorage()` called inside the `try`, no throw and no log
    - `fake-storage.ts`: a `KeyValueStorage` with injectable failures on `getItem`, on `setItem`, and on access
    - Unit tests in `tests/game/storage/high-score-store.test.ts`: no stored value, write then read after a simulated reload, two IDs independent, failure on read, failure on write, unavailable `localStorage`, junk values read 0, reads after failure come from memory
    - _Requirements: 2.2, 2.3, 2.6, 2.7, 2.8, 2.9, 2.10, 2.11, 2.12, 18.8_

  - [ ] 9.2 Write property test for the high score round trip
    - File: `tests/game/storage/high-score-store.roundtrip.prop.test.ts`
    - **Property 23: High score round trip and independence**
    - **Validates: Requirements 2.2, 2.3, 2.6, 2.7, 18.8**

  - [ ] 9.3 Write property test for storage failure
    - File: `tests/game/storage/high-score-store.failure.prop.test.ts`
    - **Property 24: High score store survives storage failure**
    - **Validates: Requirements 2.8, 2.9, 2.10, 2.11, 2.12, 18.8**

- [ ] 10. Fixed-timestep loop and input
  - [ ] 10.1 Create `game/loop/accumulator.ts`
    - Pure `advance(acc, frameMs, dtMs, maxFrameMs = 250)` returning `{ acc, ticks }`
    - Unit tests in `tests/game/loop/accumulator.test.ts`: 250 ms clamp, 16.67 ms frames give one Tick, a 144 Hz frame gives 0 or 1 Ticks, leftover below one Tick
    - _Requirements: 3.1, 3.2, 3.3_

  - [ ] 10.2 Write property test for fixed timestep accumulation
    - File: `tests/game/loop/accumulator.prop.test.ts`
    - **Property 26: Fixed timestep accumulation**
    - **Validates: Requirements 3.1, 3.2, 3.3**

  - [ ] 10.3 Create `game/input/key-map.ts`
    - Pure `mapKey(code, screen, repeat)`: arrows and WASD to `dir` in `countdown` and `playing`, `KeyP` and `Escape` to `pause` in `playing` and `paused`, repeat gives nothing, `stageCleared` ignores every key, unknown keys give nothing, Enter and Space left to the focused control
    - Unit tests in `tests/game/input/key-map.test.ts`: all eight direction keys, repeat dropped, pause only on the right Screens, stage cleared ignores everything, unknown key ignored
    - _Requirements: 5.1, 5.10, 5.11, 5.12, 7.9, 7.10, 15.7, 16.6_

  - [ ] 10.4 Create `game/input/keyboard.ts` (edge)
    - `keydown` and `blur` listeners on `window`, `preventDefault` for arrows, Space and Esc while the Game has focus, an event queue that the loop drains each frame, a `dispose` function
    - Unit tests in `tests/game/input/keyboard.test.ts` with a small fake event target: queue order, `preventDefault` called for the listed keys only, `blur` queued, dispose removes listeners
    - _Requirements: 5.1, 5.10, 5.14, 5.15, 16.1, 16.7_

  - [ ] 10.5 Create `game/loop/game-loop.ts` (edge)
    - `requestAnimationFrame` loop that clamps and accumulates frame time, runs `step` for each Tick (events go to the first Tick only), calls `applyEvents` only while `paused`, applies each `highScore` Effect with `store.write`, keeps `prev` and `state`, calls the renderer once per frame with `alpha = acc / dtMs`
    - Optional `?fps=1` frame-time meter (average and worst of the last 120 frames from `requestAnimationFrame` timestamps), off by default
    - Unit tests in `tests/game/loop/game-loop.test.ts` with injected fake scheduler, store and renderer: Effects reach the store, no `step` while paused, one draw per frame
    - _Requirements: 3.1, 3.2, 3.3, 3.4, 3.10, 5.13, 15.6_

- [ ] 11. Rendering
  - [ ] 11.1 Create `game/render/palette.ts` and `game/render/layout.ts`
    - Palette colours from the design and `contrastRatio(a, b)` (WCAG relative luminance)
    - `fitTransform(extent, canvasCss, margin)` returning `{ scale, offsetX, offsetY }`, aspect ratio kept, y flipped
    - Unit tests in `tests/game/render/palette.test.ts` and `tests/game/render/layout.test.ts`: text colours at least 4.5 to 1 and sprite colours at least 3 to 1 against their backgrounds, known fit examples
    - _Requirements: 14.2, 14.3, 14.5, 14.13, 14.14_

  - [ ] 11.2 Write property test for fitting the Maze to the Canvas
    - File: `tests/game/render/layout.prop.test.ts`
    - **Property 27: Maze fits the Canvas**
    - **Validates: Requirements 14.2, 14.3**

  - [ ] 11.3 Create `tests/support/recording-ctx.ts`, `game/render/static-layer.ts` and `game/render/sprites.ts`
    - `recording-ctx.ts`: a fake `CanvasRenderingContext2D` that records calls (including `fillText` arguments and `setLineDash`)
    - `static-layer.ts`: streets with glow drawn once into an offscreen canvas, `shadowBlur` only here
    - `sprites.ts`: bone, pumpkin, Woody, Wolfy, frightened Wolfy (round pale body, wavy hem, X eyes, dashed outline that flashes in the last 2 s), Den_Wait "Zzz"; all from canvas path calls, no image files
    - Unit tests in `tests/game/render/sprites.test.ts`: frightened Wolfy records a different call pattern (dash and path calls) than normal Wolfy, Woody and Wolfy differ by shape and colour
    - _Requirements: 8.9, 12.7, 14.6, 14.7, 14.8, 14.9, 14.10, 14.15, 14.17_

  - [ ] 11.4 Create `game/render/hud.ts` and `game/render/overlays.ts`
    - HUD: score, high score, lives as hearts plus a number, Stage name, frightened text and depleting bar
    - Overlays: large countdown number, paused text `Paused. Press P or Esc to resume.`, stage cleared text with score and Stage name, game over text with final score, high score, Stage name and `New high score!` when `score > highScoreAtStart`, and `drawAttribution(ctx)` (bottom-right, 14 px, palette text colour)
    - Unit tests in `tests/game/render/overlays.test.ts`: each overlay draws its text, new-high-score message only when the score beat the starting high score, game over shows a high score at least as large as the score
    - _Requirements: 6.8, 7.2, 8.9, 11.12, 13.1, 13.6, 13.7, 14.11, 14.12, 14.18, 14.19_

  - [ ] 11.5 Create `game/render/renderer.ts` (edge)
    - `draw(ctx, prev, state, alpha)`: clear, static layer, Treats and Power_Ups not yet eaten (pumpkins pulse with `tick`), interpolated Woody and Wolfy (no interpolation when `resetEpoch` differs), HUD, overlays, attribution on every Screen
    - DPR scaling with `ctx.setTransform(dpr, 0, 0, dpr, 0, 0)`, resize handler that refits and rebuilds the static layer without touching the Game_State
    - Unit tests in `tests/game/render/renderer.test.ts`: eaten Treats and taken Power_Ups are not drawn, no interpolation across a reset, the state is not mutated
    - _Requirements: 3.4, 6.7, 8.12, 14.1, 14.2, 14.3, 14.4, 14.16_

  - [ ] 11.6 Write property test for the attribution on every Screen
    - File: `tests/game/render/attribution.prop.test.ts`
    - **Property 28: Attribution on every Screen**
    - **Validates: Requirements 3.4, 14.12, 18.17**

- [ ] 12. HTML shell, app wiring and entry
  - [ ] 12.1 Create `game/ui/shell-model.ts`
    - Pure `shellModel(appState)` returning `visibleControls`, `focusTarget`, `liveMessage` and `errorMessage`; `AppState = { screen: "start" | "running"; selectedStageId; startError; sim }`
    - Unit tests in `tests/game/ui/shell-model.test.ts`: focus on Play (start) and Play again (game over), live messages `Stage cleared` and `Game over`, option list built only from the registry with the first entry preselected, build failure message and staying on start, high score line for the selected Stage
    - _Requirements: 1.1, 1.2, 1.4, 1.5, 1.9, 1.10, 13.2, 13.4, 16.2, 16.3, 16.5_

  - [ ] 12.2 Create `game/ui/shell.ts` (edge) and finish `game/index.html` and styles
    - Real DOM controls: `<select>` labelled `Neighbourhood`, `Play`, `Play again`, `Change neighbourhood`, start-screen high score line, error area, hidden `role="status" aria-live="polite"` live region, canvas `role="img"` with an `aria-label` that names the Stage
    - Apply `shellModel` (visibility, focus, live region); CSS `:focus-visible` with a 3 px outline that meets 3:1 contrast; every control has an accessible name; no layout covers the bottom-right attribution corner
    - Unit tests in `tests/game/ui/shell.test.ts` with a minimal fake document: controls hidden and shown per Screen, focus target applied, live region text set
    - _Requirements: 1.1, 1.7, 13.2, 13.5, 16.1, 16.2, 16.3, 16.4, 16.5, 16.7_

  - [ ] 12.3 Create `game/app.ts` and finish `game/main.ts`
    - `startRound` shared by the Play button and Enter or Space on the start Screen (unless the focused control handles the key), stage picker and high score line from the registry, `resolveStage` and `buildStageMaze` with failure shown on the start Screen, `createHighScoreStore(() => window.localStorage)`, round start with the stored high score, Play again and Change neighbourhood actions, wiring of keyboard, loop, renderer and shell
    - No `fetch` or `XMLHttpRequest` anywhere; no `console` calls
    - Unit tests in `tests/game/app.test.ts` with injected fakes: Play starts a countdown round on the selected Stage, Enter and Space start the round, a build failure keeps the start Screen with a message, Change neighbourhood returns to the start Screen, Play again resets score and lives
    - _Requirements: 1.6, 1.9, 1.11, 2.3, 13.3, 13.4, 15.5, 17.1, 17.11_

- [ ] 13. Real Gaslamp Maze runs and speed confirmation
  - [ ] 13.1 Create `tests/support/gaslamp.ts` and add real-Maze runs to the properties
    - `gaslamp.ts` reads and parses `maze/presets/gaslamp.json` once, builds the Maze with seed 0 (test edge, no network)
    - Add a second run on the real Maze to Properties 1, 2, 3, 6, 8 and 11 in their existing files (`on-maze`, `speed`, `turn`, `score`, `stage-clear`, `catch` prop tests), each using `it.skipIf(!gaslampAvailable)` with the visible skip reason `gaslamp preset not fetched`
    - Run `npx vitest run tests/game` and check that the skip reason is shown when the preset is missing
    - **Properties 1, 2, 3, 6, 8, 11 on the real Maze**
    - **Validates: Requirements 4.1, 4.2, 4.3, 5.3, 6.2, 7.1, 11.4, 18.1**

  - [ ] 13.2 Confirm `WOODY_SPEED` against the Gaslamp stats
    - Add a clear-time test to `tests/game/config.test.ts` that, when the preset exists, builds the real Maze and checks `N_treats * 12 <= L_total` and that `1.25 * L_total / WOODY_SPEED` lies between 120 and 180 s (skip with a visible reason otherwise)
    - When the preset exists, run `npm run stats`, read `Total corridor length (m):` and `Treats:`, set `WOODY_SPEED` to `round(1.25 * L_total / 150)` in `game/config.ts`, record L_total, N_treats and the final speed in a comment above the constant and in `docs/game-loop-speed-confirmation.md`, then set `WOODY_SPEED_IS_PROVISIONAL = false`
    - When the preset does not exist, keep the provisional value and leave a clear note in the final summary that confirmation is pending
    - _Requirements: 4.9, 4.10_

- [ ] 14. Source rules and project documents
  - [ ] 14.1 Write the source scan test
    - File: `tests/source-scan.test.ts` (does not touch `tests/maze/source-scan.test.ts`)
    - Assert no `Math.random`, `Date.now`, `new Date`, `performance.now` in `/game/sim` or `/planner`; no `console.` in `/game` or `/planner`; no `fetch(` or `XMLHttpRequest` in `/game`; no `node:` import in `/planner` or `/game/sim`; `sim` imports nothing from `render`, `ui`, `loop`, `input` or `storage`; no source file in `/game` or `/planner` over 330 lines
    - Run `npx vitest run tests/source-scan.test.ts`
    - _Requirements: 3.6, 9.13, 10.3, 10.15, 15.5, 17.5, 17.6, 17.11, 18.16_

  - [ ] 14.2 Update `README.md` with run instructions and attribution
    - Keep or add `© OpenStreetMap contributors` and the ODbL notice, document `npm run dev`, `npm run build`, `npm test`, `npm run test:prop` in PowerShell style (no `&&`), list pre-existing code beyond frameworks, libraries and starter templates (none expected), and note the original Woody and Wolfy art with no protected names, art or audio
    - Add a test in `tests/project.test.ts` that the README contains the attribution text
    - _Requirements: 17.1, 17.2, 17.3, 17.10, 17.12_

- [ ] 15. Final checkpoint - Ensure all tests pass
  - Run `npm run typecheck`, `npm test`, `npm run test:prop` and `npm run build`. Ensure all tests pass, ask the user if questions arise.
  - Ask the user to run `npm run dev` by hand, open the printed localhost address, and confirm the start screen loads, a keyboard-only round plays, the console stays empty, and `?fps=1` shows about 16.7 ms per frame.

## Notes

- All tasks are required for the MVP, including every property test. There are no optional markers.
- Each property test task names its design property number and the requirements it validates.
- Properties 1, 2, 3, 6, 8 and 11 get a second run on the real Gaslamp Maze in task 13.1, which skips with a visible reason until the preset is fetched.
- `WOODY_SPEED` stays provisional (54 m/s) until task 13.2 runs on the fetched preset.
- The `maze-core` spec files and `/maze` source and tests are not changed. Only shared project files get additive edits.
- Checkpoints (4, 8 and 15) ensure incremental validation.

## Task Dependency Graph

```json
{
  "waves": [
    { "id": 0, "tasks": ["1.1"] },
    { "id": 1, "tasks": ["1.2", "2.1", "5.1", "5.2", "9.1", "10.1", "11.1"] },
    { "id": 2, "tasks": ["2.2", "2.3", "2.4", "9.2", "9.3", "10.2", "11.2", "11.3"] },
    { "id": 3, "tasks": ["2.5", "3.1", "3.2", "6.1"] },
    { "id": 4, "tasks": ["3.3", "6.2", "6.6", "10.3", "11.4", "12.1"] },
    { "id": 5, "tasks": ["3.4", "3.5", "3.6", "3.7", "3.8", "6.3", "6.4", "6.7", "6.8", "10.4", "11.5", "12.2"] },
    { "id": 6, "tasks": ["3.9", "6.5", "6.9", "6.10", "11.6"] },
    { "id": 7, "tasks": ["6.11", "6.12", "6.13"] },
    { "id": 8, "tasks": ["6.14"] },
    { "id": 9, "tasks": ["7.1", "10.5"] },
    { "id": 10, "tasks": ["7.2", "7.3", "7.4", "7.5", "7.6", "7.7", "7.8", "7.9", "7.10", "7.11", "7.12", "12.3"] },
    { "id": 11, "tasks": ["13.1", "13.2", "14.1", "14.2"] }
  ]
}
```
