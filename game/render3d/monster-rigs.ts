// The four monster rigs (slots 0 to 3 in MONSTER_ORDER), their models, sizes, colours and the form each one shows.
import { MeshBasicMaterial, MeshLambertMaterial, type Material } from "three";
import { MONSTER_ORDER } from "../../planner/monster-types";
import type { GameConfig } from "../config";
import type { GameState } from "../sim/state";
import { createMonster, createWolfy, type ActorLook, type WolfyRig } from "./actor-meshes";
import {
  footprintDiameter, partsBounds, WOLFY_ACTIVE_PARTS, WOLFY_DEN_PARTS, WOLFY_FRIGHTENED_PARTS, WOLFY_HEIGHT,
  wolfyForm, type WolfyForm,
} from "./actors";
import type { Materials } from "./materials";
import { DRAC_PARTS } from "./monster-drac";
import { FRANKY_PARTS } from "./monster-franky";
import { MUMMIE_PARTS } from "./monster-mummie";
import type { MonsterPartSet } from "./monster-parts";

export type MonsterRig = WolfyRig;
export const MONSTER_COUNT = MONSTER_ORDER.length;

/** Part lists per slot (wolfy, drac, mummie, franky). */
export const MONSTER_PARTS: readonly MonsterPartSet[] = [
  { active: WOLFY_ACTIVE_PARTS, frightened: WOLFY_FRIGHTENED_PARTS, den: WOLFY_DEN_PARTS },
  DRAC_PARTS,
  MUMMIE_PARTS,
  FRANKY_PARTS,
];
/** Model height in metres per slot. */
export const MONSTER_HEIGHTS: readonly number[] = [WOLFY_HEIGHT, 24, 20, 24];
/** Scale that turns each authored active height into the model height. */
export const MONSTER_SCALES: readonly number[] = MONSTER_PARTS.map(
  (set, i) => MONSTER_HEIGHTS[i]! / partsBounds(set.active).height,
);

// Colours of the three new monsters (Lambert, lit). Franky is slate blue-grey, never green.
const COLOURS = {
  drac: { body: "#5b2d96", dark: "#2c1654", bone: "#f1ead6", boneGlow: "#6b6450" },
  mummie: { body: "#e0cfa2", dark: "#9a8658", glow: "#4a4026" },
  franky: { body: "#6f7f9e", dark: "#3d4966", spark: "#4fc3ff" },
};

export type MonsterMaterials = {
  drac: Record<"body" | "dark" | "bone", MeshLambertMaterial>;
  mummie: Record<"body" | "dark", MeshLambertMaterial>;
  franky: { body: MeshLambertMaterial; dark: MeshLambertMaterial; spark: MeshBasicMaterial };
};

const lit = (colour: string, emissive = "#000000"): MeshLambertMaterial =>
  new MeshLambertMaterial({ color: colour, emissive, fog: false });

/** Real materials for slots 1 to 3. The franky spark is an unlit bright blue and is never tinted. */
export function createMonsterMaterials(): MonsterMaterials {
  return {
    drac: {
      body: lit(COLOURS.drac.body, "#1c0d38"),
      dark: lit(COLOURS.drac.dark, "#0e0620"),
      bone: lit(COLOURS.drac.bone, COLOURS.drac.boneGlow),
    },
    mummie: { body: lit(COLOURS.mummie.body, COLOURS.mummie.glow), dark: lit(COLOURS.mummie.dark, "#2a2210") },
    franky: {
      body: lit(COLOURS.franky.body, "#202838"),
      dark: lit(COLOURS.franky.dark, "#10141f"),
      spark: new MeshBasicMaterial({ color: COLOURS.franky.spark, fog: false }),
    },
  };
}

function looks(m: Materials): ActorLook[] {
  const eyes: ActorLook = { glowEye: m.wolfy.glowEye, eye: m.wolfy.eye };
  const k = m.monsters;
  return [
    {},
    { ...eyes, body: k.drac.body, bodyDark: k.drac.dark, fang: k.drac.bone },
    { ...eyes, body: k.mummie.body, bodyDark: k.mummie.dark },
    { ...eyes, body: k.franky.body, bodyDark: k.franky.dark, spark: k.franky.spark as Material },
  ];
}

export function createMonsterRigs(m: Materials): MonsterRig[] {
  const l = looks(m);
  return MONSTER_ORDER.map((name, i) =>
    i === 0 ? createWolfy(m, name) : createMonster(m, name, MONSTER_PARTS[i]!, l[i]!, MONSTER_SCALES[i]!),
  );
}

const FOOTPRINT_PARTS = ["body", "discFoot", "ball", "lump", "torso", "seat"];

/** Across-the-street width in authored units of slot `slot` in `form` (body part z size, as footprintDiameter). */
export function monsterFootprintUnits(slot: number, form: WolfyForm): number {
  if (slot === 0) return footprintDiameter(form);
  const set = MONSTER_PARTS[slot]!;
  const parts = form === "den" ? set.den : form === "active" ? set.active : set.frightened;
  return parts.find((p) => FOOTPRINT_PARTS.includes(p.name))?.size[2] ?? 0;
}

/** Footprint in metres at model scale 1 times the actor factor. */
export function monsterFootprint(slot: number, form: WolfyForm): number {
  return monsterFootprintUnits(slot, form) * MONSTER_SCALES[slot]!;
}

/**
 * Form of monster `index`: den while its own Den_Wait runs, else frightened (flash form in the final 2 s) while the
 * frightened timer runs, else active. Reduce_Motion does not change the form; the flash itself is switched off in
 * `flashOn` and `wolfyMaterial` (a steady brighter tint).
 */
export function monsterForm(state: GameState, index: number, config: GameConfig, reduceMotion = false): WolfyForm {
  return wolfyForm(state, config, reduceMotion, index);
}
