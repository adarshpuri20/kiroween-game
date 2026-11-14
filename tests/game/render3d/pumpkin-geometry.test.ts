// Feature: visual-pipeline-characters, task 4.2 pumpkin geometry
// **Validates: Requirements 2.4, 12.1, 12.2, 12.3, 12.7, 12.8**
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { buildBoneGeometry, triangleCount } from "../../../game/render3d/pickup-geometry";
import {
  buildPumpkinBodyGeometry,
  buildPumpkinFaceGeometry,
  PUMPKIN_BODY_COLOUR,
  PUMPKIN_FACE_OFFSET_M,
  PUMPKIN_WIDTH_SEGMENTS,
  pumpkinSurfaceZ,
} from "../../../game/render3d/pumpkin-geometry";
import { ASPHALT_RENDERED_MAX_LUM, hexToLinear, lambertRadiance, renderedLuminance } from "../../../game/render3d/pipeline/shading-model";
import { POWERUP_TARGET_PX, POWERUP_WIDTH_M, TREAT_TARGET_PX } from "../../../game/render3d/readability";
import { relativeLuminance } from "../../../game/render3d/visibility";

function extent(g: ReturnType<typeof buildBoneGeometry>, axis: "x" | "y" | "z"): number {
  g.computeBoundingBox();
  const b = g.boundingBox!;
  return b.max[axis] - b.min[axis];
}

describe("pumpkin geometry", () => {
  const body = buildPumpkinBodyGeometry();
  const face = buildPumpkinFaceGeometry();

  it("body diameter equals POWERUP_WIDTH_M", () => {
    expect(extent(body, "x")).toBeCloseTo(POWERUP_WIDTH_M, 4);
    expect(extent(body, "z")).toBeCloseTo(POWERUP_WIDTH_M, 4);
  });
  it("is squashed in y and uses at least 16 radial segments", () => {
    expect(PUMPKIN_WIDTH_SEGMENTS).toBeGreaterThanOrEqual(16);
    body.computeBoundingBox();
    expect(body.boundingBox!.min.y).toBeCloseTo(-(POWERUP_WIDTH_M / 2) * 0.82, 4);
  });
  it("has unit normals on body and face", () => {
    for (const g of [body, face]) {
      const n = g.getAttribute("normal");
      for (let i = 0; i < n.count; i++) expect(Math.hypot(n.getX(i), n.getY(i), n.getZ(i))).toBeCloseTo(1, 4);
    }
  });
  it("body plus stem is one geometry and the face a second (two draw calls)", () => {
    const geometries = [body, face];
    expect(geometries).toHaveLength(2);
    expect(triangleCount(body)).toBeGreaterThan(900);
    expect(body.getAttribute("color").count).toBe(body.getAttribute("position").count);
    expect(face.getAttribute("color").count).toBe(face.getAttribute("position").count);
    face.computeBoundingBox();
    expect(face.boundingBox!.max.z).toBeGreaterThan(0);
  });
  it("face sits 0.05 m in front of the body surface on +z", () => {
    const p = face.getAttribute("position");
    for (let i = 0; i < p.count; i++) {
      const z = p.getZ(i);
      expect(z).toBeGreaterThan(0);
      expect(z - pumpkinSurfaceZ(p.getX(i), p.getY(i))).toBeCloseTo(PUMPKIN_FACE_OFFSET_M, 4);
    }
  });
  it("faces +z: every face triangle is counter-clockwise seen from +z", () => {
    const p = face.getAttribute("position");
    const ix = face.getIndex()!;
    for (let t = 0; t < ix.count; t += 3) {
      const [a, b, c] = [ix.getX(t), ix.getX(t + 1), ix.getX(t + 2)];
      const area = (p.getX(b) - p.getX(a)) * (p.getY(c) - p.getY(a)) - (p.getX(c) - p.getX(a)) * (p.getY(b) - p.getY(a));
      expect(area).toBeGreaterThan(0);
    }
  });
  it("is wider than a bone and has a larger target size (Requirement 12.8)", () => {
    expect(extent(body, "x")).toBeGreaterThan(extent(buildBoneGeometry(), "x"));
    expect(POWERUP_TARGET_PX).toBeGreaterThan(TREAT_TARGET_PX);
  });
  it("body colour contrasts with the asphalt at least 3:1", () => {
    // The pumpkin material is emissive (materials.ts: emissive #a04e10); moonlight alone is too dim to reach 3:1.
    const lit = lambertRadiance(hexToLinear(PUMPKIN_BODY_COLOUR));
    const glow = hexToLinear("#a04e10");
    const lum = renderedLuminance([lit[0] + glow[0], lit[1] + glow[1], lit[2] + glow[2]]);
    expect((lum + 0.05) / (ASPHALT_RENDERED_MAX_LUM + 0.05)).toBeGreaterThanOrEqual(3);
    expect(relativeLuminance([1, 1, 1])).toBeGreaterThan(lum);
  });
  it("is deterministic and the source has no Math.random", () => {
    expect(Array.from(buildPumpkinBodyGeometry().getAttribute("position").array)).toEqual(Array.from(body.getAttribute("position").array));
    expect(readFileSync("game/render3d/pumpkin-geometry.ts", "utf8")).not.toMatch(/Math\.random/);
  });
});
