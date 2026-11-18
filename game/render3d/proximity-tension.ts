// Proximity tension (characters-feel-world S.2, Requirement 9): pure maths for the heartbeat edge glow that grows as an
// active monster closes in on Woody. Renderer only. The vignette reads the result as `uTension` and tints its edge
// sickly lime (the monster-eye lime of the palette) and pulses it like a heartbeat. No sim state is written.

/** One heartbeat in ticks: 72 ticks is 1.2 s at 60 ticks per second. */
export const HEARTBEAT_PERIOD_TICKS = 72;
// The distance-to-tension mapping lives in sim/proximity-distance.ts so the audio adapter can share it.
export { DEFAULT_MAX_DIST_M, proximityTension } from "../sim/proximity-distance";
/** Share of the tint that stays on between beats (full tension). The pulse adds the rest. */
export const TENSION_BASE_TINT = 0.35;
/** Static tint per unit of tension under Reduce_Motion: no pulse, only this steady tint. */
export const TENSION_STATIC_GAIN = 0.5;
/** Lime edge colour (palette.eyeLime #b8f53c, as sRGB 0 to 1) and the vignette alpha at full tension. */
export const TENSION_COLOUR = [0.72, 0.96, 0.24] as const;
export const TENSION_ALPHA_MAX = 0.85;

/** Heartbeat pulse in [0, tension]: sharp peaks once per period. 0 under Reduce_Motion or with no tension. */
export function heartbeatAlpha(tick: number, tension: number, reduceMotion: boolean): number {
  if (reduceMotion || !(tension > 0)) return 0;
  const s = Math.max(0, Math.sin((2 * Math.PI * tick) / HEARTBEAT_PERIOD_TICKS));
  return tension * s ** 8;
}

/**
 * The value the vignette reads (`uTension`), in [0, 1]. Under Reduce_Motion a static tint proportional to the tension.
 * Otherwise a base tint plus the heartbeat pulse; it never exceeds the tension. 0 when the tension is 0.
 */
export function tintLevel(tension: number, tick: number, reduceMotion: boolean): number {
  if (!(tension > 0)) return 0;
  if (reduceMotion) return tension * TENSION_STATIC_GAIN;
  return Math.min(1, tension * TENSION_BASE_TINT + (1 - TENSION_BASE_TINT) * heartbeatAlpha(tick, tension, false));
}
