// Renderer (edge): orchestrates one frame. Reads Game_State, never writes it.
import type { Maze } from "../../maze/types";
import { type MazeIndex, positionToXY } from "../../planner/maze-index";
import type { Position } from "../../planner/types";
import type { GameConfig } from "../config";
import type { GameState } from "../sim/state";
import { drawHud } from "./hud";
import { type CanvasSize, type FitTransform, type Extent, fitTransform, toScreen } from "./layout";
import { drawOverlay } from "./overlays";
import { palette } from "./palette";
import { actorRadius, streetCoreWidth } from "./sizes";
import {
  drawBone,
  drawDenWait,
  drawFrightenedWolfy,
  drawPumpkin,
  drawWolfy,
  drawWoody,
} from "./sprites";
import { type CanvasFactory, type StaticLayer, buildStaticLayer, drawStaticLayer } from "./static-layer";

/** Room for the HUD at the top, and the HTML attribution label at the bottom. */
export const RENDER_MARGIN = { side: 24, top: 84, bottom: 32 } as const;

export type RendererOptions = {
  maze: Maze;
  index: MazeIndex;
  config: GameConfig;
  stageName: string;
  /** Offscreen canvas factory. Defaults to `document.createElement("canvas")`. */
  createCanvas?: CanvasFactory;
};

export type Renderer = {
  /** Draws one frame. `alpha` is the fraction (0..1) between `prev` and `state`. */
  draw(ctx: CanvasRenderingContext2D, prev: GameState, state: GameState, alpha: number): void;
  /**
   * Sets the CSS size and device pixel ratio, resizes the canvas buffer, refits the Maze
   * and rebuilds the static layer. The Game_State is not involved.
   */
  resize(ctx: CanvasRenderingContext2D, cssWidth: number, cssHeight: number, dpr: number): void;
  readonly size: CanvasSize;
  readonly dpr: number;
};

type XY = { x: number; y: number };

function mazeExtent(maze: Maze): Extent {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const c of maze.corridors) {
    for (const [x, y] of c.polyline) {
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;
    }
  }
  for (const j of maze.junctions) {
    if (j.x < minX) minX = j.x;
    if (j.x > maxX) maxX = j.x;
    if (j.y < minY) minY = j.y;
    if (j.y > maxY) maxY = j.y;
  }
  if (minX > maxX) return { minX: 0, minY: 0, maxX: 0, maxY: 0 };
  return { minX, minY, maxX, maxY };
}

function defaultCanvasFactory(width: number, height: number) {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  return canvas;
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

export function createRenderer(options: RendererOptions): Renderer {
  const { maze, index, config, stageName } = options;
  const createCanvas = options.createCanvas ?? defaultCanvasFactory;
  const extent = mazeExtent(maze);
  const treatXY: XY[] = maze.treats.map((t) =>
    positionToXY(index, { kind: "corridor", corridorId: t.corridorId, distance: t.distance }),
  );
  const powerUpXY: XY[] = maze.powerUps.map((p) =>
    positionToXY(index, { kind: "junction", junctionId: p.junctionId }),
  );

  let size: CanvasSize = { width: 800, height: 600 };
  let dpr = 1;
  let fit: FitTransform = fitTransform(extent, size, RENDER_MARGIN);
  let layer: StaticLayer | null = null;

  function rebuild(): void {
    fit = fitTransform(extent, size, RENDER_MARGIN);
    layer = buildStaticLayer(maze, fit, size.width, size.height, dpr, createCanvas);
  }

  function screenOf(p: XY): XY {
    return toScreen(fit, p.x, p.y);
  }

  function mover(prev: GameState, state: GameState, which: "woody" | "wolfy", alpha: number): XY {
    const cur = screenOf(positionToXY(index, state[which].pos as Position));
    if (prev.resetEpoch !== state.resetEpoch) return cur;
    const before = screenOf(positionToXY(index, prev[which].pos as Position));
    const t = Math.min(1, Math.max(0, alpha));
    return { x: lerp(before.x, cur.x, t), y: lerp(before.y, cur.y, t) };
  }

  function drawPickups(ctx: CanvasRenderingContext2D, state: GameState): void {
    const core = streetCoreWidth(fit.scale);
    const boneSize = Math.max(4, core * 0.6);
    for (let i = 0; i < treatXY.length; i++) {
      if (state.treatsEaten[i]) continue;
      const p = screenOf(treatXY[i] as XY);
      drawBone(ctx, p.x, p.y, boneSize);
    }
    const pulse = (Math.sin(state.tick / 15) + 1) / 2;
    for (let i = 0; i < powerUpXY.length; i++) {
      if (state.powerUpsTaken[i]) continue;
      const p = screenOf(powerUpXY[i] as XY);
      drawPumpkin(ctx, p.x, p.y, core * 0.8, pulse);
    }
  }

  function drawActors(ctx: CanvasRenderingContext2D, prev: GameState, state: GameState, alpha: number): void {
    const r = actorRadius(fit.scale);
    const w = mover(prev, state, "woody", alpha);
    drawWoody(ctx, w.x, w.y, r, state.woody.heading.x < 0 ? -1 : 1);
    const f = mover(prev, state, "wolfy", alpha);
    if (state.timers.denWait > 0) {
      drawDenWait(ctx, f.x, f.y, r, state.tick);
    } else if (state.timers.frightened > 0) {
      drawFrightenedWolfy(ctx, f.x, f.y, r, state.timers.frightened, state.tick, config.tickRate);
    } else {
      drawWolfy(ctx, f.x, f.y, r);
    }
  }

  rebuild();

  return {
    get size() {
      return size;
    },
    get dpr() {
      return dpr;
    },
    resize(ctx, cssWidth, cssHeight, nextDpr) {
      size = { width: Math.max(1, cssWidth), height: Math.max(1, cssHeight) };
      dpr = nextDpr > 0 ? nextDpr : 1;
      ctx.canvas.width = Math.max(1, Math.round(size.width * dpr));
      ctx.canvas.height = Math.max(1, Math.round(size.height * dpr));
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      rebuild();
    },
    draw(ctx, prev, state, alpha) {
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.fillStyle = palette.background;
      ctx.fillRect(0, 0, size.width, size.height);
      if (layer) drawStaticLayer(ctx, layer);
      drawPickups(ctx, state);
      drawActors(ctx, prev, state, alpha);
      drawHud(ctx, state, stageName, size, config);
      drawOverlay(ctx, state, stageName, size, config);
    },
  };
}
