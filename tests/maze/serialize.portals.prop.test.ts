// Property 29: portals round trip and old mazes still parse. Validates: Requirements 29.1, 29.2
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { generateMaze, parseMaze, serializeMaze } from "../../maze/index";
import type { Maze, Portal, PortalSide } from "../../maze/types";
import { propConfig } from "../support/prop-config";
import { syntheticPortalMazes } from "./support/portal-synth";
import { syntheticPresetArb } from "./support/synthetic-extract";

const NAME = "Feature: characters-feel-world, Property 29: portals round trip and old mazes still parse";

const OPPOSITE: Record<PortalSide, PortalSide> = { north: "south", south: "north", east: "west", west: "east" };
const SIDES: PortalSide[] = ["north", "east", "south", "west"];

/** A generated maze without portals, plus a random valid portal list over its degree-1 junctions. */
type Case = { base: Maze; withPortals: Maze; portals: Portal[] };

function degreeOneIds(m: Maze): number[] {
  const deg = new Map<number, number>();
  for (const c of m.corridors) {
    deg.set(c.from, (deg.get(c.from) ?? 0) + 1);
    deg.set(c.to, (deg.get(c.to) ?? 0) + 1);
  }
  return m.junctions.map((j) => j.id).filter((id) => deg.get(id) === 1).sort((a, b) => a - b);
}

const caseArb: fc.Arbitrary<Case> = fc
  .record({
    preset: syntheticPresetArb,
    seed: fc.nat(1000),
    sides: fc.array(fc.constantFrom(...SIDES), { minLength: 1, maxLength: 8 }),
    shuffle: fc.array(fc.nat(), { minLength: 64, maxLength: 64 }),
    count: fc.nat(8),
  })
  .map(({ preset, seed, sides, shuffle, count }) => {
    const r = generateMaze(preset, seed);
    if (!r.ok) return undefined;
    // endCaps dropped too: the random links below may use any dead end, and a cap may not share a portal end.
    const { portals: _drop, endCaps: _dropCaps, ...base } = r.value;
    const ids = degreeOneIds(r.value)
      .map((id, i) => ({ id, k: shuffle[i % shuffle.length] ?? 0 }))
      .sort((a, b) => a.k - b.k || a.id - b.id)
      .map((x) => x.id);
    const portals: Portal[] = [];
    for (let i = 0; i + 1 < ids.length && portals.length < count; i += 2) {
      const [from, to] = [ids[i] as number, ids[i + 1] as number].sort((a, b) => a - b) as [number, number];
      const fromSide = sides[portals.length % sides.length] as PortalSide;
      // Old: toSide was always OPPOSITE[fromSide]. New: opposite and adjacent sides both round trip.
      const toSide = SIDES[(SIDES.indexOf(fromSide) + 1 + (portals.length % 3)) % 4] as PortalSide;
      portals.push({ from, to, fromSide, toSide });
    }
    const withPortals: Maze = portals.length > 0 ? { ...base, portals } : base;
    return { base, withPortals, portals };
  })
  .filter((c): c is Case => c !== undefined);

type Raw = Record<string, unknown> & { junctions: { id: number }[] };

function expectField(text: string, field: string): void {
  const r = parseMaze(text);
  expect(r.ok).toBe(false);
  if (!r.ok) expect(r.error.field).toBe(field);
}

describe("Property 29: portals round trip on Gaslamp and two synthetic mazes", () => {
  it("every named maze round trips with and without its portals, in any link order", () => {
    fc.assert(
      fc.property(fc.constantFrom(...syntheticPortalMazes()), fc.boolean(), ({ maze }, reverse) => {
        const links = maze.portals ?? [];
        const m: Maze = { ...maze, portals: reverse ? [...links].reverse() : links };
        const text = serializeMaze(m);
        const parsed = parseMaze(text);
        expect(parsed.ok).toBe(true);
        if (!parsed.ok) return;
        expect(serializeMaze(parsed.value)).toBe(text);
        expect(parsed.value.portals).toEqual([...links].sort((a, b) => a.from - b.from));
      }),
      propConfig(NAME),
    );
  });
});

