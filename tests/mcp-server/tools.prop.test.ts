// Feature: monster-agents, Properties 11 and 12 (MCP tool handlers)
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { createPresetSource, staticPresetSource } from "../../mcp-server/presets";
import type { PresetSource } from "../../mcp-server/presets";
import { describeMaze, planMove } from "../../mcp-server/tools";
import { planMonster } from "../../planner/plan-monster";
import { buildMazeIndex, PORTALS_IN_GAME_PLANS } from "../../planner/maze-index";
import type { Position } from "../../planner/types";
import { gaslampMaze } from "../support/gaslamp";
import { propConfig } from "../support/prop-config";
import { snapshotCaseArb } from "../support/snapshot-arb";
import type { SnapshotCase } from "../support/snapshot-arb";
import { syntheticMazeArb } from "../support/synthetic-maze";

function input(c: SnapshotCase): Record<string, unknown> {
  return JSON.parse(JSON.stringify({ monster: c.name, snapshot: c.world, self: c.self }));
}

/** Moves Woody and the planned monster onto portal-end junctions some of the time (task 8.14). */
function withPortalEnds(c: SnapshotCase, ends: number[], pickEnd: [number, number], mode: number): SnapshotCase {
  const at = (i: number): Position => ({ kind: "junction", junctionId: ends[pickEnd[i]! % ends.length]! });
  const moveWoody = mode === 1 || mode === 3;
  const moveSelf = mode === 2 || mode === 3;
  const monsters = c.world.monsters.map((m) => (moveSelf && m.name === c.name ? { ...m, pos: at(1), last: null } : m));
  const self = monsters.find((m) => m.name === c.name)!;
  const world = {
    ...c.world,
    woody: moveWoody ? { ...c.world.woody, pos: at(0) } : c.world.woody,
    monsters,
  };
  return { ...c, self, world };
}

const gaslampCases = (): fc.Arbitrary<SnapshotCase> => {
  if (gaslampMaze === null) throw new Error("gaslamp preset missing");
  const ends = (gaslampMaze.portals ?? []).flatMap((p) => [p.from, p.to]);
  return fc
    .tuple(
      snapshotCaseArb(gaslampMaze),
      fc.tuple(fc.nat(), fc.nat()),
      fc.integer({ min: 0, max: 3 }),
    )
    .map(([c, pickEnd, mode]) => (ends.length === 0 ? c : withPortalEnds(c, ends, pickEnd, mode)));
};

/** A Gaslamp case, or a synthetic Maze case with its own source. */
const worldArb: fc.Arbitrary<{ c: SnapshotCase; presets: PresetSource }> = fc.oneof(
  gaslampCases().map((c) => ({ c, presets: createPresetSource() })),
  syntheticMazeArb.chain((maze) =>
    snapshotCaseArb(maze).map((c) => ({ c, presets: staticPresetSource([{ maze }]) })),
  ),
);

describe("Property 12: plan_move equals local planMonster", () => {
  /** **Validates: Requirements 7.4, 7.10, 18.5** */
  it("matches the local planner after a JSON round trip and is repeatable", () => {
    fc.assert(
      fc.property(worldArb, ({ c, presets }) => {
        const deps = { presets };
        const r1 = planMove(input(c), deps);
        const r2 = planMove(input(c), deps);
        expect(r2).toEqual(r1);
        // Same index setting as the server (portal links off until task 8.11 flips PORTALS_IN_GAME_PLANS).
        const local = planMonster(
          c.personality,
          buildMazeIndex(c.maze, { portals: PORTALS_IN_GAME_PLANS }),
          c.self,
          c.world,
          presets.get(c.world.neighbourhoodId)?.labels, // same labels as the server preset
        );
        if (r1.isError) {
          // Labels never change planning errors: the local call must fail too.
          expect(local.ok).toBe(false);
          return;
        }
        expect(local.ok).toBe(true);
        if (!local.ok) return;
        const out = r1.structuredContent as { plan: unknown; destination: unknown; mode: unknown; charging: unknown; intentKind: unknown };
        const want = JSON.parse(JSON.stringify(local.value)) as typeof out;
        expect(out.plan).toEqual(want.plan);
        expect(out.destination).toEqual(want.destination);
        expect(out.mode).toEqual(want.mode);
        expect(out.charging).toEqual(want.charging);
        expect(out.intentKind).toEqual(want.intentKind);
      }),
      propConfig("plan_move equals planMonster"),
    );
  });
});

describe("Property 11: tool errors never crash the server", () => {
  /** **Validates: Requirements 7.7, 7.8, 7.9** */
  it("returns error results for bad calls and a valid call afterwards still works", () => {
    const bad = fc.oneof(
      fc.constantFrom("casper", "", "WOLFY", "x y"),
      fc.constantFrom("junk:1", "nowhere", "../x:1", ""),
      fc.constantFrom(null, 5, "str", [], { monster: 1 }),
    );
    fc.assert(
      fc.property(worldArb, bad, ({ c, presets }, junk) => {
        const deps = { presets };
        const base = input(c);
        const calls: unknown[] = [
          junk,
          { ...base, monster: typeof junk === "string" ? junk : "casper" },
          { ...base, snapshot: { ...(base["snapshot"] as object), neighbourhoodId: "nowhere:0" } },
          { ...base, self: { ...(base["self"] as object), pos: { kind: "junction", junctionId: -12345 } } },
        ];
        for (const call of calls) {
          const r = planMove(call, deps);
          expect(r.isError).toBe(true);
          expect((r.content[0]?.text ?? "").length).toBeGreaterThan(0);
        }
        expect(describeMaze(junk, deps).isError).toBe(true);
        expect(planMove(base, deps)).toEqual(planMove(input(c), deps));
        expect(planMove(base, deps).isError).toBeUndefined();
      }),
      propConfig("tool errors do not crash"),
    );
  });
});
