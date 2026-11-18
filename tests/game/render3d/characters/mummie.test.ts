// characters-feel-world task 1.6: Mummie's redesign (sand gold, trailing wraps, amber eye), checked through the real rig inside buildScene.
// **Validates: Requirements 1.1, 1.4, 1.7, 3.1, 14.4**
import type { BufferGeometry, Mesh } from "three";
import { describe, expect, it } from "vitest";
import { buildForm, triangleCount } from "../../../../game/render3d/characters/build-geometry";
import { MUMMIE_SET } from "../../../../game/render3d/characters/mummie";
import type { ActorRig } from "../../../../game/render3d/characters/rig";
import { buildScene } from "../../../../game/render3d/scene";
import { buildSyntheticMaze } from "../../../support/synthetic-maze";
import { syntheticCity } from "../../../support/synthetic-city";

const maze = buildSyntheticMaze({ cols: 4, rows: 4, spacing: 60, seed: 0 });
const handle = buildScene(maze, syntheticCity(maze));
const mummie: ActorRig = handle.monsters[2]!;

function visibleMeshes(rig: ActorRig): Mesh[] {
  const out: Mesh[] = [];
  rig.forms.active.traverse((o) => { if ((o as Mesh).isMesh && !o.name.endsWith("-outline")) out.push(o as Mesh); });
  return out;
}
const tris = (g: BufferGeometry): number => triangleCount(g);
const H = MUMMIE_SET.heightM.active;
const partTris = (names: (n: string) => boolean): number => {
  const g = buildForm(MUMMIE_SET.active.filter((p) => names(p.name)), H);
  return triangleCount(g.body) + triangleCount(g.glow);
};

describe("Mummie in the built scene", () => {
  it("is the third monster and its active form has geometry", () => {
    expect(mummie.root.name).toBe("mummie");
    expect(visibleMeshes(mummie).length).toBeGreaterThan(0);
  });

  it("built geometry contains both trailing wraps", () => {
    const built = visibleMeshes(mummie).reduce((n, m) => n + tris(m.geometry), 0);
    expect(built).toBe(partTris(() => true));
    expect(MUMMIE_SET.active.filter((p) => p.name.startsWith("wrap"))).toHaveLength(2);
    expect(partTris((n) => !n.startsWith("wrap"))).toBeLessThan(built);
  });

  it("has one amber bloom eye, and it ends up in the glow geometry", () => {
    const glowParts = MUMMIE_SET.active.filter((p) => p.bloom);
    expect(glowParts).toHaveLength(1);
    expect(glowParts[0]).toMatchObject({ name: "eye", colour: "#ffb347" });
    const g = buildForm(MUMMIE_SET.active, H);
    expect(g.glow).not.toBeNull();
    expect(triangleCount(g.glow)).toBeGreaterThan(0);
  });

  it("uses the sand-gold body and has a crouched frightened form with no glow", () => {
    expect(MUMMIE_SET.active.find((p) => p.name === "body")!.colour).toBe("#c8a84b");
    const body = MUMMIE_SET.frightened.find((p) => p.name === "body")!;
    // Task 3.11: taller and tucked in (was pos y 3.8, size y 7, width 7.4).
    expect(body.pos[1]).toBeCloseTo(4.2);
    expect(body.size[1]).toBe(8);
    expect(MUMMIE_SET.frightened.some((p) => p.bloom)).toBe(false);
  });

  it("stays within the 4,000 triangle cap", () => {
    const g = buildForm(MUMMIE_SET.active, H);
    expect(triangleCount(g.body) + triangleCount(g.glow) + triangleCount(g.hull)).toBeLessThanOrEqual(4000);
  });
});
