// characters-feel-world task 1.8: Woody refinement (C.6), checked through the real rig inside buildScene.
// **Validates: Requirements 1.1, 1.8, 14.4**
import { Color, SRGBColorSpace, type Mesh } from "three";
import { describe, expect, it } from "vitest";
import { WOODY, WOODY_COLOURS, WOODY_FOOTPRINT_M, WOODY_HEIGHT_M } from "../../../../game/render3d/characters/woody";
import { buildScene } from "../../../../game/render3d/scene";
import { buildSyntheticMaze } from "../../../support/synthetic-maze";
import { syntheticCity } from "../../../support/synthetic-city";
import { builtForm, formBox } from "./form-checks";

const maze = buildSyntheticMaze({ cols: 4, rows: 4, spacing: 60, seed: 0 });
const handle = buildScene(maze, syntheticCity(maze));
const woody = handle.woody;

function meshes(): Mesh[] {
  const out: Mesh[] = [];
  woody.forms.active.traverse((o) => { if ((o as Mesh).isMesh) out.push(o as Mesh); });
  return out;
}

describe("Woody refined, in the built scene", () => {
  it("is the live rig named woody with visible body geometry", () => {
    expect(woody.root.name).toBe("woody");
    expect(meshes().some((m) => m.name === "woody-active-body")).toBe(true);
  });

  it("has the slimmer, longer body capsule and the head at x = 6.7", () => {
    const body = WOODY.active.find((p) => p.name === "body")!;
    const head = WOODY.active.find((p) => p.name === "head")!;
    expect(body.size).toEqual([5.8, 12, 5.8]);
    expect(head.pos[0]).toBeCloseTo(6.7, 6);
  });

  it("keeps the warm tan body colour with HSL lightness >= 0.60", () => {
    const body = WOODY.active.find((p) => p.name === "body")!;
    expect(body.colour).toBe("#f2c27b");
    expect(WOODY_COLOURS.body).toBe("#f2c27b");
    const hsl = { h: 0, s: 0, l: 0 };
    new Color(body.colour).getHSL(hsl, SRGBColorSpace); // the hex is an sRGB value, not the linear working space
    expect(hsl.l).toBeGreaterThanOrEqual(0.6);
  });

  it("builds no bloom parts: no glow mesh and no part flagged bloom", () => {
    expect(WOODY.active.filter((p) => p.bloom)).toHaveLength(0);
    expect(meshes().filter((m) => m.name.endsWith("-glow"))).toHaveLength(0);
    expect(builtForm(WOODY, "active").glow).toBeNull();
  });

  it("still matches the frozen footprint and height", () => {
    const box = formBox(builtForm(WOODY, "active"));
    expect(Math.abs(box.maxZ - box.minZ - WOODY_FOOTPRINT_M) / WOODY_FOOTPRINT_M).toBeLessThanOrEqual(0.02);
    expect(Math.abs(box.minY)).toBeLessThan(0.05);
    expect(Math.abs(box.maxY - WOODY_HEIGHT_M)).toBeLessThan(WOODY_HEIGHT_M * 0.05);
  });
});
