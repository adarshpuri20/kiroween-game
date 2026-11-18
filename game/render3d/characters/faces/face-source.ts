// Face source for the 2D face cards (task 11.4). Edge code. The cards reuse the packed atlas canvas; until it is packed,
// or when the atlas fell back to the raster mode, this builds one canvas holding the vector faces instead. Never throws,
// no console call; returns null when no 2D canvas can be created (the cards then stay hidden).
import { ATLAS_SIZE } from "./face-layout";
import { vectorAtlasRaster } from "./face-atlas";

/** One atlas-sized canvas of vector faces (same layout as the packed atlas), or null. */
export function createVectorFaceCanvas(doc: Document | undefined = typeof document === "undefined" ? undefined : document): HTMLCanvasElement | null {
  try {
    if (doc === undefined) return null;
    const canvas = doc.createElement("canvas");
    canvas.width = ATLAS_SIZE;
    canvas.height = ATLAS_SIZE;
    const ctx = canvas.getContext("2d");
    if (ctx === null || ctx === undefined) return null;
    const image = ctx.createImageData(ATLAS_SIZE, ATLAS_SIZE);
    image.data.set(vectorAtlasRaster().data);
    ctx.putImageData(image, 0, 0);
    return canvas;
  } catch {
    return null;
  }
}
