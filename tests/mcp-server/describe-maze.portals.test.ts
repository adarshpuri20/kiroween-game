// Feature: characters-feel-world, task 8.13: MCP schemas with portal links (Requirements 27.6, 29.5, 29.6)
import { describe, expect, it } from "vitest";
import { createMcpClient } from "../../game/agents/mcp-client";
import { applyBeatPlans } from "../../game/sim/apply-plans";
import { createRound } from "../../game/sim/state";
import { createPresetSource } from "../../mcp-server/presets";
import { describeMaze, listMonsters, planMove } from "../../mcp-server/tools";
import type { ToolDeps } from "../../mcp-server/tools";
import { PORTALS_IN_GAME_PLANS, buildMazeIndex } from "../../planner/maze-index";
import { MONSTER_ORDER, PERSONALITY_OF } from "../../planner/monster-types";
import type { MonsterName, MonsterPlan, MonsterView, WorldSnapshot } from "../../planner/monster-types";
import { planMonster } from "../../planner/plan-monster";
import { DEFAULT_PARAMS } from "../support/snapshot-arb";
import { gaslampMaze } from "../support/gaslamp";
import { MAZES, ctxOf } from "../support/portal-walk-support";
import { staticPresetSource } from "../../mcp-server/presets";

const deps: ToolDeps = { presets: createPresetSource() };
const maze = gaslampMaze!;
const GASLAMP_ID = maze.neighbourhoodId;
// Old link (1.1.0): WEST 10040852408 to EAST 10717988842. Now the east-west link of 1.2.0 (junction 10717988842 is gone).
const WEST = 10040852408;
const EAST = 5757928693;
const junction = (junctionId: number) => ({ kind: "junction" as const, junctionId });

function viewOf(name: MonsterName, junctionId: number): MonsterView {
  return { name, pos: junction(junctionId), mode: "normal", charging: false, last: null, released: true };
}

/** Wolfy at the west portal end, Woody at the east end: the short way is the wrap. */
function nearPortal(): { monster: MonsterName; snapshot: WorldSnapshot; self: MonsterView } {
  const monsters = MONSTER_ORDER.map((n) => viewOf(n, n === "wolfy" ? WEST : EAST));
  const snapshot: WorldSnapshot = {
    neighbourhoodId: GASLAMP_ID,
    seed: 0,
    beatIndex: 0,
    woody: { pos: junction(EAST), dir: 1, heading: { x: 0, y: 0 } },
    trail: [],
    monsters,
    params: { ...DEFAULT_PARAMS },
  };
  return { monster: "wolfy", snapshot, self: monsters[0]! };
}

/** The same plan the game computes on its own (offline planner, same index flag, same labels). */
function localPlan(input: ReturnType<typeof nearPortal>): MonsterPlan {
  const index = buildMazeIndex(maze, { portals: PORTALS_IN_GAME_PLANS });
  const labels = deps.presets.get(GASLAMP_ID)!.labels;
  const r = planMonster(PERSONALITY_OF[input.monster], index, input.self, input.snapshot, labels);
  if (!r.ok) throw new Error(r.error.kind);
  return r.value;
}

describe("describe_maze portal fields", () => {
  it("keeps every old field and adds portals, portalLinks and generatorVersion", () => {
    const r = describeMaze({ neighbourhoodId: GASLAMP_ID }, deps);
    expect(r.isError).toBeUndefined();
    const out = r.structuredContent as Record<string, unknown>;
    expect(out["neighbourhoodId"]).toBe(GASLAMP_ID);
    expect(out["junctions"]).toBe(maze.junctions.length);
    expect(out["corridors"]).toBe(maze.corridors.length);
    expect(Array.isArray(out["streetNames"])).toBe(true);
    // Old: 1 link, [{ from: 10040852408, to: 10717988842 }]. New: 3 links, in portal order (sorted by from).
    expect(out["portals"]).toBe(3);
    expect(out["portalLinks"]).toEqual([
      { from: 3843174826, to: 10040862974 },
      { from: 3843174827, to: 10040862980 },
      { from: EAST, to: WEST },
    ]);
    expect(out["generatorVersion"]).toBe("1.2.0");
  });

  it("leaves list_monsters unchanged", () => {
    const list = (listMonsters().structuredContent as { monsters: Record<string, string>[] }).monsters;
    expect(list.map((m) => Object.keys(m).sort())).toEqual(
      MONSTER_ORDER.map(() => ["description", "name", "personality"]),
    );
  });
});

describe("describe_maze portal fields on the line, grid and cross mazes", () => {
  for (const { name, maze: m } of MAZES.filter((x) => x.name !== "Gaslamp")) {
    it(`${name}: reports every link, with no change to the old fields`, () => {
      const fixed = { ...m, neighbourhoodId: `fixture-${name}` };
      const r = describeMaze({ neighbourhoodId: fixed.neighbourhoodId }, { presets: staticPresetSource([{ maze: fixed }]) });
      expect(r.isError).toBeUndefined();
      const out = r.structuredContent as Record<string, unknown>;
      const links = (fixed.portals ?? []).map((p) => ({ from: p.from, to: p.to }));
      expect(out["portals"]).toBe(links.length);
      expect(out["portalLinks"]).toEqual(links);
      expect(out["junctions"]).toBe(fixed.junctions.length);
      expect(out["corridors"]).toBe(fixed.corridors.length);
    });
  }
});

describe("plan_move near a portal", () => {
  it("equals a local planMonster call and uses a portal id", () => {
    const input = nearPortal();
    const r = planMove(input, deps);
    expect(r.isError).toBeUndefined();
    const out = r.structuredContent as unknown as MonsterPlan;
    expect(out).toEqual(JSON.parse(JSON.stringify(localPlan(input))));
    expect(out.plan.steps.some((s) => s.corridorId.startsWith("portal:"))).toBe(true);
  });

  it("the game's MCP client accepts the portal step and applyBeatPlans installs it", async () => {
    const input = nearPortal();
    const fetchFn = (async (_url: unknown, init?: { body?: string }) => {
      const args = (JSON.parse(init?.body ?? "{}") as { params: { arguments: unknown } }).params.arguments;
      return new Response(JSON.stringify({ jsonrpc: "2.0", id: 1, result: planMove(args, deps) }), { status: 200 });
    }) as unknown as typeof fetch;
    const client = createMcpClient({ url: "http://test", fetchFn });
    const plan = await client.planMove(input, 1000);
    expect(plan).not.toBeNull();
    expect(plan).toEqual(JSON.parse(JSON.stringify(localPlan(input))));
    const portalStep = plan!.plan.steps.find((s) => s.corridorId.startsWith("portal:"));
    expect(portalStep).toBeDefined();

    const ctx = ctxOf(maze);
    expect(ctx.index.portals.has(portalStep!.corridorId)).toBe(true);
    const round = createRound(ctx, 0);
    const state = {
      ...round,
      screen: "playing" as const,
      monsters: round.monsters.map((m) => (m.name === "wolfy" ? { ...m, released: true, pos: junction(WEST) } : m)),
    };
    const plans = MONSTER_ORDER.map((n) => (n === "wolfy" ? plan! : null));
    const out = applyBeatPlans(state, ctx, { beatIndex: state.beat.index, resetEpoch: state.resetEpoch, plans });
    expect(out.monsters.find((m) => m.name === "wolfy")!.plan).toEqual(plan!.plan.steps);
  });
});
