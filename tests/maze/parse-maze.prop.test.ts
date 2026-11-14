import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { generateMaze } from "../../maze/generate";
import { parseMaze } from "../../maze/parse-maze";
import { serializeMaze } from "../../maze/serialize";
import { GASLAMP_PRESET } from "./support/gaslamp";
import { PROP_CONFIG } from "./support/prop-config";
import { syntheticPresetArb } from "./support/synthetic-extract";

// Feature: maze-core, Property 23: Invalid Maze JSON is rejected with the field name
// Validates: Requirements 12.6, 12.7, 12.8, 12.13

type Obj = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any

const TOP_KEYS = [
  "generatorVersion",
  "attribution",
  "neighbourhoodId",
  "seed",
  "bbox",
  "origin",
  "junctions",
  "corridors",
  "treats",
  "powerUps",
  "puppyStart",
  "den",
] as const;
const WRONG_VALUES: unknown[] = [null, "text", true, [], {}, 1.5];
const MISSING_ID = 987_654_321;

/** A mutation applied to a parsed Maze object; returns the expected error field, or null if not applicable. */
type Mutation = { name: string; apply: (o: Obj, pick: number) => string | null };

const mutations: Mutation[] = [
  {
    name: "delete top-level field",
    apply: (o, pick) => {
      const key = TOP_KEYS[pick % TOP_KEYS.length] as string;
      delete o[key];
      return key;
    },
  },
  {
    name: "wrong type on top-level field",
    apply: (o, pick) => {
      const key = TOP_KEYS[pick % TOP_KEYS.length] as string;
      const candidates = WRONG_VALUES.filter((v) => {
        const isObject = typeof v === "object" && v !== null && !Array.isArray(v);
        if (key === "bbox" || key === "origin") return !isObject;
        if (["junctions", "corridors", "treats", "powerUps"].includes(key)) return !Array.isArray(v);
        if (key === "seed" || key === "puppyStart" || key === "den") return !Number.isInteger(v);
        return typeof v !== "string";
      });
      o[key] = candidates[Math.floor(pick / TOP_KEYS.length) % candidates.length];
      return key;
    },
  },
  {
    name: "delete bbox or origin field",
    apply: (o, pick) => {
      const paths = ["bbox.south", "bbox.west", "bbox.north", "bbox.east", "origin.lat", "origin.lon"];
      const path = paths[pick % paths.length] as string;
      const [parent, key] = path.split(".") as [string, string];
      delete o[parent][key];
      return path;
    },
  },
  {
    name: "seed out of range",
    apply: (o, pick) => {
      o.seed = pick % 2 === 0 ? -1 - (pick % 1000) : 4_294_967_296 + (pick % 1000);
      return "seed";
    },
  },
  {
    name: "change attribution",
    apply: (o, pick) => {
      o.attribution = pick % 2 === 0 ? "" : `${o.attribution} (${pick})`;
      return "attribution";
    },
  },
  {
    name: "corrupt neighbourhoodId",
    apply: (o, pick) => {
      const bad = ["", "nope", "gaslamp:1:2:3:4", `${o.neighbourhoodId}:0.00000`, String(o.neighbourhoodId).replace(":", "")];
      o.neighbourhoodId = bad[pick % bad.length];
      return "neighbourhoodId";
    },
  },
  {
    name: "truncate a polyline to 1 point",
    apply: (o, pick) => {
      if (o.corridors.length === 0) return null;
      const i = pick % o.corridors.length;
      o.corridors[i].polyline = o.corridors[i].polyline.slice(0, 1);
      return `corridors[${i}].polyline`;
    },
  },
  {
    name: "corridor from/to references a missing junction",
    apply: (o, pick) => {
      if (o.corridors.length === 0) return null;
      const i = Math.floor(pick / 2) % o.corridors.length;
      const end = pick % 2 === 0 ? "from" : "to";
      o.corridors[i][end] = MISSING_ID;
      return `corridors[${i}].${end}`;
    },
  },
  {
    name: "puppyStart or den references a missing junction",
    apply: (o, pick) => {
      const key = pick % 2 === 0 ? "puppyStart" : "den";
      o[key] = MISSING_ID;
      return key;
    },
  },
  {
    name: "power-up references a missing junction",
    apply: (o, pick) => {
      if (o.powerUps.length === 0) return null;
      const i = pick % o.powerUps.length;
      o.powerUps[i].junctionId = MISSING_ID;
      return `powerUps[${i}].junctionId`;
    },
  },
  {
    name: "treat references a missing corridor",
    apply: (o, pick) => {
      if (o.treats.length === 0) return null;
      const i = pick % o.treats.length;
      o.treats[i].corridorId = "no-such-corridor";
      return `treats[${i}].corridorId`;
    },
  },
];

// Valid serialised Mazes: Gaslamp (a few seeds, generated once) and synthetic presets.
const gaslampTexts: string[] = [];
for (const seed of [0, 1, 42]) {
  const r = generateMaze(GASLAMP_PRESET, seed);
  if (r.ok) gaslampTexts.push(serializeMaze(r.value));
}

const syntheticTextArb = fc
  .record({ preset: syntheticPresetArb, seed: fc.nat(1000) })
  .map(({ preset, seed }) => {
    const r = generateMaze(preset, seed);
    return r.ok ? serializeMaze(r.value) : null;
  });

const validTextArb: fc.Arbitrary<string | null> = fc.oneof(
  { weight: 1, arbitrary: fc.constantFrom(...gaslampTexts) },
  { weight: 2, arbitrary: syntheticTextArb },
);

describe("Property 23: Invalid Maze JSON is rejected with the field name", () => {
  it("has valid Gaslamp Mazes to mutate", () => {
    expect(gaslampTexts.length).toBeGreaterThan(0);
    for (const t of gaslampTexts) expect(parseMaze(t).ok).toBe(true);
  });

  it("a single structural mutation is rejected and the error names the mutated field", () => {
    fc.assert(
      fc.property(
        validTextArb,
        fc.nat(mutations.length - 1),
        fc.nat(100_000),
        (text, mIndex, pick) => {
          fc.pre(text !== null);
          expect(parseMaze(text as string).ok).toBe(true);
          const obj = JSON.parse(text as string) as Obj;
          const mutation = mutations[mIndex] as Mutation;
          const expected = mutation.apply(obj, pick);
          fc.pre(expected !== null);
          const result = parseMaze(JSON.stringify(obj));
          expect(result.ok, mutation.name).toBe(false);
          if (result.ok) return;
          expect(result.error.kind).toBe("parse");
          expect(result.error.field, mutation.name).toBe(expected);
        },
      ),
      PROP_CONFIG,
    );
  });

  it("truncated or garbled JSON text is rejected with field (json)", () => {
    fc.assert(
      fc.property(validTextArb, fc.nat(1_000_000), fc.boolean(), (text, n, truncate) => {
        fc.pre(text !== null);
        const trimmed = (text as string).trim();
        const broken = truncate ? trimmed.slice(0, n % trimmed.length) : `${trimmed}}`;
        const result = parseMaze(broken);
        expect(result.ok).toBe(false);
        if (result.ok) return;
        expect(result.error.kind).toBe("parse");
        expect(result.error.field).toBe("(json)");
      }),
      PROP_CONFIG,
    );
  });

  it("parseMaze never throws for arbitrary strings or JSON text", () => {
    fc.assert(
      fc.property(fc.oneof(fc.string(), fc.json(), fc.string({ unit: "binary" })), (text) => {
        const result = parseMaze(text);
        if (!result.ok) expect(result.error.kind).toBe("parse");
      }),
      PROP_CONFIG,
    );
  });
});
