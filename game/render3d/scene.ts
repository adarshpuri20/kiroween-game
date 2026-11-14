// Three scene assembly. buildScene needs no GL context; updateScene writes into existing objects only.
import { Scene, type BufferGeometry, type Mesh, type ShaderMaterial } from "three";
import type { Maze } from "../../maze/types";
import { buildMazeIndex, positionToXY, type MazeIndex } from "../../planner/maze-index";
import { DEFAULT_CONFIG, type GameConfig } from "../config";
import { interpolatedXY } from "../render/interpolate";
import type { CanvasSize } from "../render/layout";
import type { GameState } from "../sim/state";
import {
  applyWolfyForm, createWoody, WOODY_SCALE, type WoodyRig,
} from "./actor-meshes";
import {
  flashOn, footprintDiameter, nextFacing, wobble, WOODY_HEIGHT, wolfyMaterial,
} from "./actors";
import {
  createMonsterRigs, MONSTER_HEIGHTS, MONSTER_SCALES, monsterFootprint, monsterForm, type MonsterRig,
} from "./monster-rigs";
import type { CameraPose } from "./camera";
import { createGroundDiscs, disposeGroundDiscs, writeDisc, type GroundDiscs } from "./ground-discs";
import {
  actorScaleFactor, discColour, discDiameter, discPulse, MONSTER_DISC_COLOURS, pickupScale, POWERUP_TARGET_PX,
  POWERUP_WIDTH_M,
  TREAT_TARGET_PX, TREAT_WIDTH_M,
} from "./readability";
import { introProgress, introRise } from "./intro";
import { disposeMaterials, createMaterials, type Materials } from "./materials";
import { buildSceneData, type SceneData } from "./scene-data";
import {
  createProps, markPickupsDirty, updateBats, updateLamps, updatePickups, type Props, type View,
} from "./scene-props";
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
  /** Rigs of the four monsters in MONSTER_ORDER. */
  monsters: MonsterRig[];
  /** Same object as monsters[0]. */
  wolfy: MonsterRig;
  walls: Mesh;
  roofs: Mesh;
  /** Half the extent diagonal in metres. */
  radius: number;
  /** Camera and canvas for the bat-avoids-actors rule. Set by the renderer after each fit. */
  view: View | null;
  /** Last facing (yaw radians) of each actor, kept when the heading is zero. */
  facing: { woody: number; wolfy: number; monsters: number[] };
  /** Scratch positions written each frame (Scene_Space): Woody, then the four monsters. */
  actors: Vec3[];
  /** One instanced ground disc per actor: index 0 Woody, 1 to 4 the monsters. */
  discs: GroundDiscs;
  /** Pickup scales from the last fit (1 before the first fit). */
  pickupScales: { treat: number; powerUp: number };
};

export function buildScene(maze: Maze): SceneHandle {
  const data = buildSceneData(maze);
  const materials = createMaterials();
  const scene = new Scene();
  const world = buildWorld(scene, data, materials);
  const props = createProps(data, materials, world.group);
  const woody = createWoody(materials);
  const monsters = createMonsterRigs(materials);
  const discs = createGroundDiscs(1 + monsters.length);
  scene.add(discs.mesh, woody.root);
  for (const rig of monsters) scene.add(rig.root);
  const e = data.extent;
  const radius = Math.hypot(e.maxX - e.minX, e.maxY - e.minY) / 2;
  setFogForCamera(scene, radius * 2, radius);
  const meshNamed = (n: string): Mesh => world.group.getObjectByName(n) as Mesh;
  return {
    scene, data, index: buildMazeIndex(maze), seed: maze.seed, config: DEFAULT_CONFIG, materials, props,
    woody, monsters, wolfy: monsters[0]!, walls: meshNamed("walls"), roofs: meshNamed("roofs"), radius, view: null,
    facing: { woody: 0, wolfy: 0, monsters: monsters.map(() => 0) },
    actors: [{ x: 0, y: 0, z: 0 }, ...monsters.map(() => ({ x: 0, y: 0, z: 0 }))],
    discs, pickupScales: { treat: 1, powerUp: 1 },
  };
}

