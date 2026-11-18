// characters-feel-world task 9.4 (orchestrator decision): pure helpers that tell two face tiles apart at gameplay size.
// A face tile is a 128 px atlas cell (art scaled to 116 px with a 6 px transparent margin) downsampled to 48 px.
import { ART_MARGIN, ART_SIZE, CELL_SIZE } from "../../game/render3d/characters/faces/face-layout";
import type { Rgba } from "./png-decode";

export const TILE_PX = 48;
export const GRID_N = 8;

const toLinear = (v: number): number => { const c = v / 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; };

/** Area-weighted (box) resample of straight RGBA to dw x dh. Colour is averaged premultiplied, then un-premultiplied. */
export function resample(src: Rgba, dw: number, dh: number): Rgba {
  const out = new Uint8ClampedArray(dw * dh * 4);
  const sx = src.width / dw, sy = src.height / dh;
  for (let y = 0; y < dh; y++) {
    for (let x = 0; x < dw; x++) {
      let r = 0, g = 0, b = 0, a = 0, w = 0;
      for (let yy = Math.floor(y * sy); yy < Math.min(src.height, Math.ceil((y + 1) * sy)); yy++) {
        const wy = Math.min(yy + 1, (y + 1) * sy) - Math.max(yy, y * sy);
        for (let xx = Math.floor(x * sx); xx < Math.min(src.width, Math.ceil((x + 1) * sx)); xx++) {
          const wt = wy * (Math.min(xx + 1, (x + 1) * sx) - Math.max(xx, x * sx));
          const i = (yy * src.width + xx) * 4;
          const al = src.data[i + 3]! / 255;
          r += wt * al * src.data[i]!; g += wt * al * src.data[i + 1]!; b += wt * al * src.data[i + 2]!; a += wt * al; w += wt;
        }
      }
      const o = (y * dw + x) * 4;
      if (a > 0) { out[o] = r / a; out[o + 1] = g / a; out[o + 2] = b / a; }
      out[o + 3] = Math.round((a / w) * 255);
    }
  }
  return { width: dw, height: dh, data: out };
}

/** The 128 px atlas cell of an image: the art scaled to 116 px, centred, 6 px transparent margin (as face-atlas does). */
export function cellFromImage(img: Rgba): Rgba {
  const art = resample(img, ART_SIZE, ART_SIZE);
  const data = new Uint8ClampedArray(CELL_SIZE * CELL_SIZE * 4);
  for (let y = 0; y < ART_SIZE; y++) {
    data.set(art.data.subarray(y * ART_SIZE * 4, (y + 1) * ART_SIZE * 4), ((y + ART_MARGIN) * CELL_SIZE + ART_MARGIN) * 4);
  }
  return { width: CELL_SIZE, height: CELL_SIZE, data };
}

/** A tile at gameplay size (48 px) from a 128 px cell. */
export const tileOf = (cell: Rgba): Rgba => resample(cell, TILE_PX, TILE_PX);

/** Alpha-weighted mean colour in linear RGB over the tile. */
export function meanColour(t: Rgba): [number, number, number] {
  let r = 0, g = 0, b = 0, a = 0;
  for (let i = 0; i < t.width * t.height; i++) {
    const al = t.data[i * 4 + 3]! / 255;
    r += al * toLinear(t.data[i * 4]!); g += al * toLinear(t.data[i * 4 + 1]!); b += al * toLinear(t.data[i * 4 + 2]!); a += al;
  }
  return a === 0 ? [0, 0, 0] : [r / a, g / a, b / a];
}

/** Colour distance: Euclidean distance between mean linear-RGB colours (0 to sqrt(3)). */
export function colourDistance(a: Rgba, b: Rgba): number {
  const p = meanColour(a), q = meanColour(b);
  return Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]);
}

/** 8 x 8 grid of mean linear luminance, each texel weighted by its alpha (transparent counts as black). */
export function lumGrid(t: Rgba): number[] {
  const n = t.width / GRID_N;
  const grid: number[] = [];
  for (let gy = 0; gy < GRID_N; gy++) {
    for (let gx = 0; gx < GRID_N; gx++) {
      let sum = 0;
      for (let y = gy * n; y < (gy + 1) * n; y++) {
        for (let x = gx * n; x < (gx + 1) * n; x++) {
          const i = (y * t.width + x) * 4;
          const lum = 0.2126 * toLinear(t.data[i]!) + 0.7152 * toLinear(t.data[i + 1]!) + 0.0722 * toLinear(t.data[i + 2]!);
          sum += lum * (t.data[i + 3]! / 255);
        }
      }
      grid.push(sum / (n * n));
    }
  }
  return grid;
}

/** Pattern distance: mean absolute difference of the two 8 x 8 luminance grids (0 to 1). */
export function patternDistance(a: Rgba, b: Rgba): number {
  const p = lumGrid(a), q = lumGrid(b);
  return p.reduce((s, v, i) => s + Math.abs(v - q[i]!), 0) / p.length;
}
