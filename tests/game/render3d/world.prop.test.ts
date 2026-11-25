// Feature: render-3d, Property 2: World mapping round trip
// **Validates: Requirements 4.1, 4.2, 14.3**
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { Color, type Mesh, MeshLambertMaterial } from "three";
import { fitCamera, RENDER3D_MARGIN, TILT_DEG } from "../../../game/render3d/camera";
import { NIGHT_BACKGROUND_COLOUR } from "../../../game/render3d/materials";
import { hash32, mulberry32 } from "../../../game/render3d/prng";
import { buildScene, disposeScene } from "../../../game/render3d/scene";
import { SKY_RADIUS } from "../../../game/render3d/scene-world";
import { buildSyntheticMaze, syntheticParamsArb } from "../../support/synthetic-maze";
import { toLocal, toScene } from "../../../game/render3d/world";
import { propConfig } from "../../support/prop-config";

describe("world mapping", () => {
  it("Property 2: toLocal(toScene(x, y, h)) equals (x, y); z = -y, x = x", () => {
    const coord = fc.double({ min: -1e5, max: 1e5, noNaN: true });
    fc.assert(
      fc.property(coord, coord, coord, (x, y, h) => {
        const s = toScene(x, y, h);
        const l = toLocal(s);
        return (
          Math.abs(l.x - x) <= 1e-9 && Math.abs(l.y - y) <= 1e-9 && s.z === -y + 0 && s.x === x && s.y === h
        );
      }),
      propConfig("world round trip"),
    );
  });

  it("toScene defaults height to 0", () => {
    expect(toScene(3, 4)).toEqual({ x: 3, y: 0, z: -4 });
  });
});

describe("sky and ground", () => {
  const SIZES = [
    { width: 720, height: 1280 }, // 9:16
    { width: 1280, height: 720 }, // 16:9
    { width: 1680, height: 720 }, // 21:9
  ];

  // Feature: render-3d-readability, Property 12: No sky underside
  // **Validates: Requirements 6.1, 6.2, 6.3, 9.12**
  it("Property 12: no sky vertex below y = 0, background equals ground, edge rays point below the horizon", () => {
    fc.assert(
      fc.property(syntheticParamsArb, (params) => {
        const handle = buildScene(buildSyntheticMaze(params));
        try {
        const sky = handle.scene.getObjectByName("sky")!;
        // Task 17.4: the dome is gone; the backdrop is one clip-space triangle with no world geometry to check.
        expect(sky.getObjectByName("skyDome")).toBeUndefined();
        expect(sky.getObjectByName("skyBackdrop")).toBeDefined();

        const ground = handle.scene.getObjectByName("deck") as Mesh;
        // Task 6.1: the ground is a lit Lambert material that reads its baked colour from vertex colours.
        const mat = ground.material as MeshLambertMaterial;
        expect(mat).toBeInstanceOf(MeshLambertMaterial);
        expect(mat.fog).toBe(false);
        expect(mat.vertexColors).toBe(true);
        expect(mat.color.getHexString()).toBe("ffffff");
        expect(ground.geometry.getAttribute("color")).toBeDefined();
        expect((handle.scene.background as Color).getHexString()).toBe(new Color(NIGHT_BACKGROUND_COLOUR).getHexString());
        const e = handle.data.extent;
        // Task 9.2: the plate is gone. The deck follows the outline, so it is far smaller than the sky rim.
        expect(ground.scale.toArray()).toEqual([1, 1, 1]);
        ground.geometry.computeBoundingBox();
        const bb = ground.geometry.boundingBox!;
        expect(bb.max.x - bb.min.x).toBeLessThan(e.maxX - e.minX + 4 * SKY_RADIUS);

        expect(sky.getObjectByName("moon")).toBeDefined();
        expect(sky.getObjectByName("stars")).toBeDefined();

        for (const size of SIZES) {
          const pose = fitCamera(e, size, RENDER3D_MARGIN, TILT_DEG);
          const t = (pose.tiltDeg * Math.PI) / 180;
          const th = Math.tan((pose.fovDeg * Math.PI) / 360);
          const aspect = size.width / size.height;
          // Camera basis at zero yaw: forward (0,-cos t,-sin t), up (0, sin t, -cos t), right (1,0,0).
          for (const nx of [-1, 0, 1]) {
            for (const ny of [-1, 0, 1]) {
              const dir = {
                x: nx * th * aspect,
                y: -Math.cos(t) + ny * th * Math.sin(t),
                z: -Math.sin(t) - ny * th * Math.cos(t),
              };
              expect(dir.y).toBeLessThan(0);
            }
          }
        }
        } finally {
          disposeScene(handle);
        }
      }),
      propConfig("sky no underside"),
    );
  });
});

describe("prng", () => {
  it("mulberry32 is deterministic, in [0, 1), and matches known values", () => {
    const a = mulberry32(12345);
    const b = mulberry32(12345);
    const seqA = [a(), a(), a(), a()];
    const seqB = [b(), b(), b(), b()];
    expect(seqA).toEqual(seqB);
    for (const v of seqA) {
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeLessThan(1);
    }
    expect(seqA[0]).toBeCloseTo(0.9797282677609473, 12);
  });

  it("mulberry32 differs across seeds", () => {
    expect(mulberry32(1)()).not.toBe(mulberry32(2)());
  });

  it("hash32 is deterministic, unsigned 32-bit, and matches known values", () => {
    expect(hash32(1, 2)).toBe(hash32(1, 2));
    expect(hash32(1, 2)).not.toBe(hash32(2, 1));
    const pairs: Array<[number, number]> = [[0, 0], [-1, 5], [2 ** 31, 7]];
    for (const [a, b] of pairs) {
      const h = hash32(a, b);
      expect(Number.isInteger(h)).toBe(true);
      expect(h).toBeGreaterThanOrEqual(0);
      expect(h).toBeLessThan(2 ** 32);
    }
    expect(hash32(0, 0)).toBe(0);
  });
});
