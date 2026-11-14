// Task 7.2 / render-3d-readability 9.1: frame budget of the Gaslamp scene, counted from the scene graph without WebGL.
// **Validates: Requirements 6.10, 7.1, 7.3, 7.4, 7.7, 7.8, 8.3, 13.1, 13.2, 13.3, 13.4, 13.5**
// **Validates (render-3d-readability): Requirements 8.1, 8.2**
import { describe, expect, it } from "vitest";
import { buildScene } from "../../../game/render3d/scene";
import { countLights, countNamed, countScene } from "../../../game/render3d/scene-stats";
import type { Maze } from "../../../maze/types";
import { gaslampAvailable, gaslampMaze, gaslampName } from "../../support/gaslamp";

function syntheticMaze(blocks: number): Maze {
  const corridors = Array.from({ length: blocks }, (_, i) => ({
    id: `c${i}`,
    from: i * 2,
    to: i * 2 + 1,
    length: 100,
    polyline: [[i * 60, 0], [i * 60, 100]] as [number, number][],
  }));
  const junctions = corridors.flatMap((c, i) => [
    { id: i * 2, x: i * 60, y: 0 },
    { id: i * 2 + 1, x: i * 60, y: 100 },
  ]);
  return {
    seed: 7,
    junctions,
    corridors,
    treats: [{ corridorId: "c0", distance: 50 }],
    powerUps: [{ junctionId: 0 }],
  } as unknown as Maze;
}

describe("scene budget (Gaslamp)", () => {
  const scene = gaslampAvailable && gaslampMaze ? buildScene(gaslampMaze) : null;

  it(gaslampName("at most 40 draw calls and 120,000 triangles, counting the ground-disc mesh"), () => {
    if (!scene) return;
    const s = countScene(scene.scene);
    expect(s.drawCalls).toBeLessThanOrEqual(40);
    expect(s.triangles).toBeLessThanOrEqual(120_000);

    // The disc mesh is part of the counted scene: removing it lowers both totals.
    const disc = scene.scene.getObjectByName("groundDiscs");
    expect(disc).toBeDefined();
    expect(disc?.parent).not.toBeNull();
    const withDisc = s;
    const parent = disc!.parent!;
    parent.remove(disc!);
    const without = countScene(scene.scene);
    parent.add(disc!);
    expect(withDisc.drawCalls).toBe(without.drawCalls + 1);
    expect(withDisc.triangles).toBeGreaterThan(without.triangles);
  });

  it(gaslampName("at most 4 lights"), () => {
    if (!scene) return;
    expect(countLights(scene.scene)).toBeLessThanOrEqual(4);
  });

  it(gaslampName("treats and power-ups are instanced meshes"), () => {
    if (!scene || !gaslampMaze) return;
    expect(scene.props.treats.mesh.isInstancedMesh).toBe(true);
    expect(scene.props.powerUps.mesh.isInstancedMesh).toBe(true);
    expect(scene.props.treats.mesh.instanceMatrix.count).toBe(gaslampMaze.treats.length);
  });

  it("wall and roof draw calls do not depend on building count", () => {
    const small = buildScene(syntheticMaze(2));
    const large = buildScene(syntheticMaze(8));
    expect(large.data.buildings.specs.length).toBeGreaterThan(small.data.buildings.specs.length);
    for (const name of ["walls", "roofs"]) {
      expect(countNamed(small.scene, name)).toBe(1);
      expect(countNamed(large.scene, name)).toBe(1);
    }
  });

  it("uses scene fog and a rise uniform on the walls", () => {
    const s = buildScene(syntheticMaze(2));
    expect(s.scene.fog).not.toBeNull();
    expect(s.materials.wall.uniforms.uRise).toBeDefined();
  });
});
