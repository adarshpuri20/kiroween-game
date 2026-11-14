import { describe, it, expect } from "vitest";
import * as fc from "fast-check";
import { makeProjection, EARTH_RADIUS_M } from "../../maze/projection";
import { haversineMetres } from "./support/maze-checks";
import { PROP_CONFIG } from "./support/prop-config";

// Feature: maze-core, Property 19: Projection accuracy
// Validates: Requirements 7.1, 7.2, 7.4
//
// Tolerance: 0.5 % relative plus 0.02 m absolute. project() rounds each
// coordinate to 0.01 m, so each point can move by up to 0.005 m per axis
// (about 0.00707 m); two points together can shift the distance by up to
// about 0.0141 m, which the 0.02 m absolute term covers.

const M_PER_DEG = (EARTH_RADIUS_M * Math.PI) / 180;

/** A Bbox with both sides <= 5000 m, plus two fractional positions inside it. */
const scenario = fc.record({
  lat0: fc.double({ min: -70, max: 70, noNaN: true }),
  lon0: fc.double({ min: -179, max: 179, noNaN: true }),
  widthM: fc.double({ min: 20, max: 5000, noNaN: true }),
  heightM: fc.double({ min: 20, max: 5000, noNaN: true }),
  f: fc.tuple(
    fc.double({ min: 0, max: 1, noNaN: true }),
    fc.double({ min: 0, max: 1, noNaN: true }),
    fc.double({ min: 0, max: 1, noNaN: true }),
    fc.double({ min: 0, max: 1, noNaN: true }),
  ),
});

type Scenario = typeof scenario extends fc.Arbitrary<infer T> ? T : never;

function build(s: Scenario) {
  const halfLat = s.heightM / M_PER_DEG / 2;
  const halfLon = s.widthM / (M_PER_DEG * Math.cos((s.lat0 * Math.PI) / 180)) / 2;
  const bbox = {
    south: s.lat0 - halfLat,
    north: s.lat0 + halfLat,
    west: s.lon0 - halfLon,
    east: s.lon0 + halfLon,
  };
  const at = (fx: number, fy: number) => ({
    lat: bbox.south + fy * (bbox.north - bbox.south),
    lon: bbox.west + fx * (bbox.east - bbox.west),
  });
  return { bbox, a: at(s.f[0], s.f[1]), b: at(s.f[2], s.f[3]) };
}

describe("Property 19: Projection accuracy", () => {
  it("Local_Plane distance matches haversine within 0.5% + 0.02 m for points >= 10 m apart", () => {
    fc.assert(
      fc.property(scenario, (s) => {
        const { bbox, a, b } = build(s);
        const truth = haversineMetres(a.lat, a.lon, b.lat, b.lon);
        fc.pre(truth >= 10);
        const p = makeProjection(bbox);
        const pa = p.project(a.lat, a.lon);
        const pb = p.project(b.lat, b.lon);
        const planar = Math.hypot(pa.x - pb.x, pa.y - pb.y);
        expect(Math.abs(planar - truth)).toBeLessThanOrEqual(0.005 * truth + 0.02);
      }),
      PROP_CONFIG,
    );
  });

  it("maps the Bbox centre to (0, 0)", () => {
    fc.assert(
      fc.property(scenario, (s) => {
        const { bbox } = build(s);
        const p = makeProjection(bbox);
        const c = p.project(p.origin.lat, p.origin.lon);
        expect(c.x).toBe(0);
        expect(c.y).toBe(0);
      }),
      PROP_CONFIG,
    );
  });
});
