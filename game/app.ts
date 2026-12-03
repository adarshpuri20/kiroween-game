// App wiring: composes the Stage registry, storage, player input (keys and swipes), loop, renderer and HTML shell. Every browser
// global is injected, so this runs under Node in tests; main.ts is the only place that touches the real ones.
import type { LabelLookup } from "../planner";
import { createCoordinator, type Coordinator } from "./agents/coordinator";
import type { BubbleWiring } from "./agents/bubble-wiring";
import type { FacePopWiring } from "./ui/face-pop/face-pop-wiring";
import type { McpClient } from "./agents/mcp-client";
import { afterPaint, bindReduceMotion, bindWarmBadge, type DevAidsGetter, makeSyncBadge, type McpWarm, devLoopOptions, disposeOf, isThenable, loadCityThen, targetHandlesKey, withRendererStats } from "./app-helpers";
import type { BuildingsFile } from "../maze/buildings-file";
import type { KeyLike, KeyTarget } from "./input/keyboard";
import { createPlayerInput } from "./input/input";
import { prepareRound } from "./round-prep";
import type { PointerTarget } from "./input/touch";
import { createGameLoop, isFpsMeterEnabled, type FrameStats, type GameLoop, type Scheduler } from "./loop/game-loop";
import { createRenderer, type Renderer, type RendererOptions } from "./render/renderer";
import type { RendererFactory } from "./render-select";
import { createReduceMotion, type ReduceMotion } from "./settings/reduce-motion";
import type { SoundAdapter } from "./audio/sound-adapter";
import { createRound, type Effect, type GameState, type SimContext } from "./sim/state";
import { STAGE_REGISTRY, type StageEntry } from "./stages";
import { createHighScoreStore, type KeyValueStorage } from "./storage/high-score-store";
import { createShell, type DocumentLike, type Shell } from "./ui/shell";
import { shellModel, type AppState } from "./ui/shell-model";

export type CanvasMeasure = { cssWidth: number; cssHeight: number; dpr: number };

export type AppDeps = {
  doc: DocumentLike;
  /** The window: receives keydown, blur and resize listeners. */
  eventTarget: KeyTarget;
  /** The game area: receives pointer listeners, so a swipe steers like an arrow key. Absent: keyboard only. */
  touchTarget?: PointerTarget;
  getStorage: () => KeyValueStorage;
  scheduler: Scheduler;
  ctx2d: CanvasRenderingContext2D;
  measure: () => CanvasMeasure;
  /** `location.search`; the frame-time meter runs only when it holds `fps=1`. */
  search?: string;
  onFrameStats?: (stats: FrameStats) => void;
  registry?: readonly StageEntry[];
  /**
   * Plan-ahead wiring. Absent: the Simulation plans locally on every Beat. `client` is null when
   * VITE_MCP_URL is unset, and then no request is ever sent.
   */
  agents?: { client: McpClient | null; now: () => number; isDev: boolean; warn: (line: string) => void };
  /** Whether VITE_MCP_URL is set (Agents badge); defaults to a non-null `agents.client`. */
  mcpUrlSet?: boolean;
  mcpWarm?: McpWarm; // set once the boot warm-up got /health; the badge reads MCP before the first plan
  /** Receives the Coordinator of each round (for the badge, task 8.2); null when a round ends. */
  onCoordinator?: (coordinator: Coordinator | null) => void;
  bubbles?: BubbleWiring; // intent bubbles over #bubble-layer (main.ts); absent: none
  facePop?: FacePopWiring; // monster face cards over #face-pop-layer (main.ts); renderer and UI only
  audio?: SoundAdapter; // built in main.ts; absent: no sound; read-only on the sim
  /** Shared Reduce_Motion setting. Created from `getStorage` when absent. */
  reduceMotion?: ReduceMotion;
  steering?: () => import("./config").GameConfig["steering"]; // read at each round start; absent: "screen"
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
  devAids?: DevAidsGetter; // dev-only play-test aids (task 6.4); main.ts supplies it only under import.meta.env.DEV
  /** Loads the Stage's Buildings_File before the renderer is created (6.2). Resolves null on failure, never logs. */
  loadCity?: (shortName: string) => Promise<BuildingsFile | null>;
};

