// Feature: game-street-names-fix, task 3.3: parity between the Game's local plans and the MCP server's plans.
// Property 1: local plans use the real street names and equal the server plan (Requirements 2.1 to 2.5).
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { monsterPlansEqual } from "../../planner/plan-equal";
import { MONSTER_ORDER } from "../../planner/monster-types";
import type { Position } from "../../planner/types";
import { gaslampAvailable } from "../support/gaslamp";
import { propConfig } from "../support/prop-config";
import {
  FALLBACK,
  findNamedCase,
  localPlan,
  namesFromDisk,
  serverPlan,
  setup,
  snapshotAtPositions,
  streetNames,
  type Case,
} from "../support/street-names-setup";

const run = it.skipIf(!gaslampAvailable || setup === null);

function abbreviate(s: string): string {
  return s.replace(/\bStreet\b/g, "St").replace(/\bAvenue\b/g, "Ave");
}

/** The label part of an Intent, without the template prefix or a trailing ellipsis. */
function labelPart(intent: string): string {
  const prefix = ["tracking scent to ", "cutting you off at ", "blocking the way at "].find((p) => intent.startsWith(p));
  return (prefix ? intent.slice(prefix.length) : intent).replace(/\u2026$/, "");
}

const junctionCount = setup?.junctionIds.length ?? 1;
const corridorCount = setup?.maze.corridors.length ?? 1;

const positionArb: fc.Arbitrary<Position> = fc
  .tuple(fc.boolean(), fc.nat({ max: junctionCount - 1 }), fc.nat({ max: corridorCount - 1 }), fc.double({ min: 0, max: 1, noNaN: true }))
  .map(([onJunction, ji, ci, frac]): Position => {
    const corridor = setup!.maze.corridors[ci]!;
    if (onJunction) return { kind: "junction", junctionId: setup!.junctionIds[ji]! };
    return { kind: "corridor", corridorId: corridor.id, distance: Math.min(corridor.length, Math.max(0, corridor.length * frac)) };
  });

describe("street names parity: setup", () => {
  run("the Game stage id equals the server preset id and both Mazes have the same junctions", () => {
    expect(setup!.stageId).toBe(setup!.server.id);
    const serverIds = setup!.server.maze.junctions.map((j) => j.id).sort((a, b) => a - b);
    expect(setup!.junctionIds).toEqual(serverIds);
  });

  run("the Vite ?raw names text equals the names file on disk", () => {
    expect(setup!.entry.loadNamesText?.()).toBe(namesFromDisk());
  });
});

describe("street names parity: Gaslamp", () => {
  run("case 1: Game labels equal the server labels for every junction", () => {
    const game = setup!.gameLabels;
    const server = setup!.server.labels;
    expect(game.size).toBeGreaterThan(0);
    expect(game.size).toBe(server.size);
    for (const [id, text] of server) expect(game.get(id)).toBe(text);
  });

  run("case 2: local plan equals server plan for Wolfy, Drac, Mummie and Franky (including intent)", () => {
    const c = findNamedCase();
    expect(c, "some Gaslamp placement must give a server Intent with a street name").not.toBeNull();
    for (const name of MONSTER_ORDER) {
      const one: Case = { world: c!.world, name };
      const local = localPlan(one, setup!.gameLabels);
      const server = serverPlan(one);
      expect(monsterPlansEqual(local, server), `${name}: local "${local.intent}" vs server "${server.intent}"`).toBe(true);
    }
  });

  run("case 3: the local intent holds a real street name from the names file", () => {
    const c = findNamedCase()!;
    const local = localPlan(c, setup!.gameLabels);
    expect(local.intent).not.toBe("tracking scent to the next junction");
    expect(local.intent).not.toContain(FALLBACK);
    expect(local.intent.length).toBeLessThanOrEqual(40);
    const piece = labelPart(local.intent).split(" & ")[0]!;
    const names = streetNames();
    const hit = names.some((n) => abbreviate(n).startsWith(piece) || n.startsWith(piece));
    expect(hit, `"${local.intent}" does not name a street from the names file`).toBe(true);
  });

  run("case 4 (property): local equals server for generated placements, all four personalities", () => {
    fc.assert(
      fc.property(positionArb, positionArb, (woody, monster) => {
        const world = snapshotAtPositions(woody, monster);
        for (const name of MONSTER_ORDER) {
          const c: Case = { world, name };
          const local = localPlan(c, setup!.gameLabels);
          expect(local.intent.length).toBeLessThanOrEqual(40);
          expect(monsterPlansEqual(local, serverPlan(c))).toBe(true);
        }
      }),
      propConfig("Property 1: local plan equals server plan on Gaslamp"),
    );
  });

  run("case 5 (negative control): without labels the local intent differs from the server plan", () => {
    const c = findNamedCase()!;
    const server = serverPlan(c);
    const local = localPlan(c, undefined);
    expect(server.intent).not.toContain(FALLBACK);
    expect(local.intent).toContain(FALLBACK);
    expect(monsterPlansEqual(local, server)).toBe(false);
  });

  run("control: a Junction without a name gives the fallback on both sides", () => {
    const start = setup!.junctionIds[0]!;
    for (const woodyId of setup!.junctionIds) {
      const c: Case = { world: snapshotAtPositions({ kind: "junction", junctionId: woodyId }, { kind: "junction", junctionId: start }), name: "wolfy" };
      const server = serverPlan(c);
      if (!server.intent.includes(FALLBACK)) continue;
      expect(localPlan(c, setup!.gameLabels).intent).toBe(server.intent);
    }
  });
});
