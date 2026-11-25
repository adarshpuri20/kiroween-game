// Task 2.8: castle and surroundings merged into one mesh, one draw call.
import { BoxGeometry } from "three";
import { describe, expect, it } from "vitest";
import { buildCastleAndSurroundings, CASTLE_RENDER_ORDER } from "../../../../game/render3d/castle/castle-and-surroundings";
import { buildCastle, castleTriangles } from "../../../../game/render3d/castle/castle-mesh";
import { paintGradient } from "../../../../game/render3d/castle/castle-palette";
import { MAIN } from "../../../../game/render3d/pipeline/layers";
import { countScene } from "../../../../game/render3d/scene-stats";

describe("buildCastleAndSurroundings", () => {
  it("with null surroundings is the castle alone: one MAIN-only mesh, one draw call", () => {
    const { geometry } = buildCastle(3);
    const tris = castleTriangles(geometry);
    const mesh = buildCastleAndSurroundings(geometry, null);
    expect(mesh.name).toBe("castle");
    expect(mesh.layers.mask).toBe(MAIN);
    expect(mesh.renderOrder).toBe(CASTLE_RENDER_ORDER);
    expect(mesh.castShadow).toBe(false);
    expect(castleTriangles(mesh.geometry)).toBe(tris);
    expect(countScene(mesh).drawCalls).toBe(1);
  });

  it("merges surroundings into the same single draw call", () => {
    const { geometry } = buildCastle(3);
    const tris = castleTriangles(geometry);
    const mesh = buildCastleAndSurroundings(geometry, paintGradient(new BoxGeometry(5, 5, 5), "#102040", "#302060"));
    expect(castleTriangles(mesh.geometry)).toBe(tris + 12);
    expect(countScene(mesh)).toEqual({ drawCalls: 1, triangles: tris + 12 });
  });

  it("draws the castle alone when the merge fails or throws", () => {
    const { geometry } = buildCastle(3);
    const tris = castleTriangles(geometry);
    expect(castleTriangles(buildCastleAndSurroundings(geometry, new BoxGeometry(1, 1, 1), () => null).geometry)).toBe(tris);
    expect(castleTriangles(buildCastleAndSurroundings(geometry, new BoxGeometry(1, 1, 1), () => { throw new Error("x"); }).geometry)).toBe(tris);
  });
});
