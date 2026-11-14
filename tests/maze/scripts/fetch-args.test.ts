import { describe, expect, it } from "vitest";
import { DEFAULT_BBOX, MAX_SIDE_M, parseFetchArgs } from "../../../maze/scripts/fetch-args";
import { EARTH_RADIUS_M } from "../../../maze/projection";

const M_PER_DEG = (EARTH_RADIUS_M * Math.PI) / 180;

/** A Bbox centred on (0, 0) with the given height and width in metres. */
function bboxArg(heightM: number, widthM: number): string {
  const dLat = heightM / 2 / M_PER_DEG;
  const dLon = widthM / 2 / M_PER_DEG;
  return `${-dLat},${-dLon},${dLat},${dLon}`;
}

function expectError(argv: string[], argument: string, reasonPart?: string): void {
  const r = parseFetchArgs(argv);
  expect(r.ok).toBe(false);
  if (r.ok) return;
  expect(r.error.argument).toBe(argument);
  expect(r.error.reason.length).toBeGreaterThan(0);
  if (reasonPart) expect(r.error.reason).toContain(reasonPart);
}

describe("parseFetchArgs defaults and valid values", () => {
  it("no arguments gives gaslamp and the Gaslamp Bbox", () => {
    const r = parseFetchArgs([]);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.value.shortName).toBe("gaslamp");
    expect(r.value.bbox).toEqual({ south: 32.709, west: -117.1637, north: 32.7144, east: -117.1573 });
    expect(r.value.bbox).toEqual(DEFAULT_BBOX);
  });

  it("parses a valid --name", () => {
    const r = parseFetchArgs(["--name", "north-park-2"]);
    expect(r.ok && r.value.shortName).toBe("north-park-2");
  });

  it("accepts a 32-character name", () => {
    expect(parseFetchArgs(["--name", "a".repeat(32)]).ok).toBe(true);
  });

  it("parses a valid --bbox as south,west,north,east", () => {
    const r = parseFetchArgs(["--bbox", "32.70,-117.17,32.71,-117.16"]);
    expect(r.ok && r.value.bbox).toEqual({ south: 32.7, west: -117.17, north: 32.71, east: -117.16 });
  });
});

describe("parseFetchArgs invalid --name", () => {
  it.each([
    ["uppercase", "Gaslamp"],
    ["empty", ""],
    ["33 characters", "a".repeat(33)],
    ["forward slash", "a/b"],
    ["backslash", "a\\b"],
    ["dot-dot", "../x"],
    ["space", "a b"],
  ])("rejects %s", (_label, name) => {
    expectError(["--name", name], "--name");
  });
});

describe("parseFetchArgs invalid --bbox", () => {
  it("rejects three values", () => expectError(["--bbox", "1,2,3"], "--bbox", "4"));
  it("rejects five values", () => expectError(["--bbox", "1,2,3,4,5"], "--bbox", "4"));
  it("rejects a non-numeric value", () => expectError(["--bbox", "1,abc,3,4"], "--bbox", "abc"));
  it("rejects an empty value", () => expectError(["--bbox", "1,,3,4"], "--bbox"));
  it("rejects Infinity", () => expectError(["--bbox", "1,2,Infinity,4"], "--bbox", "finite"));
  it("rejects NaN", () => expectError(["--bbox", "1,2,NaN,4"], "--bbox", "finite"));
  it("rejects south >= north", () => {
    expectError(["--bbox", "32.71,-117.17,32.70,-117.16"], "--bbox", "south");
    expectError(["--bbox", "32.70,-117.17,32.70,-117.16"], "--bbox", "south");
  });
  it("rejects west >= east", () => {
    expectError(["--bbox", "32.70,-117.16,32.71,-117.17"], "--bbox", "west");
    expectError(["--bbox", "32.70,-117.16,32.71,-117.16"], "--bbox", "west");
  });
});

describe("parseFetchArgs side limit", () => {
  it("accepts a side of exactly 1,500 m", () => {
    expect(MAX_SIDE_M).toBe(1500);
    expect(parseFetchArgs(["--bbox", bboxArg(1500, 1000)]).ok).toBe(true);
    expect(parseFetchArgs(["--bbox", bboxArg(1000, 1500)]).ok).toBe(true);
  });

  it("rejects a height just over 1,500 m", () => {
    expectError(["--bbox", bboxArg(1500.1, 1000)], "--bbox", "1500");
  });

  it("rejects a width just over 1,500 m", () => {
    expectError(["--bbox", bboxArg(1000, 1500.1)], "--bbox", "1500");
  });
});

describe("parseFetchArgs other arguments", () => {
  it("rejects an unknown flag, a missing value and a repeated flag", () => {
    expectError(["--nope", "x"], "--nope");
    expectError(["--name"], "--name", "missing");
    expectError(["--name", "a", "--name", "b"], "--name");
  });

  it("validates --endpoint and --timeout-ms", () => {
    expectError(["--endpoint", "ftp://x"], "--endpoint");
    expectError(["--timeout-ms", "0"], "--timeout-ms");
    expectError(["--timeout-ms", "1.5"], "--timeout-ms");
    const r = parseFetchArgs(["--endpoint", "http://localhost:1/x", "--timeout-ms", "50"]);
    expect(r.ok && r.value.timeoutMs).toBe(50);
  });
});
