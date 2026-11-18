// Test-only PNG decoder (characters-feel-world task 9.4). Uses Node's built-in zlib; no dependency.
// Supports non-interlaced, 8-bit greyscale (0), RGB (2), grey+alpha (4) and RGBA (6), which covers the face art
// (`assets-src/faces/*_neo.png` are 512 x 512, 8-bit RGBA). Anything else throws, so a new file format is never skipped.
import { inflateSync } from "node:zlib";

export type Rgba = { width: number; height: number; data: Uint8ClampedArray };

const SIGNATURE = [137, 80, 78, 71, 13, 10, 26, 10];
const CHANNELS: Record<number, number> = { 0: 1, 2: 3, 4: 2, 6: 4 };

function paeth(a: number, b: number, c: number): number {
  const p = a + b - c;
  const pa = Math.abs(p - a), pb = Math.abs(p - b), pc = Math.abs(p - c);
  return pa <= pb && pa <= pc ? a : pb <= pc ? b : c;
}

/** Decodes PNG bytes to straight (non-premultiplied) RGBA8. */
export function decodePng(bytes: Uint8Array): Rgba {
  const buf = Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (SIGNATURE.some((v, i) => buf[i] !== v)) throw new Error("not a PNG");
  let pos = 8;
  let width = 0, height = 0, depth = 0, colour = 0, interlace = 0;
  const idat: Buffer[] = [];
  while (pos < buf.length) {
    const len = buf.readUInt32BE(pos);
    const type = buf.toString("latin1", pos + 4, pos + 8);
    const body = buf.subarray(pos + 8, pos + 8 + len);
    if (type === "IHDR") {
      width = body.readUInt32BE(0); height = body.readUInt32BE(4);
      depth = body[8]!; colour = body[9]!; interlace = body[12]!;
    } else if (type === "IDAT") idat.push(body);
    else if (type === "IEND") break;
    pos += 12 + len;
  }
  const ch = CHANNELS[colour];
  if (ch === undefined || depth !== 8 || interlace !== 0) throw new Error(`unsupported PNG: colour ${colour}, depth ${depth}, interlace ${interlace}`);
  const raw = inflateSync(Buffer.concat(idat));
  const stride = width * ch;
  const px = new Uint8Array(stride * height);
  for (let y = 0; y < height; y++) {
    const filter = raw[y * (stride + 1)]!;
    const src = y * (stride + 1) + 1;
    for (let x = 0; x < stride; x++) {
      const a = x >= ch ? px[y * stride + x - ch]! : 0;
      const b = y > 0 ? px[(y - 1) * stride + x]! : 0;
      const c = x >= ch && y > 0 ? px[(y - 1) * stride + x - ch]! : 0;
      const v = raw[src + x]!;
      const pred = filter === 0 ? 0 : filter === 1 ? a : filter === 2 ? b : filter === 3 ? (a + b) >> 1 : filter === 4 ? paeth(a, b, c) : -1;
      if (pred < 0) throw new Error(`bad PNG filter ${filter}`);
      px[y * stride + x] = (v + pred) & 255;
    }
  }
  const data = new Uint8ClampedArray(width * height * 4);
  for (let i = 0; i < width * height; i++) {
    const s = i * ch;
    const grey = colour === 0 || colour === 4;
    data[i * 4] = px[s]!;
    data[i * 4 + 1] = grey ? px[s]! : px[s + 1]!;
    data[i * 4 + 2] = grey ? px[s]! : px[s + 2]!;
    data[i * 4 + 3] = colour === 6 ? px[s + 3]! : colour === 4 ? px[s + 1]! : 255;
  }
  return { width, height, data };
}
