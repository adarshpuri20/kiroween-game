import { join } from "node:path";
import { tmpdir } from "node:os";
import { describe, expect, it } from "vitest";
import {
  GASLAMP_SKIP_REASON,
  gaslampAvailable,
  gaslampMaze,
  loadGaslampMaze,
  skipTitle,
} from "./gaslamp";

describe("gaslamp support", () => {
  it("a missing preset file gives null instead of throwing", () => {
    expect(loadGaslampMaze(join(tmpdir(), "no-such-dir", "gaslamp.json"))).toBeNull();
  });

  it("the skip title carries the visible reason only when the preset is missing", () => {
    expect(GASLAMP_SKIP_REASON).toBe("gaslamp preset not fetched");
    expect(skipTitle("runs", false)).toContain("gaslamp preset not fetched");
    expect(skipTitle("runs", true)).toBe("runs");
  });

  it("availability matches whether the Maze loaded", () => {
    expect(gaslampAvailable).toBe(gaslampMaze !== null);
  });
});
