// Shared drawn sizes in CSS pixels. Pure, no imports.
export const STREET_METRES = 9;

/** Drawn street width: max(6, 9 × scale). */
export function streetCoreWidth(scale: number): number {
  return Math.max(6, STREET_METRES * scale);
}

/** Sprite radius: max(8, street core), so the diameter is max(16, 2 × core). */
export function actorRadius(scale: number): number {
  return Math.max(8, streetCoreWidth(scale));
}
