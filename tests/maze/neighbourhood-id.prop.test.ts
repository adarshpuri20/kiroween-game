import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { neighbourhoodId } from "../../maze/neighbourhood-id";
import { buildPresetJson, isValidShortName, parsePreset } from "../../maze/preset";
import type { Bbox } from "../../maze/types";
import { PROP_CONFIG } from "./support/prop-config";

const shortNameArb = fc
  .stringMatching(/^[a-z0-9-]{1,32}$/)
  .filter((s) => isValidShortName(s));

const lat = fc.double({ min: -90, max: 90, noNaN: true, noDefaultInfinity: true });
const lon = fc.double({ min: -180, max: 180, noNaN: true, noDefaultInfinity: true });

const bboxArb: fc.Arbitrary<Bbox> = fc
  .tuple(lat, lat, lon, lon)
  .filter(([a, b, c, d]) => a !== b && c !== d)
  .map(([a, b, c, d]) => ({
    south: Math.min(a, b),
    north: Math.max(a, b),
    west: Math.min(c, d),
    east: Math.max(c, d),
  }));

const fetchTimeArb = fc
  .date({ min: new Date("2000-01-01T00:00:00Z"), max: new Date("2100-01-01T00:00:00Z"), noInvalidDate: true })
  .map((d) => d.toISOString());

const seedArb = fc.integer({ min: 0, max: 0xffffffff });

// 5 decimals, optional minus sign, no "-0.00000".
const VALUE = "(?:-(?!0\\.00000(?::|$))\\d+|\\d+)\\.\\d{5}";
const ID_PATTERN = new RegExp(`^([a-z0-9-]{1,32}):(${VALUE}):(${VALUE}):(${VALUE}):(${VALUE})$`);

describe("neighbourhood-id property tests", () => {
  // Feature: maze-core, Property 20: Neighbourhood_ID derivation
  // **Validates: Requirements 12.9, 12.10, 12.11**
  it("Property 20: Neighbourhood_ID derivation", () => {
    fc.assert(
      fc.property(
        shortNameArb,
        bboxArb,
        fetchTimeArb,
        fetchTimeArb,
        seedArb,
        (shortName, bbox, fetchA, fetchB, _seed) => {
          const id = neighbourhoodId(shortName, bbox);

          // Format: {shortName}:{south}:{west}:{north}:{east}, exactly 5 decimals each.
          const m = ID_PATTERN.exec(id);
          expect(m).not.toBeNull();
          expect(m![1]).toBe(shortName);
          const fields = [bbox.south, bbox.west, bbox.north, bbox.east];
          fields.forEach((v, i) => {
            const text = m![i + 2]!;
            const expected = v.toFixed(5);
            expect(text).toBe(expected === "-0.00000" ? "0.00000" : expected);
            expect(text.split(".")[1]).toHaveLength(5);
          });

          // Two Preset_Files with same Short_Name and Bbox but different fetchTime
          // and contents give the same ID.
          const fileA = buildPresetJson({ elements: [] }, { shortName, bbox, query: "qa", fetchTime: fetchA });
          const fileB = buildPresetJson(
            { elements: [{ type: "node", id: 1, lat: 0, lon: 0 }] },
            { shortName, bbox, query: "qb", fetchTime: fetchB },
          );
          const a = parsePreset(fileA);
          const b = parsePreset(fileB);
          expect(a.ok && b.ok).toBe(true);
          if (a.ok && b.ok) {
            expect(neighbourhoodId(a.value.shortName, a.value.bbox)).toBe(id);
            expect(neighbourhoodId(b.value.shortName, b.value.bbox)).toBe(id);
          }
        },
      ),
      PROP_CONFIG,
    );
  });
});
