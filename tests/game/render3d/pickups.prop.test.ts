// Feature: render-3d, Property 11: Pickup visibility
// **Validates: Requirements 8.1, 8.2, 8.4, 8.5, 8.6, 8.7**
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { Matrix4, Vector3 } from "three";
import { createMaterials } from "../../../game/render3d/materials";
import { createPickupMeshes, markPickupsDirty, updatePickups } from "../../../game/render3d/pickup-meshes";
import { PUMPKIN_HOVER_M, TREAT_HOVER_M } from "../../../game/render3d/pickup-motion";
import { AO, BLOOM, MAIN, PROXY } from "../../../game/render3d/pipeline/layers";
import { buildScene } from "../../../game/render3d/scene";
import { countScene } from "../../../game/render3d/scene-stats";
import { actorScaleFactor, discDiameter } from "../../../game/render3d/readability";
import { WOODY_FOOTPRINT_M } from "../../../game/render3d/characters/woody";
import { WOODY_HEIGHT } from "../../../game/render3d/actors";
import {
  applyVisibility,
  PUMPKIN_GLOW_CONSTANT,
  pumpkinGlow,
  powerUpPulseScale,
  visiblePowerUpIndices,
  visibleTreatIndices,
} from "../../../game/render3d/pickups";
import { fitCamera, projectToCanvas, RENDER3D_MARGIN, TILT_DEG } from "../../../game/render3d/camera";
import {
  pickupScale,
  POWERUP_TARGET_PX,
  POWERUP_WIDTH_M,
  TREAT_TARGET_PX,
  TREAT_WIDTH_M,
} from "../../../game/render3d/readability";
import { SIDEWALK_WIDTH, STREET_WIDTH } from "../../../game/render3d/streets";
import { mazeExtent } from "../../../game/render/extent";
import { gaslampAvailable, gaslampMaze, gaslampName } from "../../support/gaslamp";
import { propConfig } from "../../support/prop-config";

