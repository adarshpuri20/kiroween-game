// Three scene assembly. buildScene needs no GL context; updateScene writes into existing objects only.
import { Scene, type BufferGeometry, type Mesh, type ShaderMaterial } from "three";
import type { Maze } from "../../maze/types";
import { buildMazeIndex, positionToXY, type MazeIndex } from "../../planner/maze-index";
import { DEFAULT_CONFIG, type GameConfig } from "../config";
import { interpolatedXY } from "../render/interpolate";
import type { GameState } from "../sim/state";
import { applyWolfyForm, createWolfy, createWoody, WOLFY_SCALE, type WolfyRig, type WoodyRig } from "./actor-meshes";
import { flashOn, nextFacing, wobble, wolfyForm, wolfyMaterial } from "./actors";
import { introProgress, introRise } from "./intro";
import { disposeMaterials, createMaterials, type Materials } from "./materials";
import { buildSceneData, type SceneData } from "./scene-data";
import { createProps, updateBats, updateLamps, updatePickups, type Props, type View } from "./scene-props";
import { buildWorld, setFogForCamera } from "./scene-world";
import { toScene, type Vec3 } from "./world";

export type SceneHandle = {
  scene: Scene;
  data: SceneData;
  index: MazeIndex;
  seed: number;
  config: GameConfig;
  materials: Materials;
  props: Props;
  woody: WoodyRig;
  wolfy: WolfyRig;
  walls: Mesh;
  roofs: Mesh;
  /** Half the extent diagonal in metres. */
  radius: number;
  /** Camera and canvas for the bat-avoids-actors rule. Set by the renderer after each fit. */
  view: View | null;
  /** Last facing (yaw radians) of each actor, kept when the heading is zero. */
  facing: { woody: number; wolfy: number };
  /** Scratch positions written each frame (Scene_Space). */
  actors: [Vec3, Vec3];
};

export function buildScene(maze: Maze): SceneHandle {
  const data = buildSceneData(maze);
  const materials = createMaterials();
  const scene = new Scene();
  const world = buildWorld(scene, data, materials);
  const props = createProps(data, materials, world.group);
  const woody = createWoody(materials);
  const wolfy = createWolfy(materials);
  scene.add(woody.root, wolfy.root);
  const e = data.extent;
  const radius = Math.hypot(e.maxX - e.minX, e.maxY - e.minY) / 2;
  setFogForCamera(scene, radius * 2, radius);
  const meshNamed = (n: string): Mesh => world.group.getObjectByName(n) as Mesh;
  return {
    scene, data, index: buildMazeIndex(maze), seed: maze.seed, config: DEFAULT_CONFIG, materials, props,
    woody, wolfy, walls: meshNamed("walls"), roofs: meshNamed("roofs"), radius, view: null,
    facing: { woody: 0, wolfy: 0 },
    actors: [{ x: 0, y: 0, z: 0 }, { x: 0, y: 0, z: 0 }],
  };
}

/** Retunes the fog for a camera `distance` metres from the maze centre. */
export function applyFog(h: SceneHandle, distance: number): void {
  setFogForCamera(h.scene, distance, h.radius);
}

/**
 * Moves everything to the frame described by `prev`, `state` and `alpha`. Reads the states, never writes them.
 * Positions come from `interpolatedXY`, the same function Renderer_2D uses.
 */
export function updateScene(
  h: SceneHandle, prev: GameState, state: GameState, alpha: number, reduceMotion: boolean, tick: number,
): void {
  const rate = h.config.tickRate;
  const progress = state.resetEpoch > 0 ? 1 : introProgress(tick, rate, reduceMotion);
  const rise = introRise(progress, 0);
  (h.materials.wall as ShaderMaterial).uniforms.uRise!.value = rise;
  h.roofs.scale.y = rise;

  const w = interpolatedXY(h.index, prev, state, "woody", alpha);
  const wp = toScene(w.x, w.y, 0);
  h.woody.root.position.set(wp.x, wp.y, wp.z);
  h.facing.woody = nextFacing(h.facing.woody, state.woody.heading);
  h.woody.root.rotation.y = h.facing.woody;
  h.woody.tail.rotation.y = reduceMotion ? 0 : 0.5 * Math.sin(tick / 4);

  const f = interpolatedXY(h.index, prev, state, "wolfy", alpha);
  const fp = toScene(f.x, f.y, 0);
  h.wolfy.root.position.set(fp.x, fp.y, fp.z);
  const before = positionToXY(h.index, prev.wolfy.pos);
  const after = positionToXY(h.index, state.wolfy.pos);
  h.facing.wolfy = nextFacing(h.facing.wolfy, { x: after.x - before.x, y: after.y - before.y });
  h.wolfy.root.rotation.y = h.facing.wolfy;
  const form = wolfyForm(state, h.config, reduceMotion);
  const lit = flashOn(state.timers.frightened, rate, tick, reduceMotion);
  applyWolfyForm(h.wolfy, form, wolfyMaterial(form, lit, reduceMotion), h.materials);
  const wob = form === "frightened" || form === "frightenedFlash" ? wobble(tick, reduceMotion) : 0;
  h.wolfy.inner.scale.set(WOLFY_SCALE * (1 + wob), WOLFY_SCALE, WOLFY_SCALE * (1 - wob));

  h.actors[0] = wp;
  h.actors[1] = fp;
  updateLamps(h.props, tick, h.seed, reduceMotion);
  updatePickups(h.props, state.treatsEaten, state.treatsLeft, state.powerUpsTaken, tick, reduceMotion);
  updateBats(h.props, h.seed, tick, h.data.extent, reduceMotion, h.view, h.actors);
}

/** Releases geometries and materials. */
export function disposeScene(h: SceneHandle): void {
  h.scene.traverse((o) => {
    const g = (o as Mesh).geometry as BufferGeometry | undefined;
    g?.dispose();
  });
  disposeMaterials(h.materials);
}
