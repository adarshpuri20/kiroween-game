// Task 10.4: Franky model budget and silhouette checks.
// **Validates: Requirements 14.1, 14.2, 14.3, 14.6, 14.8, 14.10**
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { partsBounds, WOLFY_ACTIVE_PARTS } from "../../../game/render3d/actors";
import { mergeParts } from "../../../game/render3d/mesh-parts";
import { FRANKY_PARTS } from "../../../game/render3d/monster-franky";
import type { Part } from "../../../game/render3d/monster-parts";

const FORMS = ["active", "frightened", "den"] as const;

function budget(parts: readonly Part[]): { meshes: number; triangles: number } {
  let meshes = 0;
  let triangles = 0;
  const materials = [...new Set(parts.map((p) => p.material))];
  // Tinted body/bodyDark share one mesh; every other material is its own mesh.
  const groups: ((p: Part) => boolean)[] = [
    (p) => p.material === "body" || p.material === "bodyDark",
    ...materials.filter((m) => m !== "body" && m !== "bodyDark").map((m) => (p: Part) => p.material === m),
  ];
  for (const pick of groups) {
    const g = mergeParts(parts, 1, pick);
    if (!g) continue;
    meshes += 1;
    triangles += (g.getIndex()?.count ?? 0) / 3;
  }
  return { meshes, triangles };
}

describe("Franky model", () => {
  for (const form of FORMS) {
    it(`${form} form stays within 4 merged meshes and 1,500 triangles`, () => {
      const b = budget(FRANKY_PARTS[form]);
      expect(b.meshes).toBeGreaterThan(0);
      expect(b.meshes).toBeLessThanOrEqual(4);
      expect(b.triangles).toBeLessThanOrEqual(1500);
    });
  }

  it("uses no external asset", () => {
    const text = JSON.stringify(FRANKY_PARTS);
    expect(text).not.toMatch(/\.(png|jpe?g|gif|glb|gltf|obj|fbx|webp)|https?:|\//i);
    expect(readFileSync("game/render3d/monster-franky.ts", "utf8")).not.toMatch(/import .*\.(png|glb|gltf|obj)|fetch\(/);
  });

  it("active silhouette differs from Wolfy and from its other forms", () => {
    const wolfy = partsBounds(WOLFY_ACTIVE_PARTS);
    const active = partsBounds(FRANKY_PARTS.active);
    expect(active.height !== wolfy.height && active.width !== wolfy.width).toBe(true);
    for (const form of ["frightened", "den"] as const) {
      const b = partsBounds(FRANKY_PARTS[form]);
      expect(b.height !== active.height || b.width !== active.width).toBe(true);
    }
    const f = partsBounds(FRANKY_PARTS.frightened);
    const d = partsBounds(FRANKY_PARTS.den);
    expect(d.height).toBeLessThan(f.height);
  });

  it("has unequal limb blocks, seams, a chest spark and lime eyes", () => {
    const find = (n: string) => FRANKY_PARTS.active.find((p) => p.name === n)!;
    expect(find("legLong").size[1]).not.toBe(find("legShort").size[1]);
    expect(find("armBig").size[1]).not.toBe(find("armSmall").size[1]);
    expect(FRANKY_PARTS.active.filter((p) => /^seam/.test(p.name)).length).toBeGreaterThanOrEqual(2);
    expect(FRANKY_PARTS.active.some((p) => p.name === "chestSpark" && p.material === "spark")).toBe(true);
    expect(FRANKY_PARTS.active.filter((p) => p.material === "glowEye")).toHaveLength(2);
    // Frightened: spark dimmed (smaller), no glowing eyes. Den: no spark, no glow.
    const dim = FRANKY_PARTS.frightened.find((p) => p.name === "chestSpark")!;
    expect(dim.size[0]).toBeLessThan(find("chestSpark").size[0]);
    expect(FRANKY_PARTS.frightened.some((p) => p.material === "glowEye")).toBe(false);
    expect(FRANKY_PARTS.den.some((p) => p.material === "glowEye" || p.material === "spark")).toBe(false);
  });

  it("has no neck bolts, no green skin and no flat-topped head", () => {
    for (const form of FORMS) {
      expect(FRANKY_PARTS[form].some((p) => /bolt|neck/i.test(p.name))).toBe(false);
    }
    // Skin materials are body/bodyDark; their colour lives in the rig, and the source names no green for them.
    const src = readFileSync("game/render3d/monster-franky.ts", "utf8");
    expect(src).not.toMatch(/#[0-9a-f]{6}|green skin\s*[:=]/i);
    for (const form of FORMS) {
      const head = FRANKY_PARTS[form].find((p) => p.name === "head")!;
      expect(head.shape).not.toBe("box");
      expect(head.shape).toBe("sphere");
    }
  });
});
