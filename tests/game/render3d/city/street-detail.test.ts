// visual-city-shape task 12.1: kerbs, sidewalks, junction corners, caps, dashes and crosswalks.
import { describe, expect, it } from "vitest";
import { BAND_B } from "../../../../game/render3d/city/environment-band";
import { KERB_ALBEDO, MARKING_ALBEDO } from "../../../../game/render3d/baked/bake-detail";
import { DetailClass } from "../../../../game/render3d/city/strip";
import { dashRanges } from "../../../../game/render3d/city/street-paint";
import { JUNCTION_CLEAR_M } from "../../../../game/render3d/city/street-junctions";
import { ASPHALT_3D } from "../../../../game/render3d/materials";
import { hexToLinear, renderedValue } from "../../../../game/render3d/pipeline/shading-model";
import { buildStreets, type CorridorLike } from "../../../../game/render3d/streets";
import { buildSceneData } from "../../../../game/render3d/scene-data";
import { gaslampAvailable, gaslampMaze, gaslampName } from "../../../support/gaslamp";

type Poly = [number, number][];
const corridor = (from: number, to: number, polyline: Poly): CorridorLike => ({ from, to, polyline });
const count = (cls: Uint8Array, id: number): number => cls.reduce((n, c) => n + (c === id ? 1 : 0), 0);

/** A T junction at the origin: arms of 100 m east, north and south, and a short 8 m arm west. */
function tJunction(westLength: number): CorridorLike[] {
  return [
    corridor(0, 1, [[0, 0], [100, 0]]),
    corridor(0, 2, [[0, 0], [0, 100]]),
    corridor(0, 3, [[0, 0], [0, -100]]),
    corridor(0, 4, [[0, 0], [-westLength, 0]]),
  ];
}

