// Task 3.7: adjacent-side portals, the optional `endCaps` field, and byte stability of old JSON.
// Validates: Requirements 2.8, 2.10, 3.6, 3.7
import { describe, expect, it } from "vitest";
import { generateMaze, parseMaze, serializeMaze } from "../../maze/index";
import type { Maze } from "../../maze/types";
import { GASLAMP_PRESET } from "./support/gaslamp";

type Raw = Record<string, unknown> & { junctions: { id: number }[] };

function baseMaze(): Maze {
  const r = generateMaze(GASLAMP_PRESET, 0);
  if (!r.ok) throw new Error("Gaslamp must generate");
  return r.value;
}

/** Four distinct junction IDs that are not Puppy_Start or Den, in ascending order. */
function ids(m: Maze): [number, number, number, number] {
  const free = m.junctions.map((j) => j.id).filter((id) => id !== m.puppyStart && id !== m.den);
  return [free[0]!, free[1]!, free[2]!, free[3]!];
}

function withFields(extra: Record<string, unknown>): string {
  const raw = JSON.parse(serializeMaze(baseMaze())) as Raw;
  delete raw.portals;
  delete raw.endCaps;
  return JSON.stringify({ ...raw, ...extra });
}

function expectError(text: string, field: string): void {
  const r = parseMaze(text);
  expect(r.ok).toBe(false);
  if (!r.ok) expect(r.error.field).toBe(field);
}

describe("round trip with adjacent-side portals and endCaps", () => {
  it("keeps adjacent-side portals and endCaps, and re-serialises to the same bytes", () => {
    const [a, b, c, d] = ids(baseMaze());
    const portals = [{ from: a, to: b, fromSide: "west", toSide: "north" }];
    const endCaps = [{ junctionId: d, side: "south" }, { junctionId: c, side: "east" }];
    const parsed = parseMaze(withFields({ portals, endCaps }));
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    expect(parsed.value.portals).toEqual(portals);
    expect(parsed.value.endCaps).toEqual(endCaps);
    const text = serializeMaze(parsed.value);
    const sorted = [{ junctionId: c, side: "east" }, { junctionId: d, side: "south" }];
    expect((JSON.parse(text) as Raw).endCaps).toEqual(sorted);
    expect(text.indexOf('"portals"')).toBeLessThan(text.indexOf('"endCaps"'));
    const again = parseMaze(text);
    expect(again.ok && serializeMaze(again.value)).toBe(text);
  });

  it("writes no endCaps key when absent or empty, and old JSON keeps its bytes", () => {
    const old = withFields({});
    expect(old).not.toContain('"endCaps"');
    const parsed = parseMaze(old);
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    expect("endCaps" in parsed.value).toBe(false);
    expect(serializeMaze(parsed.value)).toBe(old);
    expect(serializeMaze({ ...parsed.value, endCaps: [] })).toBe(old);
    const empty = parseMaze(withFields({ endCaps: [] }));
    expect(empty.ok && "endCaps" in empty.value).toBe(false);
  });
});

describe("endCaps validation", () => {
  const [a, b, c] = ids(baseMaze());
  it("rejects a non-array", () => expectError(withFields({ endCaps: {} }), "endCaps"));
  it("rejects a non-object entry", () => expectError(withFields({ endCaps: [1] }), "endCaps[0]"));
  it("rejects a missing side", () => expectError(withFields({ endCaps: [{ junctionId: a }] }), "endCaps[0].side"));
  it("rejects an unknown side", () =>
    expectError(withFields({ endCaps: [{ junctionId: a, side: "up" }] }), "endCaps[0].side"));
  it("rejects a nonexistent junction", () =>
    expectError(withFields({ endCaps: [{ junctionId: 1, side: "north" }] }), "endCaps[0].junctionId"));
  it("rejects a junction that is also a portal end", () =>
    expectError(
      withFields({
        portals: [{ from: a, to: b, fromSide: "west", toSide: "north" }],
        endCaps: [{ junctionId: b, side: "north" }],
      }),
      "endCaps[0].junctionId",
    ));
  it("rejects the same junction capped twice", () =>
    expectError(
      withFields({ endCaps: [{ junctionId: c, side: "north" }, { junctionId: c, side: "east" }] }),
      "endCaps[1].junctionId",
    ));
});

describe("generator output", () => {
  it("serialises and parses back to an equal maze, endCaps included when present", () => {
    const maze = baseMaze();
    const text = serializeMaze(maze);
    const parsed = parseMaze(text);
    expect(parsed.ok).toBe(true);
    if (parsed.ok) expect(parsed.value).toEqual(maze);
  });
});
