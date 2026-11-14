// Task 10.3: Mummie model budget and silhouette checks.
// **Validates: Requirements 14.1, 14.2, 14.3, 14.6, 14.8**
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { partsBounds, WOLFY_ACTIVE_PARTS } from "../../../game/render3d/actors";
import { mergeParts } from "../../../game/render3d/mesh-parts";
import { MUMMIE_PARTS } from "../../../game/render3d/monster-mummie";
import type { Part } from "../../../game/render3d/monster-parts";

const FORMS = ["active", "frightened", "den"] as const;
const MATERIALS = ["body", "bodyDark", "glowEye", "eye"] as const;

function budget(parts: readonly Part[]): { meshes: number; triangles: number } {
  let meshes = 0;
  let triangles = 0;
  const tinted = (p: Part): boolean => p.material === "body" || p.material === "bodyDark";
  const groups: ((p: Part) => boolean)[] = parts.some((p) => p.material === "glowEye")
    ? MATERIALS.filter((m) => m !== "eye").map((m) => (p: Part) => p.material === m)
    : [tinted, (p) => !tinted(p)];
  for (const pick of groups) {
    const g = mergeParts(parts, 1, pick);
    if (!g) continue;
    meshes += 1;
    triangles += (g.getIndex()?.count ?? 0) / 3;
  }
  return { meshes, triangles };
}

describe("Mummie model", () => {
  for (const form of FORMS) {
    it(`${form} form stays within 4 merged meshes and 1,500 triangles`, () => {
      const b = budget(MUMMIE_PARTS[form]);
      expect(b.meshes).toBeGreaterThan(0);
      expect(b.meshes).toBeLessThanOrEqual(4);
      expect(b.triangles).toBeLessThanOrEqual(1500);
    });
  }

  it("uses no external asset", () => {
    const text = JSON.stringify(MUMMIE_PARTS);
    expect(text).not.toMatch(/\.(png|jpe?g|gif|glb|gltf|obj|fbx|webp)|https?:|\//i);
    expect(readFileSync("game/render3d/monster-mummie.ts", "utf8")).not.toMatch(/import .*\.(png|glb|gltf|obj)|fetch\(/);
  });

  it("active silhouette differs from Wolfy and from its other forms", () => {
    const wolfy = partsBounds(WOLFY_ACTIVE_PARTS);
    const active = partsBounds(MUMMIE_PARTS.active);
    expect(active.height !== wolfy.height && active.width !== wolfy.width).toBe(true);
    for (const form of ["frightened", "den"] as const) {
      const b = partsBounds(MUMMIE_PARTS[form]);
      expect(b.height !== active.height || b.width !== active.width).toBe(true);
    }
    const f = partsBounds(MUMMIE_PARTS.frightened);
    const d = partsBounds(MUMMIE_PARTS.den);
    expect(f.height !== d.height || f.width !== d.width).toBe(true);
    expect(d.height).toBeLessThan(f.height);
  });

  it("has the agreed parts", () => {
    const names = (parts: readonly Part[]) => parts.map((p) => p.name);
    expect(names(MUMMIE_PARTS.active)).toEqual(expect.arrayContaining(["armStub", "eyeGap", "bandLow", "bandHigh"]));
    expect(MUMMIE_PARTS.active.filter((p) => p.shape === "cylinder" && p.material === "body")).toHaveLength(4);
    expect(MUMMIE_PARTS.active.filter((p) => p.material === "glowEye")).toHaveLength(2);
    expect(MUMMIE_PARTS.frightened.some((p) => p.material === "glowEye")).toBe(false);
    expect(names(MUMMIE_PARTS.frightened)).toEqual(expect.arrayContaining(["ball", "looseStrip"]));
    expect(MUMMIE_PARTS.den.some((p) => p.material === "glowEye")).toBe(false);
    expect(names(MUMMIE_PARTS.den)).toContain("lump");
  });
});
