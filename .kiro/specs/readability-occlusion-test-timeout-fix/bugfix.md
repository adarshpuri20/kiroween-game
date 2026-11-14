# Bugfix Requirements Document

## Introduction

`tests/game/render3d/readability-occlusion.prop.test.ts` (Property 7, "no building hides any part of any street") is too slow. In the Docker reference image under a full `npm test` run, two properties time out with no counterexample: "synthetic and diagonal mazes" (30 s property timeout) and "Gaslamp: every sample is visible for any building seed" (120 s). The full Docker run takes 211 s and ends with 2 failed and 960 passed. On a 2-core Linux VM the file alone takes 107 s. The cost of the test is the defect. The renderer is correct, and the test's strength must not drop.

Bug condition: the file runs in the Docker reference image, or under full parallel load, and its total run time reaches or exceeds the 15 s budget.

```pascal
FUNCTION isBugCondition(X)
  INPUT: X of type TestRun { environment, parallelLoad, fileRuntimeSeconds }
  OUTPUT: boolean

  RETURN X.fileRuntimeSeconds >= 15
         AND (X.environment = DockerReference OR X.parallelLoad = Full)
END FUNCTION
```

```pascal
// Property: Fix Checking
FOR ALL X WHERE isBugCondition(X) DO
  result ← runOcclusionTest'(X)
  ASSERT result.fileRuntimeSeconds < 15
     AND result.failedProperties = 0
     AND result.timeoutsRaised = false
     AND result.syntheticRuns >= 100
     AND result.slabGuardPresent = true
END FOR
```

```pascal
// Property: Preservation Checking
FOR ALL X WHERE NOT isBugCondition(X) DO
  ASSERT runOcclusionTest(X).verdict = runOcclusionTest'(X).verdict
END FOR
```

## Bug Analysis

### Current Behavior (Defect)

1.1 WHEN the synthetic and diagonal maze property runs in the Docker reference image under a full `npm test` run THEN the system exceeds its 30 s property timeout and fails with no counterexample.

1.2 WHEN the Gaslamp property runs in the Docker reference image under a full `npm test` run THEN the system exceeds its 120 s timeout and fails with no counterexample.

1.3 WHEN `readability-occlusion.prop.test.ts` runs alone on a 2-core Linux VM THEN the system takes about 107 s to finish the file.

1.4 WHEN the full suite runs in the Docker reference image THEN the system takes 211 s and reports 2 failed and 960 passed, so `npm test` does not pass in the reference environment.

### Expected Behavior (Correct)

2.1 WHEN the synthetic and diagonal maze property runs in the Docker reference image under a full `npm test` run THEN the system SHALL pass within its existing timeout, with at least 100 runs.

2.2 WHEN the Gaslamp property runs in the Docker reference image under a full `npm test` run THEN the system SHALL pass within its existing timeout. The Gaslamp geometry and corridor samples SHALL be built once per file, not once per run, and ray tests SHALL use the bucket index. Each run SHALL remain a full check of every sample against every fitted camera and the play-tilt ray. If the number of seeds is reduced, the count and the reason SHALL be stated in the test file.

2.3 WHEN `readability-occlusion.prop.test.ts` runs on Windows, or in Docker under full parallel load THEN the system SHALL finish the whole file in under 15 s.

2.4 WHEN `npm test` runs in the Docker reference image (`docker build -t woody-ref .` then `docker run --rm woody-ref npm test`) THEN the system SHALL report no failures from this file. The `npm test` timings on Windows and in Docker SHALL be recorded in the final report.

### Unchanged Behavior (Regression Prevention)

3.1 WHEN a building occludes a street sample, a lateral sample, or the play-tilt ray THEN the system SHALL CONTINUE TO fail the property and report the first hidden sample.

3.2 WHEN the slab-test guard test runs THEN the system SHALL CONTINUE TO pass, detecting a box in the way and rejecting a box that is not.

3.3 WHEN the test samples a maze THEN the system SHALL CONTINUE TO use the same sample spacing (5 m), lateral offsets (-11, 0, 11 m), five viewports, fitted camera poses, and the parallel ray at the play tilt.

3.4 WHEN the test runs THEN the system SHALL CONTINUE TO use the existing timeouts, run without skipping any test that currently runs (the Gaslamp test stays skipped only when Gaslamp data is unavailable), and leave renderer, maze, and planner source files unchanged.

3.5 WHEN the test generates random inputs THEN the system SHALL CONTINUE TO be deterministic for the same seed, with no `Math.random()`.

3.6 WHEN any other test file runs THEN the system SHALL CONTINUE TO produce the same results as before.
