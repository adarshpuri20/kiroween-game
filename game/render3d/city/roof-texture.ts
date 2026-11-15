// Procedural slate roof texture: 64x64 RGBA bytes from the Seed (pure), plus the DataTexture wrapper.
// Mean luminance is 0.92, so the roof material can divide its vertex colour factor by ROOF_TEXTURE_MEAN.
import { DataTexture, LinearFilter, LinearMipmapLinearFilter, RepeatWrapping, RGBAFormat, UnsignedByteType } from "three";
import { hash32, mulberry32 } from "../prng";

export const ROOF_TEXTURE_SIZE = 64;
export const ROOF_TEXTURE_MEAN = 0.92;
/** Per-tile value jitter, plus or minus. */
export const ROOF_TILE_JITTER = 0.08;
/** Slate rows are 16 px high, tiles 32 px wide, alternate rows shifted by half a tile. */
const ROW_PX = 16;
const TILE_PX = 32;
/** Joints are 1 px lines at the bottom and left of each tile, this much darker than the face. */
const JOINT_VALUE = 0.8;
const SCALE_PASSES = 6;

/** Float luminance per texel before scaling: tile face (1 plus jitter) or joint (face times JOINT_VALUE). */
function rawLuminance(seed: number): Float32Array {
  const size = ROOF_TEXTURE_SIZE;
  const rng = mulberry32(hash32(seed, 0x5a7e));
  const rows = size / ROW_PX;
  const perRow = size / TILE_PX;
  const jitter = new Float32Array(rows * perRow);
  for (let i = 0; i < jitter.length; i++) jitter[i] = 1 + ROOF_TILE_JITTER * (2 * rng() - 1);
  const out = new Float32Array(size * size);
  for (let y = 0; y < size; y++) {
    const row = Math.floor(y / ROW_PX);
    const shift = row & 1 ? TILE_PX / 2 : 0;
    for (let x = 0; x < size; x++) {
      const sx = (x + shift) % size;
      const tile = Math.floor(sx / TILE_PX);
      const face = jitter[row * perRow + tile] ?? 1;
      const joint = y % ROW_PX === ROW_PX - 1 || sx % TILE_PX === 0;
      out[y * size + x] = joint ? face * JOINT_VALUE : face;
    }
  }
  return out;
}

/** RGBA bytes (grey slate, alpha 255) with mean luminance within about 0.002 of 0.92. Same seed, same bytes. */
export function roofTextureBytes(seed: number): Uint8Array {
  const raw = rawLuminance(seed);
  const bytes = new Uint8Array(raw.length * 4);
  let scale = ROOF_TEXTURE_MEAN;
  for (let pass = 0; pass < SCALE_PASSES; pass++) {
    let sum = 0;
    for (let i = 0; i < raw.length; i++) {
      const b = Math.min(255, Math.round((raw[i] ?? 0) * scale * 255));
      bytes[i * 4] = b;
      sum += b;
    }
    const mean = sum / raw.length / 255;
    scale *= ROOF_TEXTURE_MEAN / mean;
  }
  for (let i = 0; i < raw.length; i++) {
    const b = bytes[i * 4] ?? 0;
    bytes[i * 4 + 1] = b;
    bytes[i * 4 + 2] = b;
    bytes[i * 4 + 3] = 255;
  }
  return bytes;
}

/** Mean of the red channel as a fraction of 255. */
export function meanLuminance(bytes: Uint8Array): number {
  let sum = 0;
  const n = bytes.length / 4;
  for (let i = 0; i < n; i++) sum += bytes[i * 4] ?? 0;
  return sum / n / 255;
}

/** Repeat-wrapped DataTexture of the slate bytes. Needs no GL context to build. */
export function createRoofTexture(seed: number): DataTexture {
  const tex = new DataTexture(roofTextureBytes(seed), ROOF_TEXTURE_SIZE, ROOF_TEXTURE_SIZE, RGBAFormat, UnsignedByteType);
  tex.wrapS = RepeatWrapping;
  tex.wrapT = RepeatWrapping;
  tex.magFilter = LinearFilter;
  tex.minFilter = LinearMipmapLinearFilter;
  tex.generateMipmaps = true;
  tex.needsUpdate = true;
  return tex;
}
