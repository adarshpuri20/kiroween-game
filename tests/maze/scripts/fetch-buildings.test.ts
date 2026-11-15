import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { parseBuildingsFile } from "../../../maze/buildings-file";
import { parseFetchArgs } from "../../../maze/scripts/fetch-args";
import { buildBuildingsQuery, buildingsOutputPath } from "../../../maze/scripts/fetch-buildings";
import { runFetchPreset, type FetchDeps, type FetchLike } from "../../../maze/scripts/fetch-preset";

const fixture: unknown = JSON.parse(
  readFileSync(resolve(__dirname, "..", "..", "fixtures", "overpass-buildings-gaslamp.json"), "utf8"),
);
const STREETS_PATH = "maze/presets/gaslamp.json";
const BUILDINGS_PATH = buildingsOutputPath("gaslamp");

// Guard: no test in this file may reach the real network (Requirement 1.9).
const realFetch = vi.fn(() => {
  throw new Error("real fetch called");
});
beforeEach(() => void vi.stubGlobal("fetch", realFetch));
afterEach(() => void vi.unstubAllGlobals());

function setup(fetchImpl: FetchLike) {
  const files = new Map<string, string>([[STREETS_PATH, "OLD"]]);
  const ops: string[] = [];
  const queries: string[] = [];
  const stderr: string[] = [];
  const deps: FetchDeps = {
    fetch: (url, init) => {
      queries.push(decodeURIComponent(init.body.replace(/^data=/, "")));
      return fetchImpl(url, init);
    },
    now: () => new Date("2026-11-14T10:00:00.000Z"),
    mkdir: () => undefined,
    writeFile: (p, t) => {
      ops.push(`write ${p}`);
      files.set(p, t);
    },
    rename: (a, b) => {
      ops.push(`rename ${a} ${b}`);
      files.set(b, files.get(a)!);
      files.delete(a);
    },
    stderr: (l) => void stderr.push(l),
  };
  return { deps, files, ops, queries, stderr };
}

const ok = (body: unknown): FetchLike => async () => ({ ok: true, status: 200, json: async () => body });

describe("--only flag", () => {
  it("defaults to both and accepts the three modes", () => {
    const r = parseFetchArgs([]);
    expect(r.ok && r.value.only).toBe("both");
    for (const m of ["streets", "buildings", "both"]) {
      const p = parseFetchArgs(["--only", m]);
      expect(p.ok && p.value.only).toBe(m);
    }
  });

  it("rejects an unknown mode", () => {
    const r = parseFetchArgs(["--only", "roads"]);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error.argument).toBe("--only");
  });
});

describe("buildBuildingsQuery", () => {
  it("selects buildings, parks, grass and plazas with geometry", () => {
    const q = buildBuildingsQuery({ south: 32.709, west: -117.1637, north: 32.7144, east: -117.1573 });
    for (const s of ['way["building"]', 'way["leisure"="park"]', 'way["landuse"="grass"]', 'way["leisure"="plaza"]', "out geom;"]) {
      expect(q).toContain(s);
    }
    expect(q).toContain("(32.70900,-117.16370,32.71440,-117.15730)");
  });
});

describe("runFetchPreset --only buildings", () => {
  it("writes only the buildings file, through .tmp then rename, from the fixture", async () => {
    const s = setup(ok(fixture));
    const code = await runFetchPreset(["--only", "buildings"], s.deps);
    expect(code).toBe(0);
    expect(s.queries).toHaveLength(1);
    expect(s.queries[0]).toContain('way["building"]');
    expect(s.ops).toEqual([`write ${BUILDINGS_PATH}.tmp`, `rename ${BUILDINGS_PATH}.tmp ${BUILDINGS_PATH}`]);
    expect(s.files.get(STREETS_PATH)).toBe("OLD");
    const parsed = parseBuildingsFile(s.files.get(BUILDINGS_PATH)!);
    expect(parsed.ok).toBe(true);
    if (parsed.ok) expect(parsed.value.buildings.length).toBeGreaterThan(0);
    expect(realFetch).not.toHaveBeenCalled();
  });

  it("gives byte-identical output for the same response", async () => {
    const a = setup(ok(fixture));
    const b = setup(ok(fixture));
    await runFetchPreset(["--only", "buildings"], a.deps);
    await runFetchPreset(["--only", "buildings"], b.deps);
    expect(a.files.get(BUILDINGS_PATH)).toBe(b.files.get(BUILDINGS_PATH));
  });

  it.each([
    ["network error", async () => { throw new Error("down"); }],
    ["http error", async () => ({ ok: false, status: 504, json: async () => ({}) })],
    ["empty response", ok({ elements: [] })],
    ["no usable ways", ok({ elements: [{ type: "node", id: 1 }] })],
  ] as [string, FetchLike][])("%s writes nothing and exits non-zero", async (_n, impl) => {
    const s = setup(impl);
    const code = await runFetchPreset(["--only", "buildings"], s.deps);
    expect(code).not.toBe(0);
    expect(s.ops).toEqual([]);
    expect(s.stderr).toHaveLength(1);
    expect(s.files.get(STREETS_PATH)).toBe("OLD");
  });
});

describe("runFetchPreset default mode", () => {
  it("sends the street query first, then the building query, and writes both files in order", async () => {
    const s = setup(async (_u, init) =>
      ({ ok: true, status: 200, json: async () => (init.body.includes("highway") ? { elements: [{ type: "node", id: 1 }] } : fixture) }),
    );
    const code = await runFetchPreset([], s.deps);
    expect(code).toBe(0);
    expect(s.queries[0]).toContain("highway");
    expect(s.queries[1]).toContain('way["building"]');
    expect(s.ops).toEqual([
      `write ${STREETS_PATH}.tmp`,
      `rename ${STREETS_PATH}.tmp ${STREETS_PATH}`,
      `write ${BUILDINGS_PATH}.tmp`,
      `rename ${BUILDINGS_PATH}.tmp ${BUILDINGS_PATH}`,
    ]);
  });
});
