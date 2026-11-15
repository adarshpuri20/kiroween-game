// Three scene assembly. buildScene needs no GL context; updateScene writes into existing objects only.
import { Scene, Vector2, type BufferGeometry, type DataTexture, type InstancedMesh, type Mesh, type ShaderMaterial } from "three";
import type { Maze } from "../../maze/types";
import { buildMazeIndex, positionToXY, type MazeIndex } from "../../planner/maze-index";
import { DEFAULT_CONFIG, type GameConfig } from "../config";
import { interpolatedXY } from "../render/interpolate";
import type { CanvasSize } from "../render/layout";
import type { GameState } from "../sim/state";
import {
  applyWolfyForm, createWoody, type WoodyRig,
} from "./actor-meshes";
import {
  flashOn, nextFacing, wobble, WOODY_HEIGHT, wolfyMaterial,
} from "./actors";
import { disposeActorRig, type ActorRig } from "./characters/rig";
import { actorPose, type ActorKind, type ActorPose } from "./characters/pose";
import { createGradientMap, type RigUniforms } from "./characters/toon";
import { WOODY_FOOTPRINT_M } from "./characters/woody";
import type { WolfyForm } from "./actors";
import {
  createMonsterRigs, MONSTER_HEIGHTS, monsterFootprint, monsterForm, type MonsterRig,
} from "./monster-rigs";
import type { CameraPose } from "./camera";
import { BLOB_COUNT, createContactBlobs, disposeContactBlobs, hideBlob, writeBlob, type ContactBlobs } from "./contact-blobs";
import { createLampPools, disposeLampPools, updateLampPools, type LampPools } from "./lamp-pools";
import { BLOOM, MAIN } from "./pipeline/layers";
import { createGroundDiscs, disposeGroundDiscs, writeDisc, type GroundDiscs } from "./ground-discs";
import {
  actorScaleFactor, DISC_MAX_M, discColour, discDiameter, discPulse, MONSTER_DISC_COLOURS, pickupScale, POWERUP_TARGET_PX,
  POWERUP_WIDTH_M,
  TREAT_TARGET_PX, TREAT_WIDTH_M,
} from "./readability";
import { introProgress, introRise } from "./intro";
import { disposeMaterials, createMaterials, setWindowTable, type Materials } from "./materials";
import type { CityInput } from "./city/loader";
import { setTreeSway } from "./city/tree-mesh";
import type { QualityTier } from "./quality/tier-selector";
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
  /** Null with no city. */
  walls: Mesh | null;
  roofs: Mesh | null;
  roofsLow: Mesh | null;
  /** Instanced trees, or null when there are none. Hidden on the Low tier. */
  trees: InstancedMesh | null;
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
  /** Rig uniforms of the five actors: Woody, then the four monsters. */
  rigs: RigUniforms[];
  /** Shared toon gradient map and the canvas CSS size read by the outline shader. */
  gradientMap: DataTexture;
  viewportCss: Vector2;
  /** Scratch pose written each frame. */
  pose: ActorPose;
  /** Warm light decals at the gaslamps (MAIN only). */
  pools: LampPools;
  /** Soft blobs under the five actors (slots 0 to 4) and four pumpkins (5 to 8); shown on Medium and Low. */
  blobs: ContactBlobs;
  /** Meshes the bloom render draws black. The wall is left out: its shader reads `uBloomOnly`. */
  occluders: Mesh[];
  /** The wall's `uBloomOnly` uniform, shared with `MaterialSwap`. */
  bloomUniforms: { uBloomOnly: { value: number } };
};

const MONSTER_KINDS: readonly ActorKind[] = ["wolfy", "drac", "mummie", "franky"];

