import type { Parameters, RunDetails } from "fast-check";

/** Minimum number of runs for every property test. */
export const NUM_RUNS = 100;

/** Formats a failed run: test name, shrunk counterexample and seed. */
export function formatFailure<T>(name: string, details: RunDetails<T>): string {
  return [
    `Property failed: ${name}`,
    `Counterexample (shrunk): ${JSON.stringify(details.counterexample)}`,
    `Seed: ${details.seed}`,
    `Path: ${details.counterexamplePath ?? ""}`,
    details.errorInstance instanceof Error ? `Error: ${details.errorInstance.message}` : "",
  ]
    .filter((line) => line !== "")
    .join("\n");
}

/** Shared fast-check parameters. `name` is printed in the failure report. */
export function propConfig<T = unknown>(name = "unnamed property"): Parameters<T> {
  return {
    numRuns: NUM_RUNS,
    reporter: (details: RunDetails<T>) => {
      if (details.failed) {
        throw new Error(formatFailure(name, details));
      }
    },
  };
}

/** Default parameters when no test name is needed. */
export const propParams: Parameters = propConfig();