describe("pickups", () => {
  it("Property 11: visible indices are exactly the false entries", () => {
    const flags = fc.array(fc.boolean(), { maxLength: 200 });
    fc.assert(
      fc.property(flags, flags, (eaten, taken) => {
        const expectIds = (a: boolean[]) => a.flatMap((v, i) => (v ? [] : [i]));
        const t = visibleTreatIndices(eaten);
        const p = visiblePowerUpIndices(taken);
        const count = { value: -1 };
        applyVisibility(count, t);
        return (
          Array.from(t).join() === expectIds(eaten).join() &&
          Array.from(p).join() === expectIds(taken).join() &&
          count.value === eaten.filter((v) => !v).length
        );
      }),
      propConfig("pickup visibility"),
    );
  });

  it("a fresh round shows every item", () => {
    const ids = visibleTreatIndices([false, false, false]);
    expect(Array.from(ids)).toEqual([0, 1, 2]);
    expect(visiblePowerUpIndices([false, false]).length).toBe(2);
  });

  it("an eaten item disappears", () => {
    expect(Array.from(visibleTreatIndices([false, true, false]))).toEqual([0, 2]);
  });

  it.skipIf(!gaslampAvailable)(gaslampName("Property 10: pickup size is pure and reaches the pixel target"), () => {
    if (gaslampMaze === null) return;
    const canvas = { width: 1280, height: 720 };
    const e = mazeExtent(gaslampMaze);
    const pad = STREET_WIDTH / 2 + SIDEWALK_WIDTH;
    const ext = { minX: e.minX - pad, minY: e.minY - pad, maxX: e.maxX + pad, maxY: e.maxY + pad };
    const pose = fitCamera(ext, canvas, RENDER3D_MARGIN, TILT_DEG);
    const cases = [
      { w: TREAT_WIDTH_M, target: TREAT_TARGET_PX, min: 6, y: 1.6 },
      { w: POWERUP_WIDTH_M, target: POWERUP_TARGET_PX, min: 14, y: 2.4 },
    ];
    fc.assert(
      fc.property(fc.double({ min: 0, max: 1, noNaN: true }), fc.double({ min: 0, max: 1, noNaN: true }), (u, v) => {
        const x = e.minX + u * (e.maxX - e.minX);
        const z = -(e.minY + v * (e.maxY - e.minY));
        for (const c of cases) {
          const k = pickupScale(pose, canvas, ext, c.w, c.target);
          if (k !== pickupScale(pose, canvas, ext, c.w, c.target)) return false;
          const half = (c.w * k) / 2;
          const a = projectToCanvas(pose, canvas, { x: x - half, y: c.y * k, z });
          const b = projectToCanvas(pose, canvas, { x: x + half, y: c.y * k, z });
          if (!a || !b || Math.abs(b.x - a.x) < c.min) return false;
        }
        return true;
      }),
      propConfig("pickup size"),
    );
  });

  it("Property 11: pulse is exactly 1 with Reduce_Motion and varies within 1..1.12 otherwise", () => {
    const seen = new Set<number>();
    for (let tick = 0; tick < 200; tick++) {
      expect(powerUpPulseScale(tick, true)).toBe(1);
      const s = powerUpPulseScale(tick, false);
      expect(s).toBeGreaterThanOrEqual(1);
      expect(s).toBeLessThanOrEqual(1.12);
      seen.add(s);
    }
    expect(seen.size).toBeGreaterThanOrEqual(2);
  });

  it("pumpkinGlow is constant under Reduce_Motion and within 0.8..1 otherwise", () => {
    for (let tick = 0; tick < 400; tick += 3) {
      expect(pumpkinGlow(tick, true)).toBe(PUMPKIN_GLOW_CONSTANT);
      const g = pumpkinGlow(tick, false);
      expect(g).toBeGreaterThanOrEqual(0.8);
      expect(g).toBeLessThanOrEqual(1);
    }
    expect(pumpkinGlow(0, false)).not.toBe(pumpkinGlow(20, false));
  });

  it("pulse scale is 1 when Reduce_Motion is on and within 1..1.12 otherwise", () => {
    for (let tick = 0; tick < 400; tick += 7) {
      expect(powerUpPulseScale(tick, true)).toBe(1);
      const s = powerUpPulseScale(tick, false);
      expect(s).toBeGreaterThanOrEqual(1);
      expect(s).toBeLessThanOrEqual(1.12);
    }
    expect(powerUpPulseScale(0, false)).toBeCloseTo(1.06, 12);
    expect(powerUpPulseScale(15 * (Math.PI / 2), false)).toBeCloseTo(1.12, 12);
  });
});

// Feature: visual-pipeline-characters, Property 6: Pickup instances match what is not eaten
// **Validates: Requirements 11.7, 12.6**
const bases = (n: number) => Array.from({ length: n }, (_, i) => ({ x: i * 10 + 1, y: 0, z: -i * 7 - 2 }));
const readXZ = (mesh: { getMatrixAt(i: number, m: Matrix4): void }, k: number): Vector3 => {
  const m = new Matrix4();
  mesh.getMatrixAt(k, m);
  return new Vector3().setFromMatrixPosition(m);
};

