import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { DEFAULT_PRESET_PATH, parseStatsArgs, runStats } from "../../../maze/scripts/stats";

const tempDirs: string[] = [];

function tempFile(name: string, text: string): string {
  const dir = mkdtempSync(join(tmpdir(), "stats-test-"));
  tempDirs.push(dir);
  const file = join(dir, name);
  writeFileSync(file, text);
  return file;
}

afterEach(() => {
  for (const dir of tempDirs.splice(0)) rmSync(dir, { recursive: true, force: true });
});

describe("parseStatsArgs", () => {
  it("defaults to the Gaslamp preset with no argument", () => {
    expect(DEFAULT_PRESET_PATH).toBe("maze/presets/gaslamp.json");
    expect(parseStatsArgs([])).toEqual({ path: "maze/presets/gaslamp.json" });
  });

  it("returns the given path", () => {
    expect(parseStatsArgs(["some/other.json"])).toEqual({ path: "some/other.json" });
  });
});

describe("runStats", () => {
  it("prints labelled statistics with one-decimal length for the real preset", () => {
    const r = runStats([]);
    expect(r.exitCode).toBe(0);
    expect(r.stderr).toBe("");
    expect(r.stdout).toBe(
      [
        // Changed on purpose by task 8.1 (boundary stubs kept): was 38 / 60 / 6049.6 / 469.
        // Changed on purpose by task 3.10 (generator 1.2.0): was 41 / 63 / 6088.6 / 471.
        "Junctions: 38",
        "Corridors: 59",
        "Total corridor length (m): 5920.5",
        "Treats: 464",
      ].join("\n") + "\n",
    );
  });

  it("prints a could-not-read message and exits non-zero for a nonexistent path", () => {
    const path = join(tmpdir(), "stats-test-does-not-exist", "missing.json");
    const r = runStats([path]);
    expect(r.exitCode).not.toBe(0);
    expect(r.stdout).toBe("");
    expect(r.stderr).toBe(`Could not read preset file: ${path}\n`);
  });

  it("exits non-zero with no statistics for a generator error", () => {
    const file = tempFile(
      "tiny.json",
      JSON.stringify({
        shortName: "tiny",
        bbox: { south: 0, west: 0, north: 1, east: 1 },
        elements: [],
      }),
    );
    const r = runStats([file]);
    expect(r.exitCode).not.toBe(0);
    expect(r.stdout).toBe("");
    expect(r.stderr).not.toBe("");
    expect(r.stderr).not.toContain("Junctions:");
  });
});
