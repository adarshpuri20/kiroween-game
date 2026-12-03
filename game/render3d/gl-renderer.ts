// Renderer_3D: Three.js WebGL frame on its own canvas, HUD drawn on the overlay 2D canvas.
// Same Renderer contract as Renderer_2D. Reads Game_State, never writes it.
//
// Quality tiers (task 6.2): a TierController picks high/medium/low from a 2 s probe (or from `?quality=`).
// Round-start signal for the probe: the first `draw`, a change of `state.resetEpoch` (a life was lost),
// or `state.tick` going backwards (a new round drawn by the same renderer). A new game normally builds a
// new renderer, so its first `draw` starts the probe.
import { ACESFilmicToneMapping, PerspectiveCamera, SRGBColorSpace, WebGLRenderer } from "three";
import { drawHudLayer } from "../render/hud-layer";
import type { CanvasSize } from "../render/layout";
import type { Renderer, RendererOptions } from "../render/renderer";
import type { GameState } from "../sim/state";
import { bufferRatio, clipPlanes, frameRadius, FOV_DEG, idleDrift, projectToCanvas, slabFitMargins, TILT_DEG, type CameraPose } from "./camera";
import { cameraUp, fitCameraToPointsYawed, nudgeOffset, orbitPosition } from "./camera-yaw";
import { createHintFader, drawTurnHints } from "../render/turn-hints-draw";
import { turnHints } from "../sim/turn-hints";
import { toScene } from "./world";
import { validateCity } from "./city/loader";
import type { BuildingsFile } from "../../maze/buildings-file";
import { monsterAnchors3d, woodyRect3d } from "./anchors";
import { watchContext } from "./context-loss";
import { setActorTier } from "./characters/tier-boost";
import { setBlobTier } from "./contact-blobs";
import { introProgress, introTiltDeg } from "./intro";
import { registerFrameCheckTarget, type LastDraw } from "./frame-check/target";
import { MaterialSwap } from "./pipeline/material-swap";
import { createPipeline, type PipelineHandle, type PipelineOptions } from "./pipeline/pipeline";
import { measureRender } from "./quality/probe-measure";
import { parseQualityOverride } from "./quality/quality-override";
import { createTierController } from "./quality/tier-controller";
import type { QualityTier } from "./quality/tier-selector";
import { applyFog, applyView, buildScene, disposeScene, setCityTier, updateScene } from "./scene";
import { updateSceneFade } from "./scene-fade";
import { createVignette } from "./vignette";
import { pushDeathLook } from "./death-look";
import { pushTension } from "./proximity-wiring";
import { loadFaceAtlas } from "./characters/faces/face-atlas";
import { FACE_URLS } from "./characters/faces/face-assets";
import { setFaceAtlas } from "./characters/faces/face-quads";
import { createVectorFaceCanvas } from "./characters/faces/face-source";

export type Renderer3DOptions = RendererOptions & {
  /** WebGL canvas created by the loader, inserted behind `#game`. */
  glCanvas: HTMLCanvasElement;
  /** Shared Reduce_Motion setting, read every frame. */
  reduceMotion: () => boolean;
  /** `maze.seed`. */
  seed: number;
  /** Called once when the WebGL context is lost; the app swaps to Renderer_2D. */
  onContextLost: () => void;
  /** The Stage's loaded Buildings_File, or null/absent for streets, slab and trees only. */
  city?: BuildingsFile | null;
  /** `location.search`, read for `?quality=`. Default "". */
  search?: string;
  /** Millisecond clock for the Tier_Probe, supplied from the edge (main.ts). Default: a clock that never advances. */
  nowMs?: () => number;
  /** Receives the single warning when the pipeline falls back to low (main.ts passes `console.warn`). */
  warn?: (message: string, error: unknown) => void;
  /** Test hook: replaces `createPipeline`. */
  pipelineFactory?: (options: PipelineOptions) => PipelineHandle;
};

export type RenderStats = { drawCalls: number; triangles: number };

export type Renderer3D = Renderer & {
  /** Draw calls and triangles of the last frame, summed over every pass (vignette included). */
  readonly stats: RenderStats;
  /** Tier of the pipeline in use. High while probing; low after a pipeline failure. */
  readonly quality: QualityTier;
  /**
   * Start-screen frame: the scene at the fitted tilt with the idle camera drift for `driftTick`
   * (no drift when Reduce_Motion is on). Clears the overlay; draws no HUD. Never changes `state`.
   */
  drawIdle(ctx: CanvasRenderingContext2D, state: GameState, driftTick: number): void;
  dispose(): void;
};