describe("street detail", () => {
  it("builds every class on a junction: kerb tops, kerb faces, dashes and crosswalks", () => {
    const g = buildStreets(tJunction(100));
    // PORTAL needs a portal end (tests/game/render3d/portal-markers.test.ts); BARRIER needs an End_Cap
    // (tests/game/render3d/end-barrier.test.ts).
    for (const id of Object.values(DetailClass).filter((c) => c !== DetailClass.PORTAL && c !== DetailClass.BARRIER)) expect(count(g.detail.classes, id), `class ${id}`).toBeGreaterThan(0);
    expect(g.detail.classes.length).toBe(g.detail.positions.length / 3);
    for (const i of g.detail.indices) expect(i).toBeLessThan(g.detail.classes.length);
  });

  it("no kerb or sidewalk runs across the carriageway of a crossing street (4-way, trim at least JUNCTION_CLEAR_M)", () => {
    const g = buildStreets([
      corridor(0, 1, [[0, 0], [100, 0]]), corridor(0, 2, [[0, 0], [0, 100]]),
      corridor(0, 3, [[0, 0], [-100, 0]]), corridor(0, 4, [[0, 0], [0, -100]]),
    ]);
    expect(JUNCTION_CLEAR_M).toBe(10);
    const check = (p: Float64Array, cls: Uint8Array | null): void => {
      for (let i = 0; i < p.length / 3; i++) {
        if (cls && cls[i] !== DetailClass.KERB_TOP && cls[i] !== DetailClass.KERB_FACE) continue;
        const m = Math.min(Math.abs(p[i * 3] as number), Math.abs(p[i * 3 + 2] as number));
        expect(m).toBeGreaterThanOrEqual(10.6 - 1e-6);
      }
    };
    check(g.sidewalk.positions, null);
    check(g.detail.positions, g.detail.classes);
    expect(g.sidewalk.indices.length).toBeGreaterThan(0);
  });

  it("crosswalks sit 10 to 12 m out on arms of 12 m or more, and not on shorter arms", () => {
    const long = buildStreets(tJunction(100)).detail.classes;
    const short = buildStreets(tJunction(8)).detail.classes;
    // Three long arms with a crosswalk each; the fourth is 100 m long in the first case, 8 m in the second.
    expect(count(long, DetailClass.CROSSWALK)).toBe(4 * 6 * 4);
    expect(count(short, DetailClass.CROSSWALK)).toBe(3 * 6 * 4);
  });

  it("crosswalk stripes lie 10 to 12 m from the junction", () => {
    const g = buildStreets([corridor(0, 1, [[0, 0], [100, 0]]), corridor(0, 2, [[0, 0], [0, 100]]), corridor(0, 3, [[0, 0], [0, -100]])]);
    const p = g.detail.positions;
    for (let i = 0; i < p.length / 3; i++) {
      if (g.detail.classes[i] !== DetailClass.CROSSWALK) continue;
      const d = Math.hypot(p[i * 3] as number, p[i * 3 + 2] as number);
      expect(d).toBeGreaterThanOrEqual(10 - 1e-6);
      expect(d).toBeLessThanOrEqual(Math.hypot(12, 10.85) + 1e-6);
    }
  });

  it("dashes are 8 m every 14 m and only on stretches over 12 m", () => {
    expect(dashRanges(12)).toEqual([]);
    expect(dashRanges(5)).toEqual([]);
    const r = dashRanges(60);
    for (const [a, b] of r) expect(b - a).toBeCloseTo(8, 9);
    for (let i = 1; i < r.length; i++) expect((r[i] as number[])[0]! - (r[i - 1] as number[])[0]!).toBeCloseTo(14, 9);
    expect(r[0]![0]).toBeGreaterThanOrEqual(0);
    expect(r.at(-1)![1]).toBeLessThanOrEqual(60);
    const none = buildStreets([{ polyline: [[0, 0], [11, 0]] }]);
    expect(count(none.detail.classes, DetailClass.MARKING)).toBe(0);
    const some = buildStreets([{ polyline: [[0, 0], [40, 0]] }]);
    expect(count(some.detail.classes, DetailClass.MARKING)).toBeGreaterThan(0);
  });

  it("a dead end gets a square end cap beyond its last point", () => {
    const g = buildStreets([corridor(0, 1, [[0, 0], [50, 0]]), corridor(1, 2, [[50, 0], [50, 50]]), corridor(1, 3, [[50, 0], [100, 0]]), corridor(1, 4, [[50, 0], [50, -50]])]);
    // The corridor from junction 0 ends at (0, 0): the cap reaches 3 m west of it.
    const p = g.sidewalk.positions;
    let minX = Infinity;
    for (let i = 0; i < p.length; i += 3) minX = Math.min(minX, p[i] as number);
    expect(minX).toBeCloseTo(-3, 9);
  });

  it("the cross-section has kerb top at 0.2 m (10.6 to 12.4 m) and sidewalk at 0.2 m (12.4 to 14 m) on both sides", () => {
    const g = buildStreets([{ polyline: [[0, 0], [100, 0]] }]);
    const zs = new Set<number>();
    const p = g.sidewalk.positions;
    for (let i = 0; i < p.length; i += 3) {
      expect(p[i + 1]).toBeCloseTo(0.2, 9);
      zs.add(Math.round(Math.abs(p[i + 2] as number) * 100) / 100);
    }
    expect([...zs].sort((a, b) => a - b)).toEqual([12.4, 14]);
    const d = g.detail.positions;
    const tops = new Set<number>();
    for (let i = 0; i < d.length / 3; i++) {
      if (g.detail.classes[i] === DetailClass.KERB_TOP) tops.add(Math.round(Math.abs(d[i * 3 + 2] as number) * 100) / 100);
      if (g.detail.classes[i] === DetailClass.KERB_FACE) expect(Math.abs(d[i * 3 + 2] as number)).toBeCloseTo(10.6, 9);
    }
    expect([...tops].sort((a, b) => a - b)).toEqual([10.6, 12.4]);
  });

  it("is deterministic", () => {
    const a = buildStreets(tJunction(30));
    const b = buildStreets(tJunction(30));
    expect(Array.from(a.detail.positions)).toEqual(Array.from(b.detail.positions));
    expect(Array.from(a.sidewalk.indices)).toEqual(Array.from(b.sidewalk.indices));
  });

  it("kerb albedo renders inside Band B and above the asphalt; markings are brighter and are not environment", () => {
    const kerb = renderedValue(hexToLinear(KERB_ALBEDO), 1);
    const asphalt = renderedValue(hexToLinear(ASPHALT_3D), 1);
    expect(kerb).toBeGreaterThanOrEqual(BAND_B.kerbWalk.min);
    expect(kerb).toBeLessThanOrEqual(BAND_B.kerbWalk.max);
    expect(asphalt).toBeGreaterThanOrEqual(BAND_B.asphalt.min);
    expect(asphalt).toBeLessThanOrEqual(BAND_B.asphalt.max);
    expect(kerb / asphalt).toBeGreaterThanOrEqual(1.3);
    expect(renderedValue(hexToLinear(MARKING_ALBEDO), 1)).toBeGreaterThan(kerb);
  });

  it(gaslampName("Gaslamp: street triangles are reported and every class is present"), () => {
    if (!gaslampAvailable || !gaslampMaze) return;
    const s = buildSceneData(gaslampMaze).streets;
    const tris = (r: { indices: Uint32Array }): number => r.indices.length / 3;
    // eslint-disable-next-line no-console
    console.log(`STREET-TRIS asphalt=${tris(s.asphalt)} sidewalk=${tris(s.sidewalk)} detail=${tris(s.detail)}`);
    // Old: every class. Gaslamp has no End_Cap (generator 1.2.0), so BARRIER is absent here by design.
    for (const id of Object.values(DetailClass).filter((c) => c !== DetailClass.BARRIER)) expect(count(s.detail.classes, id)).toBeGreaterThan(0);
    expect(count(s.detail.classes, DetailClass.BARRIER)).toBe(0);
    for (const v of s.detail.positions) expect(Number.isFinite(v)).toBe(true);
  });
});
