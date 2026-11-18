// characters-feel-world task 1.2: Drac's gaunt humanoid redesign, checked through the real rig inside buildScene.
// **Validates: Requirements 1.1, 1.8, 1.10, 3.1, 14.4**
import type { BufferGeometry, Mesh } from "three";
import { describe, expect, it } from "vitest";
import { buildForm, triangleCount } from "../../../../game/render3d/characters/build-geometry";
import { DRAC_SET } from "../../../../game/render3d/characters/drac";
import type { ActorRig } from "../../../../game/render3d/characters/rig";
import { FOOTPRINT_M } from "../../../../game/render3d/footprint-table";
import { buildScene } from "../../../../game/render3d/scene";
import { buildSyntheticMaze } from "../../../support/synthetic-maze";
import { syntheticCity } from "../../../support/synthetic-city";

const maze = buildSyntheticMaze({ cols: 4, rows: 4, spacing: 60, seed: 0 });
const handle = buildScene(maze, syntheticCity(maze));
const drac: ActorRig = handle.monsters[1]!;

function visibleMeshes(rig: ActorRig): Mesh[] {
  const out: Mesh[] = [];
  rig.forms.active.traverse((o) => { if ((o as Mesh).isMesh && !o.name.endsWith("-outline")) out.push(o as Mesh); });
  return out;
}
const tris = (g: BufferGeometry): number => triangleCount(g);

describe("Drac in the built scene", () => {
  it("is the second monster and its active form has body geometry", () => {
    expect(drac.root.name).toBe("drac");
    expect(visibleMeshes(drac).length).toBeGreaterThan(0);
  });

  it("built geometry contains the collar parts: triangles match the sum of every part, and drop without the collars", () => {
    const built = visibleMeshes(drac).reduce((n, m) => n + tris(m.geometry), 0);
    const perPart = DRAC_SET.active.reduce((n, p) => {
      const g = buildForm([p], DRAC_SET.heightM.active);
      return n + triangleCount(g.body) + triangleCount(g.glow);
    }, 0);
    expect(built).toBe(perPart);
    const noCollar = DRAC_SET.active.filter((p) => !p.name.startsWith("collar"));
    const g = buildForm(noCollar, DRAC_SET.heightM.active);
    expect(triangleCount(g.body) + triangleCount(g.glow)).toBeLessThan(built);
  });

  it("has no bell: the built body is not one lathe wider than 3.5 m and the coat is two panels", () => {
    const names = DRAC_SET.active.map((p) => p.name);
    expect(names.filter((n) => n.startsWith("coat"))).toHaveLength(2);
    expect(names).toContain("collarLeft");
    expect(names).toContain("collarRight");
    expect(DRAC_SET.active.filter((p) => p.name === "body" && p.shape === "lathe")).toHaveLength(0);
  });

  it("stands on the ground and its footprint matches the table (9.6 m, was 10.5 m before task 3.11)", () => {
    const g = buildForm(DRAC_SET.active, DRAC_SET.heightM.active);
    const box = { min: [Infinity, Infinity, Infinity], max: [-Infinity, -Infinity, -Infinity] };
    for (const geo of [g.body, g.glow]) {
      if (!geo) continue;
      geo.computeBoundingBox();
      const b = geo.boundingBox!;
      box.min = [Math.min(box.min[0]!, b.min.x), Math.min(box.min[1]!, b.min.y), Math.min(box.min[2]!, b.min.z)];
      box.max = [Math.max(box.max[0]!, b.max.x), Math.max(box.max[1]!, b.max.y), Math.max(box.max[2]!, b.max.z)];
    }
    const footprint = Math.max(box.max[0]! - box.min[0]!, box.max[2]! - box.min[2]!);
    expect(FOOTPRINT_M[1]!.active).toBe(9.6);
    expect(Math.abs(footprint - 9.6) / 9.6).toBeLessThanOrEqual(0.02);
    expect(Math.abs(box.min[1]!)).toBeLessThan(0.05);
    expect(box.max[1]!).toBeGreaterThanOrEqual(20);
  });
});
