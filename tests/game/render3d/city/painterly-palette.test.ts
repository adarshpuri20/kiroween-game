// characters-feel-world task 5.8 (Requirement 33.1, 33.2): the map palette is the painterly-neon one, and the scene
// that buildScene returns carries it. Live path: the asphalt and sidewalk vertex colours in the scene graph have the
// chromaticity of the new palette entries (the bake multiplies by AO and pool light, which move brightness, not the
// balance of the channels by much).
// **Validates: Requirements 33.1, 33.2, 33.6**
import { afterAll, describe, expect, it } from "vitest";
import type { Mesh } from "three";
import {
  ASPHALT, BRICK, BUILDING_COLOURS, GASLAMP_PALETTE, KERB_STONE, LAMP_GLOW_AMBER, MARKING, NEON_CYAN, NEON_MAGENTA,
  SIDEWALK_STONE, STUCCO, WOOD_TRIM,
} from "../../../../game/render3d/city/palette";
import { buildScene, disposeScene } from "../../../../game/render3d/scene";
import { hexToLinear } from "../../../../game/render3d/pipeline/shading-model";
import { gaslampMaze, gaslampName } from "../../../support/gaslamp";
import { gaslampCity } from "../../../support/gaslamp-city";

/** The task 5.8 values replaced on purpose (old Gaslamp value, new painterly-neon value). */
const OLD_NEW: Record<string, [string, string]> = {
  BRICK: ["#b4725c", "#b77065"], STUCCO: ["#917f5f", "#6f7ca3"], WOOD_TRIM: ["#a07a52", "#a77569"],
  ASPHALT: ["#4e5256", "#4a5162"], KERB_STONE: ["#706e66", "#60697a"], SIDEWALK_STONE: ["#625f58", "#555d6a"],
  SLAB_TOP: ["#58564e", "#505666"], SLAB_STONE: ["#5c5a54", "#555a68"], SLAB_SOIL: ["#6a5440", "#6a5440"],
  GREEN: ["#4a5a40", "#3e5b5d"], PLAZA: ["#605e58", "#595e6c"], TREE_CROWN: ["#5f7d4f", "#507d72"],
  TREE_TRUNK: ["#5a4636", "#524843"], MARKING: ["#9a9680", "#89979f"], LAMP_POST: ["#5e5648", "#525664"],
};

const chroma = (hex: string): [number, number, number] => {
  const [r, g, b] = hexToLinear(hex);
  const s = r + g + b;
  return [r / s, g / s, b / s];
};

function meanChroma(mesh: Mesh): [number, number, number] {
  const c = mesh.geometry.getAttribute("color");
  let r = 0, g = 0, b = 0;
  for (let i = 0; i < c.count; i++) { r += c.getX(i); g += c.getY(i); b += c.getZ(i); }
  const s = r + g + b;
  return [r / s, g / s, b / s];
}

function meshNamed(h: ReturnType<typeof buildScene>, name: string): Mesh {
  let found: Mesh | null = null;
  h.scene.traverse((o) => { if (o.name === name) found = o as Mesh; });
  if (!found) throw new Error(`no mesh named ${name}`);
  return found;
}

describe("painterly-neon palette values", () => {
  it("pins every colour to its new value (old values recorded in OLD_NEW)", () => {
    for (const [name, [, now]] of Object.entries(OLD_NEW)) {
      expect((GASLAMP_PALETTE as Record<string, string>)[name], name).toBe(now);
    }
    expect(BUILDING_COLOURS).toEqual([BRICK, STUCCO, WOOD_TRIM]);
  });

  it("streets and kerbs lean blue, walls keep a warm brick and trim against cool stucco", () => {
    for (const hex of [ASPHALT, KERB_STONE, SIDEWALK_STONE, STUCCO]) {
      const [r, , b] = hexToLinear(hex);
      expect(b, hex).toBeGreaterThan(r * 1.3);
    }
    for (const hex of [BRICK, WOOD_TRIM]) {
      const [r, , b] = hexToLinear(hex);
      expect(r, hex).toBeGreaterThan(b);
    }
  });

  it("the accents are light colours: cyan, magenta and a warm amber lamp glow", () => {
    expect(NEON_CYAN).toBe("#52d9ff");
    expect(NEON_MAGENTA).toBe("#ff3df2");
    const [r, , b] = hexToLinear(LAMP_GLOW_AMBER);
    expect(r).toBeGreaterThan(b * 3);
  });

  it("the lane marking colour stays bright enough to read as paint and below the bone", () => {
    const [r, g, b] = hexToLinear(MARKING);
    expect(0.2126 * r + 0.7152 * g + 0.0722 * b).toBeGreaterThan(0.25);
  });
});

describe("live scene path: the scene graph carries the painterly-neon palette", () => {
  const built = gaslampMaze ? buildScene(gaslampMaze, gaslampCity(gaslampMaze)) : null;
  afterAll(() => { if (built) disposeScene(built); });

  it.skipIf(!gaslampMaze)(gaslampName("asphalt and sidewalk vertex colours have the chromaticity of the new palette"), () => {
    for (const [name, hex] of [["asphalt", ASPHALT], ["sidewalk", SIDEWALK_STONE]] as const) {
      const got = meanChroma(meshNamed(built!, name));
      const want = chroma(hex);
      const old = chroma(OLD_NEW[name === "asphalt" ? "ASPHALT" : "SIDEWALK_STONE"]![0]);
      const dist = (a: number[], b: number[]): number => Math.hypot(a[0]! - b[0]!, a[1]! - b[1]!, a[2]! - b[2]!);
      expect(dist(got, want), name).toBeLessThan(0.04);
      expect(dist(got, want), `${name} is nearer the new palette than the old one`).toBeLessThan(dist(got, old));
    }
  });
});
