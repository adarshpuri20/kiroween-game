// Feature: characters-feel-world, Property 35 (backward-compatible MCP view), task 8.14.
// Plan equality with a local planMonster, including portal-end positions and labels, is covered by
// tools.prop.test.ts (Property 12, generator extended in 8.14). This file adds the compatibility half.
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { createPresetSource, staticPresetSource } from "../../mcp-server/presets";
import type { PresetSource } from "../../mcp-server/presets";
import { describeMaze, planMove } from "../../mcp-server/tools";
import { gaslampMaze } from "../support/gaslamp";
import { propConfig } from "../support/prop-config";
import { snapshotCaseArb } from "../support/snapshot-arb";
import type { SnapshotCase } from "../support/snapshot-arb";
import { syntheticMazeArb } from "../support/synthetic-maze";

const OLD_DESCRIBE = ["neighbourhoodId", "junctions", "corridors", "streetNames"];
const ADDED_DESCRIBE = ["portals", "portalLinks", "generatorVersion"];
const OLD_PLAN = ["plan", "destination", "mode", "charging", "intentKind", "intent"];

// Costly fixture, built once.
const gaslampPresets = createPresetSource();

function input(c: SnapshotCase): Record<string, unknown> {
  return JSON.parse(JSON.stringify({ monster: c.name, snapshot: c.world, self: c.self }));
}

const worldArb: fc.Arbitrary<{ c: SnapshotCase; presets: PresetSource }> = fc.oneof(
  snapshotCaseArb(gaslampMaze!).map((c) => ({ c, presets: gaslampPresets })),
  syntheticMazeArb.chain((maze) =>
    snapshotCaseArb(maze).map((c) => ({ c, presets: staticPresetSource([{ maze }]) })),
  ),
);

describe("Property 35: MCP view is backward compatible", () => {
  /** **Validates: Requirements 27.6, 29.5** */
  it("describe_maze keeps every old field and adds only the optional portal fields", () => {
    fc.assert(
      fc.property(worldArb, ({ c, presets }) => {
        const id = c.world.neighbourhoodId;
        const preset = presets.get(id)!;
        const r = describeMaze({ neighbourhoodId: id }, { presets });
        expect(r.isError).toBeUndefined();
        const out = r.structuredContent as Record<string, unknown>;
        for (const k of OLD_DESCRIBE) expect(out).toHaveProperty(k);
        expect(out["neighbourhoodId"]).toBe(id);
        expect(out["junctions"]).toBe(preset.maze.junctions.length);
        expect(out["corridors"]).toBe(preset.maze.corridors.length);
        expect(out["streetNames"]).toEqual([...preset.streetNames]);
        expect(Object.keys(out).filter((k) => !OLD_DESCRIBE.includes(k)).sort()).toEqual([...ADDED_DESCRIBE].sort());
        const links = (preset.maze.portals ?? []).map((p) => ({ from: p.from, to: p.to }));
        expect(out["portals"]).toBe(links.length);
        expect(out["portalLinks"]).toEqual(links);
        expect(out["generatorVersion"]).toBe(preset.maze.generatorVersion);
      }),
      propConfig("Feature: characters-feel-world, Property 35: MCP view matches the local planner"),
    );
  });

  /** **Validates: Requirements 27.6, 29.5** */
  it("an old-style plan_move input returns the old plan fields and no new top-level field", () => {
    fc.assert(
      fc.property(worldArb, ({ c, presets }) => {
        const r = planMove(input(c), { presets });
        if (r.isError) return;
        const out = r.structuredContent as Record<string, unknown>;
        for (const k of OLD_PLAN) expect(out).toHaveProperty(k);
        // Portal steps only appear inside plan.steps; no new top-level field.
        for (const k of Object.keys(out)) expect(OLD_PLAN).toContain(k);
      }),
      propConfig("Feature: characters-feel-world, Property 35: MCP view matches the local planner"),
    );
  });
});
