// Renderer_3D: Three.js WebGL frame on its own canvas, HUD drawn on the overlay 2D canvas.
// Same Renderer contract as Renderer_2D. Reads Game_State, never writes it.
import { WebGLRenderer, PerspectiveCamera } from "three";
import { drawHudLayer } from "../render/hud-layer";
import type { CanvasSize } from "../render/layout";
import type { Renderer, RendererOptions } from "../render/renderer";
import type { GameState } from "../sim/state";
import { bufferRatio, fitCamera, FOV_DEG, idleDrift, RENDER3D_MARGIN, TILT_DEG, type CameraPose } from "./camera";
import { monsterAnchors3d } from "./anchors";
import { watchContext } from "./context-loss";
import { introProgress, introTiltDeg } from "./intro";
import { applyFog, applyView, buildScene, disposeScene, updateScene } from "./scene";
import { createVignette } from "./vignette";

export type Renderer3DOptions = RendererOptions & {
  /** WebGL canvas created by the loader, inserted behind `#game`. */
  glCanvas: HTMLCanvasElement;
  /** Shared Reduce_Motion setting, read every frame. */
  reduceMotion: () => boolean;
  /** `maze.seed`. */
  seed: number;
  /** Called once when the WebGL context is lost; the app swaps to Renderer_2D. */
  onContextLost: () => void;
};

export type RenderStats = { drawCalls: number; triangles: number };

export type Renderer3D = Renderer & {
  /** Draw calls and triangles of the last frame (vignette included). */
  readonly stats: RenderStats;
  /**
   * Start-screen frame: the scene at the fitted tilt with the idle camera drift for `driftTick`
   * (no drift when Reduce_Motion is on). Clears the overlay; draws no HUD. Never changes `state`.
   */
  drawIdle(ctx: CanvasRenderingContext2D, state: GameState, driftTick: number): void;
  dispose(): void;
};

const DEG = Math.PI / 180;

export function createRenderer3D(options: Renderer3DOptions): Renderer3D {
  const { maze, config, stageName, glCanvas, reduceMotion } = options;
  const gl = new WebGLRenderer({ canvas: glCanvas, antialias: true, powerPreference: "high-performance" });
  gl.autoClear = false;
  gl.info.autoReset = false;
  const handle = buildScene(maze);
  const vignette = createVignette();
  const camera = new PerspectiveCamera(FOV_DEG, 4 / 3, 1, 2000);
  camera.up.set(0, 0, -1);
  const stats: RenderStats = { drawCalls: 0, triangles: 0 };
  const unwatch = watchContext(glCanvas, options.onContextLost, () => {});

  let size: CanvasSize = { width: 800, height: 600 };
  let dpr = 1;
  let pose: CameraPose = fitCamera(handle.data.extent, size, RENDER3D_MARGIN, TILT_DEG);
  let distance = 1;
  let disposed = false;
  let lastPrev: GameState | null = null;

  function refit(): void {
    pose = fitCamera(handle.data.extent, size, RENDER3D_MARGIN, TILT_DEG);
    const t = pose.target;
    const p = pose.position;
    distance = Math.hypot(p.x - t.x, p.y - t.y, p.z - t.z);
    camera.aspect = size.width / size.height;
    camera.updateProjectionMatrix();
    applyFog(handle, distance);
    applyView(handle, pose, size);
    placeCamera(TILT_DEG);
  }

  /** Orbits the camera about the fitted target at the fitted distance with the given tilt from vertical. */
  function placeCamera(tiltDeg: number): void {
    const t = pose.target;
    if (tiltDeg === TILT_DEG) {
      camera.position.set(pose.position.x, pose.position.y, pose.position.z);
    } else {
      const a = tiltDeg * DEG;
      camera.position.set(t.x, t.y + Math.cos(a) * distance, t.z + Math.sin(a) * distance);
    }
    camera.lookAt(t.x, t.y, t.z);
  }

  refit();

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
    resize(ctx, cssWidth, cssHeight, nextDpr) {
      size = { width: Math.max(1, cssWidth), height: Math.max(1, cssHeight) };
      dpr = nextDpr > 0 ? nextDpr : 1;
      gl.setPixelRatio(bufferRatio(dpr));
      gl.setSize(size.width, size.height, false);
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
    draw(ctx, prev, state, alpha) {
      if (disposed) return;
      lastPrev = prev;
      const rm = reduceMotion();
      updateScene(handle, prev, state, alpha, rm, state.tick);
      const progress = state.resetEpoch > 0 ? 1 : introProgress(state.tick, config.tickRate, rm);
      placeCamera(progress < 1 ? introTiltDeg(progress) : TILT_DEG);
      gl.info.reset();
      gl.clear();
      gl.render(handle.scene, camera);
      gl.render(vignette.scene, vignette.camera);
      stats.drawCalls = gl.info.render.calls;
      stats.triangles = gl.info.render.triangles;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, size.width, size.height);
      drawHudLayer(ctx, state, stageName, size, config, true);
    },
    drawIdle(ctx, state, driftTick) {
      if (disposed) return;
      const rm = reduceMotion();
      updateScene(handle, state, state, 0, rm, state.tick);
      const drifted = idleDrift(pose, driftTick, rm);
      camera.position.set(drifted.position.x, drifted.position.y, drifted.position.z);
      camera.lookAt(drifted.target.x, drifted.target.y, drifted.target.z);
      gl.info.reset();
      gl.clear();
      gl.render(handle.scene, camera);
      gl.render(vignette.scene, vignette.camera);
      stats.drawCalls = gl.info.render.calls;
      stats.triangles = gl.info.render.triangles;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, size.width, size.height);
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      unwatch();
      disposeScene(handle);
      vignette.dispose();
      gl.dispose();
    },
  };
}
