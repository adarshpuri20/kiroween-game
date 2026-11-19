// Pure Frame_Check metrics (design.md, "Frame checks"; Requirements 18.2, 18.3).
// `measureFrame(rgba, ids, emitters, width, height)` returns the FC1 to FC5 report plus F4
// (street detail at play zoom). Development-only: imported by the frame-check hook and tests only.

import { ACTOR_CLASSES, CLASS_ID, ringExcluded } from "./classes";
import type { ActorClass, ClassName } from "./classes";
import type { OwnDiscMask } from "./own-disc-mask";
import {
  BLOOM_CHANNEL_MIN,
  F4_MIN_DETAIL_PIXELS_1080,
  F4_MIN_KERB_OVER_ASPHALT,
  F4_REFERENCE_AREA,
  FC1_MIN_WALL_OVER_ASPHALT,
  FC2_MIN_KERB_OVER_ASPHALT,
  FC4_MAX_BLOOM_SHARE,
  FC5_LUMINANCE_OFFSET,
  FC5_MIN_ACTOR_RATIO,
  FC5_PERCENTILE,
  FC5_RING_PX,
  MIN_CLASS_PIXELS,
  RING_FRACTION,
} from "./thresholds";

/** `rgba` and `emitters` are RGBA8 (4 bytes per pixel); `ids` has one class id per pixel (R channel). */
export type CheckResult = { pass: boolean; inconclusive: boolean };
export type RatioCheck = CheckResult & { ratio: number; threshold: number };
export type ActorCheck = CheckResult & {
  actor: ClassName;
  /** Clean pixels (the measured set). */
  pixels: number;
  /** Every visible pixel of the Actor, silhouette pixels included, no purity rule. */
  visiblePixels: number;
  ringPixels: number;
  actorMean: number;
  ringMean: number;
  ringP95: number;
  ratio: number;
};
export type FrameReport = {
  width: number;
  height: number;
  /** Clean pixels per class (3x3 purity rule applied). */
  pixelCounts: Record<string, number>;
  /** Every pixel per class, no purity rule. Compare with `pixelCounts` to see how much each class loses to edges. */
  rawPixelCounts: Record<string, number>;
  asphaltMean: number;
  fc1: RatioCheck & { wallMean: number; wallPixels: number; roofPixels: number };
  fc2: RatioCheck & { kerbMean: number };
  fc3: CheckResult & { ringPixels: number; badPixels: number };
  fc4: CheckResult & { share: number; threshold: number; litPixels: number };
  fc5: CheckResult & { actors: ActorCheck[] };
  f4: CheckResult & {
    kerbRatio: number;
    kerbThreshold: number;
    laneMarkingPixels: number;
    crosswalkPixels: number;
    minDetailPixels: number;
    /** Filled by the hook when `run({ ablate })` is used. */
    ablations?: AblationResult[];
  };
  pass: boolean;
};

export type AblationResult = { name: string; laneMarkingPixels: number; crosswalkPixels: number };

/** Clean lane-marking and crosswalk pixel counts of an ID frame (used by the ablation runs). */
export function detailCounts(ids: ArrayLike<number>, width: number, height: number): { laneMarkingPixels: number; crosswalkPixels: number } {
  let lane = 0;
  let cross = 0;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const c = ids[y * width + x]!;
      if (c !== CLASS_ID.laneMarking && c !== CLASS_ID.crosswalk) continue;
      if (!isClean(ids, x, y, width, height)) continue;
      if (c === CLASS_ID.laneMarking) lane++;
      else cross++;
    }
  }
  return { laneMarkingPixels: lane, crosswalkPixels: cross };
}

const LINEAR = new Float64Array(256);
for (let i = 0; i < 256; i++) {
  const c = i / 255;
  LINEAR[i] = c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
}

/** WCAG relative luminance of an 8-bit sRGB pixel. */
export function luminance8(r: number, g: number, b: number): number {
  return 0.2126 * LINEAR[r]! + 0.7152 * LINEAR[g]! + 0.0722 * LINEAR[b]!;
}

/**
 * Purity family of a class id. `wall` and `window` are one building-side family: a facade is a dense grid of
 * windows, so requiring a single class in the 3x3 neighbourhood leaves almost no clean wall pixel. Every
 * other class is its own family (strict rule). Each pixel is still attributed to its own class.
 */
const FAMILY = new Uint8Array(256);
for (let i = 0; i < 256; i++) FAMILY[i] = i;
FAMILY[CLASS_ID.window] = CLASS_ID.wall;

