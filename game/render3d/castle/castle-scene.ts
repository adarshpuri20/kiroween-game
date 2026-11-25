// Adds the castle to the scene (characters-feel-world task 2.3). Placed by `castlePlacement`, MAIN layer only: no AO,
// no shadow, no bloom, so it adds exactly one main-pass draw call and nothing to the other passes.
import type { BufferGeometry, Mesh, MeshStandardMaterial, Scene } from "three";
import type { Maze } from "../../../maze/types";
import type { GameState } from "../../sim/state";
import { buildCastleAndSurroundings, CASTLE_RENDER_ORDER } from "./castle-and-surroundings";
import { createCastleCard, type CastleCard } from "./castle-card";
import { buildCastle } from "./castle-mesh";
import { castlePlacement, type CastlePlacement, type SlabBox } from "./castle-placement";
import { createIntroTracker, type IntroTracker } from "./intro-release";
import { createLeapMemory, type LeapMemory } from "./leap-slot";
import { castleUniforms, INITIAL_CASTLE_STATUS, stepCastleState, type CastleStatus } from "./castle-state";

export type CastleHandle = {
  mesh: Mesh;
  placement: CastlePlacement;
  /**
   * Peak-glow proxy for the BLOOM pass. Built but deliberately NOT added to the scene (task 2.8): it would be a
   * separate bloom-pass call (High 81). The castle glow comes from the material's emissive instead.
   */
  bloomGeometry: BufferGeometry;
  /** State machine memory (task 2.4); stepped by `updateCastle`. */
  status: CastleStatus;
  /** Per-monster leap memory (task 2.5), written by `updateMonsters` each frame. */
  leaps: LeapMemory;
  /**
   * Source of `anyLeapActive`: true while any monster is in a leap or return flight. Tests may replace it.
   */
  leapActive: (state: GameState, tick: number) => boolean;
  /** Release watcher for the introduction prompts (task 2.7), stepped by `updateMonsters`. */
  intro: IntroTracker;
  /** HTML key-art card (task 2.10); null when the art is missing or there is no document. Adds no draw call. */
  card: CastleCard | null;
};

export { CASTLE_RENDER_ORDER };

/** Steps the castle state machine and writes `opacity`, `emissiveIntensity` and visibility. No allocation of GL objects. */
export function updateCastle(c: CastleHandle, state: GameState): void {
  const tick = state.tick;
  c.status = stepCastleState(c.status, state.monsters, state.screen, c.leapActive(state, tick), tick);
  const u = castleUniforms(c.status, tick);
  const m = c.mesh.material as MeshStandardMaterial;
  m.opacity = u.opacity;
  m.emissiveIntensity = u.glowIntensity;
  c.mesh.visible = u.visible;
  c.card?.setOpacity(u.visible ? u.opacity : 0);
}

export function addCastle(scene: Scene, maze: Maze, slabBox: SlabBox, seed: number): CastleHandle {
  const placement = castlePlacement(maze, slabBox, seed);
  const { geometry, bloomGeometry } = buildCastle(seed);
  if (placement.scale !== 1) bloomGeometry.scale(placement.scale, placement.scale, placement.scale);
  // Surroundings are a `null` placeholder at every tier until the world group builds them.
  const mesh = buildCastleAndSurroundings(geometry, null);
  mesh.position.set(placement.position.x, placement.position.y, placement.position.z);
  mesh.scale.setScalar(placement.scale);
  scene.add(mesh);
  const handle: CastleHandle = {
    mesh, placement, bloomGeometry, status: INITIAL_CASTLE_STATUS, leaps: createLeapMemory(),
    leapActive: () => handle.leaps.anyActive, intro: createIntroTracker(),
    card: mountCard(),
  };
  return handle;
}

/** Mounts the key-art card next to the GL canvas when a document and the art exist; otherwise null. */
function mountCard(): CastleCard | null {
  const doc = typeof document === "undefined" ? undefined : document;
  return createCastleCard(doc, doc?.getElementById("gl3d")?.parentElement);
}

export function disposeCastle(c: CastleHandle): void {
  c.card?.dispose();
  c.mesh.geometry.dispose();
  (c.mesh.material as { dispose(): void }).dispose();
  c.bloomGeometry.dispose();
}
