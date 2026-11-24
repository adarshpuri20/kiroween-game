# Portals notes (task 8.19)

Portals are wrap links between two boundary dead ends on opposite sides of the map. This file records what was measured, what was proposed and decided, which maze-core rules changed, and what stays open for Forest. The pairing proposals are also in `docs/portal-proposals.md`.

## Measured balance (Gaslamp, seed 0)

Test: `tests/game/sim/portal-balance.test.ts`, helper `tests/support/portal-balance-run.ts`. The run uses the real sim (`step`) with the default config and no beat plans, so every released monster plans locally on the index it is given. Nothing was tuned.

- **Route (Woody):** Puppy_Start `49426597`, west end `10040852408`, wrap, east end `10717988842`, street `49282609`, back to the east end, wrap, west end, street `49112939`, Puppy_Start; repeated. The route never turns back on a street (the sim would reverse Woody at once), except at dead ends. The same waypoints are used in both runs; legs are shortest paths on that run's own index.
- **With portals:** `buildMazeIndex(maze)` and the maze with its `portals`. **Without:** `buildMazeIndex(maze, { portals: false })` and the maze with `portals` removed. In the portal-free run the W to E leg is the 711.7 m street route.
- **Cap:** 7,200 ticks (120 s). Both runs ended earlier, on the third catch (game over).
- **Measure:** `nearestActiveDistM` per playing tick (active = released, out of the den, not frightened), on the run's own index. Mean and 10th percentile over measured ticks (percentile = sorted sample at index floor(0.1 x (n - 1))).

| | With portals | Without portals |
|---|---|---|
| Ticks run (playing) | 4,019 (3,419) | 5,710 (5,110) |
| Measured ticks | 2,576 | 4,267 |
| Mean Woody to nearest active monster | 204.01 m | 246.85 m |
| 10th percentile | 36.95 m | 97.64 m |
| Minimum | 3.29 m | 3.08 m |
| Catches | 3 | 3 |
| Playing ticks to first catch | 1,369 (22.8 s) | 2,096 (34.9 s) |
| Frightened catches | 0 | 0 |
| Wraps by Woody | 4 | 0 |
| Route misses | 0 | 0 |
| Treats left at the end | 404 of 471 | 370 of 471 |

- **Mean drop with portals:** 17.4% (246.85 to 204.01 m). This is under the 25% threshold, so it is **not** an open point on the mean.
- **10th percentile drop:** 62% (97.64 to 36.95 m). The close encounters get much more frequent. Reported for Forest to judge; no threshold was set for it.
- **Caveat:** Woody's position differs between the runs, because without the wrap he walks 711.7 m each way and the monsters also lose the shortcut. Both effects belong to the feature. One route, one seed and one run each: this is a measurement, not a distribution.
- **Den to the nearest portal junction (path distance):** 497.56 m to the west end `10040852408`, 1,051.45 m to the east end `10717988842` (by street). With the wrap in the index the nearest is still 497.56 m (the east end is then 498.56 m via the wrap). The Den is on the west side, so monsters reach the wrap from the west end in about 498 m.

## Portal coverage (Requirement 28.4)

Every portal test file covers Gaslamp plus at least two other mazes. "Other mazes" are the hand-built fixtures (`tests/support/portal-mazes.ts`, `portal-line-maze.ts`, via `MAZES` in `portal-walk-support.ts`: line, grid, cross) or, where a file needs a parseable Maze, two synthetic mazes (`tests/maze/support/portal-synth.ts`). Hand-built fixtures are graphs and sim mazes, not full parseable mazes, so they cannot go through `parseMaze`.

| File | Covers |
|---|---|
| `tests/maze/portals.test.ts` | Gaslamp, grid and cross fixtures (pairing, exclusions, determinism) |
| `tests/maze/portals.boundary.test.ts` | Edge maths; added: ends of Gaslamp, grid and cross are boundary junctions |
| `tests/maze/portals.prop.test.ts` | Property 27 on random graphs, grid and cross, synthetic mazes; added: Gaslamp with random exclusions |
| `tests/maze/parse-maze.portals.test.ts` | Gaslamp error paths; added: two synthetic mazes plus Gaslamp keep and drop links |
| `tests/maze/serialize.portals.test.ts` | Gaslamp golden bytes; added: two synthetic mazes plus Gaslamp round trip |
| `tests/maze/serialize.portals.prop.test.ts` | Property 29 on synthetic mazes; added: two synthetic mazes plus Gaslamp, any link order |
| `tests/planner/portal-index.test.ts` | Small hand maze, Gaslamp; added: line, grid, cross, Gaslamp |
| `tests/planner/plan-route.portal.test.ts` | Line, Gaslamp; added: route across the wrap on line, grid, cross, Gaslamp |
| `tests/planner/plan-flee.portal.test.ts` | Line; added: flee from each portal end on line, grid, cross, Gaslamp |
| `tests/planner/portals.prop.test.ts` | Gaslamp, grid, cross, line (already complete) |
| `tests/game/sim/portal-walk.test.ts`, `portal-walk.prop.test.ts` | `MAZES`: line, grid, cross, Gaslamp (already complete) |
| `tests/game/render/interpolate.wrap.test.ts`, `.prop.test.ts` | `MAZES` (already complete) |
| `tests/mcp-server/describe-maze.portals.test.ts` | Gaslamp; added: line, grid, cross through a static preset source |
| `tests/mcp-server/mcp-view.portals.prop.test.ts` | Gaslamp plus synthetic mazes (already complete) |
| `tests/mcp-server/tools.prop.test.ts` | Gaslamp plus synthetic mazes, portal ends in the generator (already complete) |
| `tests/game/sim/portal-balance.test.ts` | Gaslamp only (a measurement, pinned numbers) |
| `tests/game/render3d/portal-*.test.ts`, `portal-fx*.test.ts`, `portal-wrap-live.test.ts` | Rendering and effects of the Gaslamp wrap; they do not test pairing, so Requirement 28.4 does not apply. `portal-fx` files use no maze |

