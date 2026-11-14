// Feature: game-street-names-fix, task 2: preservation (Requirements 3.1, 3.2, 3.3, 3.5)
// Property 2: everything outside "named-junction local planning" is unchanged by the fix.
// These tests PASS on unfixed code and must still pass after the fix.
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { createPresetSource } from "../../mcp-server/presets";
import { buildMazeIndex } from "../../planner/maze-index";
import { planMonster } from "../../planner/plan-monster";
import { labelFor, NO_LABEL } from "../../planner/labels";
import { MONSTER_ORDER, PERSONALITY_OF } from "../../planner/monster-types";
import type { LabelLookup, MonsterName, MonsterPlan, WorldSnapshot } from "../../planner/monster-types";
import { DEFAULT_CONFIG } from "../../game/config";
import { gaslampAvailable, gaslampMaze, gaslampName } from "../support/gaslamp";
import { heldMonsters, worldAt } from "../support/monsters";
import { propConfig } from "../support/prop-config";

const maze = gaslampMaze;
const index = maze === null ? null : buildMazeIndex(maze);
const junctionIds = maze === null ? [] : maze.junctions.map((j) => j.id).sort((a, b) => a - b);
const maxIdx = Math.max(0, junctionIds.length - 1);
/** The labels the server uses, as a stand-in for "labels present" (same lookup the fix gives the Game). */
const serverLabels: LabelLookup | undefined =
  maze === null ? undefined : createPresetSource().get(maze.neighbourhoodId)?.labels;

function snapshotAt(woodyId: number, monsterId: number): WorldSnapshot {
  const monsters = heldMonsters({ kind: "junction", junctionId: monsterId }).map((m) => ({ ...m, released: true }));
  const world = worldAt({ kind: "junction", junctionId: woodyId }, { seed: DEFAULT_CONFIG.seed, planner: DEFAULT_CONFIG.planner }, monsters);
  return { ...world, neighbourhoodId: maze?.neighbourhoodId ?? "" };
}

function plan(world: WorldSnapshot, name: MonsterName, labels: LabelLookup | undefined): MonsterPlan {
  const self = world.monsters.find((m) => m.name === name)!;
  const r = planMonster(PERSONALITY_OF[name], index!, self, world, labels);
  if (!r.ok) throw new Error(`plan failed: ${JSON.stringify(r.error)}`);
  return r.value;
}

function withoutIntent(p: MonsterPlan): Omit<MonsterPlan, "intent"> {
  const { intent: _intent, ...rest } = p;
  return rest;
}

describe(gaslampName("street names preservation"), () => {
  it.skipIf(!gaslampAvailable)("setup: server labels exist and are non-empty", () => {
    expect(serverLabels).toBeDefined();
    expect(serverLabels!.size).toBeGreaterThan(0);
  });

  it.skipIf(!gaslampAvailable)("property: a Junction without a label gives the fallback, and planning does not throw (3.1, 3.3)", () => {
    fc.assert(
      fc.property(fc.nat({ max: maxIdx }), fc.nat({ max: maxIdx }), (wi, mi) => {
        const id = junctionIds[wi]!;
        const empty: LabelLookup = new Map();
        expect(labelFor(empty, id)).toBe(NO_LABEL);
        expect(labelFor(undefined, id)).toBe(NO_LABEL);
        const partial: LabelLookup = new Map([[id, "  "]]);
        expect(labelFor(partial, id)).toBe(NO_LABEL);
        const world = snapshotAt(junctionIds[wi]!, junctionIds[mi]!);
        for (const name of MONSTER_ORDER) {
          expect(() => plan(world, name, empty)).not.toThrow();
          expect(() => plan(world, name, undefined)).not.toThrow();
        }
      }),
      propConfig("Property 2: unnamed junction fallback"),
    );
  });

  it.skipIf(!gaslampAvailable)("property: Intent is at most 40 characters and equal for equal arguments (3.5)", () => {
    fc.assert(
      fc.property(fc.nat({ max: maxIdx }), fc.nat({ max: maxIdx }), fc.boolean(), (wi, mi, useLabels) => {
        const labels = useLabels ? serverLabels : undefined;
        const world = snapshotAt(junctionIds[wi]!, junctionIds[mi]!);
        for (const name of MONSTER_ORDER) {
          const a = plan(world, name, labels);
          const b = plan(world, name, labels);
          expect(a.intent.length).toBeLessThanOrEqual(40);
          expect(b).toEqual(a);
        }
      }),
      propConfig("Property 2: intent length and determinism"),
    );
  });

  it.skipIf(!gaslampAvailable)("property: labels change only the Intent, never route, step or mode (3.4)", () => {
    fc.assert(
      fc.property(fc.nat({ max: maxIdx }), fc.nat({ max: maxIdx }), (wi, mi) => {
        const world = snapshotAt(junctionIds[wi]!, junctionIds[mi]!);
        for (const name of MONSTER_ORDER) {
          const bare = plan(world, name, undefined);
          const labelled = plan(world, name, serverLabels);
          expect(withoutIntent(labelled)).toEqual(withoutIntent(bare));
        }
      }),
      propConfig("Property 2: labels affect Intent text only"),
    );
  });

  it.skipIf(!gaslampAvailable)("a Maze with an empty label map plans with the fallback and does not throw (3.3)", () => {
    const empty: LabelLookup = new Map();
    const world = snapshotAt(junctionIds[0]!, junctionIds[junctionIds.length - 1]!);
    for (const name of MONSTER_ORDER) {
      const p = plan(world, name, empty);
      expect(p.intent.length).toBeLessThanOrEqual(40);
      expect(p).toEqual(plan(world, name, undefined));
    }
  });
});
