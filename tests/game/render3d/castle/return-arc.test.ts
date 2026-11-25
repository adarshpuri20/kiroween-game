// characters-feel-world task 2.11 (gate H, Requirements 19.5, 21.1): the rise-first return flight and the leap clear every
// Gaslamp roof by at least 5 m, and the return apex stays on screen. **Validates: Requirements 19.5, 21.1**
import { describe, expect, it } from "vitest";
import {
  driftVariants, fitCameraToPoints, projectToCanvas, slabFitMargins, TILT_DEG,
} from "../../../../game/render3d/camera";
import { leapPosition, RETURN_PROFILE_P, returnPosition } from "../../../../game/render3d/castle/leap-arc";
import { buildScene } from "../../../../game/render3d/scene";
import { toScene } from "../../../../game/render3d/world";
import { gaslampAvailable, gaslampMaze, gaslampName } from "../../../support/gaslamp";
import { gaslampCity } from "../../../support/gaslamp-city";
import { roofTopIndex } from "../../../support/roof-tops";
import { surroundingsTopIndex } from "../../../support/surroundings-tops";
import { buildSurroundings } from "../../../../game/render3d/city/surroundings";

const VIEWPORTS = [
  { width: 1080, height: 1785 }, { width: 1920, height: 1080 }, { width: 1280, height: 720 }, { width: 1536, height: 864 },
] as const;
const MIN_CLEAR_M = 5;
type V = { x: number; y: number; z: number };

describe("returnPosition", () => {
  const a: V = { x: 10, y: 0, z: -40 };
  const b: V = { x: -300, y: 94, z: 20 };
  it("p is 2.3; endpoints are exact; y matches leapPosition; x and z follow t^p", () => {
    expect(RETURN_PROFILE_P).toBe(2.3);
    expect(returnPosition(a, b, 134, 0)).toEqual({ x: 10, y: 0, z: -40 });
    const end = returnPosition(a, b, 134, 1);
    expect(end.x).toBeCloseTo(-300, 9);
    expect(end.y).toBe(94);
    expect(end.z).toBeCloseTo(20, 9);
    for (const t of [0.1, 0.4, 0.7, 0.95]) {
      const r = returnPosition(a, b, 134, t);
      expect(r.y).toBe(leapPosition(a, b, 134, t).y);
      expect(r.x).toBeCloseTo(a.x + (b.x - a.x) * Math.pow(t, 2.3), 9);
      expect(r.z).toBeCloseTo(a.z + (b.z - a.z) * Math.pow(t, 2.3), 9);
    }
  });
  it("rises first: at t = 0.3 less than a third of the way across, but already well above the street", () => {
    const r = returnPosition(a, b, 134, 0.3);
    expect((r.x - a.x) / (b.x - a.x)).toBeLessThan(0.1);
    expect(r.y).toBeGreaterThan(40);
  });
});

describe("Gaslamp flights", () => {
  it(gaslampName("return flight from every junction clears every roof by >= 5 m; apex on screen at four sizes"), () => {
    if (!gaslampAvailable || !gaslampMaze) return;
    const h = buildScene(gaslampMaze, gaslampCity(gaslampMaze));
    if (!h.data.city) throw new Error("Gaslamp scene has no city");
    const cityTop = roofTopIndex(h.data.city);
    const aroundTop = surroundingsTopIndex(buildSurroundings(h.slabBox, h.seed, "high")); // task 5.1: roofs of the surroundings too
    const top = (x: number, z: number): number => Math.max(cityTop(x, z), aroundTop(x, z));
    const { position, leapHeight } = h.castle.placement;
    expect(leapHeight).toBe(134);
    const poses = VIEWPORTS.map((v) => {
      const fit = fitCameraToPoints(h.data.framePoints, v, slabFitMargins(v), TILT_DEG);
      return { v, list: [fit, ...driftVariants(fit)] };
    });
    const ua = Math.sqrt(leapHeight - 0);
    const vb = Math.sqrt(leapHeight - position.y);
    const tStar = ua / (ua + vb);
    let worst = Infinity;
    let overRoof = 0;
    let offScreen = 0;
    const o: V = { x: 0, y: 0, z: 0 };
    for (const j of gaslampMaze.junctions) {
      const s = toScene(j.x, j.y);
      const n = Math.max(40, Math.ceil(Math.hypot(position.x - s.x, position.z - s.z) / 0.75));
      for (let k = 0; k <= n; k++) {
        returnPosition(s, position, leapHeight, k / n, o);
        const r = top(o.x, o.z);
        if (r > -Infinity) { overRoof++; worst = Math.min(worst, o.y - r); }
      }
      const apex = returnPosition(s, position, leapHeight, tStar);
      expect(apex.y).toBeCloseTo(leapHeight, 6);
      for (const { v, list } of poses) {
        for (const pose of list) {
          const q = projectToCanvas(pose, v, apex);
          if (!q || q.x < 0 || q.x > v.width || q.y < 0 || q.y > v.height) offScreen++;
        }
      }
    }
    console.log(`RETURN p ${RETURN_PROFILE_P} P ${leapHeight}: min roof clearance ${worst.toFixed(2)} m over ${overRoof} roof samples, ${gaslampMaze.junctions.length} junction starts; apex off-screen cases ${offScreen}`);
    expect(overRoof).toBeGreaterThan(0);
    expect(worst).toBeGreaterThanOrEqual(MIN_CLEAR_M);
    expect(offScreen).toBe(0);
  });

  it(gaslampName("leap (castle to Den_Entry) clears every roof by >= 5 m wherever it crosses the slab"), () => {
    if (!gaslampAvailable || !gaslampMaze) return;
    const h = buildScene(gaslampMaze, gaslampCity(gaslampMaze));
    if (!h.data.city) throw new Error("Gaslamp scene has no city");
    const cityTop = roofTopIndex(h.data.city);
    const aroundTop = surroundingsTopIndex(buildSurroundings(h.slabBox, h.seed, "high")); // task 5.1
    const top = (x: number, z: number): number => Math.max(cityTop(x, z), aroundTop(x, z));
    const { position, denEntryScene, leapHeight } = h.castle.placement;
    const n = Math.ceil(Math.hypot(denEntryScene.x - position.x, denEntryScene.z - position.z) / 0.25);
    let worst = Infinity;
    const o: V = { x: 0, y: 0, z: 0 };
    for (let k = 0; k <= n; k++) {
      leapPosition(position, denEntryScene, leapHeight, k / n, o);
      const r = top(o.x, o.z);
      if (r > -Infinity) worst = Math.min(worst, o.y - r);
    }
    console.log(`LEAP min roof clearance ${worst} m (Infinity = crosses no roof)`);
    expect(worst).toBeGreaterThanOrEqual(MIN_CLEAR_M);
  });
});
