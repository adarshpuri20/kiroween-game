// The four monster rigs (slots 0 to 3 in MONSTER_ORDER), their sizes and the form each one shows.
// footprint-table.ts is the only source of heights and footprints.
import { MONSTER_ORDER } from "../../planner/monster-types";
import type { GameConfig } from "../config";
import type { GameState } from "../sim/state";
import { createMonsterRig, type WolfyRig } from "./actor-meshes";
import { wolfyForm, type WolfyForm } from "./actors";
import { DRAC_SET } from "./characters/drac";
import { FRANKY_SET } from "./characters/franky";
import { MUMMIE_SET } from "./characters/mummie";
import type { CharSet } from "./characters/parts";
import type { RigShared } from "./characters/rig";
import { WOLFY } from "./characters/wolfy";
import { FOOTPRINT_M, HEIGHTS_M } from "./footprint-table";

export type MonsterRig = WolfyRig;
export const MONSTER_COUNT = MONSTER_ORDER.length;

/** Part lists per slot (wolfy, drac, mummie, franky). */
export const MONSTER_SETS: readonly CharSet[] = [WOLFY, DRAC_SET, MUMMIE_SET, FRANKY_SET];
/** Model height in metres per slot. */
export const MONSTER_HEIGHTS: readonly number[] = HEIGHTS_M;

/** Wolfy is authored facing +x; Drac, Mummie and Franky face +z, so their Form groups turn a quarter turn. */
export const MONSTER_FRONT_YAW: readonly number[] = [0, Math.PI / 2, Math.PI / 2, Math.PI / 2];

export function createMonsterRigs(shared: RigShared): MonsterRig[] {
  return MONSTER_ORDER.map((name, i) => createMonsterRig(name, MONSTER_SETS[i]!, shared, MONSTER_FRONT_YAW[i]!));
}

/** Footprint in metres at model scale 1 (times the actor factor in the scene), read from the frozen table. */
export function monsterFootprint(slot: number, form: WolfyForm): number {
  const row = FOOTPRINT_M[slot];
  if (row === undefined) return 0;
  return row[form === "frightenedFlash" ? "frightened" : form];
}

/**
 * Form of monster `index`: den while its own Den_Wait runs, else frightened (flash form in the final 2 s) while the
 * frightened timer runs, else active. Reduce_Motion does not change the form; the flash itself is switched off in
 * `flashOn` and `wolfyMaterial` (a steady brighter tint).
 */
export function monsterForm(state: GameState, index: number, config: GameConfig, reduceMotion = false): WolfyForm {
  return wolfyForm(state, config, reduceMotion, index);
}
