/** Pure pickup visibility and pulse logic. Draws nothing; the scene reads these results. */

/** Indices of items that are still present (flag `false`), in ascending order. */
export function visibleTreatIndices(eaten: readonly boolean[]): Int32Array {
  let n = 0;
  for (let i = 0; i < eaten.length; i++) if (!eaten[i]) n++;
  const out = new Int32Array(n);
  let k = 0;
  for (let i = 0; i < eaten.length; i++) if (!eaten[i]) out[k++] = i;
  return out;
}

/** Same rule for power-ups: visible means not taken. */
export function visiblePowerUpIndices(taken: readonly boolean[]): Int32Array {
  return visibleTreatIndices(taken);
}

/** Sets the instanced mesh count to the number of visible instances. */
export function applyVisibility(count: { value: number }, ids: Int32Array): void {
  count.value = ids.length;
}

/** Face glow when Reduce_Motion is on (the pulse never moves). */
export const PUMPKIN_GLOW_CONSTANT = 0.9;

/** Pumpkin face brightness in [0.8, 1.0]; the constant PUMPKIN_GLOW_CONSTANT under Reduce_Motion. */
export function pumpkinGlow(tick: number, reduceMotion: boolean): number {
  if (reduceMotion) return PUMPKIN_GLOW_CONSTANT;
  return 0.8 + (0.2 * (Math.sin(tick / 12) + 1)) / 2;
}

/** Power-up size multiplier: 1 to 1.12, steady at 1 when Reduce_Motion is on. */
export function powerUpPulseScale(tick: number, reduceMotion: boolean): number {
  if (reduceMotion) return 1;
  return 1 + (0.12 * (Math.sin(tick / 15) + 1)) / 2;
}
