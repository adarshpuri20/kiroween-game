// Start-screen preview: a read-only Renderer_3D on a fresh initial state of the selected
// neighbourhood, drawn with idle camera drift (4.8). Never part of round state. In 2D mode it does nothing.
import { buildMazeIndex } from "../planner/maze-index";
import { DEFAULT_CONFIG } from "./config";
import { gridYawDeg } from "./sim/grid-yaw";
import type { Renderer, RendererOptions } from "./render/renderer";
import type { RendererFactory } from "./render-select";
import { createRound, type GameState } from "./sim/state";
import { buildStageMaze, resolveStage, type StageEntry } from "./stages";
import { stageOptions } from "./ui/shell-model";

/** Optional capability of Renderer_3D. */
type IdleRenderer = Renderer & {
  drawIdle(ctx: CanvasRenderingContext2D, state: GameState, driftTick: number): void;
  dispose?: () => void;
};

export type StartPreviewDeps = {
  registry: readonly StageEntry[];
  getSelectedStageId: () => string;
  makeRenderer: RendererFactory;
  ctx2d: CanvasRenderingContext2D;
  measure: () => { cssWidth: number; cssHeight: number; dpr: number };
  reduceMotion: () => boolean;
};

export type StartPreview = {
  drawFrame(driftTick: number): void;
  /** Disposes the preview renderer. Safe to call at any time; a later `drawFrame` rebuilds it. */
  release(): void;
};

type Slot = { stageId: string; renderer: IdleRenderer | null; state: GameState | null };

function isIdle(r: Renderer): r is IdleRenderer {
  return typeof (r as { drawIdle?: unknown }).drawIdle === "function";
}

function disposeQuietly(r: Renderer): void {
  const d = (r as { dispose?: unknown }).dispose;
  if (typeof d === "function") (d as () => void).call(r);
}

export function createStartPreview(deps: StartPreviewDeps): StartPreview {
  let slot: Slot | null = null;
  let generation = 0;

  function release(): void {
    generation += 1;
    if (slot?.renderer) disposeQuietly(slot.renderer);
    slot = null;
  }

  function begin(stageId: string, entry: StageEntry): void {
    const mine = ++generation;
    const mySlot: Slot = { stageId, renderer: null, state: null };
    slot = mySlot;
    const resolved = resolveStage(entry);
    if (!resolved.ok) return;
    const built = buildStageMaze(resolved.value.preset);
    if (!built.ok) return;
    const maze = built.value;
    const index = buildMazeIndex(maze);
    const config = { ...DEFAULT_CONFIG, gridYawDeg: gridYawDeg(maze) }; // the preview turns the same way as the round
    const options: RendererOptions = {
      maze, index, config, stageName: entry.displayName, reduceMotion: deps.reduceMotion,
    };
    const ready = (r: Renderer): void => {
      if (mine !== generation) return disposeQuietly(r);
      if (!isIdle(r)) return disposeQuietly(r); // 2D: no drift, nothing to preview
      const size = deps.measure();
      r.resize(deps.ctx2d, size.cssWidth, size.cssHeight, size.dpr);
      mySlot.state = createRound({ maze, index, config }, 0);
      mySlot.renderer = r;
    };
    try {
      const made = deps.makeRenderer(options, maze.seed);
      if (typeof (made as { then?: unknown }).then === "function") {
        (made as Promise<Renderer>).then(ready, () => undefined);
      } else {
        ready(made as Renderer);
      }
    } catch {
      // Leave the slot empty: no preview for this stage.
    }
  }

  function drawFrame(driftTick: number): void {
    const options = stageOptions(deps.registry, deps.getSelectedStageId());
    const at = options.findIndex((o) => o.selected);
    const entry = deps.registry[at];
    const selected = options[at];
    if (!entry || !selected) return;
    if (!slot || slot.stageId !== selected.id) {
      release();
      begin(selected.id, entry);
    }
    if (slot?.renderer && slot.state) slot.renderer.drawIdle(deps.ctx2d, slot.state, driftTick);
  }

  return { drawFrame, release };
}
