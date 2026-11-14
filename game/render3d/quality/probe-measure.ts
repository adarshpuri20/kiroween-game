// Render-cost measurement for the Tier_Probe (Requirement 3.1): the time of one frame's render
// work up to a GPU finish, not the frame interval. The clock is injected (no performance.now here).

/**
 * Runs `work` and, only while `probing`, returns the difference of two `nowMs()` reads around
 * `work` and `finish()`. When not probing it reads no clock, calls no `finish()` and returns 0.
 */
export function measureRender(
  probing: boolean,
  nowMs: () => number,
  work: () => void,
  finish: () => void,
): number {
  if (!probing) {
    work();
    return 0;
  }
  const start = nowMs();
  work();
  finish();
  return Math.max(0, nowMs() - start);
}
