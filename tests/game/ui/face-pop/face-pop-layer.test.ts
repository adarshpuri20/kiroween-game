// @vitest-environment happy-dom
// characters-feel-world task 11.4: face pop layer (DOM), its wiring from Game_State, and the 3D budget.
// **Validates: Requirements 34.1, 34.5, 34.9, 34.10, 34.11, 34.12, 34.13, 14.1**
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { DEFAULT_CONFIG } from "../../../../game/config";
import type { Renderer } from "../../../../game/render/renderer";
import { createRound, type GameState, type SimContext } from "../../../../game/sim/state";
import { buildScene, disposeScene } from "../../../../game/render3d/scene";
import {
  createFaceLayer, faceCellOf, FACE_ACTOR_ORDER, FACE_ATLAS_CELL, FACE_ATLAS_GRID, FACE_FADE_MS, FACE_SLIDE_MS,
} from "../../../../game/ui/face-pop/face-pop-layer";
import { ATLAS_SIZE, CELL_SIZE, FACE_ACTORS, GRID } from "../../../../game/render3d/characters/faces/face-layout";
import { createVectorFaceCanvas } from "../../../../game/render3d/characters/faces/face-source";
import type { FaceCard } from "../../../../game/ui/face-pop/face-pop-model";
import { createFacePopWiring } from "../../../../game/ui/face-pop/face-pop-wiring";
import { buildMazeIndex } from "../../../../planner/maze-index";
import { buildSyntheticMaze } from "../../../support/synthetic-maze";

const VIEW = { width: 1536, height: 864 };
const near: FaceCard = { monster: "wolfy", variant: "normal", reason: "near", edge: "left" };
const catchCard: FaceCard = { monster: "drac", variant: "normal", reason: "catch", edge: "right" };
const scared: FaceCard = { monster: "franky", variant: "frightened", reason: "frightened", edge: "bottom-right" };

type DrawCall = { args: unknown[] };
let draws: DrawCall[];
let getContext: typeof HTMLCanvasElement.prototype.getContext;

beforeEach(() => {
  draws = [];
  getContext = HTMLCanvasElement.prototype.getContext;
  const fake = {
    clearRect() {},
    drawImage: (...args: unknown[]) => draws.push({ args }),
    createImageData: (w: number, h: number) => ({ data: new Uint8ClampedArray(w * h * 4) }),
    putImageData: (...args: unknown[]) => draws.push({ args: ["put", ...args] }),
  };
  HTMLCanvasElement.prototype.getContext = (() => fake) as unknown as typeof getContext;
});
afterEach(() => {
  HTMLCanvasElement.prototype.getContext = getContext;
  vi.restoreAllMocks();
});

