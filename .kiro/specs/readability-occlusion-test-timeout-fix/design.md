# readability-occlusion-test-timeout-fix Bugfix Design

## Overview

`tests/game/render3d/readability-occlusion.prop.test.ts` (Property 7) is too slow. In the Docker reference image under full `npm test`, the "synthetic and diagonal mazes" property exceeds its 30 s timeout and the Gaslamp property exceeds its 120 s timeout. The renderer is correct. The cost sits in the test itself.

The fix changes only the test file. It makes the ray tests cheaper without changing what they decide, computes seed-independent data once, and lowers the Gaslamp seed count to a measured number. It does not raise a timeout, skip a test, or touch renderer, maze or planner code.

Profiling on Windows (before any change) gave these numbers:

| Measurement | Value |
|---|---|
| Whole file, original test | 188 s, Gaslamp property failed |
| `buildBuildings` for Gaslamp, per seed | 37 to 74 ms (253 buildings, 7829 cells) |
| Gaslamp corridors | 60 corridors, 320 polyline points |
| Footprints and cell counts across seeds | identical; only heights vary with the seed |

`buildBuildings` is therefore about 40 ms per seed. The remaining cost was the ray tests: each ray gathered a 3x3 neighbourhood of 32 m buckets per step through string keys and a `Set`, then ran the slab test on every candidate box.

## Glossary

- **Bug_Condition (C)**: The file runs in the Docker reference image or under full parallel load, and its run time reaches 15 s or more.
- **Property (P)**: The file finishes in under 15 s with no failure, no raised timeout, at least 100 synthetic runs, and the slab-test guard present.
- **Preservation**: The test still fails when any building hides a sample, uses the same sampling and cameras, and stays deterministic.
- **`blocked(index, sample, from)`**: Function in the test file that reports whether a building box lies on the segment from a street sample to a camera point.
- **`hits(box, a, b)`**: The exact slab test of one box against a segment. Unchanged.
- **`boxIndex(maze)`**: Builds the bucket index of building boxes from `buildBuildings`.
- **`prepare(maze)`**: New helper that computes the corridor samples and the five fitted camera positions once.
- **`firstHidden(maze, prep)`**: Checks every sample against every camera and the play-tilt ray. Returns the first hidden sample or null.
- **Bucket index**: A map from a bucket key to the boxes whose low corner lies in that 32 m bucket.
- **GASLAMP_SEEDS**: Number of building seeds the Gaslamp property runs.

## Bug Details

### Bug Condition

The bug shows when the file runs in Docker or under full parallel load. Two costs add up. Each Gaslamp run recomputes samples and camera fits that do not depend on the seed. Each ray test scans many more candidate boxes than needed, through allocation-heavy string keys and a `Set`.

**Formal Specification:**
```
FUNCTION isBugCondition(X)
  INPUT: X of type TestRun { environment, parallelLoad, fileRuntimeSeconds }
  OUTPUT: boolean

  RETURN X.fileRuntimeSeconds >= 15
         AND (X.environment = DockerReference OR X.parallelLoad = Full)
END FUNCTION
```

### Examples

- Docker, full `npm test`: the synthetic property fails at 30 s and the Gaslamp property fails at 120 s, with no counterexample. The expected result is a pass within the same timeouts.
- 2-core Linux VM, file alone: about 107 s. The expected result is under 15 s.
- Windows, file alone: 188 s and one failure. The expected result is under 15 s.
- Edge case: a building that really hides a sample must still fail the property and name the sample. This is unchanged.

## Expected Behavior

### Preservation Requirements

**Unchanged Behaviors:**
- A building that occludes a street sample, a lateral sample or the play-tilt ray fails the property and reports the first hidden sample.
- The slab-test guard test passes: it detects a box in the way and rejects a box that is not.
- Sample spacing 5 m, lateral offsets -11, 0 and 11 m, five viewports, fitted camera poses and the parallel ray at the play tilt stay the same.
- Existing timeouts stay. No test is skipped, except Gaslamp when its data is missing.
- Same seed gives the same result. No `Math.random()`.

**Scope:**
Only `tests/game/render3d/readability-occlusion.prop.test.ts` changes. All other test files and all source files are unaffected.

## Hypothesized Root Cause

Profiling confirmed or narrowed the causes:

1. **Per-seed work that does not depend on the seed**: samples and camera fits were recomputed for every Gaslamp run. Confirmed, now computed once.
2. **Inefficient candidate lookup**: the old `blocked` used a 3x3 bucket neighbourhood per step, string keys and a `Set`, so each ray ran the slab test on hundreds of boxes. Confirmed, replaced by a bounding-box bucket query with a cheap overlap reject.
3. **`buildBuildings` per seed**: about 40 ms per run, about 70% of one Gaslamp run after the other fixes. Not removable, because the seed sets every building height and the renderer must not change. This sets the seed count.
4. **Slow CI hardware**: Docker on 2 cores under parallel load runs about 1.5x slower than Windows alone. This sets the margin.

## Correctness Properties

Property 1: Bug Condition - Occlusion test finishes within budget

