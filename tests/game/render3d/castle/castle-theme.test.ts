// characters-feel-world task 2.10 (Requirement 33): painterly-neon castle palette, circuit lines, key-art card and the
// live-path buildScene checks. **Validates: Requirements 33.1, 33.2, 33.5, 33.6, 18.1**
import { Color, type Mesh, type MeshStandardMaterial } from "three";
import { afterEach, describe, expect, it, vi } from "vitest";
import { castleCardUrlFromGlob, cardOpacity, CASTLE_CARD_MAX_OPACITY, createCastleCard } from "../../../../game/render3d/castle/castle-card";
import { buildCastle, castleTriangles, CASTLE_MAX_TRIANGLES, createCastleMaterial } from "../../../../game/render3d/castle/castle-mesh";
import { CIRCUIT_CYAN, CIRCUIT_MAGENTA, STONE_HIGH, STONE_LOW } from "../../../../game/render3d/castle/castle-palette";
import { buildScene, disposeScene } from "../../../../game/render3d/scene";
import { countScene } from "../../../../game/render3d/scene-stats";
import { buildSyntheticMaze } from "../../../support/synthetic-maze";
import { syntheticCity } from "../../../support/synthetic-city";

function hasColour(colours: ArrayLike<number>, hex: string): boolean {
  const c = new Color(hex);
  for (let i = 0; i < colours.length; i += 3) {
    if (Math.abs(colours[i]! - c.r) < 1e-4 && Math.abs(colours[i + 1]! - c.g) < 1e-4 && Math.abs(colours[i + 2]! - c.b) < 1e-4) return true;
  }
  return false;
}

afterEach(() => vi.restoreAllMocks());

describe("castle palette", () => {
  it("paints stone, cyan and magenta circuit lines into one merged geometry within the triangle cap", () => {
    const g = buildCastle(7).geometry;
    const colours = g.getAttribute("color").array;
    expect(castleTriangles(g)).toBeLessThanOrEqual(CASTLE_MAX_TRIANGLES);
    expect(hasColour(colours, CIRCUIT_CYAN)).toBe(true);
    expect(hasColour(colours, CIRCUIT_MAGENTA)).toBe(true);
    expect(hasColour(colours, STONE_LOW)).toBe(true);
    expect(hasColour(colours, STONE_HIGH)).toBe(true);
  });

  it("the material uses vertex colours and adds a rim term to the shader", () => {
    const m = createCastleMaterial();
    expect(m.vertexColors).toBe(true);
    const shader = { fragmentShader: "#include <emissivemap_fragment>" } as unknown as Parameters<typeof m.onBeforeCompile>[0];
    m.onBeforeCompile(shader, null as never);
    expect(shader.fragmentShader).toContain("totalEmissiveRadiance +=");
  });
});

describe("castle card", () => {
  it("picks the first string URL from glob results and ignores anything else", () => {
    expect(castleCardUrlFromGlob({})).toBeNull();
    expect(castleCardUrlFromGlob({ a: 5 })).toBeNull();
    expect(castleCardUrlFromGlob({ a: "/x.png" })).toBe("/x.png");
  });

  it("opacity follows the castle opacity, clamped", () => {
    expect(cardOpacity(0)).toBe(0);
    expect(cardOpacity(1)).toBe(CASTLE_CARD_MAX_OPACITY);
    expect(cardOpacity(5)).toBe(CASTLE_CARD_MAX_OPACITY);
    expect(cardOpacity(Number.NaN)).toBe(0);
  });

  it("returns no card when the url, document or parent is missing, and removes itself on load error", () => {
    const err = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const doc = { createElement: () => makeImg() } as unknown as Document;
    const parent = { appendChild: vi.fn() } as unknown as HTMLElement;
    expect(createCastleCard(doc, parent, null)).toBeNull();
    expect(createCastleCard(undefined, parent, "/x.png")).toBeNull();
    expect(createCastleCard(doc, null, "/x.png")).toBeNull();
    const card = createCastleCard(doc, parent, "/x.png")!;
    const img = card.element as unknown as ReturnType<typeof makeImg>;
    img.onerror?.();
    expect(img.removed).toBe(true);
    expect(err).not.toHaveBeenCalled();
  });
});

function makeImg() {
  const img = {
    id: "", alt: "", src: "", onerror: null as (() => void) | null, removed: false,
    style: { cssText: "", opacity: "" },
    setAttribute: () => undefined,
    remove() { img.removed = true; },
  };
  return img;
}

describe("themed castle in buildScene (live path)", () => {
  it("has the themed colours in the scene graph, the card absent without a document, and logs no errors", () => {
    const err = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    const maze = buildSyntheticMaze({ cols: 4, rows: 4, spacing: 60, seed: 5 });
    const h = buildScene(maze, syntheticCity(maze));
    try {
      let castle: Mesh | undefined;
      h.scene.traverse((o) => { if (o.name === "castle") castle = o as Mesh; });
      expect(castle).toBe(h.castle.mesh);
      const colours = castle!.geometry.getAttribute("color").array;
      expect(hasColour(colours, CIRCUIT_CYAN)).toBe(true);
      expect(hasColour(colours, CIRCUIT_MAGENTA)).toBe(true);
      expect((castle!.material as MeshStandardMaterial).vertexColors).toBe(true);
      expect(h.castle.card).toBeNull();
      expect(countScene(castle!).drawCalls).toBe(1);
    } finally {
      disposeScene(h);
    }
    expect(err).not.toHaveBeenCalled();
    expect(warn).not.toHaveBeenCalled();
  });
});
