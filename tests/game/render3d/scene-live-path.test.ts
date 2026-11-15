// Live-path check (Spec C gate 2 blocker): the scene built by buildScene from the real Gaslamp maze and the
// real Buildings_File carries the facade pattern, the 3 m x 4 m arched windows, gothic roofs and the
// tracking-spotlight pools, on the meshes and materials that are actually in the scene graph.
import { describe, expect, it } from "vitest";
import type { InstancedMesh, Mesh, ShaderMaterial } from "three";
import { DEFAULT_CONFIG } from "../../../game/config";
import { validateCity } from "../../../game/render3d/city/loader";
import { buildScene, disposeScene, setCityTier, updateScene } from "../../../game/render3d/scene";
import { buildMazeIndex } from "../../../planner/maze-index";
import { createRound } from "../../../game/sim/state";
import { gaslampMaze } from "../../support/gaslamp";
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
    const roofTop = Math.max(maxY(meshNamed(h, "roofs")), maxY(meshNamed(h, "roofDetail")));
    const wantTop = Math.max(...city3.footprints.map((f, i) => f.height + (rises[i] ?? 0)));
    expect(roofTop).toBeGreaterThanOrEqual(wantTop - 0.01);
    const risers = city3.footprints.filter((f, i) => (rises[i] ?? 0) >= 8).length;
    expect(risers).toBeGreaterThan(5);
    const tris = (meshNamed(h, "roofs").geometry.index!.count + meshNamed(h, "roofDetail").geometry.index!.count) / 3;
    expect(tris).toBeGreaterThan(city3.footprints.length * 8);

    // Spotlights: ten instances (5 discs, 5 pools) and an aPool attribute with pool values > 0 once actors are placed.
    const discs = meshNamed(h, "groundDiscs") as InstancedMesh;
    expect(discs.count).toBe(10);
    const aPool = discs.geometry.getAttribute("aPool");
    expect(aPool).toBeDefined();
    expect(aPool.count).toBe(10);
    const round = createRound({ maze, index: buildMazeIndex(maze), config: DEFAULT_CONFIG }, 0);
    updateScene(h, round, round, 0, false, 0);
    for (let k = 0; k < 5; k++) {
      expect(aPool.getX(5 + k)).toBeGreaterThan(0);
      expect(aPool.getY(5 + k)).toBeGreaterThan(0);
    }
    expect((discs.material as { onBeforeCompile: unknown }).onBeforeCompile).toBeTypeOf("function");
    disposeScene(h);
  });
});
