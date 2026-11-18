// Face atlas packer and loader (task 9.1, Requirements 32.2, 32.3). Edge code: draws the loaded images onto one 2D
// canvas through an injected CanvasAdapter and returns one texture. It never throws and makes no console call of its
// own; a missing image, a failed load or a canvas that cannot be created uses the vector fallback face instead.

import { CanvasTexture, DataTexture, LinearMipmapLinearFilter, RGBAFormat, SRGBColorSpace, Texture, UnsignedByteType } from "three";
import { browserCanvasAdapter, browserImageLoader, type AtlasCanvas, type CanvasAdapter, type ImageLoader } from "./face-canvas";
import type { FaceUrls } from "./face-assets";
import { ATLAS_SIZE, CELL_SIZE, FACE_ACTORS, cellRect } from "./face-layout";
import {
  bleedEdges, cellStats, compositeOver, deriveFrightened, faceGain, planPack, sourceKey,
  type EyePoint, type PackEntry, type PackKind,
} from "./face-pack";
import { rasteriseFrightenedFeatures, rasteriseVectorFace } from "./vector-face";

export type FaceCellInfo = {
  cell: number;
  actorIndex: number;
  variant: 0 | 1;
  /** What the cell finally holds: a painted image, a face derived from one, or the vector fallback. */
  kind: PackKind;
  /** False for vector cells. */
  painted: boolean;
  meanLum: number;
  gain: number;
  eyes: EyePoint[];
};

export type FaceAtlas = {
  texture: Texture;
  cells: FaceCellInfo[];
  /** `canvas`: packed on a 2D canvas. `raster`: no canvas could be created, the whole atlas is vector faces. */
  mode: "canvas" | "raster";
};

/** Source keys the packer accepts: an actor name, optionally followed by `_frightened`. */
export const FACE_SOURCE_KEYS: readonly string[] = FACE_ACTORS.flatMap((a) => [sourceKey(a, 0), sourceKey(a, 1)]);

function info(entry: PackEntry, kind: PackKind, pixels: Uint8ClampedArray): FaceCellInfo {
  const s = cellStats(pixels);
  return { cell: entry.cell, actorIndex: entry.actorIndex, variant: entry.variant, kind, painted: kind !== "vector", meanLum: s.meanLum, gain: faceGain(s.meanLum), eyes: s.eyes };
}

function putCell(canvas: AtlasCanvas, cell: number, data: Uint8ClampedArray): void {
  const r = cellRect(cell);
  canvas.putPixels(r.x, r.y, r.w, r.h, data);
}

function drawEntry(canvas: AtlasCanvas, entry: PackEntry, sources: Readonly<Record<string, unknown>>): FaceCellInfo {
  const cell = cellRect(entry.cell);
  if (entry.kind === "image" && entry.source !== null) {
    canvas.drawImage(sources[entry.source], entry.rect.x, entry.rect.y, entry.rect.w, entry.rect.h);
    const px = canvas.getPixels(cell.x, cell.y, cell.w, cell.h);
    bleedEdges(px, CELL_SIZE, CELL_SIZE);
    putCell(canvas, entry.cell, px);
    return info(entry, "image", px);
  }
  if (entry.kind === "derived") {
    const normal = cellRect(entry.cell - 1);
    const base = canvas.getPixels(normal.x, normal.y, normal.w, normal.h);
    const px = compositeOver(deriveFrightened(base), rasteriseFrightenedFeatures());
    putCell(canvas, entry.cell, px);
    return info(entry, "derived", px);
  }
  const px = rasteriseVectorFace(entry.actorIndex, entry.variant);
  putCell(canvas, entry.cell, px);
  return info(entry, "vector", px);
}

/**
 * Draws the loaded images into one atlas canvas, in plan order. A cell whose draw fails falls back to the vector face.
 * Returns null when the adapter cannot create a canvas.
 */
