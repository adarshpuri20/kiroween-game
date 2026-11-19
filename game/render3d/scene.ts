// Three scene assembly. buildScene needs no GL context; updateScene writes into existing objects only.
import type { SlabBox } from "./shadow/shadow-config";
import { Scene, Vector2, type DirectionalLight, type BufferGeometry, type DataTexture, type InstancedMesh, type Mesh, type ShaderMaterial } from "three";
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
import type { ActorKind } from "./characters/pose";
import { createTravel, type Travel } from "./characters/anim-rig"; import { applyWalk, createActorWalk, type ActorWalk } from "./characters/gait/walk-apply";
import { yawRateCap } from "./turn-rate";
import { createGradientMap, type RigUniforms } from "./characters/toon";
import { WOODY_FOOTPRINT_M } from "./characters/woody";
import type { WolfyForm } from "./actors";
import {
  createMonsterRigs, MONSTER_HEIGHTS, monsterFootprint, monsterForm, type MonsterRig,
} from "./monster-rigs";
import type { CameraPose } from "./camera";
import { createContactBlobs, disposeContactBlobs, type ContactBlobs } from "./contact-blobs";
import { updateBlobs } from "./scene-blobs";
import { createLampPools, updateLampPools } from "./lamp-pools"; import { createPortalGlows } from "./portal-markers";
import { headingDelta, type PortalFx } from "../render/wrap-model";
import { createSceneFx, updatePortalFx } from "./portal-fx-scene";
import { BLOOM, MAIN } from "./pipeline/layers";
import { createGroundDiscs, disposeGroundDiscs, writeDisc, type GroundDiscs } from "./ground-discs";
import {
  ACTOR_REFERENCE_HEIGHT_M, actorScaleFactor, discColour, MONSTER_DISC_COLOURS, pickupScale, POWERUP_TARGET_PX,
  POWERUP_WIDTH_M,
  TREAT_TARGET_PX, TREAT_WIDTH_M,
} from "./readability";
import { introProgress, introRise } from "./intro";
import {
  buildSilhouettes, disposeSilhouettes, setSilhouetteColour, silhouetteColour, updateSilhouettes, type SilhouetteSet,
} from "./actor-silhouettes";
import { WOODY } from "./characters/woody";
import { MONSTER_SETS } from "./monster-rigs";
import { disposeMaterials, createMaterials, setWindowTable, type Materials } from "./materials";
import type { CityInput } from "./city/loader";
import { rebuildRoofsForTier } from "./scene-roofs";
import { streetTargets } from "./city/heights";
import { createFadeRuntime, disposeFade, type FadeRuntime } from "./scene-fade";
import { slabBoxOf } from "./scene-slab-box";
import { hideSpotlight, makeSlabDistance, writeActorDisc } from "./spotlights";
import { setTreeSway } from "./city/tree-mesh";
import type { QualityTier } from "./quality/tier-selector";
import { buildSceneData, type SceneData } from "./scene-data";
import {
  createProps, markPickupsDirty, updateBats, updateLamps, updatePickups, type Props, type View,
} from "./scene-props";
import { buildWorld, setFogForCamera } from "./scene-world";
import { toScene, type Vec3 } from "./world";
import { createMotion, type ActorMotion } from "./smooth-motion";
import { smoothedActor } from "./scene-motion";
import { createDeathFx, isHeldScreen, updateDeathFx, type DeathFx } from "./death-beat";
import { createTension, updateTension, type TensionState } from "./proximity-wiring";
import { createFaceQuads, disposeFaceQuads, updateFaceQuads, type FaceQuads } from "./characters/faces/face-quads";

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
  roofDetail: Mesh | null;
  roofsLow: Mesh | null;
  roofTier: QualityTier; // tier the roof meshes were built for
  /** Instanced trees, or null when there are none. Hidden on the Low tier. */
  trees: InstancedMesh | null;
  /** Half the extent diagonal in metres. */
  radius: number;
  /** The key light; its shadow is configured by the pipeline per tier. */
  moonlight: DirectionalLight;
  /** Slab bounding box in Scene_Space, input to `shadowConfig`. */
  slabBox: SlabBox;
  /** Camera and canvas for the bat-avoids-actors rule. Set by the renderer after each fit. */
  view: View | null;
  /** Last facing (yaw radians) of each actor, kept when the heading is zero. */
  facing: { woody: number; wolfy: number; monsters: number[] };
  /** Smoothed render motion (yaw now, position in task 3.3) of Woody, then the monsters. */
  motion: ActorMotion[];
  /** Scratch positions written each frame (Scene_Space): Woody, then the four monsters. */
  actors: Vec3[];
  /** One instanced ground disc per actor: index 0 Woody, 1 to 4 the monsters. */
  discs: GroundDiscs;
  /** Distance in metres from a Scene_Space point to the slab edge (spotlight clamp). */
  slabDistance: (x: number, z: number) => number;
  /** Pickup scales from the last fit (1 before the first fit). */
  pickupScales: { treat: number; powerUp: number };
  /** Rig uniforms of the five actors: Woody, then the four monsters. */
  rigs: RigUniforms[];
  /** Shared toon gradient map and the canvas CSS size read by the outline shader. */
  gradientMap: DataTexture;
  viewportCss: Vector2;
  /** Death beat look (grey amount, vignette alpha, camera nudge) for this frame; the renderer pushes it to the shaders. */
  fx: DeathFx;
  tension: TensionState;
  /** Wrap effect state (task 8.16): portal ends and the latest wrap of each actor. */
  portalFx: PortalFx;
  /** Walk_Pose state of each actor (Woody, then the monsters), written into the rigs by `applyWalk` (task 15.5). */
  walks: ActorWalk[];
  /** Distance travelled per actor (Woody, then the monsters); the leg phase follows it. */
  travel: Travel;
  /** Soft blobs under the five actors (slots 0 to 4) and four pumpkins (5 to 8); shown on Medium and Low. */
  blobs: ContactBlobs;
  /** Meshes the bloom render draws black. The wall is left out: its shader reads `uBloomOnly`. */
  occluders: Mesh[];
  /** The wall's `uBloomOnly` uniform, shared with `MaterialSwap`. */
  bloomUniforms: { uBloomOnly: { value: number } };
  /** Merged Actor bodies, drawn in the shadow pass only (layer SHADOW_ONLY). */
  silhouettes: SilhouetteSet;
  /** Camera-facing head quads of the five actors (one instanced draw call, main pass only). */
  faces: FaceQuads;
  /** See-through fade runtime; null with no city or when the fade table could not be created. */
  fade: FadeRuntime | null;
  /** Why the fade is off (table creation failed), or null. The renderer reports it once through its `warn` hook. */
  readonly fadeWarning: string | null;
};

