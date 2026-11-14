import { describe, expect, it } from "vitest";
import { NUM_RUNS, PROP_CONFIG } from "./support/prop-config";

describe("shared property config", () => {
  it("runs at least 100 cases per property", () => {
    expect(PROP_CONFIG.numRuns).toBeGreaterThanOrEqual(100);
    expect(NUM_RUNS).toBeGreaterThanOrEqual(100);
  });

  it("leaves verbose at its default", () => {
    expect(PROP_CONFIG.verbose).toBeUndefined();
  });
});