/** Stores the fitted view, recomputes the pickup scales and marks the pickup buffers dirty. */
export function applyView(h: SceneHandle, pose: CameraPose, canvas: CanvasSize): void {
  h.view = { pose, canvas };
  const ext = h.data.extent;
  h.pickupScales.treat = pickupScale(pose, canvas, ext, TREAT_WIDTH_M, TREAT_TARGET_PX);
  h.pickupScales.powerUp = pickupScale(pose, canvas, ext, POWERUP_WIDTH_M, POWERUP_TARGET_PX);
  markPickupsDirty(h.props);
}

/** Actor scale from the stored view (1 before the first fit). */
function actorFactor(h: SceneHandle, x: number, z: number, height: number, footprintM: number): number {
  const v = h.view;
  return v ? actorScaleFactor(v.pose, v.canvas, x, z, height, footprintM) : 1;
}

function writeActorDisc(
  h: SceneHandle, i: number, x: number, z: number, footprintM: number, factor: number, colour: string,
  tick: number, reduceMotion: boolean,
): void {
  writeDisc(h.discs, i, x, z, discDiameter(footprintM, factor) * discPulse(tick, reduceMotion), colour);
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
  const woodyFoot = footprintDiameter("woody") * WOODY_SCALE;
  const woodyFactor = actorFactor(h, wp.x, wp.z, WOODY_HEIGHT, woodyFoot);
  h.woody.inner.scale.setScalar(WOODY_SCALE * woodyFactor);
  writeActorDisc(h, 0, wp.x, wp.z, woodyFoot, woodyFactor, discColour("woody", "active"), tick, reduceMotion);

  h.actors[0] = wp;
  for (let i = 0; i < h.monsters.length; i++) {
    const rig = h.monsters[i]!;
    const mon = state.monsters[i];
    if (!mon) {
      rig.root.visible = false;
      writeDisc(h.discs, i + 1, 0, 0, 0, MONSTER_DISC_COLOURS[i]!);
      continue;
    }
    rig.root.visible = true;
    const f = interpolatedXY(h.index, prev, state, i, alpha);
    const fp = toScene(f.x, f.y, 0);
    rig.root.position.set(fp.x, fp.y, fp.z);
    const before = positionToXY(h.index, (prev.monsters[i] ?? mon).pos);
    const after = positionToXY(h.index, mon.pos);
    const face = nextFacing(h.facing.monsters[i]!, { x: after.x - before.x, y: after.y - before.y });
    h.facing.monsters[i] = face;
    if (i === 0) h.facing.wolfy = face;
    rig.root.rotation.y = face;
    const form = monsterForm(state, i, h.config, reduceMotion);
    const lit = flashOn(state.timers.frightened, rate, tick, reduceMotion);
    applyWolfyForm(rig, form, wolfyMaterial(form, lit, reduceMotion), h.materials);
    const wob = form === "frightened" || form === "frightenedFlash" ? wobble(tick, reduceMotion) : 0;
    const foot = monsterFootprint(i, form);
    const factor = actorFactor(h, fp.x, fp.z, MONSTER_HEIGHTS[i]!, foot);
    const base = MONSTER_SCALES[i]! * factor;
    rig.inner.scale.set(base * (1 + wob), base, base * (1 - wob));
    const colour = i === 0 ? discColour("wolfy", form) : discColour("monster", form, MONSTER_DISC_COLOURS[i]);
    writeActorDisc(h, i + 1, fp.x, fp.z, foot, factor, colour, tick, reduceMotion);
    h.actors[i + 1] = fp;
  }
  updateLamps(h.props, tick, h.seed, reduceMotion);
  updatePickups(
    h.props, state.treatsEaten, state.treatsLeft, state.powerUpsTaken, tick, reduceMotion,
    h.pickupScales.treat, h.pickupScales.powerUp,
  );
  updateBats(h.props, h.seed, tick, h.data.extent, reduceMotion, h.view, h.actors);
}

/** Releases geometries and materials. */
export function disposeScene(h: SceneHandle): void {
  h.scene.traverse((o) => {
    const g = (o as Mesh).geometry as BufferGeometry | undefined;
    g?.dispose();
  });
  disposeGroundDiscs(h.discs);
  disposeMaterials(h.materials);
}