const MONSTER_KINDS: readonly ActorKind[] = ["wolfy", "drac", "mummie", "franky"];

export function buildScene(maze: Maze, city: CityInput | null = null): SceneHandle {
  const data = buildSceneData(maze, city);
  let fadeWarning: string | null = null;
  const materials = createMaterials(maze.seed);
  const scene = new Scene();
  const world = buildWorld(scene, data, materials);
  const props = createProps(data, materials, world.group);
  const shared = { gradientMap: createGradientMap(), viewportCss: new Vector2(1280, 720) };
  const woody = createWoody(shared);
  const monsters = createMonsterRigs(shared);
  const discs = createGroundDiscs(1 + monsters.length, data.lamps.length, data.portalEnds.length);
  discs.mesh.layers.mask = MAIN; // not in the Bloom_Set (decision C2)
  createLampPools(discs, data.lamps); createPortalGlows(discs, data.portalEnds); // instances: lamps, portal ends (8.15)
  const blobs = createContactBlobs("medium"); // visible until the renderer sets the tier (task 6.2)
  scene.add(blobs.mesh, discs.mesh, woody.root);
  for (const rig of monsters) scene.add(rig.root);
  const silhouettes = buildSilhouettes([
    { rig: woody, set: WOODY, colour: discColour("woody", "active") },
    ...monsters.map((rig, i) => ({
      rig, set: MONSTER_SETS[i]!,
      colour: i === 0 ? discColour("wolfy", "active") : discColour("monster", "active", MONSTER_DISC_COLOURS[i]),
    })),
  ]);
  scene.add(silhouettes.mesh);
  const faces = createFaceQuads([WOODY, ...MONSTER_SETS], [woody, ...monsters]);
  scene.add(faces.mesh);
  const e = data.extent;
  const radius = Math.hypot(e.maxX - e.minX, e.maxY - e.minY) / 2;
  setFogForCamera(scene, radius * 2, radius);
  return {
    scene, data, index: buildMazeIndex(maze), seed: maze.seed, config: DEFAULT_CONFIG, materials, props,
    woody, monsters, wolfy: monsters[0]!, walls: world.walls, roofs: world.roofs, roofDetail: world.roofDetail,
    roofsLow: world.roofsLow, roofTier: "high",
    trees: world.trees, radius, moonlight: world.moonlight, slabBox: slabBoxOf(data), view: null,
    facing: { woody: 0, wolfy: 0, monsters: monsters.map(() => 0) },
    motion: [createMotion(), ...monsters.map(() => createMotion())],
    actors: [{ x: 0, y: 0, z: 0 }, ...monsters.map(() => ({ x: 0, y: 0, z: 0 }))],
    discs, slabDistance: makeSlabDistance(data.slab.outline, slabBoxOf(data)), pickupScales: { treat: 1, powerUp: 1 },
    rigs: [woody.rig, ...monsters.map((m) => m.rig)],
    gradientMap: shared.gradientMap, viewportCss: shared.viewportCss,
    fx: createDeathFx(), tension: createTension(), portalFx: createSceneFx(buildMazeIndex(maze)),
    walks: [createActorWalk("woody", WOODY), ...MONSTER_SETS.map((set, i) => createActorWalk(MONSTER_KINDS[i]!, set))],
    travel: createTravel(1 + monsters.length),
    blobs,
    occluders: world.roofsLow ? [world.roofsLow] : [],
    bloomUniforms: (materials.wall as ShaderMaterial).uniforms as { uBloomOnly: { value: number } },
    silhouettes, faces,
    fade: createFadeRuntime(data.city, streetTargets(maze), materials, (m) => { fadeWarning = m; }),
    get fadeWarning() { return fadeWarning; },
  };
}