export type App = {
  startRound(): void;
  /** Called by Renderer_3D when its WebGL context is lost: swaps to Renderer_2D on the same state. */
  onContextLost(): void;
  playAgain(): void;
  changeNeighbourhood(): void;
  getAppState(): AppState;
  /** Selects a Stage on the start screen (the custom-map field uses it after adding a Stage). */
  selectStage(stageId: string): void;
  dispose(): void;
};

type Round = {
  ctx: SimContext;
  stageId: string;
  loop: GameLoop;
  renderer: Renderer;
  options: RendererOptions;
  coordinator: Coordinator | null;
};

/** Returns null when the page lacks a required element. */
export function createApp(deps: AppDeps): App | null {
  const registry = deps.registry ?? STAGE_REGISTRY;
  const store = createHighScoreStore(deps.getStorage);
  const make2d = deps.make2d ?? createRenderer;
  const makeRenderer: RendererFactory = deps.makeRenderer ?? ((options) => make2d(options));
  const meterOn = isFpsMeterEnabled(deps.search ?? "");
  const reduceMotion = deps.reduceMotion ?? createReduceMotion({ getStorage: deps.getStorage, prefersReduced: () => false });
  const unsubscribeMotion = bindReduceMotion(deps.doc, reduceMotion, () => syncIdle());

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

  const input = createPlayerInput({
    keyTarget: deps.eventTarget,
    touchTarget: deps.touchTarget,
    getScreen: () => (appState.screen === "running" && round ? round.loop.getState().screen : "gameOver"),
  });

  const syncBadge = makeSyncBadge(deps, () => shell, () => round?.coordinator ?? null);
  const unsubscribeWarm = bindWarmBadge(deps.mcpWarm, syncBadge);

  function refresh(): void {
    syncBadge();
    shell?.apply(shellModel(appState, { registry, highScoreOf: (id) => store.read(id) }));
    syncIdle();
  }

  function selectStage(stageId: string): void {
    if (appState.screen !== "start") return;
    appState = { ...appState, selectedStageId: stageId, startError: null };
    refresh();
  }

  function fail(message: string): void {
    appState = { ...appState, screen: "start", startError: message, sim: null };
    refresh();
  }

  function onDraw(prev: GameState, state: GameState, alpha: number): void {
    // Read the renderer every frame so a context-loss swap takes effect on the next frame.
    round?.renderer.draw(deps.ctx2d, prev, state, alpha);
    if (round) { deps.bubbles?.frame(round.renderer, prev, state, alpha); deps.facePop?.frame(round.renderer, round.ctx.index, prev, state, alpha); }
    deps.devAids?.()?.onDraw(state); syncBadge();
    if (appState.screen === "running" && appState.sim?.screen !== state.screen) {
      appState = { ...appState, sim: state };
      refresh();
    }
  }

  function startRound(): void {
    if (appState.screen !== "start" || starting || disposed) return;
    const prepared = prepareRound(registry, appState.selectedStageId, reduceMotion.get, deps.steering?.() ?? "screen");
    if (!prepared.ok) return fail(prepared.message);
    const { ctx, stageId, shortName, seed, options, labels } = prepared.value;
    deps.releasePreview?.();
    starting = true; // also covers the building-file load, so a second start is ignored
    // The loading panel goes up first (this also stops the start-screen preview loop), and the heavy work waits
    // until the browser has painted it: building the city and the first frame stalls the main thread for a moment.
    appState = { ...appState, screen: "loading", selectedStageId: stageId, startError: null };
    refresh();
    afterPaint(deps.idleScheduler, () => {
      if (disposed || appState.screen !== "loading") { starting = false; return; }
      // The building file is awaited before the renderer exists and handed to the scene build.
      loadCityThen(deps.loadCity, shortName, (city) => {
        starting = false;
        if (disposed || appState.screen !== "loading") return;
        const made = makeRenderer(options, seed, city);
        if (!isThenable(made)) return finishStart(made, ctx, stageId, options, labels);
        starting = true;
        const done = (): void => { starting = false; };
        made.then(
          (renderer) => { done(); if (disposed || appState.screen !== "loading") return discard(renderer); finishStart(renderer, ctx, stageId, options, labels); },
          () => { done(); if (!disposed) fail("Could not start the game"); },
        );
      }, () => { starting = false; if (!disposed) fail("Could not start the game"); });
    });
  }

  function discard(renderer: Renderer): void {
    disposeOf(renderer)?.();
    deps.unmountGlCanvas?.();
  }

  function finishStart(renderer: Renderer, ctx: SimContext, stageId: string, options: RendererOptions, labels: LabelLookup): void {
    const size = deps.measure();
    renderer.resize(deps.ctx2d, size.cssWidth, size.cssHeight, size.dpr);

    round?.loop.stop();
    round?.coordinator?.dispose();
    input.drain(); deps.bubbles?.clear(); deps.facePop?.clear();
    const initial = createRound(ctx, store.read(stageId));
    const coordinator = deps.agents ? createCoordinator({ ctx, labels, ...deps.agents }) : null;
    deps.onCoordinator?.(coordinator);
    const loop = createGameLoop({
      ctx,
      initial,
      ...(coordinator ? { beatPlans: (s: GameState) => coordinator.onTick(s) } : {}),
      ...devLoopOptions(deps.devAids, deps.audio, ctx, initial), // audio tap plus the dev-only aids (task 6.4)
      scheduler: deps.scheduler,
      store,
      drain: input.drain,
      draw: onDraw,
      ...(meterOn && deps.onFrameStats
        ? { onFrameStats: withRendererStats(deps.onFrameStats, () => round?.renderer) }
        : {}),
    });
    round = { ctx, stageId, loop, renderer, options, coordinator };
    // First draw while the loading panel is still up: the first frame of a new scene compiles its materials,
    // which would otherwise freeze the countdown. Drawing the initial state twice is harmless (no state changes).
    onDraw(initial, initial, 0);
    appState = { screen: "running", selectedStageId: stageId, startError: null, sim: initial };
    refresh();
    loop.start();
  }

  function playAgain(): void {
    if (appState.screen !== "running" || !round) return;
    const next = createRound(round.ctx, store.read(round.stageId));
    input.drain(); deps.bubbles?.clear(); deps.facePop?.clear();
    round.coordinator?.reset();
    round.loop.setState(next); deps.devAids?.()?.reset(round.ctx, next);
    appState = { ...appState, sim: next };
    refresh();
  }

  function changeNeighbourhood(): void {
    if (!round) return;
    round.loop.stop();
    round.coordinator?.dispose();
    deps.onCoordinator?.(null);
    const { width, height } = round.renderer.size;
    deps.ctx2d.clearRect(0, 0, width, height);
    appState = { screen: "start", selectedStageId: round.stageId, startError: null, sim: null };
    const old = round.renderer;
    round = null;
    discard(old);
    input.drain(); deps.bubbles?.clear(); deps.facePop?.clear();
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
    onPlay: startRound, onPlayAgain: playAgain, onChangeNeighbourhood: changeNeighbourhood, onSelectStage: selectStage,
    onResume: () => { if (round?.loop.getState().screen === "paused") input.push({ type: "pause" }); }, // same event as P and Esc
    onMainMenu: changeNeighbourhood,
  });
  if (!shell) {
    input.dispose();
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
    selectStage,
    dispose() {
      disposed = true;
      syncIdle();
      deps.releasePreview?.();
      unsubscribeVisibility?.();
      unsubscribeMotion(); unsubscribeWarm(); deps.facePop?.dispose();
      round?.loop.stop();
      round?.coordinator?.dispose();
      if (round) discard(round.renderer);
      input.dispose();
      deps.eventTarget.removeEventListener("keydown", onKeyDown as (e: never) => void);
      deps.eventTarget.removeEventListener("resize", onResize as (e: never) => void);
    },
  };
}