export function packAtlasOnCanvas(
  sources: Readonly<Record<string, unknown>>,
  adapter: CanvasAdapter,
): { canvas: AtlasCanvas; cells: FaceCellInfo[] } | null {
  const canvas = adapter.createCanvas(ATLAS_SIZE, ATLAS_SIZE);
  if (canvas === null) return null;
  const available: Record<string, boolean> = {};
  for (const k of FACE_SOURCE_KEYS) available[k] = sources[k] !== undefined;
  const cells = planPack(available).map((entry) => {
    try {
      return drawEntry(canvas, entry, sources);
    } catch {
      return drawEntry(canvas, { ...entry, kind: "vector", source: null }, sources);
    }
  });
  return { canvas, cells };
}

/** The whole atlas as vector faces in one RGBA array (row 0 at the top), plus the cell table. No canvas needed. */
export function vectorAtlasRaster(): { data: Uint8ClampedArray; cells: FaceCellInfo[] } {
  const data = new Uint8ClampedArray(ATLAS_SIZE * ATLAS_SIZE * 4);
  const cells = planPack({}).map((entry) => {
    const px = rasteriseVectorFace(entry.actorIndex, entry.variant);
    const r = cellRect(entry.cell);
    for (let y = 0; y < CELL_SIZE; y++) data.set(px.subarray(y * CELL_SIZE * 4, (y + 1) * CELL_SIZE * 4), ((r.y + y) * ATLAS_SIZE + r.x) * 4);
    return info(entry, "vector", px);
  });
  return { data, cells };
}

function flipRows(data: Uint8ClampedArray, w: number, h: number): Uint8ClampedArray {
  const out = new Uint8ClampedArray(data.length);
  for (let y = 0; y < h; y++) out.set(data.subarray(y * w * 4, (y + 1) * w * 4), (h - 1 - y) * w * 4);
  return out;
}

function tune(t: Texture): Texture {
  t.colorSpace = SRGBColorSpace;
  t.generateMipmaps = true;
  t.minFilter = LinearMipmapLinearFilter;
  t.anisotropy = 4;
  t.needsUpdate = true;
  return t;
}

/** 1 x 1 transparent texture used until the atlas is packed; the head quads stay hidden meanwhile. */
export function createPlaceholderFaceTexture(): Texture {
  const t = new DataTexture(new Uint8Array(4), 1, 1, RGBAFormat, UnsignedByteType);
  t.colorSpace = SRGBColorSpace;
  t.needsUpdate = true;
  return t;
}

/** Atlas texture from the raster fallback. Rows are flipped here so the UV rule (flipY) of `faceUv` holds. */
function rasterAtlas(): FaceAtlas {
  const { data, cells } = vectorAtlasRaster();
  const t = new DataTexture(new Uint8Array(flipRows(data, ATLAS_SIZE, ATLAS_SIZE).buffer), ATLAS_SIZE, ATLAS_SIZE, RGBAFormat, UnsignedByteType);
  t.flipY = false;
  return { texture: tune(t), cells, mode: "raster" };
}

/**
 * Loads the face images, packs them and returns one atlas texture. Never throws: any failure gives the vector face for
 * the affected cell, or for the whole atlas when no canvas can be created. Writes nothing to the console.
 */
export async function loadFaceAtlas(
  urls: FaceUrls,
  loadImage: ImageLoader = browserImageLoader,
  adapter: CanvasAdapter = browserCanvasAdapter,
): Promise<FaceAtlas> {
  try {
    const sources: Record<string, unknown> = {};
    await Promise.all(
      FACE_SOURCE_KEYS.filter((k) => typeof urls[k] === "string").map(async (k) => {
        try {
          const img = await loadImage(urls[k]!);
          if (img !== undefined && img !== null) sources[k] = img;
        } catch {
          // a failed load leaves the cell to the vector fallback
        }
      }),
    );
    const packed = packAtlasOnCanvas(sources, adapter);
    if (packed === null) return rasterAtlas();
    return { texture: tune(new CanvasTexture(packed.canvas.native as HTMLCanvasElement)), cells: packed.cells, mode: "canvas" };
  } catch {
    return rasterAtlas();
  }
}