describe("Property 6: pickup instances match what is not eaten", () => {
  it("counts and positions follow the flags, in order, and the proxy and face share the buffers", () => {
    const flags = fc.array(fc.boolean(), { minLength: 1, maxLength: 60 });
    fc.assert(
      fc.property(flags, flags, fc.boolean(), fc.nat(500), (eaten, taken, rm, tick) => {
        const m = createMaterials();
        const set = createPickupMeshes(bases(eaten.length), bases(taken.length), m);
        updatePickups(set, eaten, eaten.filter((e) => !e).length, taken, tick, rm, 1, 1);
        const keep = (a: boolean[]) => a.flatMap((v, i) => (v ? [] : [i]));
        const te = keep(eaten);
        const pe = keep(taken);
        if (set.treats.mesh.count !== te.length || set.treatProxy.count !== te.length) return false;
        if (set.powerUps.mesh.count !== pe.length || set.powerUpFace.count !== pe.length) return false;
        if (set.treatProxy.instanceMatrix !== set.treats.mesh.instanceMatrix) return false;
        if (set.treatAoProxy.instanceMatrix !== set.treats.mesh.instanceMatrix) return false;
        if (set.treatAoProxy.count !== te.length) return false;
        if (set.powerUpFace.instanceMatrix !== set.powerUps.mesh.instanceMatrix) return false;
        const tb = bases(eaten.length);
        const pb = bases(taken.length);
        return (
          te.every((id, k) => readXZ(set.treats.mesh, k).x === tb[id]!.x && readXZ(set.treats.mesh, k).z === tb[id]!.z) &&
          pe.every((id, k) => readXZ(set.powerUps.mesh, k).x === pb[id]!.x && readXZ(set.powerUps.mesh, k).z === pb[id]!.z)
        );
      }),
      propConfig("pickup instances"),
    );
  });

  it("eaten treats are removed in order and the rest keep their order", () => {
    const set = createPickupMeshes(bases(4), bases(1), createMaterials());
    updatePickups(set, [false, true, false, true], 2, [false], 0, true);
    expect(set.treats.mesh.count).toBe(2);
    expect(readXZ(set.treats.mesh, 0).x).toBe(1);
    expect(readXZ(set.treats.mesh, 1).x).toBe(21);
  });

  it("Reduce_Motion: fixed hover, no rewrite until the eaten set or scale changes; otherwise bobs every frame", () => {
    const set = createPickupMeshes(bases(3), bases(1), createMaterials());
    const eaten = [false, false, false];
    const taken = [false];
    updatePickups(set, eaten, 3, taken, 0, true, 2, 3);
    expect(readXZ(set.treats.mesh, 0).y).toBeCloseTo(TREAT_HOVER_M * 2, 5); // Float32 buffer
    expect(readXZ(set.powerUps.mesh, 0).y).toBeCloseTo(PUMPKIN_HOVER_M * 3, 5);
    const v = set.treats.mesh.instanceMatrix.version;
    updatePickups(set, eaten, 3, taken, 40, true, 2, 3);
    expect(set.treats.mesh.instanceMatrix.version).toBe(v);
    updatePickups(set, eaten, 3, taken, 40, true, 2.5, 3);
    expect(set.treats.mesh.instanceMatrix.version).toBeGreaterThan(v);
    markPickupsDirty(set);
    const v2 = set.treats.mesh.instanceMatrix.version;
    updatePickups(set, eaten, 3, taken, 40, true, 2.5, 3);
    expect(set.treats.mesh.instanceMatrix.version).toBeGreaterThan(v2);
    updatePickups(set, eaten, 3, taken, 41, false, 2.5, 3);
    const v3 = set.treats.mesh.instanceMatrix.version;
    updatePickups(set, eaten, 3, taken, 55, false, 2.5, 3);
    expect(set.treats.mesh.instanceMatrix.version).toBeGreaterThan(v3);
    expect(Math.abs(readXZ(set.treats.mesh, 0).y - TREAT_HOVER_M * 2.5)).toBeLessThanOrEqual(0.3 * 2.5 + 1e-9);
  });

  it("layers: bone on MAIN, proxy never on MAIN, pumpkin body MAIN|AO, face MAIN|BLOOM", () => {
    const set = createPickupMeshes(bases(2), bases(1), createMaterials());
    expect(set.treats.mesh.layers.mask).toBe(MAIN);
    expect(set.treatProxy.layers.mask).toBe(BLOOM | PROXY);
    expect(set.treatProxy.layers.mask & MAIN).toBe(0);
    expect(set.treatAoProxy.layers.mask).toBe(AO | PROXY);
    expect(set.treatAoProxy.layers.mask & (MAIN | BLOOM)).toBe(0);
    expect(set.powerUps.mesh.layers.mask).toBe(MAIN | AO);
    expect(set.powerUpFace.layers.mask).toBe(MAIN | BLOOM);
  });

  it("treat material is the specified bone material", () => {
    const m = createMaterials();
    expect(m.treat.color.getHexString()).toBe("fff3d6");
    expect(m.treat.emissive.getHexString()).toBe("6b6250");
    expect(m.treat.fog).toBe(false);
    expect(m.pumpkin.emissive.getHexString()).toBe("a04e10");
  });

  it.skipIf(!gaslampAvailable)(gaslampName("scene: one bone call, at most two pumpkin calls, proxy not counted, no flat dot treat"), () => {
    if (gaslampMaze === null) return;
    const h = buildScene(gaslampMaze);
    const stats = (name: string) => countScene(h.scene.getObjectByName(name)!).drawCalls;
    expect(stats("treats")).toBe(1);
    expect(stats("powerUps") + stats("powerUpFace")).toBeLessThanOrEqual(2);
    expect(stats("treatProxy")).toBe(0);
    expect(stats("treatAoProxy")).toBe(0);
    expect(h.props.treatAoProxy.instanceMatrix).toBe(h.props.treats.mesh.instanceMatrix);
    expect(h.props.treatProxy.count).toBe(h.props.treats.mesh.count);
    expect(h.props.treats.mesh.instanceMatrix).toBe(h.props.treatProxy.instanceMatrix);
    // Treats are bones: 288 triangles each, far more than any flat dot.
    expect(countScene(h.props.treats.mesh).triangles / Math.max(h.props.treats.mesh.count, 1)).toBeGreaterThan(100);
  });

  const FIVE = [[1280, 720], [1920, 1080], [1080, 1729], [1536, 864], [1920, 1080]] as const;
  for (const [w, hgt] of FIVE) {
    it.skipIf(!gaslampAvailable)(gaslampName(`pickups stay smaller than a street and an actor disc at ${w}x${hgt}`), () => {
      if (gaslampMaze === null) return;
      const canvas = { width: w, height: hgt };
      const e = mazeExtent(gaslampMaze);
      const pad = STREET_WIDTH / 2 + SIDEWALK_WIDTH;
      const ext = { minX: e.minX - pad, minY: e.minY - pad, maxX: e.maxX + pad, maxY: e.maxY + pad };
      const pose = fitCamera(ext, canvas, RENDER3D_MARGIN, TILT_DEG);
      const tk = pickupScale(pose, canvas, ext, TREAT_WIDTH_M, TREAT_TARGET_PX);
      const pk = pickupScale(pose, canvas, ext, POWERUP_WIDTH_M, POWERUP_TARGET_PX);
      // Street: a pickup is narrower than the 22 m carriageway, so it never covers it across.
      expect(TREAT_WIDTH_M * tk).toBeLessThan(STREET_WIDTH);
      expect(POWERUP_WIDTH_M * pk * 1.12).toBeLessThan(STREET_WIDTH);
      // Actor disc: narrower than the disc under an actor standing at the same place.
      for (const [x, z] of [[e.minX, -e.minY], [e.maxX, -e.minY], [e.minX, -e.maxY], [e.maxX, -e.maxY]] as const) {
        const disc = discDiameter(WOODY_FOOTPRINT_M, actorScaleFactor(pose, canvas, x, z, WOODY_HEIGHT, WOODY_FOOTPRINT_M));
        expect(POWERUP_WIDTH_M * pk * 1.12).toBeLessThan(disc);
        expect(TREAT_WIDTH_M * tk).toBeLessThan(disc);
      }
    });
  }
});
