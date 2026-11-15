// Frame_Check thresholds (design.md, "Frame checks"). Development-only: imported by the
// frame-check hook and tests, never by production code.

/** A class with fewer pixels than this makes its check fail as inconclusive. */
export const MIN_CLASS_PIXELS = 200;
/** Border width of FC3, as a fraction of the frame width (left, right) or height (top, bottom). */
export const RING_FRACTION = 0.02;

export const FC1_MIN_WALL_OVER_ASPHALT = 2.0;
export const FC2_MIN_KERB_OVER_ASPHALT = 1.3;
export const FC4_MAX_BLOOM_SHARE = 0.02;
/** A bloom emitter pixel is one where any 8-bit channel is above this. */
export const BLOOM_CHANNEL_MIN = 8;
export const FC5_MIN_ACTOR_RATIO = 3.0;
export const FC5_RING_PX = 12;
export const FC5_LUMINANCE_OFFSET = 0.05;
export const FC5_PERCENTILE = 0.95;

/** F4 (street detail): kerb over asphalt, as in FC2. */
export const F4_MIN_KERB_OVER_ASPHALT = 1.3;
/**
 * F4: lane marking and crosswalk pixels needed at 1920x1080 (clean, non-edge pixels). Smaller
 * frames scale this by their area. Equal to MIN_CLASS_PIXELS so a class is never judged on noise.
 */
export const F4_MIN_DETAIL_PIXELS_1080 = 200;
export const F4_REFERENCE_AREA = 1920 * 1080;