describe("face pop layer", () => {
  it("makes two reusable card elements and never more, whatever it is given", () => {
    const layer = createFaceLayer(document);
    const before = [...layer.element.children];
    expect(before).toHaveLength(2);
    layer.update([near, catchCard, scared], VIEW, null);
    layer.update([scared, near], VIEW, null);
    layer.update([], VIEW, null);
    expect([...layer.element.children]).toEqual(before);
    expect(layer.cards).toHaveLength(2);
  });

  it("draws the atlas cell of the actor and variant (near, catch, frightened)", () => {
    const layer = createFaceLayer(document);
    const atlas = document.createElement("canvas");
    layer.update([near, catchCard], VIEW, atlas);
    // cell = 2 * actorIndex + variant; actors woody, wolfy, drac, mummie, franky
    expect(layer.cards.map((c) => c.dataset.cell)).toEqual(["2", "4"]);
    expect(draws.map((d) => d.args.slice(1, 5))).toEqual([
      [256, 0, 128, 128], // cell 2: x 2*128, y 0
      [0, 128, 128, 128], // cell 4: x 0, y 1*128
    ]);
    expect(draws.every((d) => d.args[0] === atlas)).toBe(true);
    layer.update([scared], VIEW, atlas);
    const shown = layer.cards.find((c) => c.dataset.state === "shown")!;
    expect(shown.dataset.cell).toBe(String(faceCellOf(scared)));
    expect(faceCellOf(scared)).toBe(9);
  });

  it("mirrors the atlas layout, and the vector fallback canvas has the atlas size", () => {
    expect(FACE_ATLAS_CELL).toBe(CELL_SIZE);
    expect(FACE_ATLAS_GRID).toBe(GRID);
    expect(FACE_ACTOR_ORDER).toEqual([...FACE_ACTORS]);
    const vec = createVectorFaceCanvas(document)!;
    expect([vec.width, vec.height]).toEqual([ATLAS_SIZE, ATLAS_SIZE]);
    expect(draws.some((d) => d.args[0] === "put")).toBe(true);
    // a source without a 2D context gives null, never a throw
    HTMLCanvasElement.prototype.getContext = (() => null) as unknown as typeof getContext;
    expect(createVectorFaceCanvas(document)).toBeNull();
  });

  it("does not redraw an unchanged card on later beats", () => {
    const layer = createFaceLayer(document);
    const atlas = document.createElement("canvas");
    layer.update([near], VIEW, atlas);
    layer.update([near], VIEW, atlas);
    expect(draws).toHaveLength(1);
  });

  it("slides with a transform when motion is allowed and fades only under Reduce_Motion", () => {
    const layer = createFaceLayer(document);
    layer.setReduceMotion(false);
    layer.update([near], VIEW, null);
    const el = layer.cards.find((c) => c.dataset.state === "shown")!;
    expect(el.style.transition).toContain("transform");
    expect(el.style.transition).toContain(`${FACE_SLIDE_MS}ms`);
    expect(el.style.opacity).toBe("1");
    layer.update([], VIEW, null);
    expect(el.style.transform).toMatch(/^translateX\(-\d+(\.\d+)?px\)$/); // left edge slides out to the left
    expect(el.style.opacity).toBe("0");

    layer.setReduceMotion(true);
    expect(layer.element.classList.contains("reduce-motion")).toBe(true);
    layer.update([near], VIEW, null);
    expect(el.style.transition).toBe(`opacity ${FACE_FADE_MS}ms linear`);
    expect(el.style.transition).not.toContain("transform");
    expect(el.style.transform).toBe("none");
    layer.update([], VIEW, null);
    expect(el.style.transform).toBe("none");
    expect(el.style.opacity).toBe("0");
  });

  it("never takes focus: aria-hidden, no focusable element, no tabindex", () => {
    document.body.innerHTML = '<div class="stage"></div>';
    const layer = createFaceLayer(document);
    document.querySelector(".stage")!.appendChild(layer.element);
    layer.update([near, catchCard], VIEW, null);
    expect(layer.element.getAttribute("aria-hidden")).toBe("true");
    expect(layer.cards.every((c) => c.getAttribute("aria-hidden") === "true")).toBe(true);
    expect(layer.element.querySelectorAll("[tabindex], a, button, input, select, textarea")).toHaveLength(0);
    expect(layer.element.textContent).toBe("");
  });

  it("makes no console call and tolerates a canvas that cannot draw", () => {
    const spies = (["log", "warn", "error", "info", "debug"] as const).map((k) => vi.spyOn(console, k).mockImplementation(() => {}));
    HTMLCanvasElement.prototype.getContext = (() => {
      throw new Error("no 2d");
    }) as unknown as typeof getContext;
    const layer = createFaceLayer(document);
    expect(() => layer.update([near, scared], VIEW, document.createElement("canvas"))).not.toThrow();
    layer.dispose();
    for (const s of spies) expect(s).not.toHaveBeenCalled();
  });
});

