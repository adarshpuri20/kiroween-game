import { describe, expect, it } from "vitest";
import { ATTRIBUTION } from "../../../maze/options";
import { ODBL_NOTICE, buildPresetJson, isEmptyResponse } from "../../../maze/preset";
import { DEFAULT_OVERPASS_ENDPOINT as DEFAULT_ENDPOINT } from "../../../maze/scripts/env";
import {
  USER_AGENT,
  buildQuery,
  presetOutputPath,
  runFetchPreset,
  type FetchDeps,
  type FetchLike,
} from "../../../maze/scripts/fetch-preset";

const EXISTING_PATH = "maze/presets/gaslamp.json";
const EXISTING_TEXT = '{"old":"content"}\n';
const FIXED_DATE = new Date("2026-11-14T10:00:00.000Z");

type Call = { url: string; init: Parameters<FetchLike>[1] };

function setup(fetchImpl: FetchLike) {
  const files = new Map<string, string>([[EXISTING_PATH, EXISTING_TEXT]]);
  const ops: string[] = [];
  const calls: Call[] = [];
  const stderr: string[] = [];
  const deps: FetchDeps = {
    fetch: (url, init) => {
      calls.push({ url, init });
      return fetchImpl(url, init);
    },
    now: () => FIXED_DATE,
    mkdir: (dir) => void ops.push(`mkdir ${dir}`),
    writeFile: (p, t) => {
      ops.push(`write ${p}`);
      files.set(p, t);
    },
    rename: (from, to) => {
      ops.push(`rename ${from} ${to}`);
      const t = files.get(from);
      if (t === undefined) throw new Error("missing source");
      files.delete(from);
      files.set(to, t);
    },
    stderr: (line) => void stderr.push(line),
  };
  return { deps, files, ops, calls, stderr };
}

const okJson = (body: unknown): FetchLike => async () => ({ ok: true, status: 200, json: async () => body });

function expectUntouched(s: ReturnType<typeof setup>): void {
  expect(s.ops).toEqual([]);
  expect([...s.files.keys()]).toEqual([EXISTING_PATH]);
  expect(s.files.get(EXISTING_PATH)).toBe(EXISTING_TEXT);
}

describe("isEmptyResponse", () => {
  it("is true only for an object with an empty elements array", () => {
    expect(isEmptyResponse({ elements: [] })).toBe(true);
    expect(isEmptyResponse({ elements: [{ type: "node", id: 1 }] })).toBe(false);
    expect(isEmptyResponse({})).toBe(false);
    expect(isEmptyResponse(null)).toBe(false);
    expect(isEmptyResponse([])).toBe(false);
    expect(isEmptyResponse({ elements: "x" })).toBe(false);
  });
});

describe("buildPresetJson", () => {
  it("contains the attribution and the ODbL notice", () => {
    const bbox = { south: 1, west: 2, north: 3, east: 4 };
    const text = buildPresetJson({ elements: [{ type: "node", id: 1 }] }, {
      shortName: "x",
      bbox,
      query: "q",
      fetchTime: "t",
    });
    const json = JSON.parse(text);
    expect(json.attribution).toBe("© OpenStreetMap contributors");
    expect(json.attribution).toBe(ATTRIBUTION);
    expect(json.license).toBe(ODBL_NOTICE);
    expect(json.license).toContain("Open Database License");
    expect(text.endsWith("\n")).toBe(true);
  });
});

describe("helpers", () => {
  it("presetOutputPath and buildQuery", () => {
    expect(presetOutputPath("abc")).toBe("maze/presets/abc.json");
    const q = buildQuery({ south: 32.709, west: -117.1637, north: 32.7144, east: -117.1573 });
    expect(q).toContain("(32.70900,-117.16370,32.71440,-117.15730)");
    expect(q).toContain('way["highway"]');
  });
});

