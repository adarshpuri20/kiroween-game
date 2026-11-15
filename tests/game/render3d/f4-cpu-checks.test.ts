// Task 10.3: F4 CPU checks H1 to H5 (design.md, "F4 investigation approach") and the wall checks.
// **Validates: Requirements 7.7, 11.2, 11.3, 11.4, 11.6, 12.4, 12.5**
import { Matrix4, Sphere, Vector3 } from "three";
import type { InstancedMesh, Mesh } from "three";
import { describe, expect, it } from "vitest";
import { fitCameraToPoints, projectToCanvas, slabFitMargins, TILT_DEG, type CameraPose } from "../../../game/render3d/camera";
import { BLOOM, OCCLUDER } from "../../../game/render3d/pipeline/layers";
import { buildScene } from "../../../game/render3d/scene";
import { DetailClass } from "../../../game/render3d/city/strip";
import { DASH_WIDTH_M } from "../../../game/render3d/city/street-paint";
import { CLASS_ID } from "../../../game/render3d/frame-check/classes";
import { discCoverage, dashShareUncovered, projectedDetail, quadsOfClass } from "../../../game/render3d/frame-check/project-detail";
import { F4_MIN_DETAIL_PIXELS_1080, F4_REFERENCE_AREA, FC4_MAX_BLOOM_SHARE, MIN_CLASS_PIXELS } from "../../../game/render3d/frame-check/thresholds";
import { POOL_RADIUS_M } from "../../../game/render3d/lamp-pools";
import { TREAT_WIDTH_M } from "../../../game/render3d/readability";
import { buildSceneData } from "../../../game/render3d/scene-data";
import { gaslampAvailable, gaslampMaze, gaslampName } from "../../support/gaslamp";
import { gaslampCity } from "../../support/gaslamp-city";

const VIEWPORTS = [{ width: 1536, height: 864 }, { width: 1920, height: 1080 }] as const;
const data = gaslampAvailable && gaslampMaze ? buildSceneData(gaslampMaze, gaslampCity(gaslampMaze)) : null;
const minDetail = (w: number, h: number): number => Math.max(1, Math.round((F4_MIN_DETAIL_PIXELS_1080 * w * h) / F4_REFERENCE_AREA));

const scene = gaslampAvailable && gaslampMaze ? buildScene(gaslampMaze, gaslampCity(gaslampMaze)) : null;
if (scene) scene.scene.updateMatrixWorld(true);

/** Projected screen area (px^2) of the south-facing wall triangles (normal z > 0.5). Estimate: no occlusion. */
function southWallPixels(vp: { width: number; height: number }, pose: CameraPose): number {
  const mesh = scene!.scene.getObjectByName("walls") as Mesh;
  const pos = mesh.geometry.getAttribute("position");
  const idx = mesh.geometry.getIndex()!;
  const P = (i: number) => projectToCanvas(pose, vp, { x: pos.getX(i), y: pos.getY(i), z: pos.getZ(i) });
  let area = 0;
  for (let t = 0; t < idx.count; t += 3) {
    const a = idx.getX(t), b = idx.getX(t + 1), c = idx.getX(t + 2);
    const A = P(a), B = P(b), C = P(c);
    if (!A || !B || !C) continue;
    // Triangle normal from the cross product of two edges; south is +z.
    const ex1 = pos.getX(b) - pos.getX(a), ey1 = pos.getY(b) - pos.getY(a), ez1 = pos.getZ(b) - pos.getZ(a);
    const ex2 = pos.getX(c) - pos.getX(a), ey2 = pos.getY(c) - pos.getY(a), ez2 = pos.getZ(c) - pos.getZ(a);
    const cx = ey1 * ez2 - ez1 * ey2, cy = ez1 * ex2 - ex1 * ez2, cz = ex1 * ey2 - ey1 * ex2;
    const len = Math.hypot(cx, cy, cz);
    if (len < 1e-9 || cz / len <= 0.5) continue;
    area += Math.abs((B.x - A.x) * (C.y - A.y) - (C.x - A.x) * (B.y - A.y)) / 2;
  }
  return area;
}

