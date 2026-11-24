# Implementation Plan

Spec: `maze-dual-carriageway-and-wraps` (bugfix). Source documents: `bugfix.md` (criteria 1.x, 2.x, 3.x) and `design.md` (Fix Implementation order).

## Definition of done (applies to every task)

- `npx tsc --noEmit` passes.
- `npm test` passes. `npm run test:perf` passes and is run alone.
- Same input plus same seed gives byte-identical output (`serializeMaze` text).
- No `Math.random`, clock or I/O in `maze/`.
- The sim (`game/sim/`) may change only for task 6.2.2 (wrap-back fix). `planner/` and `mcp-server/` are not edited. `game/render3d/` is edited only by task 3.11.1 (End_Cap barrier) and its test.
- Each source file stays under about 300 lines.
- No new dependencies. No `package.json` or lock-file change.
- Shell commands are Windows PowerShell: no `&&`. Run commands separately or chain with `;`.
- Scratch files and one-off measurement scripts live only under `_to_delete/` and are removed before the checkpoint.
- Sub-agents must NOT run `npm run scan:fc5`. Only the orchestrator runs it (task 5).
- Do not edit `docs/kiro-usage-log.md`, `bugfix.md`, `design.md` or other specs.

## Open questions that block tasks

All questions were answered by the orchestrator on 2026-11-19 with the defaults below (question 6 has a new answer). A task marked "Decision needed" uses the answer and must record it in its report.

| Question | Answer (orchestrator 2026-11-19) | Blocks |
|---|---|---|
| 1. 60 m minimum on every portal pair | answered: yes | 3.6 |
| 2. Power-ups avoid portal ends | answered: yes | 3.6 |
| 3. Lower treat total accepted | answered: accept, report numbers | 3.9 |
| 4. 90% within 22 m is final | answered: yes, plus the one-way gate (B) | 3.3 |
| 5. Global `mergeDistance` stays 8 m | answered: yes, separate 12 m close-merge | 3.2 |
| 6. End_Cap look | answered: draw a barrier at each End_Cap with existing materials, within budgets (criterion 2.16); the field and report stay | 3.7, 3.11.1 |
| 7. Re-measure monster-agents baseline | answered: yes | 6 |
| 8. Long wrap diagonals accepted | answered: yes | 3.6 |
| 9. Neighbourhood ID and high scores unchanged | answered: yes | 3.9 |
| A. Adjacent-side wraps accepted | answered: yes | 3.6, 3.7 |
| B. Collapse only when both sides are tagged one-way and opposed | answered: yes | 3.1, 3.3 |
| C. Schema widening for adjacent-side portals | answered: accept | 3.7 |

## Tasks

- [x] 1. Write bug condition exploration test
  - **Property 1: Bug Condition** - Shared ribbon, close junctions and unpaired Edge_Ends on Gaslamp
  - **CRITICAL**: This test MUST FAIL on unfixed code. Failure confirms the bug exists.
  - **DO NOT attempt to fix the test or the code when it fails.**
  - **Scoped PBT approach**: the bug is deterministic on `GASLAMP_PRESET` seed 0 (generator 1.1.0), so scope the property to that preset, plus a hand-built synthetic extract with two one-way ways 11 m apart. Put scratch measurement under `_to_delete/` only.
  - Assert the Expected Behavior from `design.md` (isBugCondition negated): zero Carriageway_Pairs (geometry rule, 90% within 22 m), zero junction pairs under 12 m, zero shadowed corridors, and every Edge_End in a portal link or `endCaps`.
  - Run on UNFIXED code and document counterexamples: pairs `49080850-1041765553-5837177069` with `49080850-49112938-5837177078`, and `1041765553-10040862974-10281361616` with `49112938-10040862975-10281361617`; 3 junction pairs under 12 m (including 1041765553 and 49112938 at 11.05 m); 9 degree-1 junctions with 1 portal link; 1 shadowed corridor; synthetic street gives two corridors and two Treat_Rows.
  - First check that both Gaslamp pairs are tagged one-way and opposed. If not, stop and report (open question 4 / B: re-hypothesise the direction gate).
  - **EXPECTED OUTCOME**: test FAILS (this proves the bug exists). Mark the task complete when the test is written, run, and the failure is documented.
  - _Requirements: 1.1, 1.2, 1.3, 1.4, 1.5, 1.6_

- [x] 2. Write preservation property tests (BEFORE implementing fix)
  - **Property 2: Preservation** - Mazes without the bug are unchanged
  - **IMPORTANT**: Follow observation-first methodology. Do not change any source in this task.
  - Observe on UNFIXED code: take golden `serializeMaze` text for a few preset and seed pairs that have no Carriageway_Pair, no junction pair under 12 m and no unpaired Edge_End (synthetic presets from `syntheticPresetArb`). Store the goldens as test fixtures.
  - Write property-based tests (fast-check through `tests/maze/support/prop-config.ts`) asserting that, for non-bug inputs, `generateMaze` equals the golden except `generatorVersion`. Also assert 8 m merge, 40 m dead-end threshold with boundary-stub exception, 12 m treat spacing, same start and den choice, determinism, and `parseMaze(serializeMaze(m))` equality.
  - Add an old-format check: a Maze JSON without `portals` or `endCaps` parses and serialises to its old bytes.
  - Run on UNFIXED code. **EXPECTED OUTCOME**: tests PASS (baseline to preserve).
  - _Requirements: 3.1, 3.2, 3.3, 3.4, 3.5, 3.6, 3.9, 3.10_

