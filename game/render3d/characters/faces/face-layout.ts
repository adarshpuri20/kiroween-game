// Face atlas layout (task 9.1, Requirement 32.2). Pure: sizes, cells and UV rectangles only.
//
// 512 x 512 texels, a 4 x 4 grid of 128 px cells. cell = 2 * actorIndex + variant (variant 0 normal, 1 frightened).
// Cells 10 to 15 are unused and stay transparent. The art is scaled to 116 px inside its cell, which leaves a 6 px
// transparent margin for the Medium/Low edge glow.

/** Actor order of the atlas; the same order as the five actor classes of the frame check (checked by a test). */
export const FACE_ACTORS = ["woody", "wolfy", "drac", "mummie", "franky"] as const;
export type FaceActor = (typeof FACE_ACTORS)[number];

export const ATLAS_SIZE = 512;
export const CELL_SIZE = 128;
export const GRID = ATLAS_SIZE / CELL_SIZE;
export const ART_SIZE = 116;
export const ART_MARGIN = (CELL_SIZE - ART_SIZE) / 2;
/** Cells in use: five actors times two variants. */
export const USED_CELLS = FACE_ACTORS.length * 2;
export const CELL_COUNT = GRID * GRID;

export type Rect = { x: number; y: number; w: number; h: number };
/** Cell rectangle in texture space. `v0` is the bottom edge for a texture with flipY (the three.js default). */
export type FaceUv = { u0: number; v0: number; du: number; dv: number };

export function cellIndex(actorIndex: number, variant: 0 | 1): number {
  return 2 * actorIndex + variant;
}

/** Pixel rectangle of a cell, y down from the top of the canvas. */
export function cellRect(cell: number): Rect {
  return { x: (cell % GRID) * CELL_SIZE, y: Math.floor(cell / GRID) * CELL_SIZE, w: CELL_SIZE, h: CELL_SIZE };
}

/** Pixel rectangle the art is drawn into: the cell minus the 6 px margin on every side. */
export function artRect(cell: number): Rect {
  const c = cellRect(cell);
  return { x: c.x + ART_MARGIN, y: c.y + ART_MARGIN, w: ART_SIZE, h: ART_SIZE };
}

/** UV rectangle of a face cell, inset by half a texel on every side so linear filtering never reads a neighbour. */
export function faceUv(actorIndex: number, variant: 0 | 1): FaceUv {
  const r = cellRect(cellIndex(actorIndex, variant));
  return {
    u0: (r.x + 0.5) / ATLAS_SIZE,
    v0: 1 - (r.y + r.h - 0.5) / ATLAS_SIZE,
    du: (r.w - 1) / ATLAS_SIZE,
    dv: (r.h - 1) / ATLAS_SIZE,
  };
}
