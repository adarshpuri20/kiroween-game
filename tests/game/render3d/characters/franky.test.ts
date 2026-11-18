// characters-feel-world task 1.7: Franky's neck bolts, checked through the real rig inside buildScene.
// **Validates: Requirements 1.1, 1.4, 14.4**
import type { BufferGeometry, Mesh } from "three";
import { describe, expect, it } from "vitest";
import { buildForm, triangleCount } from "../../../../game/render3d/characters/build-geometry";
import { FRANKY_SET } from "../../../../game/render3d/characters/franky";
import type { ActorRig } from "../../../../game/render3d/characters/rig";
import { buildScene } from "../../../../game/render3d/scene";
import { buildSyntheticMaze } from "../../../support/synthetic-maze";
import { syntheticCity } from "../../../support/synthetic-city";

const maze = buildSyntheticMaze({ cols: 4, rows: 4, spacing: 60, seed: 0 });
const handle = buildScene(maze, syntheticCity(maze));
const franky: ActorRig = handle.monsters[3]!;

function meshes(rig: ActorRig): Mesh[] {
  const out: Mesh[] = [];
  rig.forms.active.traverse((o) => { if ((o as Mesh).isMesh && !o.name.endsWith("-outline")) out.push(o as Mesh); });
  return out;
}
const tris = (g: BufferGeometry | null): number => (g ? triangleCount(g) : 0);
const partTris = (names: (p: string) => boolean): number => {
  const g = buildForm(FRANKY_SET.active.filter((p) => names(p.name)), FRANKY_SET.heightM.active);
  return tris(g.body) + tris(g.glow);
};

describe("Franky in the built scene", () => {
  it("is the fourth monster with body geometry", () => {
    expect(franky.root.name).toBe("franky");
    expect(meshes(franky).length).toBeGreaterThan(0);
  });

  it("has two neck bolts in the part list and in the built geometry", () => {
    expect(FRANKY_SET.active.filter((p) => /^bolt(Left|Right)$/.test(p.name))).toHaveLength(2);
    const built = meshes(franky).reduce((n, m) => n + tris(m.geometry), 0);
    const without = FRANKY_SET.active.filter((p) => !/^bolt/.test(p.name));
    const g = buildForm(without, FRANKY_SET.heightM.active);
    expect(built).toBe(tris(g.body) + tris(g.glow) + partTris((n) => /^bolt/.test(n)));
    expect(tris(g.body) + tris(g.glow)).toBeLessThan(built);
  });

  it("puts a bolt tip in the bloom set and none in the body set", () => {
    const tips = FRANKY_SET.active.filter((p) => /^boltTip/.test(p.name));
    expect(tips).toHaveLength(2);
    for (const t of tips) expect(t.bloom).toBe(true);
    const bloomTris = buildForm(FRANKY_SET.active.filter((p) => p.bloom && !/^boltTip/.test(p.name)), FRANKY_SET.heightM.active);
    const all = buildForm(FRANKY_SET.active.filter((p) => p.bloom), FRANKY_SET.heightM.active);
    expect(tris(all.glow)).toBeGreaterThan(tris(bloomTris.glow));
    const tipOnly = buildForm(tips, FRANKY_SET.heightM.active);
    expect(tris(tipOnly.glow)).toBeGreaterThan(0);
    expect(tris(tipOnly.body)).toBe(0);
  });
});
