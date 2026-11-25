/**
 * Per-frame see-through fade (visual-gothic-tracking task 6.2, Requirements 5.2 to 5.9, 5.11).
 * Finds the buildings that hide an Actor or a street sample, steps their fade, and writes only the changed
 * bytes into the R8 fade table that the wall and roof shaders read. Adds no draw call. Reads the camera
 * position, the Actor positions and the static footprints; writes nothing but its own state and the table.
 * If the table cannot be created, fade stays off (the shader define is never set) and one warning is logged.
 */
import type { DataTexture } from "three";
import type { CityData } from "./city/scene-city";
import { stepFadeState, createFadeState, type FadeState } from "./city/fade-state";
import { buildOccluderIndex, findOccluders, occluderTargets, type OccluderIndex } from "./city/occlusion";
import { createFadeTable, setFadeDefine, type FadeTable } from "./fade-material";
import type { Materials } from "./materials";
import type { Vec3 } from "./world";

/** Longest frame step (s) the fade accepts, so a stalled tab does not jump a fade. */
export const FADE_MAX_STEP_S = 0.1;

export type FadeRuntime = {
  index: OccluderIndex;
  state: FadeState;
  table: FadeTable;
  /** Street samples in scene [x, z]. */
  streets: readonly (readonly [number, number])[];
  lastTimeS: number | null;
  materials: Materials;
};

function indexFor(city: CityData): OccluderIndex {
  return buildOccluderIndex(city.footprintRings, city.footprints.map((f) => f.height), city.roofRises);
}

/** Null when there is no city or the table cannot be created. */
export function createFadeRuntime(
  city: CityData | null, streets: readonly (readonly [number, number])[], materials: Materials,
  warn: (message: string) => void = () => {},
): FadeRuntime | null {
  if (!city || city.footprintRings.length === 0) return null;
  try {
    // One spare texel (never written, so 0 = no fade) for the surroundings, whose fade index is the building count.
    const table = createFadeTable(city.footprintRings.length + 1);
    const wall = materials.wall;
    (wall.uniforms.uFadeTable as { value: DataTexture | null }).value = table.texture;
    materials.roofFade.value = table.texture;
    setFadeDefine(wall, true);
    setFadeDefine(materials.roof, true);
    return {
      index: indexFor(city), state: createFadeState(city.footprintRings.length), table, streets,
      lastTimeS: null, materials,
    };
  } catch (e) {
    warn(`See-through fade disabled: ${e instanceof Error ? e.message : String(e)}`);
    return null;
  }
}

/** Rebuilds the occluder index after the roof meshes changed (new roof rises). */
export function refreshFadeRises(f: FadeRuntime | null, city: CityData | null): void {
  if (f && city) f.index = indexFor(city);
}

/**
 * One frame. `timeS` is simulation time in seconds (never a wall clock); a time that goes backwards or
 * stands still gives a zero step. Returns true when the table was uploaded.
 */
export function updateFade(
  f: FadeRuntime | null, camera: Vec3, actors: readonly Vec3[], timeS: number, reduceMotion: boolean,
): boolean {
  if (!f) return false;
  const dt = f.lastTimeS === null ? 0 : Math.min(FADE_MAX_STEP_S, Math.max(0, timeS - f.lastTimeS));
  f.lastTimeS = timeS;
  const targets = occluderTargets(actors.map((a): [number, number] => [a.x, a.z]), f.streets);
  const occ = findOccluders(f.index, { pose: { position: camera }, targets });
  const changed = stepFadeState(f.state, occ, dt, reduceMotion, f.table.bytes);
  if (changed) f.table.texture.needsUpdate = true;
  return changed;
}

/** Runs the see-through fade for the frame; call after the camera is placed. `timeS` is simulation time. */
export function updateSceneFade(h: { fade: FadeRuntime | null; actors: readonly Vec3[] }, camera: Vec3, timeS: number, reduceMotion: boolean): void {
  updateFade(h.fade, camera, h.actors, timeS, reduceMotion);
}

export function disposeFade(f: FadeRuntime | null): void {
  f?.table.texture.dispose();
}
