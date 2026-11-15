import { join } from "node:path";
import { tmpdir } from "node:os";
import { describe, expect, it } from "vitest";
import {
  GASLAMP_BUILDINGS_SKIP_REASON,
  gaslampBuildings,
  gaslampBuildingsAvailable,
  loadGaslampBuildings,
  skipBuildingsTitle,
} from "./gaslamp-buildings";

describe("gaslamp buildings support", () => {
  it("a missing buildings file gives null instead of throwing", () => {
    expect(loadGaslampBuildings(join(tmpdir(), "no-such-dir", "gaslamp.buildings.json"))).toBeNull();
  });

  it("the skip title carries the visible reason only when the file is missing", () => {
    expect(GASLAMP_BUILDINGS_SKIP_REASON).toBe("gaslamp buildings not fetched");
    expect(skipBuildingsTitle("runs", false)).toContain("[skipped: gaslamp buildings not fetched]");
    expect(skipBuildingsTitle("runs", true)).toBe("runs");
  });

  it("availability matches whether the file loaded", () => {
    expect(gaslampBuildingsAvailable).toBe(gaslampBuildings !== null);
  });
});
