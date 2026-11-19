// Dev-only Gait_Viewer (task 15.8.1, Requirements 38.31, 38.32, 38.35, 38.36): one actor on a plain ground plane.
// It builds the REAL rigs (createWoody, createMonsterRigs: real geometry and shaders), and each frame runs the same
// chain `updateScene` runs for an actor: the follower (`smoothedActor` with Woody's `yawRateCap`), then `applyWalk`
// (`stepWalkPose`), then the inner scale. Only the source of the sim position differs: the scripted loop. No GL needed
// to build or step it, so the tests run it headless. Nothing here touches the sim, the planner or gameplay.
import {
  Color, GridHelper, Mesh, MeshLambertMaterial, PlaneGeometry, Scene, Vector2, type PerspectiveCamera,
} from "three";
import { createWoody, applyWolfyForm } from "../actor-meshes";
import { flashOn, nextFacing, wobble, wolfyMaterial, type WolfyForm } from "../actors";
import { createTravel, type Travel } from "../characters/anim-rig";
import { applyWalk, createActorWalk, type ActorWalk } from "../characters/gait/walk-apply";
import { GAIT_ACTORS } from "../characters/gait/gait-profile";
import { createFaceQuads, updateFaceQuads, type FaceQuads } from "../characters/faces/face-quads";
import type { ActorRig } from "../characters/rig";
import { createGradientMap } from "../characters/toon";
import { WOODY } from "../characters/woody";
import { createLights, type NightLights } from "../lighting";
import { NIGHT_BACKGROUND_COLOUR } from "../materials";
import { createMonsterRigs, MONSTER_SETS } from "../monster-rigs";
import { buildSilhouettes, updateSilhouettes, type SilhouetteSet } from "../actor-silhouettes";
import { discColour, MONSTER_DISC_COLOURS } from "../readability";
import { smoothedActor } from "../scene-motion";
import { createMotion, type ActorMotion } from "../smooth-motion";
import { yawRateCap } from "../turn-rate";
import { toScene, type Vec3 } from "../world";
import { framePose, VIEWER_FACTOR } from "./camera-frame";
import type { CanvasSize } from "../../render/layout";
import type { ViewerOptions } from "./controls";
import { advanceLoop, createLoop, sampleLoop, type LoopState } from "./loop-script";
import { gaitProfile } from "../characters/gait/gait-profile";

export const TICK_RATE = 60;
/** Longest frame step the viewer takes (s); a longer gap (tab switch) is cut to this so the follower never snaps. */
export const MAX_FRAME_S = 0.1;

export type ViewerScene = {
  scene: Scene;
  lights: NightLights;
  rigs: ActorRig[];
  motion: ActorMotion[];
  walks: ActorWalk[];
  travel: Travel;
  faces: FaceQuads;
  silhouettes: SilhouetteSet;
  gradientMap: ReturnType<typeof createGradientMap>;
  viewportCss: Vector2;
  loop: LoopState;
  facing: number;
  /** Slowed time: the clock of the loop and the walk (s). */
  simSeconds: number;
  /** Unslowed time (s), for the face wobble. */
  realSeconds: number;
  /** Scene_Space ground position of the shown actor after the last step (the camera follows it). */
  at: Vec3;
  /** Label of the loop phase after the last step. */
  phase: string;
};