_For any_ test run where the bug condition holds (the file runs in the Docker reference image or under full parallel load), the fixed test file SHALL finish in under 15 s, report no failed property, raise no timeout, run at least 100 synthetic runs, and keep the slab-test guard.

**Validates: Requirements 2.1, 2.2, 2.3, 2.4**

Property 2: Preservation - Occlusion verdicts and test setup unchanged

_For any_ maze and building seed, the fixed test SHALL report a hidden sample exactly when a building box hides that sample from a fitted camera or along the play-tilt ray, using the same sampling, viewports and camera fits, and SHALL stay deterministic for the same seed.

**Validates: Requirements 3.1, 3.2, 3.3, 3.4, 3.5, 3.6**

## Fix Implementation

### Changes Required

**File**: `tests/game/render3d/readability-occlusion.prop.test.ts`

**Specific Changes**:
1. **Numeric bucket keys**: add `bucketKey(bx, bz)` and a `BoxIndex = Map<number, Box[]>` type. `boxIndex` and the guard test use it.
2. **Exact bounding-box query in `blocked`**: compute the segment below the tallest roof, take its x/z bounding box, visit only the buckets that can hold a box overlapping it (low corner in `(min - CELL, max)`), reject boxes that do not overlap the bounding box, then run the unchanged `hits` slab test. Each box sits in one bucket, so the `Set` goes away. The candidate set is a superset of the old one, so it can only find more occlusions, never fewer.
3. **Prepare once**: add `prepare(maze)` returning the sample list and the five camera positions. `firstHidden(maze, prep = prepare(maze))` uses it. The Gaslamp test calls `prepare` once before `fc.assert`.
4. **Gaslamp seed count**: `GASLAMP_SEEDS = 20`, passed as `numRuns`, with a comment stating the count and the profiling reason. Each run is still a full check of every sample against all five cameras and the play-tilt ray. The synthetic property keeps `NUM_RUNS = 100`.
5. **Unchanged**: `hits`, `SHRINK`, sample spacing, lateral offsets, viewports, timeouts (30 s default for synthetic via the existing config, 120 s for Gaslamp), the skip rule and `propConfig`.

## Testing Strategy

### Validation Approach

First profile on the unfixed code to base the seed count on measurements. Then check that the fixed file passes within budget and that the verdicts are preserved.

### Exploratory Bug Condition Checking

**Goal**: Find where the time goes before changing the test.

**Test Plan**: Run the original file on Windows. Run a temporary profiling test (deleted afterwards) that times `buildBuildings` per seed on the Gaslamp maze and counts corridors, polyline points, buildings and cells.

**Test Cases**:
1. **Whole file, original**: 188 s on Windows, Gaslamp fails (observed).
2. **`buildBuildings` per seed**: 37 to 74 ms (observed).
3. **Footprint stability**: building and cell counts are identical across seeds (observed).
4. **Docker file run, after the ray-test fix**: 13.7 s of test time, 17.4 s total (observed). Too close to 15 s, so the Gaslamp seeds are reduced.

**Expected Counterexamples**:
- The file time scales with seeds x samples x cameras x candidate boxes.
- Possible causes: per-seed recomputation, wide candidate scans, `buildBuildings` per seed.

### Fix Checking

**Goal**: Verify that the fixed file meets the budget wherever the bug condition held.

**Pseudocode:**
```
FOR ALL X WHERE isBugCondition(X) DO
  result := runOcclusionTest'(X)
  ASSERT result.fileRuntimeSeconds < 15
     AND result.failedProperties = 0
     AND result.timeoutsRaised = false
     AND result.syntheticRuns >= 100
     AND result.slabGuardPresent = true
END FOR
```

### Preservation Checking

**Goal**: Verify that verdicts do not change.

**Pseudocode:**
```
FOR ALL X WHERE NOT isBugCondition(X) DO
  ASSERT runOcclusionTest(X).verdict = runOcclusionTest'(X).verdict
END FOR
```

**Testing Approach**: Property-based testing across many mazes and seeds, plus the slab-test guard and a deliberate occluder check, because the candidate lookup changed.

**Test Plan**: The existing guard test covers a box in the way and a box off the path. Add a deliberate-occluder check during verification: place a tall box on a sample's ray and confirm `blocked` returns true, then confirm the old and new `blocked` agree on random segments and boxes.

**Test Cases**:
1. **Guard test**: box in the way is detected, box off the path is not.
2. **Old and new lookup agree on hits**: for random boxes and segments, the new lookup finds every hit the old one found.
3. **Same sampling**: the sample count per maze is unchanged.

### Unit Tests

- Slab-test guard (existing, uses the new index type).
- A tall box on a sample's camera ray makes `blocked` return true.
- A box outside the segment's bounding box is not a candidate.

### Property-Based Tests

- Synthetic and diagonal mazes: at least 100 runs, every sample visible.
- Gaslamp: 20 seeds, each a full check of every sample against all five cameras and the play-tilt ray.
- Determinism: same seed gives the same verdict.

### Integration Tests

- File alone on Windows: under 15 s.
- Full `npm test` on Windows and in Docker (`docker build -t woody-ref .`, then `docker run --rm woody-ref npm test`): no failures from this file. Timings recorded in the final report.
- The Gaslamp seed count (20) and the reason are written in the test file.