export function createRenderer3D(options: Renderer3DOptions): Renderer3D {
  const { maze, config, stageName, glCanvas, reduceMotion } = options;
  const nowMs = options.nowMs ?? (() => 0);
  const gl = new WebGLRenderer({ canvas: glCanvas, antialias: true, powerPreference: "high-performance" });
  gl.autoClear = false;
  gl.info.autoReset = false;
  gl.toneMapping = ACESFilmicToneMapping;
  gl.outputColorSpace = SRGBColorSpace;
  // Shadows are configured per tier by the pipeline (applyShadowTier); not forced off here.
  const handle = buildScene(maze, options.city ? validateCity(options.city, maze) : null);
  if (handle.fadeWarning) options.warn?.(handle.fadeWarning, null);
  const vignette = createVignette();
  const swap = new MaterialSwap(handle.occluders, handle.bloomUniforms);
  const camera = new PerspectiveCamera(FOV_DEG, 4 / 3, 1, 2000);
  const yaw = config.gridYawDeg ?? 0; // play-feel 3.3: the stage's Grid_Yaw
  const up = cameraUp(yaw); // north turned by the Grid_Yaw, so lookAt keeps the turn
  camera.up.set(up.x, up.y, up.z);
  const stats: RenderStats = { drawCalls: 0, triangles: 0 };
  const unwatch = watchContext(glCanvas, options.onContextLost, () => {});
  const controller = createTierController({ override: parseQualityOverride(options.search ?? ""), nowMs });
  const makePipeline = options.pipelineFactory ?? createPipeline;

  let size: CanvasSize = { width: 800, height: 600 };
  let dpr = 1;
  let pose: CameraPose = fitCameraToPointsYawed(handle.data.framePoints, size, slabFitMargins(size), TILT_DEG, yaw);
  let distance = 1;
  let disposed = false;
  let lastPrev: GameState | null = null;
  let pipeline: PipelineHandle | null = null;
  let forcedLow = false;
  let seenEpoch = -1;
  let seenTick = -1;
  let atlasCanvas: unknown = null; // the packed face atlas canvas, shared with the 2D face cards
  let vectorFaces: HTMLCanvasElement | null | undefined; // built on first use while the atlas is not packed
  let lastDraw: LastDraw | null = null; // dev only: read by the frame-check actorsOut probe
  const hintFader = createHintFader(); // play-feel 4: key-caps at the junction ahead
  const simCtx = { maze, index: options.index, config };

  function refit(): void {
    pose = fitCameraToPointsYawed(handle.data.framePoints, size, slabFitMargins(size), TILT_DEG, yaw);
    const t = pose.target;
    const p = pose.position;
    distance = Math.hypot(p.x - t.x, p.y - t.y, p.z - t.z);
    const planes = clipPlanes(distance, frameRadius(handle.data.framePoints, t));
    camera.near = planes.near;
    camera.far = planes.far;
    camera.aspect = size.width / size.height;
    camera.updateProjectionMatrix();
    applyFog(handle, distance);
    applyView(handle, pose, size); // also writes `uViewportCss`
    placeCamera(TILT_DEG);
  }

  /** Orbits the camera about the fitted target at the fitted distance with the given tilt from vertical. */
  function placeCamera(tiltDeg: number): void {
    const t = pose.target;
    if (tiltDeg === TILT_DEG) {
      camera.position.set(pose.position.x, pose.position.y, pose.position.z);
    } else {
      const p = orbitPosition(t, distance, tiltDeg, yaw);
      camera.position.set(p.x, p.y, p.z);
    }
    camera.lookAt(t.x, t.y, t.z);
  }

  /** Death beat camera nudge: slides camera and target together by `m` metres along x (no turn). */
  function nudgeCamera(m: number): void {
    if (m === 0) return;
    const d = nudgeOffset(m, yaw); // along the turned screen's right (kiro-review-fixes 3)
    camera.position.x += d.x;
    camera.position.z += d.z;
    camera.lookAt(pose.target.x + d.x, pose.target.y, pose.target.z + d.z);
  }

  function wantedTier(): QualityTier {
    return forcedLow ? "low" : controller.tier;
  }

  /** Builds the pipeline for the wanted tier; rebuilds (and disposes the old one) only when the tier changed. */
  function ensurePipeline(): PipelineHandle {
    const tier = wantedTier();
    if (pipeline && pipeline.tier === tier) return pipeline;
    pipeline?.dispose();
    const next = makePipeline({
      renderer: gl, scene: handle.scene, camera, tier, swap,
      shadow: { light: handle.moonlight, slab: handle.slabBox },
      onRequestLow: () => { forcedLow = true; },
      warn: options.warn,
    });
    if (next.fellBack) forcedLow = true;
    next.resize(size.width, size.height, dpr);
    setBlobTier(handle.blobs, next.tier);
    setActorTier(handle, next.tier);
    setCityTier(handle, next.tier);
    pipeline = next;
    return next;
  }

  /** Starts or restarts the probe on the first draw, a new epoch or a tick that went backwards. */
  function watchRound(state: GameState): void {
    if (seenEpoch < 0 || state.resetEpoch !== seenEpoch || state.tick < seenTick) controller.onRoundStart();
    seenEpoch = state.resetEpoch;
    seenTick = state.tick;
  }

  /** One frame of GL work. While probing, times it up to a GPU finish and feeds the controller. */
  function renderFrame(): void {
    const probing = controller.probing && !forcedLow;
    const cost = measureRender(
      probing, nowMs,
      () => {
        const active = ensurePipeline();
        pushDeathLook(active.passes, vignette.uniforms, handle.fx);
        pushTension(active.passes, vignette.uniforms, handle.tension);
        gl.info.reset();
        gl.clear();
        active.render();
        if (!active.vignetteFolded) gl.render(vignette.scene, vignette.camera);
        stats.drawCalls = gl.info.render.calls;
        stats.triangles = gl.info.render.triangles;
      },
      () => gl.getContext().finish(),
    );
    if (probing) controller.onFrame(cost);
  }

  // Face atlas: packed after the scene is built (the quads draw nothing until then). Never throws, never logs.
  void loadFaceAtlas(FACE_URLS).then(
    (atlas) => {
      if (disposed) atlas.texture.dispose();
      else {
        setFaceAtlas(handle.faces, atlas);
        // The face cards reuse this packed canvas (no second load); a raster atlas has none, so cards draw vector faces.
        if (atlas.mode === "canvas") atlasCanvas = (atlas.texture as { image?: unknown }).image ?? null;
      }
    },
    () => {},
  );

  refit();
  if (import.meta.env.DEV) {
    registerFrameCheckTarget({ gl, camera, handle, swap, render: renderFrame, place: () => placeCamera(TILT_DEG), pipeline: () => pipeline, lastDraw: () => lastDraw });
    // `?look=old|new` (task 15.10): the module loads late, so it also re-applies to the live scene.
    void import("./dev-look").then((m) => {
      m.installDevLook(typeof window === "undefined" ? "" : window.location.search);
      m.refreshDevLook(handle, pipeline?.tier);
    });
  }

  return {
    get size() {
      return size;
    },
    get dpr() {
      return dpr;
    },
    get stats() {
      return stats;
    },
    get quality() {
      return pipeline ? pipeline.tier : wantedTier();
    },
    resize(ctx, cssWidth, cssHeight, nextDpr) {
      size = { width: Math.max(1, cssWidth), height: Math.max(1, cssHeight) };
      dpr = nextDpr > 0 ? nextDpr : 1;
      gl.setPixelRatio(bufferRatio(dpr));
      gl.setSize(size.width, size.height, false);
      pipeline?.resize(size.width, size.height, dpr);
      ctx.canvas.width = Math.max(1, Math.round(size.width * dpr));
      ctx.canvas.height = Math.max(1, Math.round(size.height * dpr));
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      refit();
    },
    monsterAnchors(state, alpha, prevState) {
      return monsterAnchors3d(
        handle.index, pose, size, config, prevState ?? lastPrev ?? state, state, alpha, reduceMotion(),
      );
    },
    woodyRect(state, alpha, prevState) {
      return woodyRect3d(handle.index, pose, size, config, prevState ?? lastPrev ?? state, state, alpha, reduceMotion());
    },
    faceSource() {
      if (atlasCanvas !== null) return atlasCanvas;
      if (vectorFaces === undefined) vectorFaces = createVectorFaceCanvas();
      return vectorFaces;
    },
    draw(ctx, prev, state, alpha) {
      if (disposed) return;
      lastPrev = prev;
      watchRound(state);
      const rm = reduceMotion();
      if (import.meta.env.DEV) lastDraw = { prev, state, alpha, reduceMotion: rm };
      updateScene(handle, prev, state, alpha, rm, state.tick);
      const progress = state.resetEpoch > 0 ? 1 : introProgress(state.tick, config.tickRate, rm);
      placeCamera(progress < 1 ? introTiltDeg(progress) : TILT_DEG);
      nudgeCamera(handle.fx.nudgeM);
      updateSceneFade(handle, camera.position, (state.tick + alpha) / config.tickRate, rm);
      renderFrame();
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, size.width, size.height);
      const live = progress >= 1 && state.screen === "playing" && options.turnHints?.() === true;
      const hints = hintFader.step(live ? turnHints(state, simCtx) : null, (state.tick + alpha) / config.tickRate, rm);
      if (hints.model) drawTurnHints(ctx, hints.model, hints.opacity, (v) => projectToCanvas(pose, size, toScene(v.x, v.y, 1.2)));
      drawHudLayer(ctx, state, stageName, size, config, true);
    },
    drawIdle(ctx, state, driftTick) {
      if (disposed) return;
      const rm = reduceMotion();
      if (import.meta.env.DEV) lastDraw = { prev: state, state, alpha: 0, reduceMotion: rm };
      updateScene(handle, state, state, 0, rm, state.tick);
      const drifted = idleDrift(pose, driftTick, rm);
      camera.position.set(drifted.position.x, drifted.position.y, drifted.position.z);
      camera.lookAt(drifted.target.x, drifted.target.y, drifted.target.z);
      updateSceneFade(handle, camera.position, driftTick / config.tickRate, rm);
      renderFrame();
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, size.width, size.height);
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      if (import.meta.env.DEV) registerFrameCheckTarget(null);
      unwatch();
      pipeline?.dispose();
      pipeline = null;
      swap.dispose();
      disposeScene(handle);
      vignette.dispose();
      gl.dispose();
    },
  };
}