export function buildViewerScene(): ViewerScene {
  const scene = new Scene();
  scene.background = new Color(NIGHT_BACKGROUND_COLOUR);
  const lights = createLights();
  scene.add(lights.moonlight, lights.hemisphere);
  const ground = new Mesh(new PlaneGeometry(1600, 1600), new MeshLambertMaterial({ color: "#2b2745" }));
  ground.rotation.x = -Math.PI / 2;
  ground.position.y = -0.05;
  // A 10 m grid with a brighter line every 50 m: the planted feet are read against it.
  const grid = new GridHelper(1600, 160, "#8f86c8", "#4a4470");
  scene.add(ground, grid);

  const gradientMap = createGradientMap();
  const viewportCss = new Vector2(1080, 1729);
  const shared = { gradientMap, viewportCss };
  const woody = createWoody(shared);
  const monsters = createMonsterRigs(shared);
  const rigs: ActorRig[] = [woody, ...monsters];
  for (const r of rigs) scene.add(r.root);
  const silhouettes = buildSilhouettes([
    { rig: woody, set: WOODY, colour: discColour("woody", "active") },
    ...monsters.map((rig, i) => ({
      rig, set: MONSTER_SETS[i]!,
      colour: i === 0 ? discColour("wolfy", "active") : discColour("monster", "active", MONSTER_DISC_COLOURS[i]),
    })),
  ]);
  scene.add(silhouettes.mesh);
  const faces = createFaceQuads([WOODY, ...MONSTER_SETS], rigs);
  scene.add(faces.mesh);
  return {
    scene, lights, rigs, gradientMap, viewportCss, faces, silhouettes,
    motion: rigs.map(() => createMotion()),
    walks: GAIT_ACTORS.map((a, i) => createActorWalk(a, i === 0 ? WOODY : MONSTER_SETS[i - 1]!)),
    travel: createTravel(rigs.length),
    loop: createLoop(), facing: 0, simSeconds: 0, realSeconds: 0, at: { x: 0, y: 0, z: 0 }, phase: "",
  };
}

/**
 * Advances the viewer by `dtSec` of real time and writes the shown actor's pose into its rig. The slow factor scales the
 * loop and the walk only (Requirement 38.33). Returns nothing; read `v.at` and `v.phase`.
 */
export function stepViewer(v: ViewerScene, dtSec: number, o: ViewerOptions): void {
  const dt = Math.min(Math.max(dtSec, 0), MAX_FRAME_S);
  const slot = GAIT_ACTORS.indexOf(o.actor);
  v.rigs.forEach((r, i) => { r.root.visible = i === slot; });
  const profile = gaitProfile(o.actor, o.frightened && slot > 0 ? "frightened" : "active");
  advanceLoop(v.loop, dt * o.slow, profile.refSpeedMps * o.speed);
  v.simSeconds += dt * o.slow;
  v.realSeconds += dt;
  const s = sampleLoop(v.loop);
  v.phase = s.label;
  const tick = Math.floor(v.simSeconds * TICK_RATE);
  const rm = o.reduceMotion;
  // Same chain as scene.ts `updateScene`: facing, follower (Woody's sharp-corner cap), root pose, walk, scale.
  v.facing = nextFacing(v.facing, s.heading);
  const sim = toScene(s.x, s.y, 0);
  const cap = yawRateCap(slot, v.motion[slot]!.yaw, v.facing);
  const p = smoothedActor(v, slot, sim, v.facing, v.simSeconds, 0, rm, false, slot === 0 ? cap : undefined);
  const rig = v.rigs[slot]!;
  rig.root.position.set(p.x, p.y, p.z);
  rig.root.rotation.y = v.motion[slot]!.yaw;
  const form: WolfyForm = o.frightened && slot > 0 ? "frightened" : "active";
  if (slot > 0) applyWolfyForm(rig, form, wolfyMaterial(form, flashOn(0, TICK_RATE, tick, rm), rm));
  applyWalk(v.walks[slot]!, rig, v.travel, slot, {
    x: p.x, z: p.z, yaw: v.motion[slot]!.yaw, turnYaw: v.facing, factor: VIEWER_FACTOR, form, held: false,
    moving: s.moving, reduceMotion: rm, tick, tSec: v.simSeconds,
  });
  const wob = slot > 0 && form === "frightened" ? wobble(tick, rm) : 0;
  rig.inner.scale.set(VIEWER_FACTOR * (1 + wob), VIEWER_FACTOR, VIEWER_FACTOR * (1 - wob));
  v.at = { x: p.x, y: 0, z: p.z };
  updateSilhouettes(v.silhouettes, v.rigs);
  updateFaceQuads(v.faces, v.rigs, Math.floor(v.realSeconds * TICK_RATE), rm);
}

/** Puts the camera on the actor (Requirement 38.30, 38.34). */
export function placeViewerCamera(v: ViewerScene, camera: PerspectiveCamera, canvas: CanvasSize, o: ViewerOptions): void {
  const pose = framePose(canvas, o.actor, o.side, v.at);
  camera.up.set(0, 0, -1);
  camera.position.set(pose.position.x, pose.position.y, pose.position.z);
  camera.lookAt(pose.target.x, pose.target.y, pose.target.z);
}
