// Vector fallback face (task 9.1, Requirement 32.3). Pure: draws a plain face into a 128 x 128 RGBA8 raster.
// Used per cell when an image is missing or fails to load, and for the whole atlas when no canvas can be created.
// The art stays inside the 116 px art box, so the 6 px margin of the cell is transparent.

import { palette } from "../../../render/palette";
import { CELL_SIZE, FACE_ACTORS } from "./face-layout";

type Rgb = readonly [number, number, number];
type Shape = { x0: number; y0: number; x1: number; y1: number; hit: (x: number, y: number) => boolean };

const OUTLINE = "#120a1f";
const WHITE = "#ffffff";
const EYE_LIME = palette.eyeLime;
/** Frightened eye colour; equal to EYE_DARK in characters/part-kit.ts (checked by a test). */
export const FRIGHT_EYE = "#5b43a8";
const FRIGHT_FACE = palette.frightenedWolfy;
const SS = 3; // sub-samples per axis for the 1 px antialiasing

export function hexToRgb(hex: string): Rgb {
  const n = Number.parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function ellipse(cx: number, cy: number, rx: number, ry: number): Shape {
  return {
    x0: cx - rx - 1, y0: cy - ry - 1, x1: cx + rx + 1, y1: cy + ry + 1,
    hit: (x, y) => ((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2 <= 1,
  };
}

function rect(x: number, y: number, w: number, h: number): Shape {
  return { x0: x - 1, y0: y - 1, x1: x + w + 1, y1: y + h + 1, hit: (px, py) => px >= x && px <= x + w && py >= y && py <= y + h };
}

function tri(ax: number, ay: number, bx: number, by: number, cx: number, cy: number): Shape {
  const side = (px: number, py: number, x1: number, y1: number, x2: number, y2: number) => (px - x2) * (y1 - y2) - (x1 - x2) * (py - y2);
  return {
    x0: Math.min(ax, bx, cx) - 1, y0: Math.min(ay, by, cy) - 1, x1: Math.max(ax, bx, cx) + 1, y1: Math.max(ay, by, cy) + 1,
    hit: (x, y) => {
      const d1 = side(x, y, ax, ay, bx, by);
      const d2 = side(x, y, bx, by, cx, cy);
      const d3 = side(x, y, cx, cy, ax, ay);
      return !((d1 < 0 || d2 < 0 || d3 < 0) && (d1 > 0 || d2 > 0 || d3 > 0));
    },
  };
}

/** Horizontal strip clipped to the head ellipse: a bandage. */
function band(y: number, h: number): Shape {
  const head = ellipse(64, 68, 40, 42);
  return { ...rect(20, y, 88, h), hit: (px, py) => py >= y && py <= y + h && head.hit(px, py) };
}

/** Mirror of a shape about the vertical centre line of the cell. */
function mirror(s: Shape): Shape {
  return { x0: CELL_SIZE - s.x1, x1: CELL_SIZE - s.x0, y0: s.y0, y1: s.y1, hit: (x, y) => s.hit(CELL_SIZE - x, y) };
}

/** Paints a shape with source-over blending, antialiased by sub-sampling. */
function paint(data: Uint8ClampedArray, shape: Shape, colour: string): void {
  const [r, g, b] = hexToRgb(colour);
  const x0 = Math.max(0, Math.floor(shape.x0));
  const x1 = Math.min(CELL_SIZE - 1, Math.ceil(shape.x1));
  const y0 = Math.max(0, Math.floor(shape.y0));
  const y1 = Math.min(CELL_SIZE - 1, Math.ceil(shape.y1));
  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      let n = 0;
      for (let sy = 0; sy < SS; sy++) for (let sx = 0; sx < SS; sx++) if (shape.hit(x + (sx + 0.5) / SS, y + (sy + 0.5) / SS)) n++;
      if (n === 0) continue;
      const cov = n / (SS * SS);
      const i = (y * CELL_SIZE + x) * 4;
      const dstA = (data[i + 3] ?? 0) / 255;
      const outA = cov + dstA * (1 - cov);
      data[i] = Math.round((r * cov + (data[i] ?? 0) * dstA * (1 - cov)) / outA);
      data[i + 1] = Math.round((g * cov + (data[i + 1] ?? 0) * dstA * (1 - cov)) / outA);
      data[i + 2] = Math.round((b * cov + (data[i + 2] ?? 0) * dstA * (1 - cov)) / outA);
      data[i + 3] = Math.round(outA * 255);
    }
  }
}

function blank(): Uint8ClampedArray {
  return new Uint8ClampedArray(CELL_SIZE * CELL_SIZE * 4);
}

/** Outlined head ellipse in a base colour. */
function head(d: Uint8ClampedArray, base: string): void {
  paint(d, ellipse(64, 68, 42, 44), OUTLINE);
  paint(d, ellipse(64, 68, 39, 41), base);
}

/** Round dark eyes and a round open mouth: the frightened shape cue, not colour alone. */
function frightenedFeatures(d: Uint8ClampedArray): void {
  for (const x of [48, 80]) {
    paint(d, ellipse(x, 62, 14, 14), FRIGHT_FACE);
    paint(d, ellipse(x, 62, 10, 10), FRIGHT_EYE);
    paint(d, ellipse(x - 3, 58, 3, 3), WHITE);
  }
  paint(d, ellipse(64, 96, 10, 9), OUTLINE);
}

function normalFace(d: Uint8ClampedArray, actor: number): void {
  switch (FACE_ACTORS[actor]) {
    case "woody": {
      const ear = ellipse(22, 70, 12, 28);
      paint(d, ear, OUTLINE); paint(d, mirror(ear), OUTLINE);
      paint(d, ellipse(22, 70, 9, 25), "#b9824a"); paint(d, ellipse(106, 70, 9, 25), "#b9824a");
      head(d, palette.woody);
      for (const x of [50, 78]) { paint(d, ellipse(x, 62, 7, 8), OUTLINE); paint(d, ellipse(x - 2, 59, 2.5, 2.5), WHITE); }
      paint(d, ellipse(64, 82, 7, 5), OUTLINE);
      paint(d, ellipse(64, 98, 7, 9), "#ff8fa3");
      break;
    }
    case "wolfy": {
      const base = "#d9602f";
      for (const t of [tri(24, 56, 28, 8, 56, 30), mirror(tri(24, 56, 28, 8, 56, 30))]) paint(d, t, OUTLINE);
      paint(d, tri(30, 52, 31, 16, 52, 32), base); paint(d, mirror(tri(30, 52, 31, 16, 52, 32)), base);
      head(d, base);
      paint(d, ellipse(64, 88, 20, 16), "#f0b27a");
      for (const x of [46, 82]) paint(d, ellipse(x, 62, 10, 6), EYE_LIME);
      paint(d, ellipse(64, 80, 6, 4), OUTLINE);
      paint(d, tri(52, 98, 58, 98, 55, 110), WHITE); paint(d, tri(70, 98, 76, 98, 73, 110), WHITE);
      break;
    }
    case "drac": {
      head(d, palette.drac);
      paint(d, ellipse(64, 44, 38, 16), OUTLINE);
      paint(d, tri(14, 122, 40, 90, 64, 122), "#2a1650"); paint(d, mirror(tri(14, 122, 40, 90, 64, 122)), "#2a1650");
      for (const x of [50, 78]) paint(d, ellipse(x, 66, 7, 5), EYE_LIME);
      paint(d, rect(50, 92, 28, 3), OUTLINE);
      paint(d, tri(54, 94, 59, 94, 56, 104), WHITE); paint(d, tri(69, 94, 74, 94, 72, 104), WHITE);
      break;
    }
    case "mummie": {
      head(d, palette.mummie);
      for (const y of [34, 46, 90, 102]) paint(d, band(y, 4), "#a8872a");
      paint(d, rect(36, 56, 56, 18), OUTLINE);
      paint(d, ellipse(52, 65, 8, 6), EYE_LIME);
      paint(d, rect(52, 82, 24, 6), OUTLINE);
      break;
    }
    default: {
      const bolt = rect(10, 60, 14, 16);
      paint(d, bolt, OUTLINE); paint(d, mirror(bolt), OUTLINE);
      paint(d, rect(12, 62, 10, 12), "#9aa3b5"); paint(d, rect(106, 62, 10, 12), "#9aa3b5");
      head(d, palette.franky);
      paint(d, rect(62, 26, 4, 22), OUTLINE);
      for (const y of [28, 36, 44]) paint(d, rect(56, y, 16, 2), OUTLINE);
      paint(d, ellipse(48, 62, 8, 7), EYE_LIME); paint(d, ellipse(80, 64, 6, 5), EYE_LIME);
      paint(d, rect(44, 92, 40, 7), OUTLINE);
      break;
    }
  }
}

/** A 128 x 128 RGBA8 vector face for an actor and variant (0 normal, 1 frightened). Same inputs give the same bytes. */
export function rasteriseVectorFace(actorIndex: number, variant: 0 | 1): Uint8ClampedArray {
  const d = blank();
  if (variant === 0) {
    normalFace(d, actorIndex);
    return d;
  }
  // Frightened: the same silhouette parts in pale cyan, with round dark eyes and a round mouth.
  const ears = FACE_ACTORS[actorIndex] === "woody" || FACE_ACTORS[actorIndex] === "wolfy";
  if (ears) {
    paint(d, ellipse(24, 40, 12, 26), OUTLINE); paint(d, ellipse(104, 40, 12, 26), OUTLINE);
  }
  head(d, FRIGHT_FACE);
  frightenedFeatures(d);
  return d;
}

/** Only the frightened eyes and mouth on a transparent raster, to be composited over a derived face. */
export function rasteriseFrightenedFeatures(): Uint8ClampedArray {
  const d = blank();
  frightenedFeatures(d);
  return d;
}