describe("face pop wiring", () => {
  const maze = buildSyntheticMaze({ cols: 3, rows: 3, spacing: 40, seed: 1 });
  const index = buildMazeIndex(maze);
  const sim: SimContext = { maze, index, config: DEFAULT_CONFIG };
  const renderer = {
    size: VIEW, dpr: 1, draw() {}, resize() {}, monsterAnchors: () => [],
    woodyRect: () => ({ x: 700, y: 400, width: 60, height: 60 }),
    faceSource: () => document.createElement("canvas"),
  } as unknown as Renderer;
  const base: GameState = { ...createRound(sim, 0), screen: "playing", tick: 100 };
  const at = (s: GameState, i: number, patch: object): GameState => ({
    ...s,
    monsters: s.monsters.map((m, k) => (k === i ? { ...m, ...patch } : m)),
  });
  /** Monster `i` out of the den, standing on Woody (0 cells away). */
  const onWoody = (s: GameState, i: number): GameState =>
    at(s, i, { released: true, denWait: 0, pos: s.woody.pos });
  const shown = (layer: { cards: readonly HTMLDivElement[] }): HTMLDivElement[] =>
    layer.cards.filter((c) => c.dataset.state === "shown");

  it("shows a card when a monster is within 4 cells, and hides it when the screen stops playing", () => {
    const layer = createFaceLayer(document);
    const wiring = createFacePopWiring(layer, () => false);
    wiring.frame(renderer, index, base, base, 0);
    expect(shown(layer)).toHaveLength(0);
    const close = { ...onWoody(base, 0), tick: base.tick + 6 }; // next model beat
    wiring.frame(renderer, index, base, close, 0);
    expect(shown(layer)).toHaveLength(1);
    expect(shown(layer)[0]!.dataset.monster).toBe("wolfy");
    expect(shown(layer)[0]!.dataset.reason).toBe("near");
    wiring.frame(renderer, index, close, { ...close, screen: "gameOver" }, 0);
    expect(shown(layer)).toHaveLength(0);
  });

  it("shows the frightened variant, and a catch card in the death beat", () => {
    const layer = createFaceLayer(document);
    const wiring = createFacePopWiring(layer, () => false);
    const scaredState = at(onWoody(base, 1), 1, { mode: "frightened" });
    wiring.frame(renderer, index, base, scaredState, 0);
    expect(shown(layer)[0]!.dataset.variant).toBe("frightened");
    expect(shown(layer)[0]!.dataset.cell).toBe("5");
    wiring.clear();
    const dead: GameState = { ...onWoody(base, 2), screen: "deathBeat", tick: 101 };
    wiring.frame(renderer, index, base, dead, 0);
    expect(shown(layer)[0]!.dataset.reason).toBe("catch");
    expect(shown(layer)[0]!.dataset.monster).toBe("mummie");
  });

  it("shows no card when the renderer has no face art (2D fallback)", () => {
    const layer = createFaceLayer(document);
    const wiring = createFacePopWiring(layer, () => false);
    const flat = { size: VIEW, dpr: 1, draw() {}, resize() {}, monsterAnchors: () => [], faceSource: () => null } as unknown as Renderer;
    wiring.frame(flat, index, base, onWoody(base, 0), 0);
    expect(shown(layer)).toHaveLength(0);
  });

  it("follows Reduce_Motion and tolerates a renderer without woodyRect", () => {
    const layer = createFaceLayer(document);
    let on = true;
    const wiring = createFacePopWiring(layer, () => on);
    const bare = {
      size: VIEW, dpr: 1, draw() {}, resize() {}, monsterAnchors: () => [], faceSource: () => document.createElement("canvas"),
    } as unknown as Renderer;
    wiring.frame(bare, index, base, onWoody(base, 0), 0);
    expect(shown(layer)).toHaveLength(1);
    expect(shown(layer)[0]!.style.transition).toContain("opacity");
    expect(shown(layer)[0]!.style.transition).not.toContain("transform");
    on = false;
    wiring.frame(bare, index, base, { ...onWoody(base, 0), tick: 200 }, 0);
    expect(shown(layer)[0]!.style.transition).toContain("transform");
  });
});

describe("face pop and the 3D budget", () => {
  it("adds nothing to the scene graph", () => {
    const maze = buildSyntheticMaze({ cols: 3, rows: 3, spacing: 40, seed: 2 });
    const index = buildMazeIndex(maze);
    const sim: SimContext = { maze, index, config: DEFAULT_CONFIG };
    const handle = buildScene(maze);
    const count = (): number => {
      let n = 0;
      handle.scene.traverse(() => { n += 1; });
      return n;
    };
    const before = count();
    const layer = createFaceLayer(document);
    const wiring = createFacePopWiring(layer, () => false);
    const s: GameState = { ...createRound(sim, 0), screen: "playing", tick: 10 };
    const close: GameState = { ...s, monsters: s.monsters.map((m) => ({ ...m, released: true, denWait: 0, pos: s.woody.pos })) };
    const renderer = {
      size: VIEW, dpr: 1, draw() {}, resize() {}, monsterAnchors: () => [], faceSource: () => document.createElement("canvas"),
    } as unknown as Renderer;
    wiring.frame(renderer, index, s, close, 0);
    expect(layer.cards.some((c) => c.dataset.state === "shown")).toBe(true);
    expect(count()).toBe(before);
    disposeScene(handle);
  });
});