/** Upper-ish estimate of the Bloom_Set share: projected bounding disc of every emitter instance over the frame area. */
function bloomShare(vp: { width: number; height: number }, pose: CameraPose): number {
  const sphere = new Sphere();
  const m = new Matrix4();
  const c = new Vector3();
  let px = 0;
  scene!.scene.traverse((o) => {
    const mesh = o as Mesh;
    if (!mesh.isMesh || !o.visible || (o.layers.mask & BLOOM) === 0 || (o.layers.mask & OCCLUDER) !== 0) return;
    if (!mesh.geometry.boundingSphere) mesh.geometry.computeBoundingSphere();
    const count = (mesh as InstancedMesh).isInstancedMesh ? (mesh as InstancedMesh).count : 1;
    for (let k = 0; k < count; k++) {
      if ((mesh as InstancedMesh).isInstancedMesh) (mesh as InstancedMesh).getMatrixAt(k, m); else m.identity();
      m.premultiply(mesh.matrixWorld);
      sphere.copy(mesh.geometry.boundingSphere!).applyMatrix4(m);
      c.copy(sphere.center);
      const p = projectToCanvas(pose, vp, { x: c.x, y: c.y, z: c.z });
      if (!p) continue;
      const depth = Math.hypot(c.x - pose.position.x, c.y - pose.position.y, c.z - pose.position.z);
      const ppm = vp.height / (2 * Math.tan((pose.fovDeg * Math.PI) / 360) * depth);
      px += Math.PI * (sphere.radius * ppm) ** 2;
    }
  });
  return px / (vp.width * vp.height);
}

describe("F4 CPU checks", () => {
  it(gaslampName("walls: south-facing wall area is at least 5 x MIN_CLASS_PIXELS and the Bloom_Set share at most 0.02"), () => {
    if (!scene || !data) return;
    for (const vp of VIEWPORTS) {
      const pose = fitCameraToPoints(data.framePoints, vp, slabFitMargins(vp), TILT_DEG);
      const wall = southWallPixels(vp, pose);
      const share = bloomShare(vp, pose);
      console.log(`WALLS ${vp.width}x${vp.height} southWallPx ${Math.round(wall)} bloomShare ${share.toFixed(4)}`);
      expect(wall).toBeGreaterThanOrEqual(5 * MIN_CLASS_PIXELS);
      expect(share).toBeLessThanOrEqual(FC4_MAX_BLOOM_SHARE);
    }
  });

  it(gaslampName("H5: class array length equals the vertex count and both detail classes are present"), () => {
    if (!data) return;
    const d = data.streets.detail;
    expect(d.classes.length).toBe(d.positions.length / 3);
    expect(quadsOfClass(d, DetailClass.MARKING).length).toBeGreaterThan(0);
    expect(quadsOfClass(d, DetailClass.CROSSWALK).length).toBeGreaterThan(0);
    // The ID frame maps these classes to the report classes.
    expect(CLASS_ID.laneMarking).not.toBe(CLASS_ID.crosswalk);
  });

  it(gaslampName("H2: projected clean pixels of dashes and crosswalks at each test viewport"), () => {
    if (!data) return;
    for (const vp of VIEWPORTS) {
      const pose = fitCameraToPoints(data.framePoints, vp, slabFitMargins(vp), TILT_DEG);
      const e = projectedDetail(vp, pose, data.streets.detail);
      console.log(`H2 ${vp.width}x${vp.height} need ${minDetail(vp.width, vp.height)} ${JSON.stringify(e)}`);
      const need = minDetail(vp.width, vp.height);
      expect(e.laneQuads).toBeGreaterThan(0);
      expect(e.laneCleanPixels).toBeGreaterThanOrEqual(2 * need);
      // Crosswalks are judged on the pixels outside the lamp pools only when the hook keeps pools in the frame;
      // the hook counts F4 without pools (H1), so the whole estimate applies.
      expect(e.crosswalkCleanPixels).toBeGreaterThanOrEqual(need);
    }
  });

  it(gaslampName("H3: at least 35% of the dash length is clear of treats"), () => {
    if (!data || !gaslampMaze) return;
    const share = dashShareUncovered(data.streets.detail, data.treats, TREAT_WIDTH_M);
    console.log(`H3 uncovered dash share ${share.toFixed(3)}`);
    expect(share).toBeGreaterThanOrEqual(0.35);
  });

  it(gaslampName("H1: lamp pool discs cover crosswalks and dashes"), () => {
    if (!data) return;
    const cross = discCoverage(data.streets.detail, DetailClass.CROSSWALK, data.lamps, POOL_RADIUS_M);
    const lane = discCoverage(data.streets.detail, DetailClass.MARKING, data.lamps, POOL_RADIUS_M);
    console.log(`H1 crosswalk covered ${cross.toFixed(3)} lane covered ${lane.toFixed(3)} dashWidth ${DASH_WIDTH_M}`);
    // Confirmed: a pool disc hides most crosswalk area in the flat ID frame, so F4 counts without pools.
    expect(cross).toBeGreaterThan(0.5);
    expect(lane).toBeLessThan(0.5);
    expect(DASH_WIDTH_M).toBe(2);
  });
});