/** True when the pixel and every in-frame neighbour of its 3x3 neighbourhood share one purity family. */
function isClean(ids: ArrayLike<number>, x: number, y: number, w: number, h: number): boolean {
  const c = FAMILY[ids[y * w + x]!]!;
  for (let dy = -1; dy <= 1; dy++) {
    const yy = y + dy;
    if (yy < 0 || yy >= h) continue;
    for (let dx = -1; dx <= 1; dx++) {
      const xx = x + dx;
      if (xx < 0 || xx >= w) continue;
      if (FAMILY[ids[yy * w + xx]!] !== c) return false;
    }
  }
  return true;
}

function percentile(sorted: Float64Array, p: number): number {
  if (sorted.length === 0) return 0;
  const idx = Math.min(sorted.length - 1, Math.max(0, Math.ceil(p * sorted.length) - 1));
  return sorted[idx]!;
}

function ratioCheck(mean: number, base: number, count: number, baseCount: number, threshold: number): RatioCheck {
  const inconclusive = count < MIN_CLASS_PIXELS || baseCount < MIN_CLASS_PIXELS || base <= 0;
  const ratio = base > 0 ? mean / base : 0;
  return { ratio, threshold, inconclusive, pass: !inconclusive && ratio >= threshold };
}

export function measureFrame(
  rgba: ArrayLike<number>,
  ids: ArrayLike<number>,
  emitters: ArrayLike<number>,
  width: number,
  height: number,
  /**
   * ID frame drawn without the lamp pools, used only for the F4 lane-marking and crosswalk counts. The pools are
   * additive light on the same surface, so they never hide a marking in the colour frame, but in the flat ID frame
   * a pool disc covers every marking inside 14 m of a lamp (task 10.3, H1).
   */
  detailIds?: ArrayLike<number>,
  /** Own disc and pool mask per actor (ACTOR_CLASSES order): ring pixels inside an actor's own mask are dropped (task 13.1). */
  ownMasks?: readonly (OwnDiscMask | null)[],
): FrameReport {
  const n = width * height;
  const lum = new Float64Array(n);
  for (let i = 0; i < n; i++) lum[i] = luminance8(rgba[i * 4]!, rgba[i * 4 + 1]!, rgba[i * 4 + 2]!);

  // Clean-pixel statistics per class (edge pixels never count).
  const count = new Float64Array(CLASS_ID.other + 1);
  const raw = new Float64Array(CLASS_ID.other + 1);
  const sum = new Float64Array(CLASS_ID.other + 1);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const i = y * width + x;
      const c = ids[i]!;
      if (c >= count.length) continue;
      raw[c]! += 1;
      if (!isClean(ids, x, y, width, height)) continue;
      count[c]! += 1;
      sum[c]! += lum[i]!;
    }
  }
  const countOf = (name: ClassName): number => count[CLASS_ID[name]]!;
  const meanOf = (name: ClassName): number => (countOf(name) > 0 ? sum[CLASS_ID[name]]! / countOf(name) : 0);
  const pixelCounts: Record<string, number> = {};
  const rawPixelCounts: Record<string, number> = {};
  for (const name of Object.keys(CLASS_ID) as ClassName[]) {
    pixelCounts[name] = countOf(name);
    rawPixelCounts[name] = raw[CLASS_ID[name]]!;
  }

  const asphaltMean = meanOf("asphalt");
  const asphaltCount = countOf("asphalt");
  const fc1 = {
    ...ratioCheck(meanOf("wall"), asphaltMean, countOf("wall"), asphaltCount, FC1_MIN_WALL_OVER_ASPHALT),
    wallMean: meanOf("wall"),
    wallPixels: countOf("wall"),
    roofPixels: countOf("roof"),
  };
  const fc2 = {
    ...ratioCheck(meanOf("kerb"), asphaltMean, countOf("kerb"), asphaltCount, FC2_MIN_KERB_OVER_ASPHALT),
    kerbMean: meanOf("kerb"),
  };

  // FC3: raw classes, so a stray slab pixel in the ring is always seen.
  const ringX = Math.ceil(width * RING_FRACTION);
  const ringY = Math.ceil(height * RING_FRACTION);
  const skyId = CLASS_ID.sky;
  const mistId = CLASS_ID.mist;
  let ringPixels = 0;
  let badPixels = 0;
  for (let y = 0; y < height; y++) {
    const rowInRing = y < ringY || y >= height - ringY;
    for (let x = 0; x < width; x++) {
      if (!rowInRing && x >= ringX && x < width - ringX) continue;
      ringPixels++;
      const c = ids[y * width + x];
      if (c !== skyId && c !== mistId) badPixels++;
    }
  }
  const fc3 = { ringPixels, badPixels, inconclusive: ringPixels === 0, pass: ringPixels > 0 && badPixels === 0 };

  // FC4: share of emitter-frame pixels with any colour channel above the floor.
  let lit = 0;
  for (let i = 0; i < n; i++) {
    if (emitters[i * 4]! > BLOOM_CHANNEL_MIN || emitters[i * 4 + 1]! > BLOOM_CHANNEL_MIN || emitters[i * 4 + 2]! > BLOOM_CHANNEL_MIN) lit++;
  }
  const share = n > 0 ? lit / n : 0;
  const fc4 = { share, threshold: FC4_MAX_BLOOM_SHARE, litPixels: lit, inconclusive: n === 0, pass: n > 0 && share <= FC4_MAX_BLOOM_SHARE };

  const fc5Actors = ACTOR_CLASSES.map((name, a) => actorCheck(name, lum, ids, width, height, meanOf(name), countOf(name), raw[CLASS_ID[name]]!, ownMasks?.[a] ?? null));
  const fc5 = {
    actors: fc5Actors,
    inconclusive: fc5Actors.some((a) => a.inconclusive),
    pass: fc5Actors.every((a) => a.pass),
  };

  // F4: kerb 1.3x asphalt, lane marking and crosswalk present with enough pixels (area-scaled from 1920x1080).
  const minDetail = Math.max(1, Math.round((F4_MIN_DETAIL_PIXELS_1080 * n) / F4_REFERENCE_AREA));
  const kerb = ratioCheck(meanOf("kerb"), asphaltMean, countOf("kerb"), asphaltCount, F4_MIN_KERB_OVER_ASPHALT);
  const detail = detailIds ? detailCounts(detailIds, width, height) : null;
  const lanePx = detail ? detail.laneMarkingPixels : countOf("laneMarking");
  const crossPx = detail ? detail.crosswalkPixels : countOf("crosswalk");
  const detailOk = lanePx >= minDetail && crossPx >= minDetail;
  const f4 = {
    kerbRatio: kerb.ratio,
    kerbThreshold: F4_MIN_KERB_OVER_ASPHALT,
    laneMarkingPixels: lanePx,
    crosswalkPixels: crossPx,
    minDetailPixels: minDetail,
    inconclusive: kerb.inconclusive || !detailOk,
    pass: kerb.pass && detailOk,
  };

  return {
    width,
    height,
    pixelCounts,
    rawPixelCounts,
    asphaltMean,
    fc1,
    fc2,
    fc3,
    fc4,
    fc5,
    f4,
    pass: fc1.pass && fc2.pass && fc3.pass && fc4.pass && fc5.pass && f4.pass,
  };
}