- [x] 3. Fix for dual carriageways and unpaired edge wraps in the maze generator

  - [x] 3.1 Add the `dir` annotation (`maze/oneway.ts`)
    - **Decision needed before this task: open question B** (default yes: collapse only one-way opposed pairs).
    - Add optional `dir?: 1 | -1 | 0` to `GCorridor` in `maze/graph-types.ts`.
    - New `annotateDirections(graph, ways)` builds directed node pairs from kept ways (`oneway` of `yes`, `true`, `1` forward; `-1` reversed; anything else two-way) and sets `dir` per corridor from vertex `osm` values before any merge.
    - Make `dissolve` (`maze/dissolve.ts`) and `mergeJunctions` copy `dir`, flip it when `startingAt` reverses a corridor, and give 0 when a dissolve joins unequal `dir`.
    - Call it in `generateMazeDetailed` (`maze/generate.ts`) after `buildGraph` and before `simplify`. Add unit tests for tag parsing, reversal and dissolve.
    - _Bug_Condition: isBugCondition1(M) where both carriageways are one-way and opposed_
    - _Requirements: 2.1, 2.10, 3.5_

  - [x] 3.2 Split `mergeJunctions` into `applyClusters` with `kept` and `centroid` modes (`maze/merge.ts`)
    - **Decision needed before this task: open question 5** (default: global `mergeDistance` stays 8 m).
    - Extract a pair finder (existing integer-cm O(n²) test) and `applyClusters(graph, unionPairs, dropLoopBelowMm, position)`. Add `CLOSE_JUNCTION_MERGE_M = 12` to `maze/options.ts`; leave `DEFAULT_OPTIONS.mergeDistance` at 8.
    - Position `'kept'` is the default and keeps old behaviour for `simplify`. `'centroid'` uses `round(sumCm / n) / 100` on integer sums, moves every end vertex of a clustered junction and recomputes `lengthMm` with `polylineLengthMm`.
    - The smallest ID is the cluster root. Drop self-loops shorter than the merge distance and zero-length edges. Keep a loop of 12 m or more.
    - Write `tests/maze/merge.test.ts` cases: 12 m cluster (strict `< 12 m`), centroid, loop drop, zero-length edge, `'kept'` unchanged, and a synthetic chaining property test.
    - _Bug_Condition: isBugCondition1(M) where EXISTS junctions p != q with dist(p, q) < 12 m_
    - _Requirements: 2.3, 3.3_

  - [x] 3.3 Carriageway pair detection (`maze/carriageway.ts`)
    - **Decision needed before this task: open questions 4 and B** (defaults: 90% within 22 m; one-way gate on).
    - Export `samplePolyline` and `distToPolyline` from `maze/shadow.ts` with no behaviour change.
    - A pair qualifies when `a !== b`, both `dir` are non-zero and opposite after orienting B to A, at least 0.9 of samples (every `SHADOW_SAMPLE_M`, at least 3) of each lie strictly under `STREET_WIDTH_M` of the other, and both matched end pairs are under 22 m apart.
    - Sort candidates by `(min(a,b), max(a,b), lengthMm, first vertex x, y)`, sort qualifying pairs by `(mean gap in integer cm, key A, key B)` and take greedily, one pair per corridor.
    - Write `tests/maze/carriageway.test.ts`: accepted (opposite one-way, 11 m, full overlap); rejected for two-way, same direction, 30 m apart, 80% overlap.
    - _Bug_Condition: isBugCondition1(M) where isCarriagewayPair(a, b)_
    - _Requirements: 2.1, 2.2, 3.2_

  - [x] 3.4 Carriageway collapse and centreline construction (`maze/carriageway.ts` or `maze/centreline.ts`)
    - Implement `collapseCarriageways(graph)`: for each pair build `N = max(2, ceil(max(lenA, lenB) / 4) + 1)` points, averaging A and B' at arc fraction `k/(N-1)` in integer centimetres, then drop collinear points within 0.5 m (Douglas-Peucker).
    - Give interior vertices an `osm` value from the nearest vertex of the lower-key corridor so `assignCorridorIds` is stable; duplicates take the `~n` suffix.
    - Join the two start junctions and the two end junctions through `applyClusters(..., 'centroid')`, remove A and B, add the centreline, set `dir` to 0.
    - Keep each file under about 300 lines; split into `centreline.ts` if needed. Test that a collapsed pair has one corridor, one set of end junctions and one Treat_Row, and that the result is idempotent.
    - _Expected_Behavior: expectedBehavior(M') carriagewayPairs(M') = 0 and treats on the Travelled_Path_
    - _Requirements: 2.1, 2.2, 2.5, 2.10_

  - [x] 3.5 `settleGraph` loop (`maze/settle.ts`) and pipeline wiring
    - Implement `settleGraph(graph, opts, keepStart)`: repeat { `simplify`; `mergeJunctions(g, CLOSE_JUNCTION_MERGE_M, 'centroid')`; `collapseCarriageways` } until a round changes nothing. Bound the loop at `junctions + corridors + 1` rounds.
    - Call it in `generateMazeDetailed` right after the first `simplify`, before `largestComponent`, size checks and `chooseStartAndDen`. Boundary stubs keep their dead-end exception inside every round.
    - Place treats and power-ups only after the settle stage, on the final graph. `assignCorridorIds` and `shadowedCorridors` stay as a safety net.
    - Test: settling a settled graph changes nothing; no zero-length corridor; the graph stays connected.
    - _Expected_Behavior: expectedBehavior(M') from design (settle stage)_
    - _Requirements: 2.3, 2.4, 2.5, 2.10, 2.11_

  - [x] 3.6 `findPortalsDetailed`, opposite-first pairing, leftover pairing and End_Caps (`maze/portals.ts`)
    - **Decision needed before this task: open questions 1, 2, 8 and A** (defaults: 60 m on every pair; power-ups avoid portal ends; long diagonals accepted; adjacent-side wraps accepted).
    - Add `findPortalsDetailed(graph, bbox, exclude)` returning `{ portals, endCaps }`; `findPortals` returns `.portals`. Candidates are degree-1 junctions within `BOUNDARY_TOLERANCE_M` of the bbox edge, excluding Puppy_Start and Den.
    - Phase 1: cross pairs west with east and south with north, at least `PORTAL_MIN_SEPARATION_M` apart, no offset limit, cost `round(|du| * 1e6)`, sorted by `(cost, lower id, higher id)`, taken greedily. Phase 2: unused candidates on different sides, 60 m or more apart, cost squared distance in integer cm, same sort. Leftovers become End_Caps sorted by ID.
    - Keep `PORTAL_MAX_OFFSET` exported only until the old tests are updated (task 3.10; removed in task 6.3). Pass portal ends as `exclude` to the unchanged `placePowerUps` call.
    - Write unit tests: no offset limit, adjacent-side leftover, odd cap, 60 m rule, tie-breaks, input-order independence.
    - _Bug_Condition: isBugCondition2(M) where EXISTS e IN edgeEnds(M) not in a portal and not an End_Cap_
    - _Requirements: 2.6, 2.7, 2.8, 2.9, 2.11, 3.4_

  - [x] 3.7 `parse-maze` `checkPortals` relaxation and the optional `endCaps` field
    - **Decision needed before this task: open questions 6, A and C** (answered: the generator reports End_Caps and stores them in `endCaps`, and task 3.11.1 draws the barrier; adjacent sides accepted; schema widening accepted).
    - Add `endCaps?: { junctionId: number; side: PortalSide }[]` after `portals` in `maze/types.ts`; update the `Portal` comment.
    - `checkPortals` in `maze/parse-maze.ts` drops the opposite-sides rule and keeps `from < to`, junction existence and no reuse. Validate `endCaps` when present: junction exists, valid side, not also a portal end.
    - `serializeMaze` writes `endCaps` only when non-empty, after `portals`, so mazes without it stay byte-stable. Add optional `edgeEnds`, `portalLinks`, `endCaps`, `carriagewayPairs`, `junctionsMerged` to `GenerationReport`.
    - Test the round trip with adjacent-side portals and `endCaps`, and that old JSON without these fields parses and serialises to its old bytes.
    - _Requirements: 2.8, 2.10, 3.6, 3.7_

  - [x] 3.8 Bump `GENERATOR_VERSION` to 1.2.0
    - Change `GENERATOR_VERSION` in `maze/options.ts` from `"1.1.0"` to `"1.2.0"`.
    - Update every test that pins `"1.1.0"`, starting with `tests/mcp-server/describe-maze.portals.test.ts`. Search with `grep_search` for `1.1.0` and list each change.
    - Confirm no code outside `maze/` needed an edit for the version.
    - _Requirements: 2.12_

  - [x] 3.9 Gaslamp "after" measurement and preset regeneration (no refetch)
    - **Decision needed before this task: open questions 3 and 9** (defaults: lower treat total accepted and reported; neighbourhood ID and scores unchanged).
    - Do not refetch OSM data and do not edit `maze/presets/gaslamp.json` or its attribution. Regeneration means the new generator output replaces the old one at run time.
    - Measure with a one-off script under `_to_delete/` (delete it afterwards) and record the full before/after table from `bugfix.md` 2.12: junctions, corridors, treats, power-ups, Portal_Links, Edge_Ends, End_Caps, Carriageway_Pairs, junction pairs under 12 m, shadowed corridors, total corridor length. Before values: 41, 63, 471, 4, 1, 9, not tracked, 2, 3, 1, 6088.564 m.
    - Update the `game/config.ts` comment on `L_total` and `N_treats`. Do not change the speed constant (Forest's decision).
    - Add Gaslamp tests pinning the new values, and confirm `neighbourhoodId` is unchanged.
    - _Requirements: 2.12, 2.14, 3.9_
    - **3.9 notes (Gaslamp seed 0, generator 1.2.0, measured with a one-off probe that was deleted):**

      | Measure | Before (1.1.0) | After (1.2.0) |
      |---|---|---|
      | Junctions | 41 | 38 |
      | Corridors | 63 | 59 |
      | Treats | 471 | 464 (lower, accepted per open question 3) |
      | Power-ups | 4 | 4 |
      | Portal_Links | 1 | 3 (design target was 4) |
      | Edge_Ends (portal candidates, Puppy_Start and Den excluded) | 9 degree-1 | 6 (3 links x 2 + 0 caps) |
      | Degree-1 junctions of any kind | 9 | 7 (the 6 Edge_Ends plus Den) |
      | End_Caps | not tracked | 0 |
      | Carriageway_Pairs (90% within 22 m) | 2 | 0 (generator collapsed 2 and merged 3 close junctions) |
      | Junction pairs under 12 m | 3 | 0 |
      | Shadowed corridors | 1 | 0 |
      | Total corridor length | 6088.564 m | 5920.470 m |

      - Portal links (`from`, `to`, sides): 3843174826 north to 10040862974 west (457.3 m); 3843174827 north to 10040862980 west (591.2 m); 5757928693 east to 10040852408 west (605.5 m). All at least 60 m apart. Old link was 10040852408 west to 10717988842 east; 10717988842 no longer exists after the settle stage.
      - The design expected 4 links and 1 cap from 9 ends; the collapse removed 2 ends, leaving 6 and an even count, so 3 links and no cap. Not a defect.
      - `neighbourhoodId` is `gaslamp:32.70900:-117.16370:32.71440:-117.15730`, unchanged, so saved high scores stay valid (pinned in the new test).
      - Not done, as instructed: `gaslamp.json` was not edited or refetched. Requirement 2.14 also lists FC5 scan junction IDs: the junction set changed (41 to 38), so those IDs need refreshing in a later task.
      - `game/config.ts`: comment now says generator 1.2.0, L_total = 5920.5 m, N_treats = 464, and that the formula gives 49 m/s. `WOODY_SPEED` stays 50 (Forest's decision); `tests/game/config.test.ts` still passes (|50 - 49.3| is within 1).
      - New test file: `tests/maze/gaslamp.regeneration.test.ts` (9 tests, pass). Preservation tests pass; `npx tsc --noEmit` clean.
      - Old tests contradicted by the new values (for 3.10, not edited): `tests/maze/portals.test.ts` (one west-east portal 10040852408 to 10717988842; start/den/power-up record; empty-list fixture), `tests/maze/portals.boundary.test.ts` (30.0 m and 8.9 m east stubs), `tests/maze/portals.prop.test.ts` (4 properties), `tests/maze/parse-maze.portals.test.ts`, `tests/maze/serialize.portals.test.ts`, `tests/maze/serialize.portals.prop.test.ts`, `tests/maze/reachability.prop.test.ts` (Gaslamp west-east portal), `tests/maze/shadow.test.ts` (471 bones; shadowed pair), `tests/maze/too-small.prop.test.ts` (41 junctions; powerUpCount 38/37), `tests/maze/scripts/stats.test.ts` (41, 63, 6088.6, 471), `tests/maze/bbox.prop.test.ts` (Gaslamp case), `tests/mcp-server/describe-maze.portals.test.ts`, `tests/planner/portal-index.test.ts`, and `tests/maze/carriageway-bug-exploration.test.ts` (file-level failure, to check in 3.12).

  - [x] 3.10 Update dependent tests on purpose and add the permanent property tests
    - **Property 3: Bug Condition** - Permanent generator properties (fast-check, `syntheticPresetArb` with one-way tags from `synthetic-tags.ts`, plus `GASLAMP_PRESET`)
    - Add property tests: no Carriageway_Pair, no junction pair under 12 m, no zero-length corridor, every Edge_End in exactly one portal or one cap, links at least 60 m, Puppy_Start, Den and power-ups not on portal ends, every treat on a non-shadowed corridor, determinism including shuffled node and way order, round trip, settle idempotence.
    - Update on purpose, recording old and new values for each: `portals.test.ts`, `portals.prop.test.ts`, `portals.boundary.test.ts` (offset limit removed); `parse-maze.portals.test.ts` ("rejects sides that are not opposite" becomes "accepts adjacent sides", plus `endCaps` cases); `describe-maze.portals.test.ts` (link count, version); `bones-on-path.prop.test.ts` (0 shadowed corridors, was `> 0`); `shadow.test.ts` Gaslamp cases; `connected.prop`, `reachable.prop`, `reachability.prop` rerun over the new pipeline.
    - Check `interpolate.wrap.prop.test.ts` still holds (60 m check).
    - List every updated test with old and new expectation in the task report.
    - _Requirements: 2.5, 2.6, 2.7, 2.8, 2.9, 2.10, 2.11, 2.13, 3.6_

  - [x] 3.11 Downstream no-change check (planner, MCP, sim, renderer)
    - Do not edit `planner/`, `mcp-server/`, `game/sim/` or `game/render3d/` in this task (the only render change is 3.11.1). Run their existing suites with `npm test` and report any failure instead of changing the code.
    - Add one integration test: build Gaslamp through `buildStageMaze` and `buildMazeFromFile`, then `buildMazeIndex` and a sim round that wraps once on each link.
    - Check `describe_maze` returns the new link count and that the MCP tool schemas are unchanged.
    - Run `git status` and confirm no file under `game/sim/`, `planner/`, `mcp-server/` or `game/render3d/` changed (task 3.11.1 is the one allowed exception under `game/render3d/`; run this check before it, or exclude its files).
    - Confirm every paired portal end still gets its portal marker in the renderer, adjacent-side links included, so players can see where a road wraps. Add or extend a live-path `buildScene` test asserting one marker per portal end on Gaslamp after the fix.
    - _Requirements: 3.7, 3.8_

  - [x] 3.11.1 End_Cap barrier render
    - Draw a barrier at each End_Cap with existing materials, within the draw-call and triangle caps (no new call if it can merge into an existing instanced mesh; report per-tier totals). Follow "End_Cap render" in `design.md`.
    - Add one live-path `buildScene` test that Gaslamp's End_Cap(s) have a barrier at the right place and orientation.
    - Renderer only, so the sim and planner are unchanged.
    - Keep it small, with files under 300 lines.
    - _Requirements: 2.16_

  - [x] 3.12 Verify bug condition exploration test now passes
    - **Property 1: Expected Behavior** - Shared ribbon, close junctions and unpaired Edge_Ends on Gaslamp
    - **IMPORTANT**: Re-run the SAME test from task 1. Do NOT write a new test.
    - **EXPECTED OUTCOME**: test PASSES (confirms the bug is fixed). Record the counterexamples from task 1 as now absent.
    - _Requirements: 2.1, 2.2, 2.3, 2.4, 2.5, 2.6, 2.7, 2.8, 2.9, 2.11_
    - **3.12 notes (re-run of `tests/maze/carriageway-bug-exploration.test.ts`, 8 of 8 pass):**
      - Fixture-only change (orchestrator-allowed), in `dualStreetMaze()`: generator options `{ minJunctions: 3, powerUpCount: 1 }` became `{ minJunctions: 2, powerUpCount: 0 }`. The collapse leaves 2 junctions, and `generate.ts` also requires `junctionCount >= powerUpCount + 2`, so `powerUpCount: 1` still failed with `minJunctions: 2`. No assertion changed.
      - Counterexamples from task 1, now absent: both Gaslamp Carriageway_Pairs, the 3 junction pairs under 12 m (including 1041765553 and 49112938 at 11.05 m), the unpaired Edge_Ends, the 1 shadowed corridor, and the synthetic street's two corridors and two Treat_Rows (now one each).
      - `npx tsc --noEmit` clean; full suite 434 files, 3262 tests pass.

  - [x] 3.13 Verify preservation tests still pass
    - **Property 2: Preservation** - Mazes without the bug are unchanged
    - **IMPORTANT**: Re-run the SAME tests from task 2. Do NOT write new tests or regenerate goldens.
    - **EXPECTED OUTCOME**: tests PASS apart from `generatorVersion`. Any golden that differs means the fix changed a non-bug maze: stop and report.
    - Run `npx tsc --noEmit`, `npm test`, then `npm run test:perf` alone.
    - _Requirements: 3.1, 3.2, 3.3, 3.4, 3.5, 3.6, 3.9, 3.10_
    - **3.13 notes (re-run of the task 2 tests, no new tests, no golden regenerated):**
      - `tests/maze/preservation.golden.test.ts` and `tests/maze/preservation.prop.test.ts`: 2 files, 21 of 21 pass. No golden differs, so the fix did not change any non-bug maze.
      - Golden integrity: `tests/maze/fixtures/` is untracked, so `git diff --stat` shows nothing to compare. Both goldens (`grid-spurs.seed0.golden.json` 5684 bytes, `boundary-stubs.seed7.golden.json` 8968 bytes) were last written at 22:45 and 22:46 on 11/23, before the first fix source file (`maze/carriageway.ts`, 23:30). Unchanged since task 2.
      - `npx tsc --noEmit` clean. Full suite: 434 files, 3262 tests pass (314 s).
      - `npm run test:perf`, run alone: scene build best-of-3 765 ms (runs 1454 / 765 / 937 ms; ceiling 1500 ms), passes.

- [x] 4. Checkpoint - Ensure all tests pass
  - Run `npx tsc --noEmit`, `npm test`, then `npm run test:perf` alone, and confirm all pass.
  - Confirm the Definition of done above: determinism, no `Math.random`, sim untouched, files under about 300 lines, no new dependencies, `_to_delete/` scratch files removed.
  - Ask the user if questions arise.
  - _Requirements: 2.10, 2.11, 2.13, 3.5, 3.7_
  - **4 checkpoint notes (definition-of-done checks; the orchestrator ran the full suite: 434 files, 3262 tests pass, not rerun here):**
    - `npx tsc --noEmit`: pass (exit 0).
    - Determinism: pass. `tests/maze/determinism.prop.test.ts` ("real Gaslamp preset: repeated and cloned runs match byte for byte", `serializeMaze` text compared) re-run: 2 of 2 pass. `dual-carriageway.prop.test.ts` also checks shuffled node and way order.
    - No `Math.random`, clock or I/O in `maze/`: pass. No `Math.random`, `Date.now`, `performance.now` in `maze/`. Only pre-existing, unmodified files match: `maze/preset-io.ts` (`readFileSync`) and `maze/scripts/fetch-preset.ts` (`new Date`, `node:fs`). None of the spec's files (`carriageway`, `centreline`, `oneway`, `settle`, `dissolve`, `merge`, etc.) match.
    - Sim untouched: pass. `git diff --stat -- game/sim planner mcp-server` is empty. `game/render3d/` changes are only the End_Cap barrier: `end-barrier.ts` (new), `city/street-detail.ts`, `city/strip.ts` (`DetailClass.BARRIER`), `baked/bake-detail.ts` (barrier colour), `scene-data.ts` and `streets.ts` (pass `endCaps` through). 11 lines added, 4 removed.
    - File sizes: pass, all under 300. `maze/`: carriageway 152, centreline 108, oneway 65, settle 46, dissolve 73, generate 146, graph-types 38, merge 158, options 39, parse-maze 227, portals 150, serialize 78, shadow 126, types 72. `game/render3d/city/`: end-barrier 50, street-detail 184, strip 183. (`maze/buildings-file.ts` is 303 but is not changed by this spec.)
    - No new dependencies: pass. `git diff --stat -- package.json package-lock.json` is empty.
    - `_to_delete/`: pass. Nothing from this spec remains (every entry is dated 11/13 to 11/19, from earlier specs; none created or removed here). None needed.
    - Goldens not ignored: pass. `git check-ignore -v tests/maze/fixtures/preservation/grid-spurs.seed0.golden.json` prints nothing (exit 1). `tests/maze/fixtures/` is untracked (`??`), so it must be added to the commit.
    - `PORTAL_MAX_OFFSET`: unused. Only `maze/portals.ts` line 13 defines it (exported, no code or test imports it); old values appear in `docs/portals-notes.md` and `docs/portal-proposals.md`. Not removed: those docs and the spec text still name it, so removal is left to the orchestrator (done in task 6.3).

- [x] 5. Orchestrator-run FC5 junction scan (sub-agent must NOT run this)
  - The main agent (not a sub-agent) runs `npm run scan:fc5 -- --gpu` (headless Chrome, about 15 minutes, not part of `npm test`) and records the minima. The sub-agent stops here and hands over.
  - Junction IDs change after the collapse and merge (for example 1041765553 and 49112938 may vanish or move), so the scan reads the new junctions from the maze at run time.
  - Record the new minima and the new junction IDs in the FC5 notes and the task report, and update recorded values and notes that name old IDs.
  - If Chrome is missing the scan skips with exit 0; record that and report it.
  - _Requirements: 2.14_
  - **5 notes (orchestrator scan result):**

    Task 5, orchestrator scan `npm run scan:fc5 -- --gpu` on the regenerated maze (1379 s): FAIL at one pair.

    Junction scan, 37 junctions per monster (was 40); min FC5 per tier:

    | Tier | Wolfy | Drac | Mummie | Franky |
    |---|---|---|---|---|
    | High | 3.39 @49746191 | **2.35 @49746189 FAIL** (actorMean 0.313, ringMean 0.104, ringP95 0.451) | 4.21 @49746191 | 3.14 @49746191 |
    | Medium | 3.59 | 3.14 | 4.91 | 3.57 |
    | Low | 4.02 | 3.80 | 5.70 | 3.92 |

    In-play, playing phase, all pass. Min per tier:

    | Tier | Wolfy | Drac | Mummie | Franky |
    |---|---|---|---|---|
    | High | 3.98 | 3.87 | 4.57 | 3.39 |
    | Medium | 4.32 | 4.42 | 5.31 | 3.74 |
    | Low | 3.67 | 4.33 | 5.71 | 3.28 |

    Most junction minima now sit at 49746191 and 49746189, with a bright ring: P95 0.43–0.48 at High and Medium, against 0.06–0.16 before the fix. Hypothesis, not yet verified: junction 49746191 absorbed 10717988842 in the 12 m merge, and the east portal end 5757928693 sits on the 31 m stub from 49746191, so its portal glow (counted in the ring per FC5) is now inside nearby rings. Needs a junction-mode ring dump.

- [x] 6. Monster-agents baseline refresh note
  - Open question 7 is answered yes (orchestrator 2026-11-19): re-measure, no planner code change.
  - Run the existing measurement, `tests/game/render3d/scene-budget.test.ts` ("baseline measurement (one monster)" and the four-monster tests), on the regenerated Gaslamp maze. Record the old numbers (25 calls, 88,294 triangles baseline; 33 calls as drawn) and the new numbers in `docs/monster-agents-baseline.md`, and update the `BASELINE_DRAW_CALLS` and `BASELINE_TRIANGLES` constants to match. More Portal_Links and the End_Cap barrier change the counts.
  - Make no change in `planner/` or `mcp-server/`.
  - _Requirements: 3.7_

  - [x] 6.1 Junction-mode ring dump and FC5 fix near portal ends
    - Extend `scan:fc5` so `--dump-tick` works in junction mode, for example `--mode=junction --dump-junction=<id>`. Sub-agents must NOT run the scan; the main agent does.
    - The main agent dumps High at 49746189 and 49746191 and reports `bySource` and the brightest pixels.
    - Fix at the cause with the smallest change, per criterion 2.17: if it is the portal glow, limit its spill near junctions (radius or intensity) or move the marker to the stub's outer end. Keep the marker clearly visible. Do not exclude scenery from FC5 and do not brighten an actor to compensate.
    - The main agent re-runs `npm run scan:fc5 -- --gpu` and records the minima (every junction and tier at least 3.0, Wolfy at least 3.1).
    - _Requirements: 2.17_
    - Notes (fix half, sub-agent, not yet confirmed by the scan):
      - Dump findings. Drac at 49746189: the portal marker is end 3843174827 (instance 40), which is 66 m from that junction, not on a short stub. The tall Drac silhouette (68 px, drawn up the screen) puts its head at y 566 and the marker at y 561, so the marker falls inside the 12 px ring. Wolfy at 49746191: end 5757928693 is 30.5 m away. Portal pixels sit at 0.2 to 0.57 (121 of 372 at 0.4 or more). The brightest are the pad (`#c9b6ff`, relative luminance 0.53) and the pad plus the 0.18 cyan glow (0.54 to 0.57). The glow alone over asphalt is about 0.13. So the pad drives ring P95 (0.451 against actorMean 0.313) and the glow adds area.
      - Fix (renderer only, applies to every end, no junction-distance rule because the cause is projection, not stub length). `PORTAL_GLOW_RADIUS_M` 10 to 5 (disc area down 75%, still one instance per end). `PORTAL_PAD` `#c9b6ff` to `#7f6ec0` (luminance 0.53 to 0.195, hue 257 to 252, still violet). Glow alpha 0.18, pad geometry, flash maths and instance order unchanged.
      - Expected effect on Drac 49746189: portal (pixels x luminance) about 128 down to about 50, ring mean about 0.104 to about 0.065 (limit 0.071), brightest portal pixel about 0.57 to about 0.31, so ring P95 should drop below actorMean 0.313. Estimate only; the scan decides.
      - CPU check `tests/game/render3d/portal-spill.test.ts`: spill (area x added luminance inside the actor box plus 12 px ring, scale 1.33 x 1.0 px per m) over all Gaslamp ends and junctions fell 142.1 to 41.6 (70%); worst single end 52.5 to 14.9 (bound 16). Visibility minimum: glow at least 100 px (78 m2, about 104 px), pad at least 50 px (42 m2, about 56 px), pad luminance at least 0.18 (2.9:1 over asphalt).
      - Budgets unchanged (no geometry, call or instance change): High 79 / 192,386, Medium 64 / 163,283, Low 36 / 94,618. `npx tsc --noEmit` clean; full suite 435 files, 3267 tests passed.
      - Re-check dumps: `npm run scan:fc5 -- --gpu --mode=junction --tier=high --monster=drac --dump-junction=49746189 --dump-png` and `npm run scan:fc5 -- --gpu --mode=junction --tier=high --monster=wolfy --dump-junction=49746191 --dump-png`, then `npm run scan:fc5 -- --gpu`.

  - [x] 6.2.1 Wrap-back bug: failing exploration test
    - Write a sim test that reproduces the immediate wrap straight back at the Gaslamp east stub, with a held or buffered direction (same pass, and an input buffered before the wrap).
    - It MUST fail on the current code. Do not fix the sim in this task; record the failure.
    - Add the opposite case: a fresh press after arrival takes Woody back through the portal.
    - _Requirements: 2.18_
    - **6.2.1 notes:** `tests/game/sim/wrap-back.test.ts` (7 tests: 2 fail as expected, 3 pass, 2 skipped). East to west (start 5757928693, press `left`, budget 1 m to the junction plus 0.2 m): Woody wraps to 10040852408 and straight back, ending on stub corridor `49746191-5757928693-10717988844` at distance 30.884 with the press consumed (same pass and across two ticks). The fresh-press test passes. West to east is skipped: `right` is consumed at the west junction, so the bug does not occur there.

  - [x] 6.2.2 Wrap-back bug: minimal sim fix
    - Make the smallest change in `game/sim/` so Woody does not re-enter the portal he just came out of, in the same pass or from a pre-wrap buffered input. Only a fresh press after arrival may take him back.
    - Re-run the exploration test from 6.2.1 (now passing) and confirm the existing wrap tests and determinism tests are green.
    - This is the one allowed sim change (criterion 3.11).
    - _Requirements: 2.18, 3.8, 3.11_
    - **6.2.2 notes:** Root cause: `advanceWoody` in `game/sim/woody.ts`. After a wrap it lands on the partner junction with the press still pending, and `chooseOutgoing` (`game/sim/turn.ts`) lets a press qualify every incidence, the arrival portal one included. A press equal to the partner end's outward direction therefore wrapped straight back, in the same pass or after being buffered across ticks. Fix: a local `justWrapped` flag in `advanceWoody` (set on a wrap, cleared at the next junction choice). While it is set, the arrival portal incidence is filtered out of the incidences offered to `chooseOutgoing`. The press stays buffered and can still serve another incidence. A wrap always continues into the next pass, so no tick ends at the arrival junction and a fresh press in a later tick still takes Woody back (the 6.2.1 fresh-press test passes). Chosen over ending movement at the arrival junction because that would change walking speed on wraps. No new state: nothing is added to `GameState`, the MCP snapshot or the planner input, so the schemas are unchanged. Tests: `wrap-back.test.ts` passes unchanged (5 pass, 2 skipped by design: west to east is consumed at the west junction). `portal-walk.prop.test.ts`: the wrap-back `fc.pre` skip (3.10) is removed on purpose, so the property covers those draws again; it passes. `portal-balance` and `gaslamp-downstream` numbers did not move. `npx tsc --noEmit` clean. Full suite: 436 files passed, 3272 tests passed, 2 skipped.
    - **6.2.2 follow-up notes (browser gate, play-test 2026.11.24.1135):** The `justWrapped` fix only hid the arrival portal at the arrival junction, which is the first junction choice after the wrap. A press that pointed back out through the portal (Up after a W->N wrap) was not consumed there, stayed buffered, and turned Woody around at the next junction (49426598, 77 m south), so he wrapped back at tick 17293 with no new press. New fix, same function: in `advanceWoody` (`game/sim/woody.ts`), at the moment of a wrap, the buffered input is cleared when `cos(input, arrival portal outward heading) >= toleranceCos` (the `chooseOutgoing` tolerance, minus `TIE_EPSILON`). Any other buffered press is kept. `justWrapped` is removed: with the stale press cleared, no remaining press can qualify the arrival portal (same tolerance), and without a press `chooseOutgoing` already excludes the arrival incidence, so the filter is redundant. No new state; `GameState` and snapshot schemas unchanged; no randomness. New test `tests/game/sim/wrap-back-buffered.test.ts` (Gaslamp, approach corridor `49112938-10040862974-4341585200` at 1.4 m heading west, Up buffered, 0.2 m ticks, no new press): asserts the W->N wrap, that Woody goes through 49426598, and that he never returns to the west side. Before the fix (with the first fix in place) it fails on the "passes 49426598" assertion (he U-turns); after it passes. `wrap-back.test.ts`, `portal-walk*.test.ts`, `portal-balance` and `gaslamp-downstream` are green, numbers unchanged. `npx tsc --noEmit` clean. `npx vitest run tests/game/sim`: 43 files, 224 passed, 2 skipped. Full suite: 438 files passed, 3283 tests passed, 2 skipped.

  - [x] 6.3 Remove `PORTAL_MAX_OFFSET`
    - Remove the export in `maze/portals.ts` and any remaining references (use `grep_search`).
    - Update the docs and spec text that name it, for example `docs/portals-notes.md`, `docs/portal-proposals.md` and this spec's own text. Note it as removed, and keep the historical notes readable.
    - Run `npx tsc --noEmit` and the maze tests.
    - _Requirements: 2.6_
    - **6.3 notes:** Removed the `PORTAL_MAX_OFFSET` export from `maze/portals.ts`; no code or test imported it. Added "removed in task 6.3" notes at the mentions in `docs/portals-notes.md`, `docs/portal-proposals.md`, the spec input, and this spec's `bugfix.md`, `design.md` and `tasks.md`; old values stay readable. Opposite-edge pairing has no offset limit since generator 1.2.0. In `docs/clarity-checklist.md`, rows 2 and 4 now quote `#7f6ec0` and 5 m (task 6.1). Left alone: `.kiro/specs/characters-feel-world/design.md` line 390 and `tasks.md` line 391 still name it.

  - [x] 6.4 DEV-only play-test aids
    - Add read-only `window.__simProbe()` returning Woody's position (corridor id and distance, or junction id), heading and buffered input; score and treats eaten out of the total; the uneaten treat ids on Woody's current corridor; the portals, the endCaps and the last wrap event (from, to, tick).
    - Add `?debug=calm`, which keeps the monsters in the den.
    - Both exist only under `import.meta.env.DEV`. No sim change beyond 6.2.2; the probe only reads state.
    - Cover both with the existing production-exclusion test (the production build contains neither `__simProbe` nor the calm switch).
    - Then run `npx tsc --noEmit`, `npm test`, and `npm run test:perf` alone.
    - _Requirements: 2.19, 2.20_
    - **6.4 notes:** Files: `game/dev/sim-probe.ts` (pure probe and wrap detection), `game/dev/dev-aids.ts` (probe install, `?debug=calm`), `game/app-helpers.ts` (`devLoopOptions`), small hooks in `game/app.ts` and `game/main.ts`, one optional `afterTick` loop option in `game/loop/game-loop.ts`, tests in `tests/game/dev/dev-aids.test.ts` and the extended `tests/game/render3d/gait-viewer/prod-exclusion.test.ts`. The sim is unchanged.
      - **Gate:** `main.ts` loads `./dev/dev-aids` by a dynamic `import()` inside `if (import.meta.env.DEV)`, like the frame-check hook. In production the `devAids` getter stays null and the module, `__simProbe` and the calm switch are not in the bundle (the prod-exclusion test scans for `__simProbe`, `dev-calm-hold-grace`, `debug=calm`, `dev-aids`, `sim-probe`).
      - **Probe usage:** open the dev server as usual, start a round, then in the console call `__simProbe()`. It returns null before a round starts. Fields: `tick`, `screen`, `woody.at` (`{kind:"junction",junctionId}` or `{kind:"corridor",corridorId,distance}`), `woody.heading`, `woody.input`, `score`, `treats {eaten,total}`, `treatsHere` (uneaten treat ids as indexes into `maze.treats`; on a corridor that corridor only, on a junction the real corridors at that junction, `source` says which), `portals`, `endCaps`, `lastWrap` (`{from,to,tick}` or null). The last wrap is derived in dev app code from consecutive ticks (Woody touches portal end A before and its partner B after), never in the sim. It resets on a new round or play again. Illustrative output (shape, values made up): `{"tick":412,"screen":"playing","woody":{"at":{"kind":"corridor","corridorId":"49746191-5757928693-10717988844","distance":12.4},"heading":{"x":-1,"y":0},"input":"left"},"score":340,"treats":{"eaten":34,"total":410},"treatsHere":{"source":"corridor","corridorIds":["49746191-5757928693-10717988844"],"ids":[57,58]},"portals":[{"from":5757928693,"to":10040852408,"fromSide":"east","toSide":"west"}],"endCaps":[],"lastWrap":{"from":5757928693,"to":10040852408,"tick":398}}`.
      - **Calm usage:** open `http://localhost:5173/?debug=calm` (dev server only). Monsters never leave the den; Woody, treats and scoring behave normally. How: `holdGrace` keeps `timers.grace` at 1 or more after each tick. Release needs `grace === 0` (`game/sim/release.ts`), and grace is read nowhere else (checked), so no monster is released, moves or catches. It runs through the new optional `afterTick` option of the game loop, which only dev code supplies. No sim file is edited.
      - **Tests:** shape on a built Gaslamp state, JSON safety, read-only (two calls equal, result mutation does not reach the live data, state JSON unchanged), last wrap on a scripted east to west crossing (`from 5757928693, to 10040852408`), null on ordinary walking and after reset, calm over 600 ticks with Woody moving (plus a control showing monsters release without it), prod exclusion.
      - **Results:** `npx tsc --noEmit` clean. Full suite: 437 files passed, 3282 tests passed, 2 skipped. `npm run test:perf` alone: passed. `tests/source-scan.test.ts` caps files at 330 lines, so the app wiring went into `app-helpers.ts`. The production-exclusion test also checks that `main.ts` has no word "calm".

- [x] 7. Browser gate: STOP for the orchestrator's check
  - The sub-agent stops here and reports. The orchestrator checks in the browser: the reported routes (the west-edge two-way street and the reported crossings), the treats eaten from both directions, and every edge road wrapping.
  - Check each wrap link: Woody exits at the paired Portal and keeps moving away from it. Check that each End_Cap shows a visible barrier and Woody stops at it with a clear cue.
  - Record the check made and the result in the task report. "Verified" means the check is written down.
  - The orchestrator can use `window.__simProbe()` and `?debug=calm` (dev build only) during the check.
  - Do not mark the spec complete until the orchestrator confirms.
  - _Requirements: 2.15, 3.8_

## Overview

Fix two generator defects under `maze/`: parallel one-way carriageways and close junctions that make two corridors for one drawn street, and Edge_Ends that stay dead ends because pairing accepts only near-opposite edges. Order follows the Fix Implementation section of `design.md`: tests first on unfixed code, then the fix steps, then regeneration, dependent tests, downstream checks, orchestrator gates.

## Notes

- Tasks 3.1 to 3.8 are one change set. `npm test` may be red between them where old portal or version tests still pin old values; those tests are updated in 3.8 and 3.10.
- Decisions needed from Forest (defaults apply meanwhile): 3.1 (B), 3.2 (5), 3.3 (4, B), 3.6 (1, 2, 8, A), 3.7 (6, A, C), 3.9 (3, 9), 6 (7).
- Tasks 5 and 7 are run by the orchestrator, not the sub-agent.

## Task Dependency Graph

```json
{
  "waves": [
    { "id": 0, "tasks": ["1"] },
    { "id": 1, "tasks": ["2"] },
    { "id": 2, "tasks": ["3.1"] },
    { "id": 3, "tasks": ["3.2"] },
    { "id": 4, "tasks": ["3.3"] },
    { "id": 5, "tasks": ["3.4"] },
    { "id": 6, "tasks": ["3.5"] },
    { "id": 7, "tasks": ["3.6"] },
    { "id": 8, "tasks": ["3.7"] },
    { "id": 9, "tasks": ["3.8"] },
    { "id": 10, "tasks": ["3.9"] },
    { "id": 11, "tasks": ["3.10"] },
    { "id": 12, "tasks": ["3.11"] },
    { "id": 13, "tasks": ["3.11.1"] },
    { "id": 14, "tasks": ["3.12"] },
    { "id": 15, "tasks": ["3.13"] },
    { "id": 16, "tasks": ["4"] },
    { "id": 17, "tasks": ["5"] },
    { "id": 18, "tasks": ["6"] },
    { "id": 19, "tasks": ["6.1"] },
    { "id": 20, "tasks": ["6.2.1"] },
    { "id": 21, "tasks": ["6.2.2"] },
    { "id": 22, "tasks": ["6.3"] },
    { "id": 23, "tasks": ["6.4"] },
    { "id": 24, "tasks": ["7"] }
  ]
}
```
