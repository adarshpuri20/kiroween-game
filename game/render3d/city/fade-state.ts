/**
 * See-through fade state (visual-gothic-tracking task 6.2, Requirements 5.2 to 5.5, 5.7, 5.8).
 * Pure and deterministic: no Three.js, no clock, no randomness. The caller passes the frame time step.
 * A building that hides an Actor or a street sample fades toward 1; the shader turns the fade byte into a
 * 4x4 ordered-dither discard that keeps the building's outline pixels.
 */

/** Share of pixels removed at full fade (the 4x4 mask removes 14 of 16 cells, 87.5%, at most). */
export const FADE_MAX_REMOVED = 0.85;
export const FADE_IN_S = 0.25;
export const FADE_OUT_S = 0.4;
/** An occluder stays faded this long after its last hit. */
export const FADE_HOLD_S = 0.3;
/** Pixels with an edge value at or above this are never discarded (the Silhouette_Outline). */
export const FADE_EDGE_KEEP = 0.5;
/** Kept edge pixels are drawn brighter by this factor. */
export const FADE_EDGE_GAIN = 1.2;

const clamp01 = (v: number): number => (v > 0 ? (v < 1 ? v : 1) : 0);

/** Moves `prev` toward `target` (0 or 1) by `dtS` seconds. Result is in [0, 1]. Reduce_Motion returns the target at once. */
export function stepFade(prev: number, target: 0 | 1, dtS: number, reduceMotion: boolean): number {
  if (reduceMotion) return target;
  const p = clamp01(Number.isFinite(prev) ? prev : 0);
  const dt = dtS > 0 && Number.isFinite(dtS) ? dtS : 0;
  return target === 1 ? clamp01(p + dt / FADE_IN_S) : clamp01(p - dt / FADE_OUT_S);
}

export type FadeState = {
  /** Fade per building in [0, 1]. */
  fade: Float32Array;
  /** Seconds left of the hold per building. */
  hold: Float32Array;
};

export function createFadeState(count: number): FadeState {
  return { fade: new Float32Array(count), hold: new Float32Array(count) };
}

/**
 * One frame: occluders (byte 1) reset their hold, everything else counts it down; each building steps toward
 * 1 while its hold is positive, else toward 0. Writes `round(fade * 255)` into `bytes` and returns true when
 * any byte changed. Reads `occluders`, writes only `state` and `bytes`.
 */
export function stepFadeState(
  state: FadeState, occluders: Uint8Array, dtS: number, reduceMotion: boolean, bytes: Uint8Array,
): boolean {
  const dt = dtS > 0 && Number.isFinite(dtS) ? dtS : 0;
  let changed = false;
  const n = state.fade.length;
  for (let b = 0; b < n; b++) {
    if (occluders[b] === 1) state.hold[b] = FADE_HOLD_S;
    else state.hold[b] = Math.max(0, (state.hold[b] as number) - dt);
    const target: 0 | 1 = (state.hold[b] as number) > 0 ? 1 : 0;
    const next = stepFade(state.fade[b] as number, target, dt, reduceMotion);
    state.fade[b] = next;
    const byte = Math.round(next * 255);
    if (bytes[b] !== byte) {
      bytes[b] = byte;
      changed = true;
    }
  }
  return changed;
}

/** The 4x4 Bayer matrix (row-major), the same numbers the shader uses. */
export const BAYER4: readonly number[] = Object.freeze([0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5]);

/** Ordered-dither threshold in (0, 1) at pixel (x, y), the TS mirror of the shader's `bayer4`. */
export function bayer4(x: number, y: number): number {
  const ix = ((Math.floor(x) % 4) + 4) % 4;
  const iy = ((Math.floor(y) % 4) + 4) % 4;
  return ((BAYER4[iy * 4 + ix] as number) + 0.5) / 16;
}

/** True when the fragment shader discards this pixel (`fade` is the byte divided by 255). */
export function fadeDiscards(fade: number, edge: number, x: number, y: number): boolean {
  return fade > 0 && edge < FADE_EDGE_KEEP && bayer4(x, y) < fade * FADE_MAX_REMOVED;
}
