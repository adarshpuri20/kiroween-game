import type { Parameters } from "fast-check";

/**
 * Shared fast-check parameters for every maze-core property test.
 * `verbose` is left at its default so a failure reports the vitest test name,
 * the shrunk counterexample and the seed (fast-check includes the seed in its
 * failure message).
 */
export const PROP_CONFIG: Parameters<unknown> = {
  numRuns: 100,
};

export const NUM_RUNS = 100;
