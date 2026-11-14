import { readFileSync } from "node:fs";
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { generateMaze, parsePreset, serializeMaze } from "../../maze/index";
import { buildPresetJson } from "../../maze/preset";
import type { Preset } from "../../maze/types";
import { GASLAMP_PATH } from "./support/gaslamp";
import { PROP_CONFIG } from "./support/prop-config";
import { SYNTHETIC_BBOX, syntheticPresetArb } from "./support/synthetic-extract";

// Feature: maze-core, Property 21: Fetch_Time does not affect the Maze
// Validates: Requirements 2.15

/** A Fetch_Time variant: an ISO string, or a way to mangle the field (garbage value or missing). */
type TimeVariant = { kind: "iso"; value: string } | { kind: "garbage"; value: unknown } | { kind: "missing" };

const isoArb = fc
  .date({ min: new Date("2000-01-01T00:00:00.000Z"), max: new Date("2100-01-01T00:00:00.000Z"), noInvalidDate: true })
  .map((d): TimeVariant => ({ kind: "iso", value: d.toISOString() }));

const garbageArb = fc
  .oneof(fc.string(), fc.integer(), fc.constant(null), fc.boolean(), fc.constant({ a: 1 }), fc.constant([1, 2]))
  .map((value): TimeVariant => ({ kind: "garbage", value }));

const variantArb: fc.Arbitrary<TimeVariant> = fc.oneof(
  { weight: 3, arbitrary: isoArb },
  { weight: 2, arbitrary: garbageArb },
  { weight: 1, arbitrary: fc.constant<TimeVariant>({ kind: "missing" }) },
);

const seedArb = fc.integer({ min: 0, max: 2 ** 31 - 1 });

/** Rewrites the fetchTime field of Preset_File text in memory. */
function withFetchTime(text: string, v: TimeVariant): string {
  const json = JSON.parse(text) as Record<string, unknown>;
  if (v.kind === "missing") delete json["fetchTime"];
  else json["fetchTime"] = v.value;
  return JSON.stringify(json, null, 2) + "\n";
}

/** Builds a Maze from preset text and returns a comparable outcome (serialised Maze, or the error). */
function outcome(text: string, seed: number): { serialised: string; id?: string } {
  const parsed = parsePreset(text);
  expect(parsed.ok).toBe(true);
  if (!parsed.ok) return { serialised: "" };
  const maze = generateMaze(parsed.value, seed);
  if (!maze.ok) return { serialised: "error:" + JSON.stringify(maze.error) };
  return { serialised: serializeMaze(maze.value), id: maze.value.neighbourhoodId };
}

function presetText(preset: Preset, fetchTime: string): string {
  const elements: unknown[] = [
    ...preset.extract.nodes.map((n) => ({ type: "node", ...n })),
    ...preset.extract.ways.map((w) => ({ type: "way", ...w })),
  ];
  return buildPresetJson({ elements }, { shortName: preset.shortName, bbox: SYNTHETIC_BBOX, query: "q", fetchTime });
}

describe("Property 21: Fetch_Time does not affect the Maze", () => {
  it("synthetic extracts: any two Fetch_Time values give byte-identical Mazes", () => {
    fc.assert(
      fc.property(syntheticPresetArb, variantArb, variantArb, seedArb, (preset, a, b, seed) => {
        const base = presetText(preset, "2026-01-01T00:00:00.000Z");
        const first = outcome(withFetchTime(base, a), seed);
        const second = outcome(withFetchTime(base, b), seed);
        expect(second.serialised).toBe(first.serialised);
        expect(second.id).toBe(first.id);
      }),
      PROP_CONFIG,
    );
  });

  it("real Gaslamp file: replacing Fetch_Time in memory leaves the Maze unchanged", () => {
    const original = readFileSync(GASLAMP_PATH, "utf8");
    const reference = outcome(original, 1);
    expect(reference.serialised.startsWith("error:")).toBe(false);
    fc.assert(
      fc.property(variantArb, seedArb, (v, seed) => {
        const expected = outcome(original, seed);
        const actual = outcome(withFetchTime(original, v), seed);
        expect(actual.serialised).toBe(expected.serialised);
        expect(actual.id).toBe(expected.id);
      }),
      { ...PROP_CONFIG, numRuns: 10 },
    );
  });
});
