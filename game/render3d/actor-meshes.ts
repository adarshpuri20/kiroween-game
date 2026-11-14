// Actor rigs for Woody and the monsters, built once from the character part lists, and the form switch.
// Part lists are authored in metres at model scale 1 (characters/*.ts), so the inner group starts at scale 1.
import type { WolfyForm, WolfyMaterial } from "./actors";
import { WOODY } from "./characters/woody";
import { createActorRig, type ActorRig, type RigShared } from "./characters/rig";
import type { CharSet } from "./characters/parts";

export type WoodyRig = ActorRig;
export type WolfyRig = ActorRig;

export function createWoody(shared: RigShared): WoodyRig {
  return createActorRig("woody", WOODY, shared);
}

export function createMonsterRig(name: string, set: CharSet, shared: RigShared, frontYaw = 0): WolfyRig {
  return createActorRig(name, set, shared, frontYaw);
}

function groupKey(form: WolfyForm): "active" | "frightened" | "den" {
  return form === "active" ? "active" : form === "den" ? "den" : "frightened";
}

/** Shows one form and picks the tint material. Writes to existing objects only. */
export function applyWolfyForm(rig: WolfyRig, form: WolfyForm, material: WolfyMaterial): void {
  const key = groupKey(form);
  rig.forms.active.visible = key === "active";
  rig.forms.frightened.visible = key === "frightened";
  rig.forms.den.visible = key === "den";
  const tint = key === "frightened" ? rig.tints.frightened : key === "den" ? rig.tints.den : null;
  if (tint) tint.material = rig.tintMaterials[material];
}
