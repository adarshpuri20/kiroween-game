import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { parsePreset } from "../../maze/preset";
import { PROP_CONFIG } from "./support/prop-config";

// Feature: maze-core, Property 22: Invalid presets are rejected
// **Validates: Requirements 1.5, 1.8, 2.14**

const finite = fc.double({ min: -170, max: 170, noNaN: true, noDefaultInfinity: true });

const validBbox = fc
  .tuple(finite, finite, fc.double({ min: 0.001, max: 5, noNaN: true }), fc.double({ min: 0.001, max: 5, noNaN: true }))
  .map(([south, west, dh, dw]) => ({ south, west, north: south + dh, east: west + dw }));

const validName = fc.stringMatching(/^[a-z0-9-]{1,32}$/);

const badName = fc.oneof(
  fc.constant(""),
  fc.constant(undefined),
  fc.constant(42),
  fc.constant(null),
  validName.map((s) => s.toUpperCase() + "A"),
  validName.map((s) => s + "_"),
  fc.string({ minLength: 33, maxLength: 60 }).map((s) => "a".repeat(33) + s),
  validName.map((s) => " " + s),
  validName.map((s) => s + "\n"),
);

function text(bbox: unknown, shortName: unknown): string {
  return JSON.stringify({ shortName, bbox, elements: [] });
}

describe("Property 22: Invalid presets are rejected", () => {
  it("rejects bboxes with south >= north", () => {
    fc.assert(
      fc.property(validBbox, fc.double({ min: 0, max: 5, noNaN: true }), validName, (b, d, name) => {
        const r = parsePreset(text({ ...b, north: b.south - d }, name));
        expect(r.ok).toBe(false);
        if (!r.ok) expect(r.error.cause).toBe("invalid-bbox");
      }),
      PROP_CONFIG,
    );
  });

  it("rejects bboxes with west >= east", () => {
    fc.assert(
      fc.property(validBbox, fc.double({ min: 0, max: 5, noNaN: true }), validName, (b, d, name) => {
        const r = parsePreset(text({ ...b, east: b.west - d }, name));
        expect(r.ok).toBe(false);
        if (!r.ok) expect(r.error.cause).toBe("invalid-bbox");
      }),
      PROP_CONFIG,
    );
  });

  it("rejects incomplete or non-finite bboxes", () => {
    const field = fc.constantFrom("south", "west", "north", "east");
    const bad = fc.constantFrom<unknown>(null, "1.5", true, [], {});
    fc.assert(
      fc.property(validBbox, field, validName, fc.boolean(), bad, (b, f, name, drop, junk) => {
        const bbox: Record<string, unknown> = { ...b };
        if (drop) delete bbox[f];
        else bbox[f] = junk;
        const r = parsePreset(text(bbox, name));
        expect(r.ok).toBe(false);
        if (!r.ok) {
          expect(r.error.cause).toBe("invalid-bbox");
          expect(r.error.detail).toContain(f);
        }
      }),
      PROP_CONFIG,
    );
  });

  it("rejects NaN and Infinity bbox values (serialised as null or an overflowing literal)", () => {
    const field = fc.constantFrom("south", "west", "north", "east");
    fc.assert(
      fc.property(validBbox, field, validName, fc.constantFrom("NaN", "Infinity", "-Infinity", "1e999"), (b, f, name, lit) => {
        const body = JSON.stringify({ shortName: name, bbox: { ...b, [f]: "@@" }, elements: [] }).replace('"@@"', lit);
        const r = parsePreset(body);
        expect(r.ok).toBe(false);
        if (!r.ok) expect(["invalid-bbox", "unparseable"]).toContain(r.error.cause);
      }),
      PROP_CONFIG,
    );
  });

  it("rejects a missing bbox", () => {
    fc.assert(
      fc.property(validName, (name) => {
        const r = parsePreset(JSON.stringify({ shortName: name, elements: [] }));
        expect(r.ok).toBe(false);
        if (!r.ok) expect(r.error.cause).toBe("invalid-bbox");
      }),
      PROP_CONFIG,
    );
  });

  it("rejects a missing or malformed Short_Name", () => {
    fc.assert(
      fc.property(validBbox, badName, (b, name) => {
        const r = parsePreset(text(b, name));
        expect(r.ok).toBe(false);
        if (!r.ok) expect(r.error.cause).toBe("invalid-short-name");
      }),
      PROP_CONFIG,
    );
  });

  it("rejects arbitrary non-JSON text as unparseable", () => {
    fc.assert(
      fc.property(
        fc.string().filter((s) => {
          try {
            JSON.parse(s);
            return false;
          } catch {
            return true;
          }
        }),
        (s) => {
          const r = parsePreset(s);
          expect(r.ok).toBe(false);
          if (!r.ok) expect(r.error.cause).toBe("unparseable");
        },
      ),
      PROP_CONFIG,
    );
  });

  it("rejects JSON whose top level is not an object", () => {
    fc.assert(
      fc.property(fc.oneof(fc.array(fc.integer()), fc.integer(), fc.string(), fc.boolean(), fc.constant(null)), (v) => {
        const r = parsePreset(JSON.stringify(v));
        expect(r.ok).toBe(false);
        if (!r.ok) expect(r.error.cause).toBe("unparseable");
      }),
      PROP_CONFIG,
    );
  });
});
