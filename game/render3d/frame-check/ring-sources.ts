// FC5 ring pixels and their sources (characters-feel-world task 14.1, design.md F6.3, Requirements 37.2, 37.3, 37.6).
// `ringPixels` is the ring loop that used to sit inline in metrics.ts `actorCheck`, moved out unchanged so the FC5 check
// and the report read the very same pixels. The rest groups those pixels by ID class and by post effect, and finds the
// other actors whose disc or pool reaches the ring. Pure, development-only.
import { ACTOR_CLASSES, CLASS_ID, CLASS_NAMES, ringExcluded } from "./classes";
import type { ActorClass, ClassName } from "./classes";
import type { OwnDiscMask } from "./own-disc-mask";
import { FC5_RING_PX } from "./thresholds";

export type RingSource = { source: string; kind: "class" | "effect"; pixels: number; meanLum: number; share: number };

/** A ring pixel counts as changed by a post effect when its luminance moves by more than this (proposal, design F6.3). */
export const FX_PIXEL_DELTA = 0.01;
/** Post effects attributed by re-render with the effect off. */
export const RING_EFFECTS = ["tension", "deathLook"] as const;
export type RingEffect = (typeof RING_EFFECTS)[number];

/**
 * Every pixel within the FC5 ring distance (square, Chebyshev) of a pixel of `name`, before any exclusion, in row-major
 * order. The actor's own pixels are part of it. Empty when the actor has no pixel.
 */
export function ringRegion(name: ClassName, ids: ArrayLike<number>, w: number, h: number): Int32Array {
  const id = CLASS_ID[name];
  let minX = w, maxX = -1, minY = h, maxY = -1;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (ids[y * w + x] !== id) continue;
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;
    }
  }
  if (maxX < 0) return new Int32Array(0);
  const r = FC5_RING_PX;
  const x0 = Math.max(0, minX - r), x1 = Math.min(w - 1, maxX + r);
  const y0 = Math.max(0, minY - r), y1 = Math.min(h - 1, maxY + r);
  const bw = x1 - x0 + 1, bh = y1 - y0 + 1;
  // Square (Chebyshev) dilation by r, as two separable passes over the box.
  const rowHit = new Uint8Array(bw * bh);
  for (let y = 0; y < bh; y++) {
    for (let x = 0; x < bw; x++) {
      if (ids[(y + y0) * w + x + x0] !== id) continue;
      for (let xx = Math.max(0, x - r); xx <= Math.min(bw - 1, x + r); xx++) rowHit[y * bw + xx] = 1;
    }
  }
  const near = new Uint8Array(bw * bh);
  for (let y = 0; y < bh; y++) {
    for (let x = 0; x < bw; x++) {
      if (!rowHit[y * bw + x]) continue;
      for (let yy = Math.max(0, y - r); yy <= Math.min(bh - 1, y + r); yy++) near[yy * bw + x] = 1;
    }
  }
  const out: number[] = [];
  for (let y = 0; y < bh; y++) for (let x = 0; x < bw; x++) if (near[y * bw + x]) out.push((y + y0) * w + x + x0);
  return Int32Array.from(out);
}

function excludedTable(name: ClassName): Uint8Array {
  const excluded = new Uint8Array(CLASS_ID.other + 1);
  for (const e of ringExcluded(name as ActorClass)) excluded[CLASS_ID[e]] = 1;
  return excluded;
}

/** One disc-and-pool mask per actor in ACTOR_CLASSES order (null or missing: no mask for that actor). */
export type ActorMasks = readonly (OwnDiscMask | null | undefined)[];

/**
 * Which mask, if any, covers the pixel centre: "ownMask" for the actor `self`'s own disc and pool, "otherMask" for another
 * actor's. Geometric, so it does not depend on draw order or on what was drawn over the disc (a contact blob, task 14.4).
 */
function maskHit(self: number, masks: ActorMasks, px: number, row: number): "ownMask" | "otherMask" | null {
  if (masks[self]?.contains(px, row)) return "ownMask";
  for (let j = 0; j < masks.length; j++) if (j !== self && masks[j]?.contains(px, row)) return "otherMask";
  return null;
}

/**
 * The pixels FC5 counts as ring for `name`: the region minus the excluded classes and every actor's disc and pool by
 * position (the actor's own since task 13.1, the other actors' since task 14.4, design F6.6).
 */
