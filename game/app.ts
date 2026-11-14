// App wiring: composes the Stage registry, storage, keyboard, loop, renderer and HTML shell.
// Every browser global is injected, so this runs under Node in tests. main.ts is the only
// place that touches the real globals.

import { buildMazeIndex } from "../planner/maze-index";
import { DEFAULT_CONFIG } from "./config";
import { createKeyboard, type KeyLike, type KeyTarget } from "./input/keyboard";
import { createGameLoop, isFpsMeterEnabled, type FrameStats, type GameLoop, type Scheduler } from "./loop/game-loop";
import { createRenderer, type Renderer, type RendererOptions } from "./render/renderer";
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
  makeRenderer?: (options: RendererOptions) => Renderer;
};

export type App = {
  startRound(): void;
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

type Round = { ctx: SimContext; stageId: string; loop: GameLoop; renderer: Renderer };

/** Returns null when the page lacks a required element. */
export function createApp(deps: AppDeps): App | null {
  const registry = deps.registry ?? STAGE_REGISTRY;
  const store = createHighScoreStore(deps.getStorage);
  const makeRenderer = deps.makeRenderer ?? createRenderer;
  const meterOn = isFpsMeterEnabled(deps.search ?? "");
  const attribution = deps.doc.getElementById("attribution");

  let appState: AppState = { screen: "start", selectedStageId: "", startError: null, sim: null };
  let round: Round | null = null;
  let shell: Shell | null = null;

  const keyboard = createKeyboard({
    target: deps.eventTarget,
    getScreen: () => (appState.screen === "running" && round ? round.loop.getState().screen : "gameOver"),
  });

  function refresh(): void {
    shell?.apply(shellModel(appState, { registry, highScoreOf: (id) => store.read(id) }));
    // The canvas draws its own attribution while a round runs.
    if (attribution) attribution.hidden = appState.screen === "running";
  }

  function fail(message: string): void {
    appState = { ...appState, screen: "start", startError: message, sim: null };
    refresh();
  }

  function onDraw(renderer: Renderer, prev: GameState, state: GameState, alpha: number): void {
    renderer.draw(deps.ctx2d, prev, state, alpha);
    if (appState.screen === "running" && appState.sim?.screen !== state.screen) {
      appState = { ...appState, sim: state };
      refresh();
    }
  }

  function startRound(): void {
    if (appState.screen !== "start") return;
    const options = stageOptions(registry, appState.selectedStageId);
    const at = Math.max(0, options.findIndex((o) => o.selected));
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
    const renderer = makeRenderer({ maze, index, config: DEFAULT_CONFIG, stageName: entry.displayName });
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
      draw: (prev, state, alpha) => onDraw(renderer, prev, state, alpha),
      ...(meterOn && deps.onFrameStats ? { onFrameStats: deps.onFrameStats } : {}),
    });
    round = { ctx, stageId, loop, renderer };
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
    round = null;
    keyboard.drain();
    refresh();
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
    playAgain,
    changeNeighbourhood,
    getAppState: () => appState,
    dispose() {
      round?.loop.stop();
      keyboard.dispose();
      deps.eventTarget.removeEventListener("keydown", onKeyDown as (e: never) => void);
      deps.eventTarget.removeEventListener("resize", onResize as (e: never) => void);
    },
  };
}
