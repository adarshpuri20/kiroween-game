// Development-only `?look=old|new` flag (task 15.10, Requirement 37.21), for the before/after capture Forest signs off.
// `new` (the default) is the shipped look and needs nothing from this module. `old` restores the look of commit 5571275:
// every monster's albedo gain 1, rim multiplier 1, the earlier outline mixes and the 1.5 face gain cap.
// The old values live only here. Production code never imports this module: gl-renderer.ts and the gait viewer reach it
// inside `import.meta.env.DEV` branches, and the production-exclusion test checks the bundle for LOOK_MARKER.
import type { Color } from "three";
import { devLookSlot } from "./characters/dev-look-slot";
import { outlineColourFor, type ActorTierTarget } from "./characters/tier-boost";
import type { QualityTier } from "./quality/tier-selector";

/** Marker text. A production build must contain none of it. */
export const LOOK_MARKER = "look-old-dev-only";

export type Look = "old" | "new";

/** The `look` query value; anything but `old` is the shipped look. */
export function parseLook(search: string): Look {
  return new URLSearchParams(search).get("look") === "old" ? "old" : "new";
}

/** The 5571275 values. Outline mix per tier, keyed by the MONSTER_ORDER index (0 wolfy, 1 drac, 2 mummie, 3 franky). */
export const OLD_LOOK = {
  outlineMix: { high: [0, 0, 0, 0], medium: [0.45, 0.45, 1, 0.45], low: [0.45, 0.45, 0.45, 0.45] } as Record<QualityTier, readonly number[]>,
  gain: 1,
  rimMul: 1,
  faceGainMax: 1.5,
} as const;

/** Writes the old look over what `setActorTier` just wrote. Existing objects only. */
export function applyOldLook(h: ActorTierTarget, tier: QualityTier): void {
  h.monsters.forEach((m, k) => {
    (m.outlineMaterial.uniforms.uColour!.value as Color).copy(outlineColourFor(k, OLD_LOOK.outlineMix[tier][k] ?? 0));
    m.rig.uRimMul.value = OLD_LOOK.rimMul;
    m.tintMaterials.normal.color.setScalar(OLD_LOOK.gain);
  });
  clampFaceGains((h.faces as { gains?: Float32Array }).gains);
}

/** Caps the per-cell face gains at the old maximum. */
export function clampFaceGains(gains: Float32Array | undefined): void {
  if (!gains) return;
  for (let i = 0; i < gains.length; i++) gains[i] = Math.min(gains[i]!, OLD_LOOK.faceGainMax);
}

/** Hooks the old look into `setActorTier` and `setFaceAtlas` when the URL says `look=old`. Returns the look in force. */
export function installDevLook(search: string): Look {
  const look = parseLook(search);
  if (look === "old") {
    devLookSlot.tier = applyOldLook;
    devLookSlot.atlas = clampFaceGains;
  } else {
    delete devLookSlot.tier;
    delete devLookSlot.atlas;
  }
  return look;
}

/** For a hook installed after the first `setActorTier` (the dynamic import is late): applies the look to the live scene. */
export function refreshDevLook(h: ActorTierTarget, tier: QualityTier | undefined): void {
  if (tier) devLookSlot.tier?.(h, tier);
  else clampFaceGains((h.faces as { gains?: Float32Array }).gains);
}
