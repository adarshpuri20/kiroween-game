// Renderer (edge): orchestrates one frame. Reads Game_State, never writes it.
import type { Maze } from "../../maze/types";
import { type MazeIndex, positionToXY } from "../../planner/maze-index";
import type { Position } from "../../planner/types";
import type { GameConfig } from "../config";
import type { GameState } from "../sim/state";
import { RENDER_MARGIN, mazeExtent } from "./extent";
import { drawHudLayer } from "./hud-layer";
import { interpolatedXY } from "./interpolate";
import { type CanvasSize, type FitTransform, type Rect, fitTransform, toScreen } from "./layout";
import { palette } from "./palette";
import { createPortalFlash, drawPortalFlash, flashScale, updatePortalFlash } from "./portal-flash";
import { actorRadius, streetCoreWidth } from "./sizes";
import { drawMonsterSprite } from "./monster-sprites";
import { drawBone, drawPumpkin, drawWoody } from "./sprites";
import { type CanvasFactory, type StaticLayer, buildStaticLayer, drawStaticLayer } from "./static-layer";
import { createHintFader, drawTurnHints } from "./turn-hints-draw";
import { turnHints } from "../sim/turn-hints";

export { RENDER_MARGIN, mazeExtent };

export type RendererOptions = {
  maze: Maze;
  index: MazeIndex;
  config: GameConfig;
  stageName: string;
  /** Offscreen canvas factory. Defaults to `document.createElement("canvas")`. */
  createCanvas?: CanvasFactory;
  /** Shared Reduce_Motion setting, read every frame. Defaults to off. */
  reduceMotion?: () => boolean;
  /** "Show turn hints" setting (play-feel 4.6), read every frame. Absent: off. */
  turnHints?: () => boolean;
};

export type Renderer = {
  /** Draws one frame. `alpha` is the fraction (0..1) between `prev` and `state`. */
  draw(ctx: CanvasRenderingContext2D, prev: GameState, state: GameState, alpha: number): void;
  /**
   * Sets the CSS size and device pixel ratio, resizes the canvas buffer, refits the Maze
   * and rebuilds the static layer. The Game_State is not involved.
   */
  resize(ctx: CanvasRenderingContext2D, cssWidth: number, cssHeight: number, dpr: number): void;
  /**
   * One bubble anchor per monster: the point above its head in canvas CSS pixels, or null when it is
   * behind the camera or off screen. `prev` defaults to the `prev` of the last `draw`, else `state`.
   */
  monsterAnchors(state: GameState, alpha: number, prev?: GameState): (MonsterAnchor | null)[];
  /** Woody's screen rectangle in canvas CSS pixels (face cards keep clear of it); null when unknown. */
  woodyRect?(state: GameState, alpha: number, prev?: GameState): Rect | null;
  /** The packed face atlas canvas for the face cards, or null when there is none (cards use the vector face). */
  faceSource?(): unknown;
  readonly size: CanvasSize;
  readonly dpr: number;
};

export type MonsterAnchor = { x: number; y: number };

/** Contract shared by Renderer_2D and Renderer_3D. */
export type FrameRenderer = Renderer;

type XY = { x: number; y: number };

function defaultCanvasFactory(width: number, height: number) {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  return canvas;
}

