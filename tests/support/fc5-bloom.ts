// characters-feel-world task 12.2 (Requirement 35.2 to 35.5): a CPU model of the Selective_Bloom pass for one scalar
// emitter image (the lit windows). Mirrors game/render3d/pipeline/selective-bloom.ts and three's UnrealBloomPass
// (node_modules/three/examples/jsm/postprocessing/UnrealBloomPass.js, the installed version):
//   1. the Bloom_Set is rendered into a target of `scale` x the drawing buffer (Medium 0.5, High 1);
//   2. the high pass (threshold 0) keeps it, written at half that size (renderTargetBright);
//   3. five mips, each half the size of the one before, blurred with a separable Gaussian of sigma kernel / 3 texels
//      (kernel 6, 10, 14, 18, 22), each mip fed from the previous blurred one, so the blur accumulates;
//   4. the composite is 3 x BLOOM_STRENGTH x sum of lerpBloomFactor(f_i) x mip_i, factors 1, 0.8, 0.6, 0.4, 0.2 and
//      lerpBloomFactor(f) = mix(f, 1.2 - f, BLOOM_RADIUS);
//   5. that is added onto the emitter target itself (SelectiveBloomPass passes the same target as read buffer), and
//      the target is added to the frame, so the sharp emitters are added too.
// The emitter colour is one fixed hue (uWindowLit), so one scalar channel is blurred and multiplied by the hue later.
// Pure, deterministic, no randomness.
import { BLOOM_RADIUS, BLOOM_STRENGTH } from "../../game/render3d/pipeline/selective-bloom";

/** Kernel radii and per-mip factors of the installed UnrealBloomPass. */
export const BLOOM_KERNELS: readonly number[] = [6, 10, 14, 18, 22];
export const BLOOM_FACTORS: readonly number[] = [1.0, 0.8, 0.6, 0.4, 0.2];
/** The composite shader's backwards-compatibility factor. */
const COMPOSITE_GAIN = 3;

export type Plane = { data: Float32Array; w: number; h: number };

/** Bilinear value of `p` at continuous texel coordinates (texel centres at +0.5), clamped to the edge like GL. */
export function bilerp(p: Plane, u: number, v: number): number {
  const x = Math.min(p.w - 1, Math.max(0, u - 0.5)), y = Math.min(p.h - 1, Math.max(0, v - 0.5));
  const x0 = Math.floor(x), y0 = Math.floor(y), x1 = Math.min(p.w - 1, x0 + 1), y1 = Math.min(p.h - 1, y0 + 1);
  const fx = x - x0, fy = y - y0;
  const a = p.data[y0 * p.w + x0]!, b = p.data[y0 * p.w + x1]!, c = p.data[y1 * p.w + x0]!, d = p.data[y1 * p.w + x1]!;
  return (a * (1 - fx) + b * fx) * (1 - fy) + (c * (1 - fx) + d * fx) * fy;
}

/** Resamples `src` to `dw` x `dh` with one bilinear fetch per destination texel (what a render-target blit does). */
export function resample(src: Plane, dw: number, dh: number): Plane {
  const out = new Float32Array(dw * dh);
  for (let y = 0; y < dh; y++) {
    const v = ((y + 0.5) * src.h) / dh;
    for (let x = 0; x < dw; x++) out[y * dw + x] = bilerp(src, ((x + 0.5) * src.w) / dw, v);
  }
  return { data: out, w: dw, h: dh };
}

/** Separable Gaussian, sigma = kernel / 3, taps 0 to kernel - 1, weights as in `_getSeparableBlurMaterial` (not normalised). */
export function gaussian(src: Plane, kernel: number): Plane {
  const sigma = kernel / 3;
  const c = Array.from({ length: kernel }, (_, i) => (0.39894 * Math.exp((-0.5 * i * i) / (sigma * sigma))) / sigma);
  const { w, h } = src;
  const tmp = new Float32Array(w * h), out = new Float32Array(w * h);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      let s = src.data[y * w + x]! * c[0]!;
      for (let i = 1; i < kernel; i++) s += (src.data[y * w + Math.max(0, x - i)]! + src.data[y * w + Math.min(w - 1, x + i)]!) * c[i]!;
      tmp[y * w + x] = s;
    }
  }
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      let s = tmp[y * w + x]! * c[0]!;
      for (let i = 1; i < kernel; i++) s += (tmp[Math.max(0, y - i) * w + x]! + tmp[Math.min(h - 1, y + i) * w + x]!) * c[i]!;
      out[y * w + x] = s;
    }
  }
  return { data: out, w, h };
}

export type BloomField = { target: Plane; mips: Plane[]; frameW: number; frameH: number };

/** Box-averages a full-resolution scalar image to the bloom target size (the target is rendered at that size). */
function toTarget(full: Plane, scale: number): Plane {
  const tw = Math.max(1, Math.round(full.w * scale)), th = Math.max(1, Math.round(full.h * scale));
  if (tw === full.w && th === full.h) return full;
  const out = new Float32Array(tw * th);
  const sx = full.w / tw, sy = full.h / th;
  for (let y = 0; y < th; y++) {
    const y0 = Math.floor(y * sy), y1 = Math.max(y0 + 1, Math.min(full.h, Math.round((y + 1) * sy)));
    for (let x = 0; x < tw; x++) {
      const x0 = Math.floor(x * sx), x1 = Math.max(x0 + 1, Math.min(full.w, Math.round((x + 1) * sx)));
      let s = 0;
      for (let yy = y0; yy < y1; yy++) for (let xx = x0; xx < x1; xx++) s += full.data[yy * full.w + xx]!;
      out[y * tw + x] = s / ((y1 - y0) * (x1 - x0));
    }
  }
  return { data: out, w: tw, h: th };
}

/** Builds the bloom field of a full-resolution emitter image rendered at `scale` of the buffer. */
export function bloomField(emitters: Plane, scale: number): BloomField {
  const target = toTarget(emitters, scale);
  let size = { w: Math.round(target.w / 2), h: Math.round(target.h / 2) };
  let input = resample(target, size.w, size.h); // renderTargetBright
  const mips: Plane[] = [];
  for (let i = 0; i < BLOOM_KERNELS.length; i++) {
    const fed = i === 0 ? input : resample(input, size.w, size.h);
    input = gaussian(fed, BLOOM_KERNELS[i]!);
    mips.push(input);
    size = { w: Math.max(1, Math.round(size.w / 2)), h: Math.max(1, Math.round(size.h / 2)) };
  }
  return { target, mips, frameW: emitters.w, frameH: emitters.h };
}

/** `lerpBloomFactor` of the composite shader. */
const lerpFactor = (f: number): number => f * (1 - BLOOM_RADIUS) + (1.2 - f) * BLOOM_RADIUS;

/** Scalar added to the frame at pixel (x, y): the sharp emitters plus the blurred composite, in emitter units. */
export function bloomAt(field: BloomField, x: number, y: number): number {
  const u = (x + 0.5) / field.frameW, v = (y + 0.5) / field.frameH;
  let s = bilerp(field.target, u * field.target.w, v * field.target.h);
  let comp = 0;
  field.mips.forEach((m, i) => { comp += lerpFactor(BLOOM_FACTORS[i]!) * bilerp(m, u * m.w, v * m.h); });
  s += COMPOSITE_GAIN * BLOOM_STRENGTH * comp;
  return s;
}