export function buildScene(maze: Maze, city: CityInput | null = null): SceneHandle {
  const data = buildSceneData(maze, city);
  const materials = createMaterials();
  const scene = new Scene();
  const world = buildWorld(scene, data, materials);
  const props = createProps(data, materials, world.group);
  const shared = { gradientMap: createGradientMap(), viewportCss: new Vector2(1280, 720) };
  const woody = createWoody(shared);
  const monsters = createMonsterRigs(shared);
  const discs = createGroundDiscs(1 + monsters.length);
  discs.mesh.layers.mask = MAIN; // not in the Bloom_Set (decision C2)
  const pools = createLampPools(data.lamps);
  const blobs = createContactBlobs("medium"); // visible until the renderer sets the tier (task 6.2)
  scene.add(pools.mesh, blobs.mesh, discs.mesh, woody.root);
  for (const rig of monsters) scene.add(rig.root);
  const e = data.extent;
  const radius = Math.hypot(e.maxX - e.minX, e.maxY - e.minY) / 2;
  setFogForCamera(scene, radius * 2, radius);
  return {
    scene, data, index: buildMazeIndex(maze), seed: maze.seed, config: DEFAULT_CONFIG, materials, props,
    woody, monsters, wolfy: monsters[0]!, walls: world.walls, roofs: world.roofs, roofsLow: world.roofsLow,
    trees: world.trees, radius, view: null,
    facing: { woody: 0, wolfy: 0, monsters: monsters.map(() => 0) },
    actors: [{ x: 0, y: 0, z: 0 }, ...monsters.map(() => ({ x: 0, y: 0, z: 0 }))],
    discs, pickupScales: { treat: 1, powerUp: 1 },
    rigs: [woody.rig, ...monsters.map((m) => m.rig)],
    gradientMap: shared.gradientMap, viewportCss: shared.viewportCss,
    pose: { swing: 0, bob: 0, tail: 0, ear: 0, lean: 0 },
    pools, blobs,
    occluders: world.roofsLow ? [world.roofsLow] : [],
    bloomUniforms: (materials.wall as ShaderMaterial).uniforms as { uBloomOnly: { value: number } },
  };
}

/**
 * Applies the quality tier to the city: Low draws no trees and no window table (all windows dark);
 * Medium and High draw both.
 */
export function setCityTier(h: SceneHandle, tier: QualityTier): void {
  if (h.trees) h.trees.visible = tier !== "low";
  if (!h.data.city) return;
  const wall = h.materials.wall as ShaderMaterial;
  const has = wall.uniforms.uLitTable !== undefined;
  if (tier === "low" && has) setWindowTable(wall, null);
  else if (tier !== "low" && !has) setWindowTable(wall, h.data.city.windows);
}

/** Stores the fitted view, recomputes the pickup scales and marks the pickup buffers dirty. */
export function applyView(h: SceneHandle, pose: CameraPose, canvas: CanvasSize): void {
  h.view = { pose, canvas };
  h.viewportCss.set(canvas.width, canvas.height);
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
  writeDisc(h.discs, i, x, z, Math.min(discDiameter(footprintM, factor) * discPulse(tick, reduceMotion), DISC_MAX_M), colour);
}