describe("runFetchPreset invalid arguments", () => {
  it.each([
    [["--name", "Bad"], "--name"],
    [["--bbox", "1,2,3"], "--bbox"],
    [["--bbox", "2,1,1,2"], "--bbox"],
  ])("%j makes no request, exits non-zero, leaves files unchanged", async (argv, flag) => {
    const s = setup(okJson({ elements: [{ type: "node", id: 1 }] }));
    const code = await runFetchPreset(argv, s.deps);
    expect(code).not.toBe(0);
    expect(s.calls).toHaveLength(0);
    expect(s.stderr.join("\n")).toContain(flag);
    expectUntouched(s);
  });
});

describe("runFetchPreset failures leave the existing file unchanged", () => {
  it("network error", async () => {
    const s = setup(async () => {
      throw new Error("ECONNRESET");
    });
    const code = await runFetchPreset([], s.deps);
    expect(code).not.toBe(0);
    expect(s.calls).toHaveLength(1);
    expect(s.stderr.join("\n")).toContain("network error");
    expectUntouched(s);
  });

  it("non-2xx status", async () => {
    const s = setup(async () => ({ ok: false, status: 429, json: async () => ({}) }));
    const code = await runFetchPreset([], s.deps);
    expect(code).not.toBe(0);
    expect(s.calls).toHaveLength(1);
    expect(s.stderr.join("\n")).toContain("429");
    expectUntouched(s);
  });

  it("timeout", async () => {
    const s = setup(() => new Promise(() => undefined));
    const code = await runFetchPreset(["--timeout-ms", "20"], s.deps);
    expect(code).not.toBe(0);
    expect(s.calls).toHaveLength(1);
    expect(s.stderr.join("\n")).toContain("timeout");
    expect(s.calls[0]!.init.signal.aborted).toBe(true);
    expectUntouched(s);
  });

  it("empty response", async () => {
    const s = setup(okJson({ elements: [] }));
    const code = await runFetchPreset([], s.deps);
    expect(code).not.toBe(0);
    expect(s.calls).toHaveLength(1);
    expect(s.stderr.join("\n")).toContain("no data");
    expectUntouched(s);
  });

  it("response that is not an Overpass object", async () => {
    const s = setup(okJson({ nope: true }));
    const code = await runFetchPreset([], s.deps);
    expect(code).not.toBe(0);
    expectUntouched(s);
  });
});

describe("runFetchPreset success", () => {
  it("makes one POST with User-Agent, writes .tmp, then renames to the preset path", async () => {
    const elements = [{ type: "node", id: 1, lat: 32.71, lon: -117.16 }];
    const s = setup(okJson({ elements }));
    const code = await runFetchPreset(["--name", "gaslamp", "--only", "streets"], s.deps);
    expect(code).toBe(0);

    expect(s.calls).toHaveLength(1);
    const call = s.calls[0]!;
    expect(call.url).toBe(DEFAULT_ENDPOINT);
    expect(call.init.method).toBe("POST");
    expect(call.init.headers["User-Agent"]).toBe(USER_AGENT);
    expect(call.init.body).toContain("data=");

    expect(s.ops).toEqual([
      "mkdir maze/presets",
      `write ${EXISTING_PATH}.tmp`,
      `rename ${EXISTING_PATH}.tmp ${EXISTING_PATH}`,
    ]);
    expect([...s.files.keys()]).toEqual([EXISTING_PATH]);
    const written = JSON.parse(s.files.get(EXISTING_PATH)!);
    expect(written.shortName).toBe("gaslamp");
    expect(written.fetchTime).toBe(FIXED_DATE.toISOString());
    expect(written.elements).toEqual(elements);
    expect(written.attribution).toBe(ATTRIBUTION);
  });

  it("reports non-zero when the write fails and keeps the old file", async () => {
    const s = setup(okJson({ elements: [{ type: "node", id: 1 }] }));
    s.deps.writeFile = () => {
      throw new Error("disk full");
    };
    const code = await runFetchPreset([], s.deps);
    expect(code).not.toBe(0);
    expect(s.files.get(EXISTING_PATH)).toBe(EXISTING_TEXT);
  });
});