export function ringPixels(name: ClassName, ids: ArrayLike<number>, w: number, h: number, masks: ActorMasks = []): Int32Array {
  const excluded = excludedTable(name);
  const self = ACTOR_CLASSES.indexOf(name as ActorClass);
  const out: number[] = [];
  for (const i of ringRegion(name, ids, w, h)) {
    const c = ids[i]!;
    if (c < excluded.length && excluded[c]) continue;
    if (maskHit(self, masks, (i % w) + 0.5, Math.floor(i / w) + 0.5)) continue;
    out.push(i);
  }
  return Int32Array.from(out);
}

/**
 * Region pixels the FC5 definition drops, by class name. Pixels dropped by position only are under "ownMask" (the
 * actor's own disc and pool) or "otherMask" (another actor's disc or pool, also under a contact blob).
 */
export function ringExcludedCounts(name: ClassName, ids: ArrayLike<number>, w: number, h: number, masks: ActorMasks = []): Record<string, number> {
  const excluded = excludedTable(name);
  const self = ACTOR_CLASSES.indexOf(name as ActorClass);
  const out: Record<string, number> = {};
  for (const i of ringRegion(name, ids, w, h)) {
    const c = ids[i]!;
    const key = c < excluded.length && excluded[c] ? CLASS_NAMES[c]! : maskHit(self, masks, (i % w) + 0.5, Math.floor(i / w) + 0.5);
    if (key) out[key] = (out[key] ?? 0) + 1;
  }
  return out;
}

/** Partition of the counted ring pixels by ID class: most pixels first, ties by class id. `share` sums to 1. */
export function ringByClass(lum: ArrayLike<number>, ids: ArrayLike<number>, ring: Int32Array): RingSource[] {
  const count = new Float64Array(CLASS_NAMES.length);
  const sum = new Float64Array(CLASS_NAMES.length);
  for (const i of ring) {
    const c = ids[i]!;
    if (c >= count.length) continue;
    count[c]! += 1;
    sum[c]! += lum[i]!;
  }
  const out: RingSource[] = [];
  for (let c = 0; c < count.length; c++) {
    if (count[c]! > 0) out.push({ source: CLASS_NAMES[c]!, kind: "class", pixels: count[c]!, meanLum: sum[c]! / count[c]!, share: count[c]! / ring.length });
  }
  return out.sort((a, b) => b.pixels - a.pixels || CLASS_ID[a.source as ClassName] - CLASS_ID[b.source as ClassName]);
}

/** Ring pixels a post effect changes: `lum` is the frame as drawn, `lumOff` the same frame re-rendered with the effect off. */
export function ringEffectSource(effect: RingEffect, lum: ArrayLike<number>, lumOff: ArrayLike<number>, ring: Int32Array): RingSource | null {
  let n = 0;
  let sum = 0;
  for (const i of ring) {
    if (Math.abs(lum[i]! - lumOff[i]!) <= FX_PIXEL_DELTA) continue;
    n++;
    sum += lum[i]!;
  }
  return n > 0 ? { source: effect, kind: "effect", pixels: n, meanLum: sum / n, share: n / ring.length } : null;
}

/** Actor name of a class: "actorWolfy" is "wolfy". */
export const actorName = (c: ActorClass): string => c.slice(5).toLowerCase();

/**
 * The other actors whose disc or pool mask has at least one pixel in actor `self`'s ring region (before any exclusion,
 * outside its own mask). Discs and pools are found by position, so a pool hidden by a later one is still listed.
 */
export function otherActorsInRing(self: number, region: Int32Array, w: number, masks: readonly (OwnDiscMask | null | undefined)[]): string[] {
  const own = masks[self] ?? null;
  const found = new Set<number>();
  const others = ACTOR_CLASSES.map((_, j) => j).filter((j) => j !== self && masks[j]);
  for (const i of region) {
    if (found.size === others.length) break;
    const px = (i % w) + 0.5;
    const row = Math.floor(i / w) + 0.5;
    if (own?.contains(px, row)) continue;
    for (const j of others) if (!found.has(j) && masks[j]!.contains(px, row)) found.add(j);
  }
  return others.filter((j) => found.has(j)).map((j) => actorName(ACTOR_CLASSES[j]!));
}
