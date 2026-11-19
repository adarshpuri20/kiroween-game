// @vitest-environment happy-dom
// characters-feel-world task 11.5 (F3.5): card frame contrast, face scaling at card size, face distinctness at card
// size, and the full HUD clearance (score, high score, stage name, timers, lives).
// **Validates: Requirements 34.10, 34.12, 34.14, 14.1, 14.2**
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { DEFAULT_CONFIG } from "../../../../game/config";
import { hudRects, rectsOverlap } from "../../../../game/render/layout";
import { contrastRatio, palette } from "../../../../game/render/palette";
import type { Renderer } from "../../../../game/render/renderer";
import { CELL_SIZE } from "../../../../game/render3d/characters/faces/face-layout";
import { rasteriseVectorFace } from "../../../../game/render3d/characters/faces/vector-face";
import { createRound, type GameState, type SimContext } from "../../../../game/sim/state";
import { createFaceLayer } from "../../../../game/ui/face-pop/face-pop-layer";
import { faceCardSize } from "../../../../game/ui/face-pop/face-pop-placement";
import type { FaceCard } from "../../../../game/ui/face-pop/face-pop-model";
import { createFacePopWiring } from "../../../../game/ui/face-pop/face-pop-wiring";
import { buildMazeIndex } from "../../../../planner/maze-index";
import { cellFromImage, colourDistance, patternDistance, resample } from "../../../support/face-distinct";
import { decodePng, type Rgba } from "../../../support/png-decode";
import { buildSyntheticMaze } from "../../../support/synthetic-maze";

// ---- Card frame contrast (non-text, 3:1). Colours are those in game/styles.css (#face-pop-layer .face-card) ----------
// The card has no text (aria-hidden, no label), so only the 3:1 non-text rule applies.
const RIM = "#ff3df2"; // box-shadow 0 0 0 2px: the outermost edge, touching the night behind the card
const GLOW_CYAN = "#00e5ff"; // outer glow (alpha 0.55 in the CSS; tested at full strength, the strongest case against)
const GLOW_LIME = "#bef53c"; // catch glow (190, 255, 60)
const OUTLINE = "#12061f"; // 3px border, between the rim and the card interior
const INTERIOR = "#2b1450"; // lightest stop of the card's radial gradient
const NIGHT = [palette.background, palette.asphalt, palette.streetCore] as const;

describe("card frame contrast", () => {
  it.each(NIGHT)("the magenta rim reads against the night colour %s at 3:1 or more", (bg) => {
    const r = contrastRatio(RIM, bg);
    console.info(`CARD CONTRAST rim ${RIM} vs ${bg}: ${r.toFixed(2)}`);
    expect(r).toBeGreaterThanOrEqual(3);
  });
  it.each(NIGHT)("the cyan and lime glows read against %s at 3:1 or more", (bg) => {
    expect(contrastRatio(GLOW_CYAN, bg)).toBeGreaterThanOrEqual(3);
    expect(contrastRatio(GLOW_LIME, bg)).toBeGreaterThanOrEqual(3);
  });
  it("the dark outline separates the bright rim from the card interior (rim against outline at 3:1 or more)", () => {
    const r = contrastRatio(RIM, OUTLINE);
    console.info(`CARD CONTRAST rim vs outline: ${r.toFixed(2)}; interior vs outline: ${contrastRatio(INTERIOR, OUTLINE).toFixed(2)}`);
    expect(r).toBeGreaterThanOrEqual(3);
  });
  it("the card frame colours in styles.css are the ones tested here, and the card has no text", () => {
    const css = readFileSync(join(process.cwd(), "game", "styles.css"), "utf8");
    const block = css.slice(css.indexOf("#face-pop-layer .face-card {"));
    const rule = block.slice(0, block.indexOf("}"));
    expect(rule).toContain(`border: 3px solid ${OUTLINE}`);
    expect(rule).toContain(`0 0 0 2px ${RIM}`);
    expect(rule).toContain("rgba(0, 229, 255");
    expect(rule).toContain(INTERIOR);
    expect(css).toContain("rgba(190, 255, 60");
    // no text content in the layer: the cards hold one canvas each
    const layer = createFaceLayer(document);
    expect(layer.element.textContent).toBe("");
  });
});

// ---- Face scaling at card size ----------------------------------------------------------------------------------------
type Ctx = { imageSmoothingEnabled?: boolean; imageSmoothingQuality?: string; draws: unknown[][] };
let ctx: Ctx;
let getContext: typeof HTMLCanvasElement.prototype.getContext;
beforeEach(() => {
  ctx = { draws: [] };
  getContext = HTMLCanvasElement.prototype.getContext;
  const fake = Object.assign(ctx, { clearRect() {}, drawImage: (...a: unknown[]) => ctx.draws.push(a) });
  HTMLCanvasElement.prototype.getContext = (() => fake) as unknown as typeof getContext;
});
afterEach(() => {
  HTMLCanvasElement.prototype.getContext = getContext;
});