/** Writes the actor pose into the rig uniforms, `inner.position.y` and `inner.rotation.z` (numbers only, no allocation). */
function writePose(
  h: SceneHandle, rig: ActorRig, kind: ActorKind, tick: number, moving: boolean, reduceMotion: boolean, form: WolfyForm,
): void {
  const p = actorPose(h.pose, kind, tick, moving, reduceMotion, form);
  rig.rig.uSwing.value = p.swing;
  rig.rig.uTail.value = p.tail;
  rig.rig.uEar.value = p.ear;
  rig.inner.position.y = p.bob;
  rig.inner.rotation.z = p.lean;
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
  if (h.roofs) h.roofs.scale.y = rise;
  if (h.roofsLow) h.roofsLow.scale.y = rise;
  if (h.trees) setTreeSway(h.trees, tick, reduceMotion);

  const w = interpolatedXY(h.index, prev, state, "woody", alpha);
  const wp = toScene(w.x, w.y, 0);
  h.woody.root.position.set(wp.x, wp.y, wp.z);
  h.facing.woody = nextFacing(h.facing.woody, state.woody.heading);
  h.woody.root.rotation.y = h.facing.woody;
  const wBefore = positionToXY(h.index, prev.woody.pos);
  const wAfter = positionToXY(h.index, state.woody.pos);
  const woodyMoving = wBefore.x !== wAfter.x || wBefore.y !== wAfter.y;
  writePose(h, h.woody, "woody", tick, woodyMoving, reduceMotion, "active");
  const woodyFoot = WOODY_FOOTPRINT_M;
  const woodyFactor = actorFactor(h, wp.x, wp.z, WOODY_HEIGHT, woodyFoot);
  h.woody.inner.scale.setScalar(woodyFactor);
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
    applyWolfyForm(rig, form, wolfyMaterial(form, lit, reduceMotion));
    const moving = before.x !== after.x || before.y !== after.y;
    writePose(h, rig, MONSTER_KINDS[i]!, tick, moving, reduceMotion, form);
    const wob = form === "frightened" || form === "frightenedFlash" ? wobble(tick, reduceMotion) : 0;
    const foot = monsterFootprint(i, form);
    const factor = actorFactor(h, fp.x, fp.z, MONSTER_HEIGHTS[i]!, foot);
    const base = factor;
    rig.inner.scale.set(base * (1 + wob), base, base * (1 - wob));
    const colour = i === 0 ? discColour("wolfy", form) : discColour("monster", form, MONSTER_DISC_COLOURS[i]);
    writeActorDisc(h, i + 1, fp.x, fp.z, foot, factor, colour, tick, reduceMotion);
    h.actors[i + 1] = fp;
  }
  updateLamps(h.props, tick, h.seed, reduceMotion);
  updateLampPools(h.pools, tick, h.seed, reduceMotion);
  updatePickups(
    h.props, state.treatsEaten, state.treatsLeft, state.powerUpsTaken, tick, reduceMotion,
    h.pickupScales.treat, h.pickupScales.powerUp,
  );
  updateBats(h.props, h.seed, tick, h.data.extent, reduceMotion, h.view, h.actors);
  updateBlobs(h, state);
}

const BLOB_ACTOR_SCALE = 1.3;
const BLOB_PUMPKIN_DIAMETER_M = 3;
const PUMPKIN_BLOB_SLOT = 5;

/** Moves the nine contact blobs: five actors, then up to four pumpkins that are still on the map. */
function updateBlobs(h: SceneHandle, state: GameState): void {
  const w = h.woody.root.position;
  writeBlob(h.blobs, 0, w.x, w.z, WOODY_FOOTPRINT_M * h.woody.inner.scale.x * BLOB_ACTOR_SCALE);
  for (let i = 0; i < h.monsters.length; i++) {
    const rig = h.monsters[i]!;
    if (!rig.root.visible) { hideBlob(h.blobs, i + 1); continue; }
    const p = rig.root.position;
    writeBlob(h.blobs, i + 1, p.x, p.z, monsterFootprint(i, "active") * rig.inner.scale.z * BLOB_ACTOR_SCALE);
  }
  const base = h.props.powerUps.base;
  for (let k = 0; k < BLOB_COUNT - PUMPKIN_BLOB_SLOT; k++) {
    const b = base[k];
    if (!b || state.powerUpsTaken[k]) hideBlob(h.blobs, PUMPKIN_BLOB_SLOT + k);
    else writeBlob(h.blobs, PUMPKIN_BLOB_SLOT + k, b.x, b.z, BLOB_PUMPKIN_DIAMETER_M * h.pickupScales.powerUp);
  }
}

/** Releases geometries and materials. */
export function disposeScene(h: SceneHandle): void {
  h.scene.traverse((o) => {
    const g = (o as Mesh).geometry as BufferGeometry | undefined;
    g?.dispose();
  });
  for (const rig of [h.woody, ...h.monsters]) disposeActorRig(rig);
  h.gradientMap.dispose();
  disposeGroundDiscs(h.discs);
  disposeLampPools(h.pools);
  disposeContactBlobs(h.blobs);
  disposeMaterials(h.materials);
}
