// Castle layout (characters-feel-world task 17.2, finding B). Plain numbers only: where the crag, keep, hall and towers
// stand, in the castle's UNLEANED local space (origin inside the keep; metres). Matches the key art
// `assets-src/theme/castle_1902.png`: a rocky crag, a tall central keep with a needle spire, a hall, and five thin spired
// towers. The art is clearly taller than wide (structure above the crag about 300 px tall by 220 px wide, ratio 1.4), so
// the structure is built narrow and tall: width about 51 m, keep needle tip at y 45 (53 m above the keep base; was 60 before 17.2c).
// `castle-lean.ts` then tips the whole castle toward the camera; the keep needle tip stays the highest point.

/** Crag: two stacked jittered frusta (bottom, middle, top radius along x) and the z squash that keeps it narrow. */
export const CRAG = { bottomY: -25, midY: -17, topY: -8, rBottom: 31, rMid: 28, rTop: 22, zSquash: 0.38, sides: 10 } as const;
/**
 * Task 17.2c (Forest's decision 1, 2026-11-24): everything above the keep base (y -8) was lowered to 0.78 of the finding-B
 * height (needle tip y 60 -> 45), because the taller box shrank the Gaslamp map enough to break the F4 H2 crosswalk check
 * at 1536x864 (103.9 px against 128). The widths are unchanged. See the Verified (B2) note in tasks.md.
 */
/** Keep: x/z size, base and top y. The origin (leap start and return end) is inside it. */
export const KEEP = { x: 11, z: 10, baseY: -8, topY: 21.5 } as const;
/** Keep spire profile, as [radius at the corners, y] from the eave to the needle tip (concave, so it reads as a needle). */
export const KEEP_SPIRE: readonly (readonly [number, number])[] = [[7.8, 21.5], [3.4, 30], [1, 37], [0, 45]];
/** Hall: a long low block beside the keep. */
export const HALL = { x0: -18, x1: 20, z: 9, baseY: -8, topY: 4.5 } as const;
/** Thin spired towers: x, shaft radius, shaft top y, spire height. Shafts start at TOWER_BASE_Y, in the crag. */
export const TOWER_BASE_Y = -14;
export const TOWERS: readonly { x: number; r: number; top: number; spire: number }[] = [
  { x: -22, r: 3.2, top: 6, spire: 14 },
  { x: -14, r: 2.4, top: 14, spire: 14 },
  { x: -8, r: 2, top: 9, spire: 9 },
  { x: 13, r: 2.8, top: 11, spire: 15 },
  { x: 23, r: 2.4, top: 17, spire: 20 },
];
/** y of a tower's spire tip: shaft top, a 1 m corbel, then the spire. */
export function towerTipY(t: { top: number; spire: number }): number {
  return t.top + 1 + t.spire;
}
/** Hall window columns (x), clear of the keep and of every tower. */
export const HALL_WINDOW_X: readonly number[] = [9, 17];
/** Keep window rows (y). */
export const KEEP_WINDOW_Y: readonly number[] = [-4, 2, 8, 14, 19];
/** Hall window rows (y). */
export const HALL_WINDOW_Y: readonly number[] = [-3, 1.5];