describe("face cell scaling at card size", () => {
  const card: FaceCard = { monster: "wolfy", variant: "normal", reason: "near", edge: "left" };
  it("draws the 128 px cell with high-quality smoothing into a backing store of exactly the card size", () => {
    const layer = createFaceLayer(document);
    layer.update([card], { width: 1536, height: 864 }, document.createElement("canvas"));
    const size = faceCardSize({ width: 1536, height: 864 });
    expect(size.height).toBe(190);
    const canvas = layer.cards[0]!.querySelector("canvas")!;
    expect([canvas.width, canvas.height]).toEqual([190, 190]); // 1:1 with the CSS box at dpr 1, no second resample
    expect(ctx.imageSmoothingEnabled).toBe(true);
    expect(ctx.imageSmoothingQuality).toBe("high");
    expect(ctx.draws[0]!.slice(5)).toEqual([0, 0, 190, 190]);
    // The scale is 1.48x, not an integer: that is why the quality is pinned instead of asserting integer scale.
    expect(190 / CELL_SIZE).toBeCloseTo(1.484, 3);
  });
  it("resizes and redraws when the viewport changes (1920x1080 gives 238 px)", () => {
    const layer = createFaceLayer(document);
    const atlas = document.createElement("canvas");
    layer.update([card], { width: 1536, height: 864 }, atlas);
    layer.update([card], { width: 1920, height: 1080 }, atlas);
    const canvas = layer.cards[0]!.querySelector("canvas")!;
    expect(canvas.width).toBe(faceCardSize({ width: 1920, height: 1080 }).width);
    expect(ctx.draws).toHaveLength(2);
  });
});

// ---- Face distinctness at card size ---------------------------------------------------------------------------------
const NAMES = ["Woody", "Wolfy", "Drac", "Mummie", "Franky"] as const;
const NEO: Record<number, string> = {
  0: "neo/woody.png", 1: "wolfy_neo.png", 2: "drac_neo.png", 3: "mummie_neo.png", 4: "neo/franky.png",
};
const CARD_TILE = 192; // card height 190 rounded up to a multiple of 8 (the pattern grid is 8 x 8)
function cellOf(actor: number): Rgba {
  const file = NEO[actor];
  if (file !== undefined) {
    // happy-dom changes import.meta.url, so resolve from the repo root (vitest runs there).
    return cellFromImage(decodePng(new Uint8Array(readFileSync(join(process.cwd(), "assets-src", "faces", file)))));
  }
  return { width: CELL_SIZE, height: CELL_SIZE, data: rasteriseVectorFace(actor, 0) };
}
describe("face distinctness at card size (192 px tiles, same thresholds as the 48 px test)", () => {
  const tiles = NAMES.map((_, k) => resample(cellOf(k), CARD_TILE, CARD_TILE));
  const pairs = NAMES.flatMap((a, i) => NAMES.slice(i + 1).map((b, j) => ({ a, b, i, j: i + 1 + j })));
  it.each(pairs)("$a vs $b differs clearly (colour 0.26 or pattern 0.03)", ({ a, b, i, j }) => {
    const colour = colourDistance(tiles[i]!, tiles[j]!);
    const pattern = patternDistance(tiles[i]!, tiles[j]!);
    console.info(`FACE PAIR card ${a}-${b} colour ${colour.toFixed(4)} pattern ${pattern.toFixed(4)}`);
    expect(colour >= 0.26 || pattern >= 0.03).toBe(true);
  });
});

// ---- Full HUD clearance through the wiring ------------------------------------------------------------------------
describe("the card never overlaps any HUD rectangle", () => {
  const maze = buildSyntheticMaze({ cols: 3, rows: 3, spacing: 40, seed: 1 });
  const index = buildMazeIndex(maze);
  const sim: SimContext = { maze, index, config: DEFAULT_CONFIG };
  const base: GameState = { ...createRound(sim, 0), screen: "playing", tick: 100 };
  it.each([
    { width: 1536, height: 864 },
    { width: 1920, height: 1080 },
  ])("at $width x $height: score, high score, stage name, timers and lives", (view) => {
    const renderer = {
      size: view, dpr: 1, draw() {}, resize() {}, monsterAnchors: () => [],
      woodyRect: () => ({ x: view.width / 2 - 30, y: view.height / 2 - 30, width: 60, height: 60 }),
      faceSource: () => document.createElement("canvas"),
    } as unknown as Renderer;
    const layer = createFaceLayer(document);
    const wiring = createFacePopWiring(layer, () => false);
    const close: GameState = {
      ...base,
      monsters: base.monsters.map((m) => ({ ...m, released: true, denWait: 0, pos: base.woody.pos })),
    };
    wiring.frame(renderer, index, base, close, 0);
    const shown = layer.cards.filter((c) => c.dataset.state === "shown");
    expect(shown.length).toBeGreaterThan(0);
    const h = hudRects(view);
    for (const el of shown) {
      const r = { x: parseFloat(el.style.left), y: parseFloat(el.style.top), width: parseFloat(el.style.width), height: parseFloat(el.style.height) };
      for (const [name, rect] of Object.entries(h)) {
        expect(rectsOverlap(r, rect), `${el.dataset.edge} card vs ${name}`).toBe(false);
      }
    }
  });
});
