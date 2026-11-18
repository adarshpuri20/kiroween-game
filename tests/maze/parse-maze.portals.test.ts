import { describe, expect, it } from "vitest";
import { generateMaze, parseMaze, serializeMaze } from "../../maze/index";
import { GASLAMP_PRESET } from "./support/gaslamp";
import { syntheticPortalMazes } from "./support/portal-synth";

// Task 8.5, Requirements 29.2, 29.4. Error field paths follow Requirement 12.
type Raw = Record<string, unknown> & { junctions: { id: number }[] };

function base(): Raw {
  const r = generateMaze(GASLAMP_PRESET, 0);
  if (!r.ok) throw new Error("Gaslamp must generate");
  return JSON.parse(serializeMaze(r.value)) as Raw;
}

const W = 10040852408;
const E = 10717988842;
const link = (over: Record<string, unknown> = {}) => ({ from: W, to: E, fromSide: "west", toSide: "east", ...over });

function withPortals(portals: unknown): string {
  return JSON.stringify({ ...base(), portals });
}

function expectError(text: string, field: string): void {
  const r = parseMaze(text);
  expect(r.ok).toBe(false);
  if (!r.ok) expect(r.error.field).toBe(field);
}

describe("parseMaze portals on two synthetic mazes and Gaslamp", () => {
  for (const { name, maze } of syntheticPortalMazes()) {
    it(`${name}: keeps its links, and drops them when the field is removed`, () => {
      const raw = JSON.parse(serializeMaze(maze)) as Raw;
      const kept = parseMaze(JSON.stringify(raw));
      expect(kept.ok).toBe(true);
      if (kept.ok) expect(kept.value.portals).toEqual(maze.portals);
      delete raw.portals;
      const dropped = parseMaze(JSON.stringify(raw));
      expect(dropped.ok).toBe(true);
      if (dropped.ok) expect("portals" in dropped.value).toBe(false);
    });
  }
});

describe("parseMaze portals", () => {
  it("parses old JSON without a portals field to a maze without portals", () => {
    const raw = base();
    delete raw.portals;
    const r = parseMaze(JSON.stringify(raw));
    expect(r.ok).toBe(true);
    if (r.ok) expect("portals" in r.value).toBe(false);
  });

  it("parses an empty portals array to absent", () => {
    const r = parseMaze(withPortals([]));
    expect(r.ok).toBe(true);
    if (r.ok) expect("portals" in r.value).toBe(false);
  });

  it("parses a valid link", () => {
    const r = parseMaze(withPortals([link()]));
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.value.portals).toEqual([link()]);
  });

  it("rejects portals that is not an array", () => expectError(withPortals({}), "portals"));
  it("rejects a non-array portals of any type without throwing", () => {
    for (const bad of ["x", 5, true]) expectError(withPortals(bad), "portals");
  });
  it("rejects a non-object link", () => expectError(withPortals([3]), "portals[0]"));
  it("rejects a missing key", () => {
    const { toSide: _t, ...rest } = link();
    expectError(withPortals([rest]), "portals[0].toSide");
  });
  it("rejects a non-integer from", () => expectError(withPortals([link({ from: 1.5 })]), "portals[0].from"));
  it("rejects an unknown side", () => expectError(withPortals([link({ fromSide: "up" })]), "portals[0].fromSide"));
  it("rejects from >= to", () => expectError(withPortals([link({ from: E, to: W })]), "portals[0].to"));
  it("rejects sides that are not opposite", () => {
    expectError(withPortals([link({ toSide: "north" })]), "portals[0].toSide");
    expectError(withPortals([link({ toSide: "west" })]), "portals[0].toSide");
  });
  it("rejects a nonexistent from junction", () => expectError(withPortals([link({ from: 1 })]), "portals[0].from"));
  it("rejects a nonexistent to junction", () => expectError(withPortals([link({ to: 99999999999 })]), "portals[0].to"));
  it("rejects a junction in two links", () => {
    const other = base().junctions.map((j) => j.id).find((id) => id !== W && id !== E && id > E);
    expect(other).toBeDefined();
    expectError(
      withPortals([link(), { from: E, to: other, fromSide: "east", toSide: "west" }]),
      "portals[1].from",
    );
  });
});
