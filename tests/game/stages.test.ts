import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { neighbourhoodId } from "../../maze";
import { buildStageMaze, resolveStage, STAGE_LIST, STAGE_REGISTRY } from "../../game/stages";
import type { StageEntry } from "../../game/stages";

const bbox = { south: 32.7, west: -117.17, north: 32.72, east: -117.15 };
const tinyPreset = JSON.stringify({ shortName: "tiny", bbox, elements: [] });
const entry = (text: string | (() => string)): StageEntry => ({
  displayName: "Test stage",
  loadPresetText: typeof text === "function" ? text : () => text,
});

describe("stages", () => {
  it("registry has one entry per bundled Stage, Gaslamp first", () => {
    expect(STAGE_REGISTRY).toHaveLength(STAGE_LIST.length);
    expect(STAGE_REGISTRY[0]?.displayName).toContain("Gaslamp");
  });

  it("stage id equals the Neighbourhood_ID", () => {
    const r = resolveStage(entry(tinyPreset));
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.value.stageId).toBe(neighbourhoodId("tiny", bbox));
      expect(r.value.displayName).toBe("Test stage");
    }
  });

  it.each([
    ["empty text", ""],
    ["junk text", "not json"],
    ["bad bbox", JSON.stringify({ shortName: "x", bbox: { south: 1, west: 0, north: 0, east: 1 }, elements: [] })],
    ["bad short name", JSON.stringify({ shortName: "BAD NAME", bbox, elements: [] })],
  ])("bad preset (%s) gives a StageError", (_n, text) => {
    const r = resolveStage(entry(text));
    expect(r.ok).toBe(false);
    if (!r.ok) {
      expect(r.error.kind).toBe("stage");
      expect(r.error.message).toMatch(/^Could not build the maze: /);
    }
  });

  it("a loader that throws gives a StageError and does not throw", () => {
    const r = resolveStage(entry(() => { throw new Error("boom"); }));
    expect(r.ok).toBe(false);
  });

  it("a too-small preset gives a StageError from buildStageMaze", () => {
    const r = resolveStage(entry(tinyPreset));
    if (!r.ok) throw new Error("resolve failed");
    const built = buildStageMaze(r.value.preset, 0);
    expect(built.ok).toBe(false);
    if (!built.ok) expect(built.error.message).toContain("too small");
  });

  it("an invalid seed gives a StageError", () => {
    const r = resolveStage(entry(tinyPreset));
    if (!r.ok) throw new Error("resolve failed");
    const built = buildStageMaze(r.value.preset, Number.NaN);
    expect(built.ok).toBe(false);
    if (!built.ok) expect(built.error.message).toContain("seed");
  });

  it("the real glob path is transformed and loads the preset text when the file exists", () => {
    const exists = existsSync(fileURLToPath(new URL("../../maze/presets/gaslamp.json", import.meta.url)));
    const text = (STAGE_REGISTRY[0] as StageEntry).loadPresetText();
    const r = resolveStage(STAGE_REGISTRY[0] as StageEntry);
    if (exists) {
      expect(text).not.toBe("");
      expect(r.ok).toBe(true);
    } else {
      expect(text).toBe("");
      expect(r.ok).toBe(false);
      if (!r.ok) expect(r.error.message).toContain("the map data is missing");
    }
  });

  it("Gaslamp loadNamesText returns non-empty text", () => {
    const text = (STAGE_REGISTRY[0] as StageEntry).loadNamesText?.() ?? "";
    expect(text).not.toBe("");
  });

  it("an entry without loadNamesText is accepted", () => {
    const e = entry(tinyPreset);
    expect(e.loadNamesText).toBeUndefined();
    expect(resolveStage(e).ok).toBe(true);
  });

  it("the Gaslamp entry resolves and builds, or reports a StageError", () => {
    const r = resolveStage(STAGE_REGISTRY[0] as StageEntry);
    if (!r.ok) {
      expect(r.error.message).toMatch(/^Could not build the maze/);
      return;
    }
    const built = buildStageMaze(r.value.preset, 0);
    expect(built.ok).toBe(true);
    if (built.ok) expect(built.value.neighbourhoodId).toBe(r.value.stageId);
  });
});
