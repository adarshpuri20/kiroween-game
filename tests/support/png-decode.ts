// Minimal PNG decoder for tests (characters-feel-world task 12.2): 8-bit RGBA or RGB, non-interlaced, the five filter
// types. Uses node:zlib only (no package), so the CPU FC5 model can read the painted face PNGs the browser draws.
import { readFileSync } from "node:fs";
import { inflateSync } from "node:zlib";

export type Rgba = { width: number; height: number; data: Uint8ClampedArray };

const paeth = (a: number, b: number, c: number): number => {
  const p = a + b - c, pa = Math.abs(p - a), pb = Math.abs(p - b), pc = Math.abs(p - c);
  return pa <= pb && pa <= pc ? a : pb <= pc ? b : c;
};

/** Decodes a PNG byte array to straight-alpha RGBA. Throws on an unsupported format. */
export function decodePng(bytes: Uint8Array): Rgba {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let off = 8, width = 0, height = 0, colour = 0;
  const idat: Uint8Array[] = [];
  while (off < bytes.length) {
    const len = view.getUint32(off);
    const type = String.fromCharCode(...bytes.subarray(off + 4, off + 8));
    const body = bytes.subarray(off + 8, off + 8 + len);
    if (type === "IHDR") {
      width = view.getUint32(off + 8);
      height = view.getUint32(off + 12);
      const depth = body[8]!, interlace = body[12]!;
      colour = body[9]!;
      if (depth !== 8 || interlace !== 0 || (colour !== 6 && colour !== 2)) throw new Error(`unsupported PNG (depth ${depth}, colour ${colour}, interlace ${interlace})`);
    } else if (type === "IDAT") idat.push(body);
    else if (type === "IEND") break;
    off += 12 + len;
  }
  const raw = inflateSync(Buffer.concat(idat.map((b) => Buffer.from(b))));
  const bpp = colour === 6 ? 4 : 3, stride = width * bpp;
  const px = new Uint8Array(height * stride);
  for (let y = 0; y < height; y++) {
    const f = raw[y * (stride + 1)]!, src = y * (stride + 1) + 1, dst = y * stride;
    for (let x = 0; x < stride; x++) {
      const a = x >= bpp ? px[dst + x - bpp]! : 0, b = y > 0 ? px[dst - stride + x]! : 0, c = x >= bpp && y > 0 ? px[dst - stride + x - bpp]! : 0;
      const v = raw[src + x]!;
      px[dst + x] = (f === 0 ? v : f === 1 ? v + a : f === 2 ? v + b : f === 3 ? v + ((a + b) >> 1) : v + paeth(a, b, c)) & 0xff;
    }
  }
  const data = new Uint8ClampedArray(width * height * 4);
  for (let i = 0; i < width * height; i++) {
    data[i * 4] = px[i * bpp]!; data[i * 4 + 1] = px[i * bpp + 1]!; data[i * 4 + 2] = px[i * bpp + 2]!;
    data[i * 4 + 3] = bpp === 4 ? px[i * bpp + 3]! : 255;
  }
  return { width, height, data };
}

export function readPng(path: string): Rgba {
  return decodePng(new Uint8Array(readFileSync(path)));
}
