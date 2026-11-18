// Canvas adapter for the face atlas (task 9.1). The packer talks only to these small interfaces, so tests pass a fake
// and need no DOM. The browser implementation is the only code here that touches `document` or `Image`.

/** One drawable 2D surface the packer writes the atlas into. */
export interface AtlasCanvas {
  /** Draws a loaded image scaled into the rectangle. */
  drawImage(image: unknown, x: number, y: number, w: number, h: number): void;
  /** Reads a rectangle as RGBA8. */
  getPixels(x: number, y: number, w: number, h: number): Uint8ClampedArray;
  /** Replaces a rectangle with RGBA8 data (no blending). */
  putPixels(x: number, y: number, w: number, h: number, data: Uint8ClampedArray): void;
  /** The underlying object a texture can be made from (an HTMLCanvasElement in the browser). */
  readonly native: unknown;
}

export interface CanvasAdapter {
  /** Returns null when no 2D canvas can be created. Must not throw. */
  createCanvas(w: number, h: number): AtlasCanvas | null;
}

/** Loads one image URL. Rejects when the image is missing or cannot be decoded. */
export type ImageLoader = (url: string) => Promise<unknown>;

/** Browser canvas adapter; createCanvas returns null outside a browser or when the 2D context is refused. */
export const browserCanvasAdapter: CanvasAdapter = {
  createCanvas(w, h) {
    try {
      if (typeof document === "undefined") return null;
      const canvas = document.createElement("canvas");
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext("2d", { willReadFrequently: true });
      if (ctx === null) return null;
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = "high";
      return {
        native: canvas,
        drawImage: (img, x, y, dw, dh) => ctx.drawImage(img as CanvasImageSource, x, y, dw, dh),
        getPixels: (x, y, pw, ph) => ctx.getImageData(x, y, pw, ph).data,
        putPixels: (x, y, pw, ph, data) => {
          const image = ctx.createImageData(pw, ph);
          image.data.set(data);
          ctx.putImageData(image, x, y);
        },
      };
    } catch {
      return null;
    }
  },
};

/** Browser image loader: resolves with the decoded image, rejects on any load error. */
export const browserImageLoader: ImageLoader = (url) =>
  new Promise((resolve, reject) => {
    if (typeof Image === "undefined") {
      reject(new Error("no Image in this environment"));
      return;
    }
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("face image failed to load"));
    img.src = url;
  });