function actorCheck(
  name: ClassName,
  lum: Float64Array,
  ids: ArrayLike<number>,
  w: number,
  h: number,
  actorMean: number,
  actorCount: number,
  visiblePixels: number,
  mask: OwnDiscMask | null = null,
): ActorCheck {
  const empty: ActorCheck = {
    actor: name, pixels: actorCount, visiblePixels, ringPixels: 0, actorMean, ringMean: 0, ringP95: 0, ratio: 0, inconclusive: true, pass: false,
  };
  if (actorCount < MIN_CLASS_PIXELS) return empty;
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
  const excluded = new Uint8Array(CLASS_ID.other + 1);
  for (const e of ringExcluded(name as ActorClass)) excluded[CLASS_ID[e]] = 1;
  const values: number[] = [];
  let total = 0;
  for (let y = 0; y < bh; y++) {
    for (let x = 0; x < bw; x++) {
      if (!near[y * bw + x]) continue;
      const i = (y + y0) * w + x + x0;
      const c = ids[i]!;
      if (c < excluded.length && excluded[c]) continue;
      if (mask?.contains(x + x0 + 0.5, y + y0 + 0.5)) continue;
      values.push(lum[i]!);
      total += lum[i]!;
    }
  }
  const ringMean = values.length > 0 ? total / values.length : 0;
  const sorted = Float64Array.from(values).sort();
  const ringP95 = percentile(sorted, FC5_PERCENTILE);
  const ratio = (actorMean + FC5_LUMINANCE_OFFSET) / (ringMean + FC5_LUMINANCE_OFFSET);
  const inconclusive = values.length === 0;
  return {
    actor: name,
    pixels: actorCount,
    visiblePixels,
    ringPixels: values.length,
    actorMean,
    ringMean,
    ringP95,
    ratio,
    inconclusive,
    pass: !inconclusive && ratio >= FC5_MIN_ACTOR_RATIO && actorMean > ringP95,
  };
}
