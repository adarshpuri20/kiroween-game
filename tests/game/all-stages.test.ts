// Every bundled neighbourhood is a real, playable Stage, and the MCP server can plan on it.
// The "any OpenStreetMap neighbourhood" claim is checked on seven cached presets with very different street
// patterns: Gaslamp (grid), Midtown Manhattan (long blocks and a park), Le Marais (medieval), Soho (dense
// alleys), Shibuya (non-Latin names), Eixample (chamfered octagon blocks) and San Marco, Venice (footpaths).
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { serializeMaze } from "../../maze";
import { parseBuildingsFile } from "../../maze/buildings-file";
import { createPresetSource } from "../../mcp-server/presets";
import { validateCity } from "../../game/render3d/city/loader";
import {
  buildingsUrlFor,
  buildStageMaze,
  loadNamesTextFor,
  loadPresetTextFor,
  resolveStage,
  STAGE_LIST,
  STAGE_REGISTRY,
} from "../../game/stages";
import { allTargetsReachable, isConnected } from "../maze/support/maze-checks";

const server = createPresetSource();

describe("bundled stages", () => {
  it("lists Gaslamp first and every stage once, with one registry entry per stage", () => {
    expect(STAGE_LIST[0]?.shortName).toBe("gaslamp");
    expect(new Set(STAGE_LIST.map((s) => s.shortName)).size).toBe(STAGE_LIST.length);
    expect(STAGE_REGISTRY.map((e) => e.displayName)).toEqual(STAGE_LIST.map((s) => s.displayName));
    expect(STAGE_LIST.length).toBeGreaterThanOrEqual(7);
  });

  for (const [i, stage] of STAGE_LIST.entries()) {
    describe(stage.shortName, () => {
      const entry = STAGE_REGISTRY[i];
      it("resolves, builds a connected maze of at least 20 junctions with every treat reachable, and builds it the same way twice", () => {
        expect(loadPresetTextFor(stage.shortName)).not.toBe("");
        const resolved = resolveStage(entry!);
        expect(resolved.ok).toBe(true);
        if (!resolved.ok) return;
        expect(resolved.value.stageId.startsWith(`${stage.shortName}:`)).toBe(true);
        const a = buildStageMaze(resolved.value.preset);
        const b = buildStageMaze(resolved.value.preset);
        expect(a.ok && b.ok).toBe(true);
        if (!a.ok || !b.ok) return;
        expect(a.value.junctions.length).toBeGreaterThanOrEqual(20);
        expect(isConnected(a.value)).toBe(true);
        expect(allTargetsReachable(a.value)).toBe(true);
        expect(serializeMaze(a.value)).toBe(serializeMaze(b.value));
      });

      it("has street names and a buildings file that match its map", () => {
        expect(loadNamesTextFor(stage.shortName)).not.toBe("");
        expect(buildingsUrlFor(stage.shortName)).toBeDefined();
        const resolved = resolveStage(entry!);
        if (!resolved.ok) throw new Error(resolved.error.message);
        const maze = buildStageMaze(resolved.value.preset);
        if (!maze.ok) throw new Error(maze.error.message);
        const file = parseBuildingsFile(readFileSync(`maze/presets/${stage.shortName}.buildings.json`, "utf8"));
        expect(file.ok).toBe(true);
        if (!file.ok) return;
        const city = validateCity(file.value, maze.value);
        expect(city).not.toBeNull();
        expect(city!.buildings.length).toBeGreaterThan(20);
      });

      it("is loadable by the MCP server (so the live monsters can plan on it)", () => {
        const resolved = resolveStage(entry!);
        if (!resolved.ok) throw new Error(resolved.error.message);
        expect(server.get(resolved.value.stageId)).not.toBeNull();
      });
    });
  }
});
