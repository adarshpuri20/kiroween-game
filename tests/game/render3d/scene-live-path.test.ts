// Live-path check (Spec C gate 2 blocker): the scene built by buildScene from the real Gaslamp maze and the
// real Buildings_File carries the facade pattern, the 3 m x 4 m arched windows, gothic roofs and the
// tracking-spotlight pools, on the meshes and materials that are actually in the scene graph.
import { describe, expect, it } from "vitest";
import { Matrix4, Vector3 } from "three";
import type { InstancedMesh, Mesh, ShaderMaterial } from "three";
import { DEFAULT_CONFIG } from "../../../game/config";
import { validateCity } from "../../../game/render3d/city/loader";
import { buildScene, disposeScene, setCityTier, updateScene } from "../../../game/render3d/scene";
import { buildMazeIndex } from "../../../planner/maze-index";
import { createRound } from "../../../game/sim/state";
import { DetailClass } from "../../../game/render3d/city/strip";
import { CROSSWALK_CLEARANCE_M } from "../../../game/render3d/city/street-paint";
import { quadsOfClass } from "../../../game/render3d/frame-check/project-detail";
import { gaslampMaze, gaslampName } from "../../support/gaslamp";
import { gaslampCity } from "../../support/gaslamp-city";
import { minQuadDistance } from "../../support/paint-clearance";
import { gaslampBuildings, gaslampBuildingsAvailable, gaslampBuildingsName } from "../../support/gaslamp-buildings";

function meshNamed(h: ReturnType<typeof buildScene>, name: string): Mesh {
  let found: Mesh | null = null;
  h.scene.traverse((o) => { if (o.name === name) found = o as Mesh; });
  if (!found) throw new Error(`no mesh named ${name}`);
  return found;
}

function maxY(m: Mesh): number {
  const pos = m.geometry.getAttribute("position");
  let best = -Infinity;
  for (let i = 0; i < pos.count; i++) best = Math.max(best, pos.getY(i));
  return best;
}

describe("live scene path: lane paint away from bones (P1)", () => {
  it.skipIf(!gaslampMaze)(gaslampName("the streetDetail mesh has MARKING quads and none is within the clearance of a bone instance"), () => {
    const maze = gaslampMaze!;
    const h = buildScene(maze, gaslampCity(maze));
    const round = createRound({ maze, index: buildMazeIndex(maze), config: DEFAULT_CONFIG }, 0);
    updateScene(h, round, round, 0, false, 0);
    const detail = meshNamed(h, "streetDetail");
    const pos = detail.geometry.getAttribute("position");
    // The ID frame reads one class id per vertex of this mesh from the scene data (id-render.ts).
    const classes = h.data.streets.detail.classes;
    expect(classes.length).toBe(pos.count);
    const quads = { positions: pos.array as ArrayLike<number>, classes };
    expect(quadsOfClass(quads, DetailClass.MARKING).length).toBeGreaterThan(0);

    const bones = meshNamed(h, "treats") as InstancedMesh;
    expect(bones.count).toBe(maze.treats.length);
    const mat = new Matrix4();
    const at = new Vector3();
    const points: { x: number; z: number }[] = [];
    for (let i = 0; i < bones.count; i++) {
      bones.getMatrixAt(i, mat);
      at.setFromMatrixPosition(mat);
      points.push({ x: at.x, z: at.z });
    }
    const lane = minQuadDistance(quads, DetailClass.MARKING, points);
    const cross = minQuadDistance(quads, DetailClass.CROSSWALK, points);
    console.log(`P1 live ${bones.count} bones, nearest lane ${lane.toFixed(2)} m, crosswalk ${cross.toFixed(2)} m`);
    expect(lane).toBeGreaterThanOrEqual(CROSSWALK_CLEARANCE_M);
    expect(cross).toBeGreaterThanOrEqual(CROSSWALK_CLEARANCE_M);
    disposeScene(h);
  });
});