describe("Property 29: serializeMaze portals", () => {
  it("round trips byte for byte, with and without portals", () => {
    fc.assert(
      fc.property(caseArb, ({ base, withPortals }) => {
        for (const m of [base, withPortals]) {
          const text = serializeMaze(m);
          const parsed = parseMaze(text);
          expect(parsed.ok).toBe(true);
          if (!parsed.ok) return;
          expect(serializeMaze(parsed.value)).toBe(text);
        }
      }),
      propConfig(NAME),
    );
  });

  it("a maze without portals serialises to the pre-spec format", () => {
    fc.assert(
      fc.property(caseArb, ({ base, withPortals, portals }) => {
        const text = serializeMaze(base);
        expect(text).not.toContain("portals");
        expect(serializeMaze({ ...base, portals: [] })).toBe(text);
        // The same maze with portals is the pre-spec bytes plus a trailing portals key, nothing else changed.
        const full = JSON.parse(serializeMaze(withPortals)) as Record<string, unknown>;
        expect("portals" in full).toBe(portals.length > 0);
        delete full.portals;
        expect(JSON.stringify(full)).toBe(text);
      }),
      propConfig(NAME),
    );
  });

  it("removing the portals field parses to the same maze without portals", () => {
    fc.assert(
      fc.property(caseArb, ({ base, withPortals }) => {
        const raw = JSON.parse(serializeMaze(withPortals)) as Raw;
        delete raw.portals;
        const parsed = parseMaze(JSON.stringify(raw));
        expect(parsed.ok).toBe(true);
        if (!parsed.ok) return;
        expect("portals" in parsed.value).toBe(false);
        expect(parsed.value).toEqual(base);
        expect(serializeMaze(parsed.value)).toBe(serializeMaze(base));
      }),
      propConfig(NAME),
    );
  });

  it("any invalid link gives a ParseError naming the bad field", () => {
    const mutationArb = fc.record({
      kind: fc.constantFrom(
        "fromGeTo",
        "unknownSide",
        // "sameAxis" removed: the sides-not-opposite rule was dropped in 3.7, so that mutation now parses.
        "missingFrom",
        "missingTo",
        "reused",
        "nonInteger",
        "nonObject",
        "nonArray",
      ),
      pick: fc.nat(),
      pick2: fc.nat(),
      side: fc.constantFrom(...SIDES),
      slot: fc.nat(),
    });
    fc.assert(
      fc.property(caseArb, mutationArb, ({ base }, m) => {
        const ids = base.junctions.map((j) => j.id).sort((a, b) => a - b);
        fc.pre(ids.length >= 2);
        const i = m.pick % (ids.length - 1);
        const j = i + 1 + (m.pick2 % (ids.length - 1 - i));
        const from = ids[i] as number;
        const to = ids[j] as number;
        const good = { from, to, fromSide: m.side, toSide: OPPOSITE[m.side] };
        const put = (portals: unknown): string => JSON.stringify({ ...JSON.parse(serializeMaze(base)), portals });
        // A valid link first, so the bad one sits at a random index.
        const lead: unknown[] = ids.length >= 4 && m.slot % 2 === 1 ? [{ from: ids[0], to: ids[1], fromSide: "west", toSide: "east" }] : [];
        const at = lead.length;
        const bad = (link: unknown, field: string): void => expectField(put([...lead, link]), `portals[${at}]${field}`);
        const usedByLead = lead.length > 0;
        // Keep the bad link's junctions off the lead link so only the intended defect applies.
        fc.pre(!usedByLead || (from > (ids[1] as number)));
        switch (m.kind) {
          case "fromGeTo":
            return bad({ ...good, from: to, to: from }, ".to");
          case "unknownSide":
            return bad({ ...good, fromSide: "up" }, ".fromSide");
          case "missingFrom":
            return bad({ ...good, from: (ids[0] as number) - 1 - (m.pick % 5) }, ".from");
          case "missingTo":
            return bad({ ...good, to: (ids[ids.length - 1] as number) + 1 + (m.pick % 5) }, ".to");
          case "reused":
            expectField(put([good, { ...good }]), "portals[1].from");
            return;
          case "nonInteger":
            return bad({ ...good, from: from + 0.5 }, ".from");
          case "nonObject":
            return bad(m.pick % 2 === 0 ? 3 : "x", "");
          case "nonArray":
            expectField(put(m.pick % 2 === 0 ? {} : "x"), "portals");
            return;
        }
      }),
      propConfig(NAME),
    );
  });
});
