// Drac's part lists: render budget, original design (hood, no collar), and a silhouette distinct from Wolfy.
// Validates: Requirements 14.1, 14.2, 14.3, 14.6, 14.8
import { describe, expect, it } from "vitest";
import { partsBounds, WOLFY_ACTIVE_PARTS, type Part } from "../../../game/render3d/actors";
import { DRAC_PARTS } from "../../../game/render3d/monster-drac";
import { mergeParts, partGeometry } from "../../../game/render3d/mesh-parts";

const FORMS = ["active", "frightened", "den"] as const;

function materials(parts: readonly Part[]): string[] {
  return [...new Set(parts.map((p) => p.material))];
}

function triangles(parts: readonly Part[]): number {
  return parts.reduce((n, p) => n + (partGeometry(p, 1).getIndex()?.count ?? 0) / 3, 0);
}

describe("Drac parts", () => {
  it.each(FORMS)("%s form fits 4 merged meshes and 1,500 triangles", (form) => {
    const parts = DRAC_PARTS[form];
    // One merged mesh per material group; the active form draws body, dark, pale and eyes at most.
    const groups = materials(parts).filter((mat) => parts.some((p) => p.material === mat));
    expect(groups.length).toBeLessThanOrEqual(4);
    for (const mat of groups) expect(mergeParts(parts, 1, (p) => p.material === mat)).not.toBeNull();
    expect(triangles(parts)).toBeLessThanOrEqual(1500);
  });

  it("is built in code only, with no external asset reference", () => {
    expect(JSON.stringify(DRAC_PARTS)).not.toMatch(/\.(png|jpe?g|gif|glb|gltf|obj|fbx|webp)|https?:|\//i);
  });

  it("has a silhouette that differs from Wolfy and between forms", () => {
    const drac = partsBounds(DRAC_PARTS.active);
    const wolfy = partsBounds(WOLFY_ACTIVE_PARTS);
    expect(drac.height).toBeGreaterThan(wolfy.height);
    expect(drac.height / drac.width).not.toBeCloseTo(wolfy.height / wolfy.width, 1);
    const f = partsBounds(DRAC_PARTS.frightened);
    const d = partsBounds(DRAC_PARTS.den);
    expect(f.height).toBeLessThan(drac.height);
    expect(d.height).toBeLessThan(f.height);
  });

  it("has a hood and two fangs, and no collar or hairline part", () => {
    const names = DRAC_PARTS.active.map((p) => p.name);
    expect(names).toContain("hood");
    expect(DRAC_PARTS.active.filter((p) => p.name.startsWith("fang"))).toHaveLength(2);
    expect(DRAC_PARTS.active.filter((p) => p.material === "glowEye")).toHaveLength(2);
    for (const form of FORMS) {
      for (const p of DRAC_PARTS[form]) expect(p.name).not.toMatch(/collar|widow|peak|hairline/i);
    }
  });
});
