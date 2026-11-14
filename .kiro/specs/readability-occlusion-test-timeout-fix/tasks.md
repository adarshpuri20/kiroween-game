# Implementation Plan

## Overview

Fix the slow `readability-occlusion.prop.test.ts`. The fix is applied; the remaining tasks add the two extra checks from the design and re-confirm the final code on Windows and in Docker.

## Tasks

- [x] 1. Write bug condition exploration test
  - **Property 1: Bug Condition** - Occlusion test exceeds time budget
  - **GOAL**: Show where the time goes before changing the test
  - **Scoped PBT Approach**: The bug is deterministic and environment-bound, so the "test" is the original `tests/game/render3d/readability-occlusion.prop.test.ts` plus a temporary profiling test (deleted afterwards)
  - Bug condition: file run time >= 15 s in Docker or under full parallel load
  - Observed on unfixed code: 188 s on Windows with the Gaslamp property failing; `buildBuildings` 37 to 74 ms per Gaslamp seed; footprints and cell counts identical across seeds; 107 s on a 2-core Linux VM; Docker full run 211 s with 2 failed and 960 passed
  - Counterexample: the synthetic property fails at 30 s and the Gaslamp property fails at 120 s, with no counterexample reported
  - _Requirements: 1.1, 1.2, 1.3, 1.4_

- [x] 2. Write preservation property tests (BEFORE implementing fix)
  - **Property 2: Preservation** - Occlusion verdicts and test setup unchanged
  - Observed baseline on unfixed code: the slab-test guard test passes (box in the way detected, box off the path rejected); sampling (5 m spacing, lateral offsets -11, 0, 11 m, five viewports, fitted cameras, play-tilt ray), timeouts, skip rule and seeded determinism are as listed in the design
  - The existing guard test and the existing property tests are the baseline that must keep passing
  - _Requirements: 3.1, 3.2, 3.3, 3.4, 3.5, 3.6_

- [x] 3. Fix for slow occlusion test

  - [x] 3.1 Implement the fix in `tests/game/render3d/readability-occlusion.prop.test.ts` (already applied)
    - Numeric `bucketKey(bx, bz)` and `BoxIndex = Map<number, Box[]>`
    - `blocked` uses a bounding-box bucket query with a cheap overlap reject, then the unchanged `hits` slab test
    - `prepare(maze)` builds the corridor samples and the five camera positions once; the Gaslamp test calls it once before `fc.assert`
    - `GASLAMP_SEEDS = 20` passed as `numRuns`, with a comment giving the count and the profiling reason
    - Kept: 100 synthetic runs (`NUM_RUNS`), the slab-test guard, `hits`, `SHRINK`, sampling, viewports, timeouts, skip rule, `propConfig`
    - Only this test file changed; renderer, maze and planner source untouched
    - _Bug_Condition: isBugCondition(X) where X.fileRuntimeSeconds >= 15 AND (X.environment = DockerReference OR X.parallelLoad = Full)_
    - _Expected_Behavior: file runtime < 15 s, no failed property, no timeout, >= 100 synthetic runs, slab guard present_
    - _Preservation: sampling, cameras, timeouts, skip rule and determinism unchanged_
    - _Requirements: 2.1, 2.2, 2.3, 3.3, 3.4, 3.5_

  - [x] 3.2 Add the deliberate-occluder test
    - Place a tall box on a sample's camera ray and assert `blocked` returns true
    - Add a case where a box lies outside the segment's bounding box and assert it is not reported as blocking
    - Keep it cheap (a few boxes, no `buildBuildings`) so it adds no meaningful run time
    - Same seed gives the same result; no `Math.random()`
    - _Requirements: 3.1, 3.5_

  - [x] 3.3 Add the old-versus-new lookup comparison
    - Keep a small copy of the old 3x3 string-key lookup inside the test as the reference
    - For seeded random boxes and segments (fast-check, fixed seed), assert the new lookup reports every hit the old one reported
    - Keep the run count small so the file stays under 15 s
    - _Requirements: 3.1, 3.2, 3.5_

  - [x] 3.4 Verify bug condition exploration test now passes
    - **Property 1: Expected Behavior** - Occlusion test finishes within budget
    - Re-run the same file `tests/game/render3d/readability-occlusion.prop.test.ts` alone on Windows with `npx vitest --run tests/game/render3d/readability-occlusion.prop.test.ts`, after 3.2 and 3.3 are in
    - **EXPECTED OUTCOME**: file finishes in under 15 s, no failures, no timeout
    - Record the time
    - _Requirements: 2.1, 2.2, 2.3_

  - [x] 3.5 Verify preservation tests still pass
    - **Property 2: Preservation** - Occlusion verdicts and test setup unchanged
    - Confirm the slab-test guard, the synthetic property (100 runs), the Gaslamp property (20 seeds) and the new tasks 3.2 and 3.3 tests all pass
    - Confirm `git diff --stat` shows only the test file (plus this spec) changed, so no source or other test files differ
    - _Requirements: 3.1, 3.2, 3.3, 3.4, 3.5, 3.6_

- [x] 4. Final verification on the final code
  - [x] 4.1 Run full `npm test` on Windows
    - Run it after tasks 3.2 and 3.3, since the earlier run predated the cut to 20 seeds
    - Run `npm test` (single run, no watch mode)
    - Record pass and fail counts and total time, and the time of the occlusion file
    - _Requirements: 2.3, 2.4, 3.6_

  - [x] 4.2 Re-confirm the Docker run
    - Run `docker build -t woody-ref .` and then `docker run --rm woody-ref npm test` as separate commands (PowerShell rejects `&&`)
    - Expect no failures from this file and no timeouts
    - Record build time, `npm test` total time and the occlusion file time (the earlier Docker file run was 13.7 s test time, 17.4 s total)
    - If the file time reaches 15 s, report it and do not raise a timeout or skip a test; ask Forest whether to cut the Gaslamp seeds further
    - _Requirements: 2.3, 2.4_

  - [x] 4.3 Report timings
    - Give the Windows and Docker timings in the final report
    - Do not start or stop the dev server on port 5173
    - Do not edit `docs/kiro-usage-log.md`
    - _Requirements: 2.4_

- [x] 5. Checkpoint - Ensure all tests pass
  - Ensure all tests pass, ask the user if questions arise.

## Notes

- Tasks 1, 2 and 3.1 are done. Remaining work is tasks 3.2 to 5.
- Only `tests/game/render3d/readability-occlusion.prop.test.ts` changes. Keep it near the ~300 line guideline; if 3.2 and 3.3 push it over, ask Forest before splitting the file.
- Do not raise a timeout, skip a test, or touch renderer, maze or planner source.
- No dependency changes, so no extra Docker `npm ci` check is needed beyond task 4.2.
- Do not start or stop the dev server (port 5173). Do not edit `docs/kiro-usage-log.md`.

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
    { "id": 6, "tasks": ["4.1"] },
    { "id": 7, "tasks": ["4.2"] },
    { "id": 8, "tasks": ["4.3"] }
  ]
}
```
