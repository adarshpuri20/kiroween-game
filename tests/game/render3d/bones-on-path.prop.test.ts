// Feature: characters-feel-world, Property 24: Bones lie on the Pickup_Line
// **Validates: Requirements 25.1, 25.3, 25.5**
//
// Plane level: every treat, mapped with positionToXY, is within 1 mm of its corridor polyline, and the render
// hover (updatePickups) changes only the vertical coordinate. Live path: the bones in the buildScene graph sit on
// their corridor polyline, and no bone is rendered on a shadowed corridor.
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { Matrix4, Vector3 } from "three";
import type { InstancedMesh } from "three";
import { DEFAULT_CONFIG } from "../../../game/config";
import { createMaterials, disposeMaterials } from "../../../game/render3d/materials";
import { createPickupMeshes, updatePickups } from "../../../game/render3d/pickup-meshes";
import { TREAT_HOVER_M } from "../../../game/render3d/pickup-motion";
import { buildScene, disposeScene, updateScene } from "../../../game/render3d/scene";
import { buildSceneData } from "../../../game/render3d/scene-data";
import { createRound } from "../../../game/sim/state";
import { shadowedCorridors } from "../../../maze/shadow";
import type { Maze } from "../../../maze/types";
import { buildMazeIndex, positionToXY } from "../../../planner/maze-index";
import { corridorOf, distToPolyline, generatedMazeArb, otherMazes } from "../../support/generated-mazes";
import { gaslampAvailable, gaslampMaze, gaslampName } from "../../support/gaslamp";
import { propConfig } from "../../support/prop-config";

/** 1 mm: the plane tolerance of Requirement 25.5. */
const PLANE_TOL_M = 0.001;
const PROP = "Feature: characters-feel-world, Property 24: bones lie on the Pickup_Line";

/** Largest distance (m) from a treat's mapped position to its own corridor polyline. */
function worstPlaneOffset(maze: Maze): number {
  const index = buildMazeIndex(maze);
  let worst = 0;
  for (const t of maze.treats) {
    const p = positionToXY(index, { kind: "corridor", corridorId: t.corridorId, distance: t.distance });
    worst = Math.max(worst, distToPolyline(p.x, p.y, corridorOf(maze, t.corridorId).polyline));
  }
  return worst;
}

const m4 = new Matrix4();
const readAt = (mesh: InstancedMesh, k: number): Vector3 => {
  mesh.getMatrixAt(k, m4);
  return new Vector3().setFromMatrixPosition(m4);
};

/**
 * Builds the pickup meshes from the scene data the renderer uses and checks that, for every hover setting, each
 * instance keeps its base x and z and only y moves. Float32 storage: allow 1 mm.
 */
function hoverOnlyMovesY(maze: Maze, scale: number, tick: number, reduceMotion: boolean): boolean {
  const data = buildSceneData(maze, null);
  const materials = createMaterials();
  try {
    const set = createPickupMeshes(data.treats, data.powerUps, materials);
    const eaten = maze.treats.map(() => false);
    updatePickups(set, eaten, eaten.length, maze.powerUps.map(() => false), tick, reduceMotion, scale, 1);
    const mesh = set.treats.mesh;
    if (mesh.count !== data.treats.length) return false;
    for (let k = 0; k < mesh.count; k++) {
      const at = readAt(mesh, k);
      const base = data.treats[k]!;
      if (Math.abs(at.x - base.x) > PLANE_TOL_M || Math.abs(at.z - base.z) > PLANE_TOL_M) return false;
      // The vertical coordinate is hover * scale plus a bob of at most 0.3 m * scale.
      if (Math.abs(at.y - TREAT_HOVER_M * scale) > 0.3 * scale + PLANE_TOL_M) return false;
    }
    return true;
  } finally {
    disposeMaterials(materials);
  }
}

describe("Property 24: bones lie on the Pickup_Line", () => {
  it.skipIf(!gaslampAvailable)(gaslampName("Gaslamp: every treat is within 1 mm of its corridor polyline"), () => {
    expect(worstPlaneOffset(gaslampMaze!)).toBeLessThanOrEqual(PLANE_TOL_M);
  });

  it("two other generated mazes: every treat is within 1 mm of its corridor polyline", () => {
    expect(otherMazes.length).toBe(2);
    for (const m of otherMazes) expect(worstPlaneOffset(m)).toBeLessThanOrEqual(PLANE_TOL_M);
  });

  it("generated mazes: every treat is within 1 mm of its corridor polyline", () => {
    fc.assert(
      fc.property(generatedMazeArb, (maze) => worstPlaneOffset(maze) <= PLANE_TOL_M),
      propConfig(PROP),
    );
  });

  it("render hover changes only the vertical coordinate (generated mazes, any scale, tick and Reduce_Motion)", () => {
    fc.assert(
      fc.property(
        generatedMazeArb,
        fc.double({ min: 0.5, max: 4, noNaN: true }),
        fc.nat(2000),
        fc.boolean(),
        (maze, scale, tick, rm) => hoverOnlyMovesY(maze, scale, tick, rm),
      ),
      { ...propConfig(`${PROP} (hover)`), numRuns: 100 },
    );
  });

  it.skipIf(!gaslampAvailable)(gaslampName("render hover changes only y on Gaslamp and on two other mazes"), () => {
    for (const m of [gaslampMaze!, ...otherMazes]) {
      for (const rm of [true, false]) expect(hoverOnlyMovesY(m, 2.5, 37, rm)).toBe(true);
    }
  });

  // Live path. Tolerance: instance matrices are Float32, which resolves about 0.12 mm at 1 km, so 1 mm still holds.
  it.skipIf(!gaslampAvailable)(gaslampName("buildScene: every rendered bone lies on its corridor; the shadowed corridors have none"), () => {
    const maze = gaslampMaze!;
    const shadowed = shadowedCorridors(maze.corridors);
    // Old (generator 1.1.0): > 0 (one shadowed corridor). New (1.2.0): the carriageway collapse leaves none.
    expect(shadowed.size).toBe(0);
    expect(maze.treats.some((t) => shadowed.has(t.corridorId))).toBe(false);

    const h = buildScene(maze);
    try {
      const round = createRound({ maze, index: buildMazeIndex(maze), config: DEFAULT_CONFIG }, 0);
      updateScene(h, round, round, 0, false, 0);
      const mesh = h.props.treats.mesh;
      expect(mesh.count).toBe(maze.treats.length); // a fresh round: nothing eaten, so instance k is treat k
      for (let k = 0; k < mesh.count; k++) {
        const t = maze.treats[k]!;
        expect(shadowed.has(t.corridorId), `bone ${k} on shadowed corridor ${t.corridorId}`).toBe(false);
        const at = readAt(mesh, k);
        // Scene_Space is (x, y_up, z) with z = -y of the Local_Plane.
        const off = distToPolyline(at.x, -at.z, corridorOf(maze, t.corridorId).polyline);
        expect(off, `bone ${k} on ${t.corridorId}`).toBeLessThanOrEqual(PLANE_TOL_M);
      }
    } finally {
      disposeScene(h);
    }
  });
});
