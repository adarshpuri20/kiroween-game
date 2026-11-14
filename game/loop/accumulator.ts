// Fixed-timestep accumulator. Pure: no clock, no console, no randomness.

export type AdvanceResult = { acc: number; ticks: number };

/**
 * Adds one frame's elapsed time to the accumulator and returns how many whole
 * Ticks of `dtMs` it allows, plus the leftover time (0 <= acc < dtMs).
 * The frame time is clamped to `maxFrameMs` so a hidden tab causes no burst.
 */
export function advance(
  acc: number,
  frameMs: number,
  dtMs: number,
  maxFrameMs = 250,
): AdvanceResult {
  const frame = Math.max(0, Math.min(frameMs, maxFrameMs));
  const total = Math.max(0, acc) + frame;
  // The epsilon stops 250 / (1000 / 60) = 14.999... from losing a whole Tick.
  const ticks = Math.floor(total / dtMs + 1e-9);
  // Guard against floating-point drift keeping the leftover inside [0, dtMs).
  const left = total - ticks * dtMs;
  return { acc: Math.min(Math.max(left, 0), dtMs), ticks };
}