## Pairing tolerances (proposals, in `maze/portals.ts`)

| Constant | Value | Meaning |
|---|---|---|
| `BOUNDARY_TOLERANCE_M` | 25 m | A degree-1 junction within 25 m of the bounding-box edge is a candidate |
| `PORTAL_MAX_OFFSET` (removed) | 0.25 | Removed in task 6.3 of `maze-dual-carriageway-and-wraps`: opposite-edge pairing has had no offset limit since generator 1.2.0. Formerly: two ends could differ by at most 25% of the edge length along the edge |
| `PORTAL_MIN_SEPARATION_M` | 60 m | Two ends must be at least 60 m apart in a straight line |

These are still proposals; Forest has not set them.

**Decided (Forest, 2026-11-18):** power-ups are placed after portals. Portals exclude only Puppy_Start and Den; power-ups then exclude portal ends. On Gaslamp the power-ups became `49112939`, `49295383`, `3843174826`, `5757928693` (before: `10040852408` was one of them). 37 junctions are power-up candidates, so the largest power-up count that still gives a Maze is 37.

## Switches and versions

- `PORTALS_IN_GAME_PLANS` (`planner/maze-index.ts`) is now `true`. The game (`game/app.ts`) and the MCP server build their index with it, so monster plans use wrap links. The comment above the constant still says "8.11 flips it to true" and is stale; the same stale wording is in `game/sim/proximity-distance.ts`.
- `GENERATOR_VERSION` is `1.1.0` (was `1.0.0`).

## Maze-core rules that changed

1. **Dead-end retention for boundary stubs (maze-core 6.1 and 6.2).** A dead end shorter than the Dead_End_Threshold (40 m) is no longer removed when its degree-1 junction is within `BOUNDARY_TOLERANCE_M` (25 m) of the bbox edge. Reason: the 40 m rule removed the only portal candidates on Gaslamp (Requirement 29.7). Tests that pinned the old Gaslamp counts were edited on purpose.
2. **Treat shadow rule.** A corridor that runs inside the drawn street of a longer corridor gets no treats (`maze/shadow.ts`: gap under one street width, at least 60% of samples near, corridors sharing a junction excluded). One bone row per drawn street.
3. **Power-ups exclude portal ends.** Portals are chosen first; power-up junctions are then chosen without portal ends (Forest's decision above). Too few candidates left gives Maze_Too_Small.
4. **`GENERATOR_VERSION` 1.1.0.**
5. **Optional `portals` field on the Maze.** Old JSON without it parses as a maze with no portals; an empty list is written as no key; a portal-free maze serialises to the pre-8.5 bytes (golden test, 44,375 bytes). When no portal candidate exists the maze is the same as before.

## Open points for Forest

1. **One wrap on Gaslamp.** West `10040852408` to east `10717988842`, 711.7 m apart by street. Other pairs are not available with the current tolerances.
2. **Layout change versus saved high scores.** The neighbourhood id is unchanged but the maze changed (retained stubs, shadow rule, power-up positions, portal). Existing browser high scores for Gaslamp were earned on the old layout. Options for Forest: keep them, or key high scores by generator version.
3. **Portal colours.** Pad `#c9b6ff`, glow `#52d9ff`. Fitting them to the painterly-neon theme is pending.
4. **Shadowed carriageway.** The shadow rule drops treats on a carriageway that runs inside a longer street's drawn width. Forest has not confirmed that this is what he wants visually or for score.
5. **`WOODY_SPEED` formula gives 51, constant is 50.** With the new maze, total corridor length is 6,088.6 m and `round(1.25 x 6088.6 / 150)` is 51. `game/config.ts` still has `WOODY_SPEED = 50` and its comment quotes the old 6,049.6 m. Not changed (from task 8.1; no tuning here).
6. **Scene build-time margin.** `scene-build-time` measured 1,417 ms against the 1,500 ms ceiling, a margin of 83 ms. It is the test that flaked under load before and runs in the serial project. If it is the only failure in a full run, rerun it alone and record both results. In the task 8.19 full run it passed.
7. **Close encounters.** The 10th percentile distance falls from 97.6 m to 37.0 m with the wrap (see above), although the mean stays inside the 25% limit.

## Verification record (task 8.19)

- `npx tsc --noEmit`: no output.
- `npm test`: 372 files, 2,603 tests passed (109 s).
