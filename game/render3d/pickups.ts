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

/** Power-up size multiplier: 1 to 1.12, steady at 1 when Reduce_Motion is on. */
export function powerUpPulseScale(tick: number, reduceMotion: boolean): number {
  if (reduceMotion) return 1;
  return 1 + (0.12 * (Math.sin(tick / 15) + 1)) / 2;
}