export function createRenderer(options: RendererOptions): Renderer {
  const { maze, index, config, stageName } = options;
  const createCanvas = options.createCanvas ?? defaultCanvasFactory;
  const reduceMotion = options.reduceMotion ?? (() => false);
  const yawDeg = config.gridYawDeg ?? 0; // play-feel 3.3: the 2D view turns like the 3D camera
  const extent = mazeExtent(maze, yawDeg);
  const treatXY: XY[] = maze.treats.map((t) =>
    positionToXY(index, { kind: "corridor", corridorId: t.corridorId, distance: t.distance }),
  );
  const powerUpXY: XY[] = maze.powerUps.map((p) =>
    positionToXY(index, { kind: "junction", junctionId: p.junctionId }),
  );

  let size: CanvasSize = { width: 800, height: 600 };
  let dpr = 1;
  let fit: FitTransform = { ...fitTransform(extent, size, RENDER_MARGIN), yawDeg };
  let layer: StaticLayer | null = null;
  let lastPrev: GameState | null = null;
  const flash = createPortalFlash(index);
  const hintFader = createHintFader();

  function rebuild(): void {
    fit = { ...fitTransform(extent, size, RENDER_MARGIN), yawDeg };
    layer = buildStaticLayer(maze, fit, size.width, size.height, dpr, createCanvas);
  }

  function screenOf(p: XY): XY {
    return toScreen(fit, p.x, p.y);
  }

  function mover(prev: GameState, state: GameState, which: "woody" | number, alpha: number): XY {
    return screenOf(interpolatedXY(index, prev, state, which, alpha));
  }

  function drawPickups(ctx: CanvasRenderingContext2D, state: GameState): void {
    const core = streetCoreWidth(fit.scale);
    const boneSize = Math.max(4, core * 0.6);
    for (let i = 0; i < treatXY.length; i++) {
      if (state.treatsEaten[i]) continue;
      const p = screenOf(treatXY[i] as XY);
      drawBone(ctx, p.x, p.y, boneSize);
    }
    const pulse = reduceMotion() ? 0 : (Math.sin(state.tick / 15) + 1) / 2;
    for (let i = 0; i < powerUpXY.length; i++) {
      if (state.powerUpsTaken[i]) continue;
      const p = screenOf(powerUpXY[i] as XY);
      drawPumpkin(ctx, p.x, p.y, core * 0.8, pulse);
    }
  }

  function drawActors(ctx: CanvasRenderingContext2D, prev: GameState, state: GameState, alpha: number): void {
    const r0 = actorRadius(fit.scale);
    const tSec = (state.tick + alpha) / config.tickRate;
    const held = state.screen === "deathBeat" || state.screen === "gameOver";
    const scaleOf = (slot: number): number => (held ? 1 : flashScale(flash, slot, tSec, reduceMotion()));
    const w = mover(prev, state, "woody", alpha);
    drawWoody(ctx, w.x, w.y, r0 * scaleOf(0), state.woody.heading.x < 0 ? -1 : 1);
    const still = reduceMotion();
    for (let i = 0; i < state.monsters.length; i++) {
      const f = mover(prev, state, i, alpha);
      const waiting = (state.monsters[i]?.denWait ?? 0) > 0;
      drawMonsterSprite(ctx, i, f.x, f.y, r0 * scaleOf(i + 1), {
        mode: waiting ? "waiting" : state.timers.frightened > 0 ? "frightened" : "normal",
        tick: state.tick,
        remainingTicks: state.timers.frightened,
        tickRate: config.tickRate,
        reduceMotion: still,
      });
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
    monsterAnchors(state, alpha, prevState) {
      const from = prevState ?? lastPrev ?? state;
      const r = actorRadius(fit.scale);
      return state.monsters.map((_, i) => {
        const p = mover(from, state, i, alpha);
        const a = { x: p.x, y: p.y - r };
        return a.x >= 0 && a.x <= size.width && a.y >= 0 && a.y <= size.height ? a : null;
      });
    },
    woodyRect(state, alpha, prevState) {
      const p = mover(prevState ?? lastPrev ?? state, state, "woody", alpha);
      const r = actorRadius(fit.scale);
      return { x: p.x - r, y: p.y - r, width: 2 * r, height: 2 * r };
    },
    faceSource() {
      return null;
    },
    draw(ctx, prev, state, alpha) {
      lastPrev = prev;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.fillStyle = palette.background;
      ctx.fillRect(0, 0, size.width, size.height);
      if (layer) drawStaticLayer(ctx, layer);
      drawPickups(ctx, state);
      updatePortalFlash(flash, index, prev, state, config.tickRate, reduceMotion());
      drawPortalFlash(ctx, flash, (p) => screenOf(p), (state.tick + alpha) / config.tickRate, reduceMotion(), actorRadius(fit.scale));
      drawActors(ctx, prev, state, alpha);
      const live = state.screen === "playing" && options.turnHints?.() === true; // play-feel 4.7
      const hints = hintFader.step(live ? turnHints(state, { maze, index, config }) : null, (state.tick + alpha) / config.tickRate, reduceMotion());
      if (hints.model) drawTurnHints(ctx, hints.model, hints.opacity, (v) => screenOf(v));
      drawHudLayer(ctx, state, stageName, size, config);
    },
  };
}
