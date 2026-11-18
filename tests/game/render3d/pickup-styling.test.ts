// characters-feel-world task 7.8: bone contrast rule and pickup styling check (P1).
// **Validates: Requirements 24.3, 24.4, 24.5, 24.6, 26.2**
import { Color } from "three";
import type { InstancedMesh, Material } from "three";
import { describe, expect, it } from "vitest";
import { contrastRatio, palette, SPRITE_COLOURS } from "../../../game/render/palette";
import { KERB_STONE, MARKING } from "../../../game/render3d/city/palette";
import { PUMPKIN_BODY_COLOUR } from "../../../game/render3d/pumpkin-geometry";
import { buildScene, disposeScene } from "../../../game/render3d/scene";
import { buildSyntheticMaze } from "../../support/synthetic-maze";
import { syntheticCity } from "../../support/synthetic-city";

/** Bones keep at least this contrast over the lane marking paint (design hand figure 2.70). */
const MIN_BONE_OVER_MARKING = 2.5;

const hex = (m: Material): string => `#${(m as unknown as { color: Color }).color.getHexString()}`;

describe("bone contrast rule (task 7.8)", () => {
  it("bone over the lane MARKING colour is at least 2.5:1", () => {
    const ratio = contrastRatio(palette.bone, MARKING);
    console.log(`TASK 7.8 contrast(bone ${palette.bone}, MARKING ${MARKING}) = ${ratio.toFixed(4)}`);
    expect(ratio).toBeGreaterThanOrEqual(MIN_BONE_OVER_MARKING);
  });

  it("bone stays at least 3:1 over the street core (SPRITE_COLOURS pins it)", () => {
    expect(SPRITE_COLOURS).toContain("bone");
    const ratio = contrastRatio(palette.bone, palette.streetCore);
    console.log(`TASK 7.8 contrast(bone, streetCore ${palette.streetCore}) = ${ratio.toFixed(4)}`);
    expect(ratio).toBeGreaterThanOrEqual(3);
  });

  it("bone is brighter than the kerb by the same rule", () => {
    expect(contrastRatio(palette.bone, KERB_STONE)).toBeGreaterThanOrEqual(MIN_BONE_OVER_MARKING);
  });
});

describe("pickup styling in the live scene graph (task 7.8)", () => {
  const maze = buildSyntheticMaze({ cols: 4, rows: 4, spacing: 60, seed: 0 });
  const h = buildScene(maze, syntheticCity(maze));
  const detail = h.scene.getObjectByName("streetDetail") as InstancedMesh | undefined;
  const bones = h.props.treats.mesh;
  const pumpkins = h.props.powerUps.mesh;

  it("treats and power-ups exist and use their own materials, not the street detail material", () => {
    expect(detail).toBeDefined();
    expect(bones.count).toBeGreaterThan(0);
    expect(pumpkins.count).toBeGreaterThan(0);
    const own = [bones.material, pumpkins.material] as Material[];
    expect(own[0]).toBe(h.materials.treat);
    expect(own[1]).toBe(h.materials.pumpkin);
    for (const m of own) {
      expect(m).not.toBe(h.materials.streetDetail);
      expect(m).not.toBe(detail!.material);
    }
    expect(bones.material).not.toBe(pumpkins.material);
  });

  it("the bone colour beats every street detail class colour (MARKING, CROSSWALK, kerb) by the contrast rule", () => {
    const bone = hex(bones.material as Material);
    expect(bone).toBe(palette.bone);
    // CROSSWALK is painted with the MARKING albedo (baked/bake-detail.ts).
    for (const [name, colour] of [["MARKING", MARKING], ["CROSSWALK", MARKING], ["kerb", KERB_STONE]] as const) {
      expect(contrastRatio(bone, colour), name).toBeGreaterThanOrEqual(MIN_BONE_OVER_MARKING);
    }
  });

  it("power-ups are pumpkin orange, differ from every street detail colour, and have a different shape from bones", () => {
    const colours = pumpkins.geometry.getAttribute("color");
    const first = new Color().fromBufferAttribute(colours, 0);
    expect(`#${first.getHexString()}`.toLowerCase()).toBe(PUMPKIN_BODY_COLOUR);
    expect(PUMPKIN_BODY_COLOUR).toBe(palette.pumpkin);
    const hsl = { h: 0, s: 0, l: 0 };
    new Color(palette.pumpkin).getHSL(hsl);
    expect(hsl.h * 360).toBeGreaterThan(15);
    expect(hsl.h * 360).toBeLessThan(40);
    expect(hsl.s).toBeGreaterThan(0.8);
    for (const c of [MARKING, KERB_STONE]) expect(PUMPKIN_BODY_COLOUR).not.toBe(c);
    // Shape: the bone is a long thin dumbbell, the pumpkin a round body.
    bones.geometry.computeBoundingBox();
    pumpkins.geometry.computeBoundingBox();
    const b = bones.geometry.boundingBox!;
    const p = pumpkins.geometry.boundingBox!;
    expect((b.max.x - b.min.x) / (b.max.z - b.min.z)).toBeGreaterThan(2.5);
    expect((p.max.x - p.min.x) / (p.max.z - p.min.z)).toBeLessThan(1.2);
    expect(pumpkins.geometry.getAttribute("position").count).not.toBe(bones.geometry.getAttribute("position").count);
  });

  it("disposes", () => {
    disposeScene(h);
  });
});
