// App wiring: composes the Stage registry, storage, keyboard, loop, renderer and HTML shell.
// Every browser global is injected, so this runs under Node in tests. main.ts is the only
// place that touches the real globals.

import { buildMazeIndex } from "../planner/maze-index";
import { DEFAULT_CONFIG } from "./config";
import { createKeyboard, type KeyLike, type KeyTarget } from "./input/keyboard";
import { createGameLoop, isFpsMeterEnabled, type FrameStats, type GameLoop, type Scheduler } from "./loop/game-loop";
import { createRenderer, type Renderer, type RendererOptions } from "./render/renderer";
import type { RendererFactory } from "./render-select";
import { createReduceMotion, type ReduceMotion } from "./settings/reduce-motion";
import { createRound, type GameState, type SimContext } from "./sim/state";
import { buildStageMaze, resolveStage, STAGE_REGISTRY, type StageEntry } from "./stages";
import { createHighScoreStore, type KeyValueStorage } from "./storage/high-score-store";
import { createShell, type DocumentLike, type Shell } from "./ui/shell";
import { shellModel, stageOptions, type AppState } from "./ui/shell-model";

export type CanvasMeasure = { cssWidth: number; cssHeight: number; dpr: number };

export type AppDeps = {
  doc: DocumentLike;
  /** The window: receives keydown, blur and resize listeners. */
  eventTarget: KeyTarget;
  getStorage: () => KeyValueStorage;
  scheduler: Scheduler;
  ctx2d: CanvasRenderingContext2D;
  measure: () => CanvasMeasure;
  /** `location.search`; the frame-time meter runs only when it holds `fps=1`. */
  search?: string;
  onFrameStats?: (stats: FrameStats) => void;
  registry?: readonly StageEntry[];
  /** Shared Reduce_Motion setting. Created from `getStorage` when absent. */
  reduceMotion?: ReduceMotion;
  /** Renderer factory; may return a Promise while the 3D chunk loads. Defaults to Renderer_2D. */
  makeRenderer?: RendererFactory;
  /** Builds the Renderer_2D fallback used by the context-loss swap. */
  make2d?: (options: RendererOptions) => Renderer;
  /** Removes the GL canvas and the `.is-3d` stage class (browser path only). */
  unmountGlCanvas?: () => void;
  /**
   * Start-screen idle loop (camera drift, 4.8). Needs both `idleScheduler` and `drawStartFrame`;
   * without either, no idle loop runs. `driftTick` is local to the loop and never reaches Game_State.
   */
  idleScheduler?: Scheduler;
  drawStartFrame?: (driftTick: number) => void;
  /** Called when a round starts and on dispose, so a start-screen preview can free the shared GL canvas. */
  releasePreview?: () => void;
  /** Tab visibility; the idle loop stops while hidden and resumes on `subscribe` notifications. */
  visibility?: { isHidden: () => boolean; subscribe: (onChange: () => void) => () => void };
};

export type App = {
  startRound(): void;
  /** Called by Renderer_3D when its WebGL context is lost: swaps to Renderer_2D on the same state. */
  onContextLost(): void;
  playAgain(): void;
  changeNeighbourhood(): void;
  getAppState(): AppState;
  dispose(): void;
};

/** Controls that handle Enter or Space themselves. */
const SELF_HANDLING_TAGS: ReadonlySet<string> = new Set(["BUTTON", "SELECT", "A", "INPUT", "TEXTAREA"]);

function targetHandlesKey(target: unknown): boolean {
  const tag = (target as { tagName?: unknown } | null | undefined)?.tagName;
  return typeof tag === "string" && SELF_HANDLING_TAGS.has(tag.toUpperCase());
}

/** Adds draw-call and triangle counts to the meter stats when the renderer exposes `stats`. */
function withRendererStats(
  sink: (stats: FrameStats) => void,
  getRenderer: () => Renderer | undefined,
): (stats: FrameStats) => void {
  return (stats) => {
    const info = (getRenderer() as { stats?: unknown }).stats;
    const s = typeof info === "function" ? (info as () => unknown)() : info;
    const r = s as { drawCalls?: unknown; triangles?: unknown } | null | undefined;
    if (r && typeof r.drawCalls === "number" && typeof r.triangles === "number") {
      sink({ ...stats, renderer: { drawCalls: r.drawCalls, triangles: r.triangles } });
    } else {
      sink(stats);
    }
  };
}

type Round = { ctx: SimContext; stageId: string; loop: GameLoop; renderer: Renderer; options: RendererOptions };

