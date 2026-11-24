// Per-tier readability boost for the actors (characters-feel-world task 9.6, Requirements 32.12, 32.13).
// Medium and Low have no GTAO, so their ground rings stay brighter next to walls and the monsters dipped under 3:1
// (gate D-R). The boost lifts the body, strengthens the rim and tints the outline toward the monster's signature colour,
// and switches on the face edge glow. Pure table plus `setActorTier`, which writes shared uniforms only: no new
// program, no new draw call, nothing per frame. Render-only: the simulation never sees any of it.
import { Color } from "three";
import type { ShaderMaterial } from "three";
import { MONSTER_DISC_COLOURS } from "../readability";
import type { QualityTier } from "../quality/tier-selector";
import { OUTLINE_COLOUR } from "./outline";
import { RIM_STRENGTH } from "./rim";
import { devLookSlot } from "./dev-look-slot";
import { ACTOR_LIFT, RIM_UNIFORMS } from "./toon";

export type ActorBoost = {
  /** `uActorLift`: fraction of the vertex colour added to the lit result. */
  lift: number;
  /** `uRimStrength`. */
  rim: number;
  /** Mix of the monster outline colour toward its signature colour (0 keeps the dark outline). */
  outlineMix: number;
  /** Per-monster override of `outlineMix`, keyed by the MONSTER_ORDER index (0 wolfy, 1 drac, 2 mummie, 3 franky). */
  outlineMixBy?: Readonly<Partial<Record<number, number>>>;
  /** Per-monster albedo gain (task 15.10), keyed like `outlineMixBy`; written to the active tint's `material.color`. Missing = 1. */
  gainBy?: Readonly<Partial<Record<number, number>>>;
  /** Per-monster multiplier on `rim` (task 15.10), written to the rig's `uRimMul`. Missing = 1. */
  rimMulBy?: Readonly<Partial<Record<number, number>>>;
  /** `uEdge` of the face shader: strength of the signature-colour edge glow around the painted face (0 = off). */
  faceEdge: number;
};

/**
 * High keeps the numbers of tasks 3.7 and 9.4 exactly. Medium and Low use the design F4 proposal unchanged (task 9.6):
 * lift 1.5 -> 1.8, rim 0.45 -> 0.75, outline mix 0 -> 0.45, face edge 0 -> 1. CPU model (fc5-tiers.test.ts), Gaslamp
 * minimum at Medium before -> after: Wolfy 3.07 -> 3.24, Drac 3.63 -> 3.80, Mummie 4.44 -> 4.90, Franky 3.58 -> 3.67.
 * The browser gate (frame checks, pending) is the authority.
 */
/**
 * Task 15.10 (Requirement 37.19, approved per-monster readability combination, MONSTER_ORDER keys 0 wolfy, 1 drac,
 * 2 mummie, 3 franky; Woody unchanged). Before -> after, High / Medium / Low:
 *  - Wolfy: gain 1 -> 1.5 / 1.5 / 1.7; rim x1 -> x2.5; outline mix 0 / 0.45 / 0.45 -> 0.45 / 0.7 / 0.7.
 *  - Drac: gain 1 -> 1 / 1.5 / 1.4; outline mix 0 / 0.45 / 0.45 -> 0 / 1 / 1.
 *  - Mummie: gain 1 -> 1 / 1.3 / 1 (outline mix unchanged: 0 / 1 / 0.45).
 *  - Franky: gain 1 -> 1 / 1.5 / 1.5; outline mix 0 / 0.45 / 0.45 -> 0 / 1 / 1. Face gain cap 1.5 -> 1.9 (face-pack.ts).
 */
export const HIGH_BOOST: ActorBoost = {
  lift: ACTOR_LIFT, rim: RIM_STRENGTH, outlineMix: 0, outlineMixBy: { 0: 0.45 }, gainBy: { 0: 1.5 }, rimMulBy: { 0: 2.5 }, faceEdge: 0,
};

export const TIER_BOOST: Readonly<Record<QualityTier, ActorBoost>> = {
  high: HIGH_BOOST,
  medium: {
    lift: 1.8, rim: 0.75, outlineMix: 0.45, outlineMixBy: { 0: 0.7, 1: 1, 2: 1, 3: 1 },
    gainBy: { 0: 1.5, 1: 1.5, 2: 1.3, 3: 1.5 }, rimMulBy: { 0: 2.5 }, faceEdge: 1,
  },
  low: {
    lift: 1.8, rim: 0.75, outlineMix: 0.45, outlineMixBy: { 0: 0.7, 1: 1, 3: 1 },
    gainBy: { 0: 1.7, 1: 1.4, 3: 1.5 }, rimMulBy: { 0: 2.5 }, faceEdge: 1,
  },
};

/** The parts of a scene handle the boost writes to (structural, so no import of scene.ts). */
export type ActorTierTarget = {
  monsters: readonly {
    outlineMaterial: ShaderMaterial;
    rig: { uRimMul: { value: number } };
    tintMaterials: { normal: { color: { setScalar(s: number): unknown } } };
  }[];
  faces: { material: ShaderMaterial };
};

/** Albedo gain of monster `k` under boost `b` (1 when it has none). */
export function gainFor(b: ActorBoost, k: number): number {
  return b.gainBy?.[k] ?? 1;
}

/** Rim multiplier of monster `k` under boost `b` (1 when it has none). */
export function rimMulFor(b: ActorBoost, k: number): number {
  return b.rimMulBy?.[k] ?? 1;
}

const BASE = new Color(OUTLINE_COLOUR);
const SIGNATURE = MONSTER_DISC_COLOURS.map((c) => new Color(c));

/** Outline colour of monster `k` (MONSTER_ORDER) at `mix`: the dark base mixed toward the signature colour. */
export function outlineColourFor(k: number, mix: number): Color {
  return new Color().copy(BASE).lerp(SIGNATURE[k] ?? BASE, mix);
}

/** Outline mix of monster `k` (MONSTER_ORDER) under boost `b`: its own override when it has one, else the tier's. */
export function outlineMixFor(b: ActorBoost, k: number): number {
  return b.outlineMixBy?.[k] ?? b.outlineMix;
}

/** Writes the tier's boost: the shared lift and rim, each monster's outline colour, and the face edge strength. */
export function setActorTier(h: ActorTierTarget, tier: QualityTier): void {
  const b = TIER_BOOST[tier];
  RIM_UNIFORMS.uActorLift.value = b.lift;
  RIM_UNIFORMS.uRimStrength.value = b.rim;
  h.monsters.forEach((m, k) => {
    (m.outlineMaterial.uniforms.uColour!.value as Color).copy(outlineColourFor(k, outlineMixFor(b, k)));
    m.rig.uRimMul.value = rimMulFor(b, k);
    m.tintMaterials.normal.color.setScalar(gainFor(b, k)); // active-form tint only: frightened and den tints keep their own colours
  });
  h.faces.material.uniforms.uEdge!.value = b.faceEdge;
  if (import.meta.env.DEV) devLookSlot.tier?.(h, tier);
}