/**
 * Applies the quality tier to the city: Low draws no trees and no window table (all windows dark);
 * Medium and High draw both.
 */
export function setCityTier(h: SceneHandle, tier: QualityTier): void {
  if (h.trees) h.trees.visible = tier !== "low";
  if (!h.data.city) return;
  rebuildRoofsForTier(h, tier);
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
  const tSec = (state.tick + alpha) / rate;
  const progress = state.resetEpoch > 0 ? 1 : introProgress(tick, rate, reduceMotion);
  const rise = introRise(progress, 0);
  (h.materials.wall as ShaderMaterial).uniforms.uRise!.value = rise;
  if (h.roofs) h.roofs.scale.y = rise;
  if (h.roofDetail) h.roofDetail.scale.y = rise;
  if (h.roofsLow) h.roofsLow.scale.y = rise;
  if (h.trees) setTreeSway(h.trees, tick, reduceMotion);

  const w = interpolatedXY(h.index, prev, state, "woody", alpha);
  h.facing.woody = nextFacing(h.facing.woody, state.woody.heading);
  const hold = isHeldScreen(state.screen);
  const cap = yawRateCap(0, h.motion[0]!.yaw, h.facing.woody); // 7 deg per frame at a sharp corner (turn-rate.ts)
  const wp = smoothedActor(h, 0, toScene(w.x, w.y, 0), h.facing.woody, tSec, state.resetEpoch, reduceMotion, hold, cap);
  h.woody.root.position.set(wp.x, wp.y, wp.z);
  h.woody.root.rotation.y = h.motion[0]!.yaw;
  const wBefore = positionToXY(h.index, prev.woody.pos);
  const wAfter = positionToXY(h.index, state.woody.pos);
  const woodyMoving = wBefore.x !== wAfter.x || wBefore.y !== wAfter.y;
  const woodyFoot = WOODY_FOOTPRINT_M;
  const woodyFactor = actorFactor(h, wp.x, wp.z, WOODY_HEIGHT, woodyFoot);
  applyWalk(h.walks[0]!, h.woody, h.travel, 0, { x: wp.x, z: wp.z, yaw: h.motion[0]!.yaw, turnYaw: h.facing.woody,
    factor: woodyFactor, form: "active", held: hold, moving: woodyMoving, reduceMotion, tick, tSec });
  h.woody.inner.scale.setScalar(woodyFactor);
  updateDeathFx(h.fx, h.woody.inner, state, alpha, h.config, tSec, reduceMotion);
  updateTension(h.tension, h.index, state, tick, reduceMotion);
  writeActorDisc(h, "woody", "active", wp, woodyFoot, woodyFactor, discColour("woody", "active"), tick, reduceMotion);

  h.actors[0] = wp;
  for (let i = 0; i < h.monsters.length; i++) {
    const rig = h.monsters[i]!;
    const mon = state.monsters[i];
    if (!mon) {
      rig.root.visible = false;
      writeDisc(h.discs, i + 1, 0, 0, 0, MONSTER_DISC_COLOURS[i]!);
      hideSpotlight(h.discs, MONSTER_KINDS[i]!);
      continue;
    }
    rig.root.visible = true;
    const f = interpolatedXY(h.index, prev, state, i, alpha);
    const before = positionToXY(h.index, (prev.monsters[i] ?? mon).pos);
    const after = positionToXY(h.index, mon.pos);
    const face = nextFacing(h.facing.monsters[i]!, headingDelta(before, after)); // zero across a wrap: no spin
    h.facing.monsters[i] = face;
    if (i === 0) h.facing.wolfy = face;
    const fp = smoothedActor(h, i + 1, toScene(f.x, f.y, 0), face, tSec, state.resetEpoch, reduceMotion, hold);
    rig.root.position.set(fp.x, fp.y, fp.z);
    rig.root.rotation.y = h.motion[i + 1]!.yaw;
    const form = monsterForm(state, i, h.config, reduceMotion);
    const lit = flashOn(state.timers.frightened, rate, tick, reduceMotion);
    applyWolfyForm(rig, form, wolfyMaterial(form, lit, reduceMotion));
    const moving = before.x !== after.x || before.y !== after.y;
    const foot = monsterFootprint(i, form);
    const factor = actorFactor(h, fp.x, fp.z, ACTOR_REFERENCE_HEIGHT_M, foot);
    applyWalk(h.walks[i + 1]!, rig, h.travel, i + 1, { x: fp.x, z: fp.z, yaw: h.motion[i + 1]!.yaw, turnYaw: face,
      factor, form, held: hold, moving, reduceMotion, tick, tSec });
    const wob = form === "frightened" || form === "frightenedFlash" ? wobble(tick, reduceMotion) : 0;
    const base = factor;
    rig.inner.scale.set(base * (1 + wob), base, base * (1 - wob));
    const colour = i === 0 ? discColour("wolfy", form) : discColour("monster", form, MONSTER_DISC_COLOURS[i]);
    writeActorDisc(h, MONSTER_KINDS[i]!, form, fp, foot, factor, colour, tick, reduceMotion);
    setSilhouetteColour(h.silhouettes, i + 1, silhouetteColour(MONSTER_KINDS[i]!, form, MONSTER_DISC_COLOURS[i]!));
    h.actors[i + 1] = fp;
  }
  updateLamps(h.props, tick, h.seed, reduceMotion);
  updateLampPools(h.discs, tick, h.seed, reduceMotion);
  updatePickups(
    h.props, state.treatsEaten, state.treatsLeft, state.powerUpsTaken, tick, reduceMotion,
    h.pickupScales.treat, h.pickupScales.powerUp,
  );
  updateBats(h.props, h.seed, tick, h.data.extent, reduceMotion, h.view, h.actors);
  updatePortalFx(h, prev, state, tSec, reduceMotion); // glow on both ends, scale-in at the entry (8.16)
  updateBlobs(h, state);
  updateSilhouettes(h.silhouettes, [h.woody, ...h.monsters]);
  updateFaceQuads(h.faces, [h.woody, ...h.monsters], tick, reduceMotion);
}

/** Releases geometries and materials. */
export function disposeScene(h: SceneHandle): void {
  h.scene.traverse((o) => {
    const g = (o as Mesh).geometry as BufferGeometry | undefined;
    g?.dispose();
  });
  for (const rig of [h.woody, ...h.monsters]) disposeActorRig(rig);
  h.gradientMap.dispose();
  disposeSilhouettes(h.silhouettes);
  disposeFaceQuads(h.faces);
  disposeFade(h.fade);
  disposeGroundDiscs(h.discs);
  disposeContactBlobs(h.blobs);
  disposeMaterials(h.materials);
}
