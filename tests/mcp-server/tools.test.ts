// Feature: monster-agents, task 6.2: tool handlers (Requirements 7.3, 7.5, 7.7, 7.8, 7.9, 18.8)
import { describe, expect, it } from "vitest";
import { createPresetSource } from "../../mcp-server/presets";
import { createServer } from "../../mcp-server/server";
import { describeMaze, listMonsters, planMove } from "../../mcp-server/tools";
import type { ToolDeps } from "../../mcp-server/tools";
import { DEFAULT_PARAMS } from "../support/snapshot-arb";
import { gaslampMaze } from "../support/gaslamp";

const deps: ToolDeps = { presets: createPresetSource() };
const GASLAMP_ID = gaslampMaze?.neighbourhoodId ?? "";

function text(r: { content: { text: string }[] }): string {
  return r.content[0]?.text ?? "";
}

function validInput(): Record<string, unknown> {
  const junctionId = gaslampMaze?.junctions[0]?.id ?? 0;
  const pos = { kind: "junction", junctionId };
  const monsters = ["wolfy", "drac", "mummie", "franky"].map((name) => ({
    name,
    pos,
    mode: "normal",
    charging: false,
    last: null,
    released: true,
  }));
  return {
    monster: "wolfy",
    snapshot: {
      neighbourhoodId: GASLAMP_ID,
      seed: 0,
      beatIndex: 0,
      woody: { pos, dir: 1, heading: { x: 0, y: 0 } },
      trail: [],
      monsters,
      params: { ...DEFAULT_PARAMS },
    },
    self: monsters[0],
  };
}

describe("list_monsters", () => {
  it("returns four monsters with name, personality and description", () => {
    const r = listMonsters();
    expect(r.isError).toBeUndefined();
    const list = (r.structuredContent as { monsters: Record<string, string>[] }).monsters;
    expect(list.map((m) => m["name"])).toEqual(["wolfy", "drac", "mummie", "franky"]);
    for (const m of list) {
      expect(m["personality"]).toBeTruthy();
      expect((m["description"] ?? "").length).toBeGreaterThan(0);
    }
  });
});

describe("describe_maze", () => {
  it("returns counts and street names for Gaslamp", () => {
    const r = describeMaze({ neighbourhoodId: GASLAMP_ID }, deps);
    expect(r.isError).toBeUndefined();
    const out = r.structuredContent as { junctions: number; corridors: number; streetNames: string[] };
    expect(out.junctions).toBe(gaslampMaze?.junctions.length);
    expect(out.corridors).toBe(gaslampMaze?.corridors.length);
    expect(out.streetNames.length).toBeGreaterThan(0);
  });

  it("names an unknown neighbourhood", () => {
    const r = describeMaze({ neighbourhoodId: "nowhere:1:2:3:4" }, deps);
    expect(r.isError).toBe(true);
    expect(text(r)).toContain("nowhere:1:2:3:4");
  });

  it("does not reach the file system for an unsafe id", () => {
    const r = describeMaze({ neighbourhoodId: "../secret:1" }, deps);
    expect(r.isError).toBe(true);
  });

  it("names the field on a schema failure", () => {
    const r = describeMaze({ neighbourhoodId: 5 }, deps);
    expect(r.isError).toBe(true);
    expect(text(r)).toContain("neighbourhoodId");
  });
});

describe("plan_move", () => {
  it("returns a plan and intent for a valid call", () => {
    const r = planMove(validInput(), deps);
    expect(r.isError).toBeUndefined();
    const out = r.structuredContent as { intent: string; plan: { steps: unknown[] } };
    expect(out.intent.length).toBeGreaterThan(0);
    expect(Array.isArray(out.plan.steps)).toBe(true);
  });

  it("names an unknown monster", () => {
    const r = planMove({ ...validInput(), monster: "casper" }, deps);
    expect(r.isError).toBe(true);
    expect(text(r)).toContain("casper");
  });

  it("names an unknown neighbourhood", () => {
    const input = validInput();
    (input["snapshot"] as Record<string, unknown>)["neighbourhoodId"] = "nowhere:9";
    const r = planMove(input, deps);
    expect(r.isError).toBe(true);
    expect(text(r)).toContain("nowhere:9");
  });

  it("names the invalid field on a schema failure", () => {
    const input = validInput();
    (input["snapshot"] as Record<string, unknown>)["seed"] = "x";
    const r = planMove(input, deps);
    expect(r.isError).toBe(true);
    expect(text(r)).toContain("snapshot.seed");
  });

  it("carries the error kind for a PlannerError", () => {
    const input = validInput();
    (input["self"] as Record<string, unknown>)["pos"] = { kind: "junction", junctionId: -999 };
    const r = planMove(input, deps);
    expect(r.isError).toBe(true);
    expect(text(r)).toContain("unknown-junction");
  });

  it("returns equal output for equal input", () => {
    expect(planMove(validInput(), deps)).toEqual(planMove(validInput(), deps));
  });
});

describe("createServer", () => {
  it("builds a server without connecting", () => {
    expect(createServer(deps)).toBeDefined();
  });
});
