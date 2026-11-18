// characters-feel-world task 7.2: shadow rule, one bone row per street (Requirement 25).
import { describe, expect, it } from "vitest";
import { STREET_WIDTH } from "../../game/render3d/streets";
import { SHADOW_MAX_GAP_M, shadowedCorridors, STREET_WIDTH_M } from "../../maze/shadow";
import { placeTreats } from "../../maze/treats";
import type { Corridor } from "../../maze/types";
import { gaslampAvailable, gaslampMaze, gaslampName } from "../support/gaslamp";

const LONG = "1041765553-10040862974-10281361616";
const SHORT = "49112938-10040862975-10281361617";

function straight(id: string, from: number, to: number, y: number, x0: number, x1: number): Corridor {
  return { id, from, to, length: Math.abs(x1 - x0), polyline: [[x0, y], [x1, y]] };
}

describe("shadow rule", () => {
  it("pins the maze-core street width to the renderer's STREET_WIDTH", () => {
    expect(STREET_WIDTH_M).toBe(STREET_WIDTH);
    expect(SHADOW_MAX_GAP_M).toBe(STREET_WIDTH);
  });

  it("shadows the shorter of two corridors 11 m apart that share no junction", () => {
    const a = straight("a", 1, 2, 0, 0, 80);
    const b = straight("b", 3, 4, 11, 0, 78);
    expect([...shadowedCorridors([a, b])]).toEqual(["b"]);
    expect([...shadowedCorridors([b, a])]).toEqual(["b"]);
    const treats = placeTreats([a, b], 12, shadowedCorridors([a, b]));
    expect(treats.length).toBeGreaterThan(0);
    expect(treats.every((t) => t.corridorId === "a")).toBe(true);
  });

  it("keeps both corridors of two parallel streets one block (45 m) apart", () => {
    const a = straight("a", 1, 2, 0, 0, 80);
    const b = straight("b", 3, 4, 45, 0, 78);
    expect(shadowedCorridors([a, b]).size).toBe(0);
    const ids = new Set(placeTreats([a, b], 12, shadowedCorridors([a, b])).map((t) => t.corridorId));
    expect(ids).toEqual(new Set(["a", "b"]));
  });

  it("keeps close corridors that share a junction", () => {
    const a = straight("a", 1, 2, 0, 0, 80);
    const b = straight("b", 1, 4, 11, 0, 78);
    expect(shadowedCorridors([a, b]).size).toBe(0);
  });

  it("does not shadow corridors exactly one street width apart", () => {
    const a = straight("a", 1, 2, 0, 0, 80);
    const b = straight("b", 3, 4, STREET_WIDTH_M, 0, 78);
    expect(shadowedCorridors([a, b]).size).toBe(0);
  });

  it("Gaslamp: shadows only the shorter corridor of the west-edge pair", () => {
    if (!gaslampAvailable || gaslampMaze === null) return;
    expect([...shadowedCorridors(gaslampMaze.corridors)]).toEqual([SHORT]);
    const ids = new Set(gaslampMaze.treats.map((t) => t.corridorId));
    expect(ids.has(LONG)).toBe(true);
    expect(ids.has(SHORT)).toBe(false);
  });

  it(gaslampName("Gaslamp: 471 bones (469 before the east boundary stubs were kept, task 8.1)"), () => {
    if (gaslampMaze === null) return;
    expect(gaslampMaze.treats.length).toBe(471);
  });
});
