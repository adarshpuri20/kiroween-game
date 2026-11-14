import { describe, expect, it } from "vitest";
import { EARTH_RADIUS_M, makeProjection, round2, round3, toMm } from "../../maze/projection";

const bbox = { south: 32.70, west: -117.17, north: 32.72, east: -117.15 };

describe("projection", () => {
  it("maps the bbox centre to (0, 0) and reports the origin", () => {
    const p = makeProjection(bbox);
    expect(p.origin.lat).toBeCloseTo(32.71, 10);
    expect(p.origin.lon).toBeCloseTo(-117.16, 10);
    const { x, y } = p.project(p.origin.lat, p.origin.lon);
    expect(Object.is(x, 0)).toBe(true);
    expect(Object.is(y, 0)).toBe(true);
  });

  it("projects one degree of latitude to about 111 km north", () => {
    const p = makeProjection(bbox);
    const { y } = p.project(p.origin.lat + 1, p.origin.lon);
    expect(y).toBe(round2((EARTH_RADIUS_M * Math.PI) / 180));
  });

  it("rounds projected coordinates to 0.01 m", () => {
    const p = makeProjection(bbox);
    const { x, y } = p.project(32.7123456, -117.1587654);
    expect(Math.round(x * 100)).toBeCloseTo(x * 100, 6);
    expect(Math.round(y * 100)).toBeCloseTo(y * 100, 6);
  });

  it("unproject inverts project within rounding error", () => {
    const p = makeProjection(bbox);
    const { x, y } = p.project(32.7123, -117.1587);
    const back = p.unproject(x, y);
    expect(back.lat).toBeCloseTo(32.7123, 6);
    expect(back.lon).toBeCloseTo(-117.1587, 6);
  });

  it("round2 rounds to 0.01 and normalises -0", () => {
    expect(round2(1.234)).toBe(1.23);
    expect(round2(1.236)).toBe(1.24);
    expect(Object.is(round2(-0.001), 0)).toBe(true);
    expect(Object.is(round2(-0), 0)).toBe(true);
  });

  it("round3 rounds to 0.001 and normalises -0", () => {
    expect(round3(1.2344)).toBe(1.234);
    expect(round3(1.2346)).toBe(1.235);
    expect(Object.is(round3(-0.0004), 0)).toBe(true);
  });

  it("toMm gives integer millimetres and normalises -0", () => {
    expect(toMm(1.2344)).toBe(1234);
    expect(toMm(-2.5)).toBe(-2500);
    expect(Object.is(toMm(-0.0004), 0)).toBe(true);
  });
});
