// characters-feel-world task 15.10 (Requirement 37.21): the development-only `?look=old|new` flag.
// **Validates: Requirements 37.21**
import { afterEach, describe, expect, it } from "vitest";
import type { Color } from "three";
import { devLookSlot } from "../../../game/render3d/characters/dev-look-slot";
import { outlineColourFor, setActorTier } from "../../../game/render3d/characters/tier-boost";
import { applyOldLook, clampFaceGains, installDevLook, OLD_LOOK, parseLook, refreshDevLook } from "../../../game/render3d/dev-look";
import { buildScene, disposeScene } from "../../../game/render3d/scene";
import { buildSyntheticMaze } from "../../support/synthetic-maze";
import { syntheticCity } from "../../support/synthetic-city";

afterEach(() => installDevLook(""));

describe("parseLook", () => {
  it("is new by default and for anything but old", () => {
    expect(parseLook("")).toBe("new");
    expect(parseLook("?look=new")).toBe("new");
    expect(parseLook("?look=OLD")).toBe("new");
    expect(parseLook("?debug=gait&actor=wolfy&look=old")).toBe("old");
    expect(parseLook("?look=old")).toBe("old");
  });
});

describe("old look on a built scene", () => {
  const maze = buildSyntheticMaze({ cols: 4, rows: 4, spacing: 60, seed: 5 });
  const h = buildScene(maze, syntheticCity(maze));

  it("new installs nothing: setActorTier writes the shipped values", () => {
    expect(installDevLook("?look=new")).toBe("new");
    expect(devLookSlot.tier).toBeUndefined();
    setActorTier(h, "medium");
    expect(h.monsters[0]!.tintMaterials.normal.color.r).toBeCloseTo(1.5, 6);
    expect(h.monsters[0]!.rig.uRimMul.value).toBe(2.5);
  });

  it.each(["high", "medium", "low"] as const)("old at %s: gain 1, rim x1 and the 5571275 outline mixes, kept by setActorTier", (tier) => {
    expect(installDevLook("?look=old")).toBe("old");
    setActorTier(h, tier); // the slot runs at the end of setActorTier
    h.monsters.forEach((m, k) => {
      expect(m.tintMaterials.normal.color.r).toBe(1);
      expect(m.rig.uRimMul.value).toBe(1);
      expect((m.outlineMaterial.uniforms.uColour!.value as Color).equals(outlineColourFor(k, OLD_LOOK.outlineMix[tier][k]!))).toBe(true);
    });
  });

  it("old outline mixes are the task 11.2 values", () => {
    expect(OLD_LOOK.outlineMix).toEqual({ high: [0, 0, 0, 0], medium: [0.45, 0.45, 1, 0.45], low: [0.45, 0.45, 0.45, 0.45] });
    expect(OLD_LOOK.faceGainMax).toBe(1.5);
  });

  it("refreshDevLook applies a late-loaded old look to the live scene; going back to new needs a tier write", () => {
    installDevLook("?look=new");
    setActorTier(h, "low");
    installDevLook("?look=old");
    refreshDevLook(h, "low");
    expect(h.monsters[0]!.tintMaterials.normal.color.r).toBe(1);
    applyOldLook(h, "high");
    expect(h.monsters[0]!.rig.uRimMul.value).toBe(1);
    installDevLook("?look=new");
    setActorTier(h, "low");
    expect(h.monsters[0]!.tintMaterials.normal.color.r).toBeCloseTo(1.7, 6);
    disposeScene(h);
  });
});

describe("clampFaceGains", () => {
  it("caps at 1.5 and leaves lower gains alone; ignores a missing array", () => {
    const g = Float32Array.from([1.9, 1.5, 1, 0.8, 1.6]);
    clampFaceGains(g);
    expect(Array.from(g)).toEqual([1.5, 1.5, 1, 0.8, 1.5].map((x) => Math.fround(x)));
    expect(() => clampFaceGains(undefined)).not.toThrow();
  });
});
