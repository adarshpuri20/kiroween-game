// maze-dual-carriageway-and-wraps task 3.11: Gaslamp through the real build path, then planner index, MCP and sim.
// **Validates: Requirements 3.7, 3.8**
import { describe, expect, it } from "vitest";
import { buildStageMaze, resolveStage, STAGE_REGISTRY } from "../../game/stages";
import type { StageEntry } from "../../game/stages";
import { advanceWoody } from "../../game/sim/woody";
import { createRound } from "../../game/sim/state";
import { serializeMaze } from "../../maze";
import { buildMazeFromFile } from "../../maze/build-from-file";
import { createPresetSource } from "../../mcp-server/presets";
import { describeMaze, describeMazeInput, listMonstersInput, planMoveInput } from "../../mcp-server/tools";
import { buildMazeIndex } from "../../planner/maze-index";
import { GASLAMP_PRESET_PATH } from "../support/gaslamp";
import { OUT, atStub, ctxOf, empty } from "../support/portal-walk-support";

const resolved = resolveStage(STAGE_REGISTRY[0] as StageEntry);
if (!resolved.ok) throw new Error(resolved.error.message);
const staged = buildStageMaze(resolved.value.preset);
const filed = buildMazeFromFile(GASLAMP_PRESET_PATH, 0);
if (!staged.ok || !filed.ok) throw new Error("Gaslamp must build");
const maze = staged.value;

describe("Gaslamp downstream of the carriageway fix", () => {
  it("buildStageMaze and buildMazeFromFile give the same maze with three links", () => {
    expect(serializeMaze(maze)).toBe(serializeMaze(filed.value));
    expect(maze.portals).toHaveLength(3);
    expect(maze.endCaps ?? []).toHaveLength(0);
  });

  it("the planner index holds a portal step for every link", () => {
    const index = buildMazeIndex(maze);
    expect(index.portals.size).toBe(3);
  });

  it("a round wraps once on each link, in both directions", () => {
    const ctx = ctxOf(maze);
    const round = createRound(ctx, 0);
    expect(round.screen).toBeDefined();
    let wraps = 0;
    for (const link of maze.portals!) {
      for (const [start, exit, side] of [
        [link.from, link.to, link.fromSide],
        [link.to, link.from, link.toSide],
      ] as const) {
        const r = advanceWoody({ woody: atStub(start, OUT[side]), input: null, ...empty(maze) }, ctx, 0.5);
        const pos = r.woody.pos;
        expect(pos.kind).toBe("corridor");
        if (pos.kind !== "corridor") continue;
        const c = ctx.index.corridors.get(pos.corridorId)!.corridor;
        expect([c.from, c.to]).toContain(exit);
        wraps++;
      }
    }
    expect(wraps).toBe(6);
  });

  it("describe_maze reports 3 links and the tool schemas keep their fields", () => {
    const out = describeMaze({ neighbourhoodId: maze.neighbourhoodId }, { presets: createPresetSource() })
      .structuredContent as Record<string, unknown>;
    expect(out["portals"]).toBe(3);
    expect((out["portalLinks"] as unknown[]).length).toBe(3);
    expect(Object.keys(out).sort()).toEqual(
      ["corridors", "generatorVersion", "junctions", "neighbourhoodId", "portalLinks", "portals", "streetNames"],
    );
    expect(Object.keys(listMonstersInput.shape)).toEqual([]);
    expect(Object.keys(planMoveInput.shape)).toEqual(["monster", "snapshot", "self"]);
    expect(Object.keys(describeMazeInput.shape)).toEqual(["neighbourhoodId"]);
  });
});
