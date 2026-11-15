/**
 * Tallest building wall (m), Requirement 3.3. Its own file so frame-points.ts and heights.ts can both
 * import it without a cycle.
 */
export const MAX_HEIGHT = 45;
/** Tallest roof rise above a wall (m): spires and bell towers. */
export const SPIRE_MAX_RISE_M = 14;
/** Tallest point of any building, used to fit the shadow frustum. */
export const MAX_TOTAL_HEIGHT = MAX_HEIGHT + SPIRE_MAX_RISE_M;

/** Limits a raw building height to `MAX_HEIGHT`. The only height limit; nothing depends on the view. */
export function clampHeight(raw: number): number {
  return Math.min(raw, MAX_HEIGHT);
}