describe("live scene path", () => {
  it.skipIf(!gaslampBuildingsAvailable)(gaslampBuildingsName("walls, roofs and spotlight pools are the new ones"), () => {
    const maze = gaslampMaze!;
    const city = validateCity(gaslampBuildings!, maze);
    expect(city).not.toBeNull();
    const h = buildScene(maze, city);
    setCityTier(h, "high");

    // Walls: the material in the graph runs the facade pattern and the arched 4.5 m x 5 m window grid.
    const walls = meshNamed(h, "walls");
    const wall = walls.material as ShaderMaterial;
    expect(wall).toBe(h.materials.wall);
    expect(wall.fragmentShader).toContain("facadeMultiplier(vKind, vUv)");
    expect(wall.fragmentShader).toContain("facadeWindowTint(i)");
    expect(wall.fragmentShader).toContain("bool inArch");
    expect(wall.fragmentShader).toContain("vUv.x / 4.5");
    expect(wall.fragmentShader).toContain("vUv.y / 5.0");
    expect(wall.vertexShader).toContain("aBid");
    expect(wall.defines).toHaveProperty("USE_WINDOW_TABLE");
    const geo = walls.geometry;
    for (const a of ["aWin", "aBid", "aTopY", "uv", "color"]) expect(geo.getAttribute(a)).toBeDefined();
    // The window table is the new density: lit share 15 to 20% per building, about 4.5 m bays and 5 m floors.
    const table = h.data.city!.windows.flags;
    let lit = 0;
    for (const f of table) if (f > 127) lit++;
    expect(lit / table.length).toBeGreaterThan(0.1);
    expect(lit / table.length).toBeLessThan(0.22);

    // Roofs: gothic, not flat. Some roofs rise at least 8 m above the wall top, and the mesh reaches that height.
    const city3 = h.data.city!;
    const rises = city3.roofRises;
    expect(Math.max(...rises)).toBeGreaterThanOrEqual(8);
    expect(h.scene.getObjectByName("roofDetail")).toBeUndefined(); // merged into "roofs" (Forest 2026-11-24 15:00)
    const roofTop = maxY(meshNamed(h, "roofs"));
    const wantTop = Math.max(...city3.footprints.map((f, i) => f.height + (rises[i] ?? 0)));
    expect(roofTop).toBeGreaterThanOrEqual(wantTop - 0.01);
    const risers = city3.footprints.filter((f, i) => (rises[i] ?? 0) >= 8).length;
    expect(risers).toBeGreaterThan(5);
    const tris = meshNamed(h, "roofs").geometry.index!.count / 3;
    expect(tris).toBeGreaterThan(city3.footprints.length * 8);

    // Merged mesh (characters-feel-world task 3.9): lamp pools first, then 5 discs, then 5 spotlight pools.
    // There is no separate lampPools mesh.
    const discs = meshNamed(h, "groundDiscs") as InstancedMesh;
    const lampCount = h.data.lamps.length;
    expect(lampCount).toBeGreaterThan(0);
    expect(h.scene.getObjectByName("lampPools")).toBeUndefined();
    // Portal glows (task 8.15) sit between the lamp pools and the actor discs.
    const base = lampCount + h.data.portalEnds.length;
    expect(h.discs.lamps).toBe(lampCount);
    expect(h.discs.base).toBe(base);
    expect(discs.count).toBe(base + 10);
    const aPool = discs.geometry.getAttribute("aPool");
    expect(aPool).toBeDefined();
    expect(aPool.count).toBe(base + 10);
    const mat = new Matrix4();
    const at = new Vector3();
    for (let i = 0; i < lampCount; i++) {
      discs.getMatrixAt(i, mat);
      at.setFromMatrixPosition(mat);
      expect(at.x).toBeCloseTo(h.data.lamps[i]!.x, 3);
      expect(at.z).toBeCloseTo(h.data.lamps[i]!.z, 3);
      expect(aPool.getX(i)).toBe(0);
      expect(aPool.getY(i)).toBeGreaterThan(0);
    }
    // Spotlights: an aPool attribute with pool values > 0 once actors are placed.
    const fresh = createRound({ maze, index: buildMazeIndex(maze), config: DEFAULT_CONFIG }, 0);
    const round = { ...fresh, monsters: fresh.monsters.map((m) => ({ ...m, released: true })) }; // on the street (task 2.5)
    updateScene(h, round, round, 0, false, 0);
    for (let k = 0; k < 5; k++) {
      expect(aPool.getX(base + 5 + k)).toBeGreaterThan(0);
      expect(aPool.getY(base + 5 + k)).toBeGreaterThan(0);
    }
    expect((discs.material as { onBeforeCompile: unknown }).onBeforeCompile).toBeTypeOf("function");
    disposeScene(h);
  });
});