/** Only Renderer_3D owns GPU resources, so only it has `dispose`. */
function disposeOf(renderer: Renderer): (() => void) | null {
  const d = (renderer as { dispose?: unknown }).dispose;
  return typeof d === "function" ? () => (d as () => void).call(renderer) : null;
}

function isThenable(value: unknown): value is Promise<Renderer> {
  return typeof (value as { then?: unknown } | null)?.then === "function";
}

/** Returns null when the page lacks a required element. */
export function createApp(deps: AppDeps): App | null {
  const registry = deps.registry ?? STAGE_REGISTRY;
  const store = createHighScoreStore(deps.getStorage);
  const make2d = deps.make2d ?? createRenderer;
  const makeRenderer: RendererFactory = deps.makeRenderer ?? ((options) => make2d(options));
  const meterOn = isFpsMeterEnabled(deps.search ?? "");
  const reduceMotion = deps.reduceMotion ?? createReduceMotion({ getStorage: deps.getStorage, prefersReduced: () => false });
  const applyRootClass = (on: boolean): void => {
    deps.doc.documentElement?.classList.toggle("reduce-motion", on);
  };
  applyRootClass(reduceMotion.get());
  const checkbox = deps.doc.getElementById("reduce-motion");
  if (checkbox) {
    checkbox.checked = reduceMotion.get();
    checkbox.addEventListener("change", () => {
      reduceMotion.set(checkbox.checked === true);
    });
  }
  const unsubscribeMotion = reduceMotion.subscribe((on) => {
    applyRootClass(on);
    if (checkbox && checkbox.checked !== on) checkbox.checked = on;
    syncIdle();
  });

  let appState: AppState = { screen: "start", selectedStageId: "", startError: null, sim: null };
  let idleHandle: number | null = null;
  let driftTick = 0;

  /** Runs the idle loop only on the start screen with Reduce_Motion off and the tab visible. */
  function syncIdle(): void {
    const { idleScheduler, drawStartFrame, visibility } = deps;
    const want =
      !!idleScheduler && !!drawStartFrame && !disposed && appState.screen === "start" &&
      !reduceMotion.get() && !(visibility?.isHidden() ?? false);
    if (want && idleHandle === null && idleScheduler && drawStartFrame) {
      const frame = (): void => {
        idleHandle = null;
        if (!(appState.screen === "start" && !reduceMotion.get() && !disposed)) return;
        driftTick += 1;
        drawStartFrame(driftTick);
        idleHandle = idleScheduler.request(frame);
      };
      idleHandle = idleScheduler.request(frame);
    } else if (!want && idleHandle !== null) {
      idleScheduler?.cancel(idleHandle);
      idleHandle = null;
    }
  }
  const unsubscribeVisibility = deps.visibility?.subscribe(syncIdle);
  let round: Round | null = null;
  let shell: Shell | null = null;
  let starting = false;
  let disposed = false;

  const keyboard = createKeyboard({
    target: deps.eventTarget,
    getScreen: () => (appState.screen === "running" && round ? round.loop.getState().screen : "gameOver"),
  });

  function refresh(): void {
    shell?.apply(shellModel(appState, { registry, highScoreOf: (id) => store.read(id) }));
    syncIdle();
  }

  function fail(message: string): void {
    appState = { ...appState, screen: "start", startError: message, sim: null };
    refresh();
  }

  function onDraw(prev: GameState, state: GameState, alpha: number): void {
    // Read the renderer every frame so a context-loss swap takes effect on the next frame.
    round?.renderer.draw(deps.ctx2d, prev, state, alpha);
    if (appState.screen === "running" && appState.sim?.screen !== state.screen) {
      appState = { ...appState, sim: state };
      refresh();
    }
  }

  function startRound(): void {
    if (appState.screen !== "start" || starting || disposed) return;
    const stageOptionList = stageOptions(registry, appState.selectedStageId);
    const at = Math.max(0, stageOptionList.findIndex((o) => o.selected));
    const entry = registry[at];
    if (!entry) return fail("No neighbourhood is available");
    const resolved = resolveStage(entry);
    if (!resolved.ok) return fail(resolved.error.message);
    const built = buildStageMaze(resolved.value.preset);
    if (!built.ok) return fail(built.error.message);

    const maze = built.value;
    const index = buildMazeIndex(maze);
    const ctx: SimContext = { maze, index, config: DEFAULT_CONFIG };
    const stageId = resolved.value.stageId;
    const options: RendererOptions = { maze, index, config: DEFAULT_CONFIG,
      stageName: entry.displayName,
      reduceMotion: reduceMotion.get,
    };
    deps.releasePreview?.();
    const made = makeRenderer(options, maze.seed);
    if (!isThenable(made)) return finishStart(made, ctx, stageId, options);
    starting = true;
    made.then(
      (renderer) => {
        starting = false;
        if (disposed || appState.screen !== "start") return discard(renderer);
        finishStart(renderer, ctx, stageId, options);
      },
      () => {
        starting = false;
        if (!disposed) fail("Could not start the game");
      },
    );
  }

  function discard(renderer: Renderer): void {
    disposeOf(renderer)?.();
    deps.unmountGlCanvas?.();
  }

  function finishStart(renderer: Renderer, ctx: SimContext, stageId: string, options: RendererOptions): void {
    const size = deps.measure();
    renderer.resize(deps.ctx2d, size.cssWidth, size.cssHeight, size.dpr);

    round?.loop.stop();
    keyboard.drain();
    const initial = createRound(ctx, store.read(stageId));
    const loop = createGameLoop({
      ctx,
      initial,
      scheduler: deps.scheduler,
      store,
      drain: keyboard.drain,
      draw: onDraw,
      ...(meterOn && deps.onFrameStats
        ? { onFrameStats: withRendererStats(deps.onFrameStats, () => round?.renderer) }
        : {}),
    });
    round = { ctx, stageId, loop, renderer, options };
    appState = { screen: "running", selectedStageId: stageId, startError: null, sim: initial };
    refresh();
    loop.start();
  }

  function playAgain(): void {
    if (appState.screen !== "running" || !round) return;
    const next = createRound(round.ctx, store.read(round.stageId));
    keyboard.drain();
    round.loop.setState(next);
    appState = { ...appState, sim: next };
    refresh();
  }

  function changeNeighbourhood(): void {
    if (!round) return;
    round.loop.stop();
    const { width, height } = round.renderer.size;
    deps.ctx2d.clearRect(0, 0, width, height);
    appState = { screen: "start", selectedStageId: round.stageId, startError: null, sim: null };
    const old = round.renderer;
    round = null;
    discard(old);
    keyboard.drain();
    refresh();
  }

  function onContextLost(): void {
    if (!round || disposed) return;
    // Only Renderer_3D has `dispose`; a 2D round has nothing to swap.
    const old = round.renderer;
    if (!disposeOf(old)) return;
    const fallback = make2d(round.options);
    const size = deps.measure();
    fallback.resize(deps.ctx2d, size.cssWidth, size.cssHeight, size.dpr);
    round.renderer = fallback;
    discard(old);
    // `webglcontextrestored` is never wired to the app, so it is ignored for the rest of the round.
  }

  const onKeyDown = (e: KeyLike): void => {
    if (appState.screen !== "start") return;
    if (e.code !== "Enter" && e.code !== "Space") return;
    if (targetHandlesKey(e.target)) return;
    e.preventDefault();
    startRound();
  };
  const onResize = (): void => {
    if (!round) return;
    const size = deps.measure();
    round.renderer.resize(deps.ctx2d, size.cssWidth, size.cssHeight, size.dpr);
  };
  deps.eventTarget.addEventListener("keydown", onKeyDown as (e: never) => void);
  deps.eventTarget.addEventListener("resize", onResize as (e: never) => void);

  shell = createShell(deps.doc, {
    onPlay: startRound,
    onPlayAgain: playAgain,
    onChangeNeighbourhood: changeNeighbourhood,
    onSelectStage: (stageId) => {
      if (appState.screen !== "start") return;
      appState = { ...appState, selectedStageId: stageId, startError: null };
      refresh();
    },
  });
  if (!shell) {
    keyboard.dispose();
    deps.eventTarget.removeEventListener("keydown", onKeyDown as (e: never) => void);
    deps.eventTarget.removeEventListener("resize", onResize as (e: never) => void);
    return null;
  }
  refresh();

  return {
    startRound,
    onContextLost,
    playAgain,
    changeNeighbourhood,
    getAppState: () => appState,
    dispose() {
      disposed = true;
      syncIdle();
      deps.releasePreview?.();
      unsubscribeVisibility?.();
      unsubscribeMotion();
      round?.loop.stop();
      if (round) discard(round.renderer);
      keyboard.dispose();
      deps.eventTarget.removeEventListener("keydown", onKeyDown as (e: never) => void);
      deps.eventTarget.removeEventListener("resize", onResize as (e: never) => void);
    },
  };
}
