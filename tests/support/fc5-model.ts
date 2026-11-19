// characters-feel-world task 9.6 (Requirements 32.12 to 32.14), calibrated in task 12.2 (Requirements 35.2 to 35.5):
// a CPU model of the browser FC5 (monster against its ground ring) that sees position and tier. Built on the
// readability frame (real scene, CPU rasteriser):
//   actor mean A  the "clean" pixels (all eight neighbours are the actor class) of the body, its 2.5 px outline hull
//                 and the face quad. Body pixels use the tier's lift and rim; outline pixels use the tier's outline
//                 colour; the face share and luminance come from the vector fallback face (fc5-face.ts).
//   ring          every ENV pixel within 12 px (FC5_RING_PX) of the actor class.
// Two models share this code. "legacy" is the model of tasks 9.6 to 11.2: ring = all ENV pixels with the tier's contact
// darkening, Medium bloom as a uniform fraction of the nearby wall luminance (MEDIUM_BLOOM_HALO), no windows.
// "calibrated" (the default) adds what fc5-terms.ts reads from the browser code: the ring leaves out the actor discs
// and the actor's own spotlight pool, walls carry the real window grid (lit windows at Medium and High, all dark at
// Low), the lit windows bloom with the tier's half or full scale blur (fc5-bloom.ts), and every pixel goes through
// ACES, the grade and the vignette. The fit and its residuals are in design.md, F4.2. The browser stays the authority.
// Not modelled: the painted face art itself, fog, SMAA, shadow receive on walls (see fc5-terms.ts).
import { nextFacing } from "../../game/render3d/actors";
import { outlineColourFor, outlineMixFor, type ActorBoost as TierBoost } from "../../game/render3d/characters/tier-boost";
import { MONSTER_DISC_COLOURS } from "../../game/render3d/readability";
import { hexToLinear, renderedLuminance } from "../../game/render3d/pipeline/shading-model";
import type { QualityTier } from "../../game/render3d/quality/tier-selector";
import { OUTLINE_PX } from "../../game/render3d/characters/outline";
import type { Vec3 } from "../../game/render3d/visibility";
import { projectToCanvas } from "../../game/render3d/camera";
import { ID, createRaster, unproject, type Raster } from "./cpu-raster";
import { blobbedDiscLum, discUnderBlob } from "./fc5-blob";
import { FOG_COLOUR, SKY_COLOUR } from "../../game/render3d/materials";
import { BROWSER_FACE_LUM, EDGE_BAND, faceMeanLum, faceProbe, faceRadiance, faceOverhangMaskPx, faceShare } from "./fc5-face";
import {
  ALL_BLOOM, bloomRadiance, displayLum, envOverlay, inDiscClasses, lampGlowAdd, lampLayer, wallLayer, wallRadiance, type BloomTerms,
} from "./fc5-terms";
import { acesFilmic } from "../../game/render3d/pipeline/shading-model";
import { relativeLuminance } from "../../game/render3d/visibility";
import { ACTOR_IDS, drawActors, frameLuminance, type ActorName, type Frame } from "./readability-frame";
import { PX_PER_M } from "./silhouette";

export const FC5_RING_PX = 12;
export const FC5_MIN_RATIO = 3.0;
const OFFSET = 0.05;
/**
 * LEGACY model, Medium only: the bloom halo of lit windows as a fraction of the neighbouring wall luminance added to
 * ground ring pixels within 3 m of a wall (task 11.2: 0.4, a fit). The calibrated model replaces it with the real lit
 * windows and the real blur; the constant stays for the legacy numbers and its direction test.
 */
export const MEDIUM_BLOOM_HALO = 0.4;
/** High only: GTAO darkens ground within WALL_RADIUS_M of a wall (design F4: x 0.7). */
export const HIGH_WALL_AO = 0.7;
export const WALL_RADIUS_M = 3;

export type Fc5Model = "legacy" | "calibrated";

/** The calibrated model's terms; each can be switched off to see what it moves (ablation, design.md F4.2). */
export type Fc5Terms = {
  /** Ring leaves out the actor discs and the actor's own spotlight pool (classes.ts ringExcluded). */
  discExclusion: boolean;
  /** Real window grid on walls: lit at Medium and High, dark at Low. Off: walls keep the plain shaded colour. */
  windows: boolean;
  /** The gaslamp glow spheres in the colour frame (class `lamp`: in the ring, out of the actor). */
  lampGlow: boolean;
  /** Bloom_Set emitters. */
  bloom: BloomTerms;
  /** Grade (Medium, High) and vignette (every tier). */
  display: boolean;
  /** Street detail (every tier) and trees (Medium, High), which the CPU frame does not draw. */
  overlay: boolean;
  /** Fitted: High multiplier on every ring pixel (GTAO and the shadow map, neither in the CPU frame). */
  highRing: number;
  /** Fitted: Medium multiplier on every ring pixel (the 2048 shadow map, not in the CPU frame; no GTAO at Medium). */
  mediumRing: number;
  /** Task 12.3: at Medium and Low an actor blob over a disc makes those disc pixels class `other`, counted in the ring (fc5-blob.ts). */
  blobOverDisc: boolean;
  /** Task 12.3: ring pixels past the slab edge (empty in the CPU frame) count as mist over the sky dome. */
  offSlab: boolean;
  /** Task 12.3: Wolfy, Drac and Mummie wear their painted PNG faces (face-assets.ts), not the vector fallback. */
  paintedFaces: boolean;
  /** Task 12.3: the face shader writes `faceInverseAces(texel)`, so ACES returns the texel colour (face-material.ts). */
  faceShader: boolean;
  /** Task 12.3: per-pixel face from the frame's own face quad (fc5-face.ts faceProbe), not the east-view face share. */
  faceQuad: boolean;
  /** Task 12.3: face pixels at the browser-measured face luminance (fc5-face.ts BROWSER_FACE_LUM), not the code-derived one. */
  faceMeasured: boolean;
  /** Task 13.1: the ring drops the actor's own disc and pool by position (own-disc-mask.ts), also under a blob. Off: the 12.3 measurement. */
  ownDiscMask: boolean;
  /** Task 14.4 (F6.6): the ring also drops every other actor's disc and pool by position, also under a blob. Off: the 13.1 rule. */
  otherDiscMask: boolean;
};
/**
 * Mist over the sky dome next to the slab edge (scene-world.ts `mist`: FOG_COLOUR at vertex alpha 0.6 fading to 0, over
 * the sky): taken at the inner alpha 0.6, where the FC5 ring meets it. Linear radiance, unlit (MeshBasicMaterial).
 */
const MIST_LINEAR: Vec3 = ((): Vec3 => {
  const f = hexToLinear(FOG_COLOUR), s = hexToLinear(SKY_COLOUR);
  return [0.6 * f[0] + 0.4 * s[0], 0.6 * f[1] + 0.4 * s[1], 0.6 * f[2] + 0.4 * s[2]];
})();
/** Fitted to the browser gates D-F2 (High and Medium, 1536x864) and the headless Chrome readings of task 12.3; design.md F4.2. */
export const HIGH_RING_FIT = 0.5;
export const MEDIUM_RING_FIT = 0.9;
export const FULL_TERMS: Fc5Terms = {
  discExclusion: true, windows: true, lampGlow: true, bloom: ALL_BLOOM, display: true, overlay: true,
  highRing: HIGH_RING_FIT, mediumRing: MEDIUM_RING_FIT, blobOverDisc: true, offSlab: true, paintedFaces: true, faceShader: true, faceQuad: true, faceMeasured: true, ownDiscMask: true, otherDiscMask: true,
};

export type Fc5Sample = {
  actorMean: number; ringMean: number; ringP95: number; ratio: number; pass: boolean; ringPixels: number; cleanPixels: number;
  /** Ring composition (calibrated model): pixels that are ground, plain wall, dark window, lit window. */
  ringParts?: { ground: number; wall: number; darkWindow: number; litWindow: number; lamp: number; detail: number; discBlob: number };
  /** Calibrated model: ring pixel count, mean and 95th percentile luminance per source class (task 12.3). */
  ringClasses?: Record<string, { n: number; mean: number; p95: number }>;
};

const actorRasters = new Map<string, Raster>();
function scratchRaster(w: number, h: number): Raster {
  const key = `${w}x${h}`;
  let r = actorRasters.get(key);
  if (!r) actorRasters.set(key, (r = createRaster(w, h)));
  r.depth.fill(Infinity); r.colour.fill(0); r.id.fill(0);
  return r;
}

const radiances = new WeakMap<Frame, WeakMap<object, Float32Array>>();
/** Actor-only raster at the tier's lift and rim, as linear radiance (3 floats per pixel), cached per frame and boost. */
export function actorRadiance(frame: Frame, boost: { lift: number; rim: number }): Float32Array {
  let byBoost = radiances.get(frame);
  if (!byBoost) radiances.set(frame, (byBoost = new WeakMap()));
  let out = byBoost.get(boost);
  if (out) return out;
  const r = scratchRaster(frame.size.width, frame.size.height);
  drawActors(r, frame.camera, frame.handle, boost);
  out = r.colour.slice();
  byBoost.set(boost, out);
  return out;
}

/** Actor-only raster at the tier's lift and rim, as per-pixel luminance. Same pixels as the frame's actors. */
export function actorLuminance(frame: Frame, boost: { lift: number; rim: number }): Float32Array {
  const rad = actorRadiance(frame, boost);
  const out = new Float32Array(rad.length / 3);
  for (let p = 0; p < out.length; p++) {
    if (rad[p * 3] === 0 && rad[p * 3 + 1] === 0 && rad[p * 3 + 2] === 0) continue;
    out[p] = renderedLuminance([rad[p * 3]!, rad[p * 3 + 1]!, rad[p * 3 + 2]!]);
  }
  return out;
}

const discOffsets = (r: number): [number, number][] => {
  const out: [number, number][] = [];
  const n = Math.ceil(r);
  for (let dy = -n; dy <= n; dy++) for (let dx = -n; dx <= n; dx++) if (dx * dx + dy * dy <= r * r) out.push([dx, dy]);
  return out;
};
const OUTLINE_DISC = discOffsets(OUTLINE_PX);
const RING_DISC = discOffsets(FC5_RING_PX);
const RING_SQUARE: [number, number][] = [];
for (let dy = -FC5_RING_PX; dy <= FC5_RING_PX; dy++) for (let dx = -FC5_RING_PX; dx <= FC5_RING_PX; dx++) RING_SQUARE.push([dx, dy]);
const NAMES = ["woody", "wolfy", "drac", "mummie", "franky"];

/** FC5 of one monster (`k` in 1..4 of woody, wolfy, drac, mummie, franky) at `tier`. Null when it is not visible. */
export function measureFc5(
  frame: Frame, tier: QualityTier, name: ActorName, boost: TierBoost, groundLum: Float32Array, bodyLum: Float32Array,
  /**
   * true (task 10.2 fix): the ID frame classes face pixels as the actor. false (gate D-F, `actorFaces` hidden in the ID
   * frame): the face pixels that overhang the body are ring pixels at face luminance.
   */
  faceInId = true,
  model: Fc5Model = "calibrated",
  terms: Fc5Terms = FULL_TERMS,
): Fc5Sample | null {
  const cal = model === "calibrated";
  const { width: w, height: h, id } = frame.raster;
  const actorId = ACTOR_IDS[name];
  const k = NAMES.indexOf(name);
  const glow = cal && terms.lampGlow ? lampLayer(frame).visible : null;
  const over = cal && terms.overlay ? envOverlay(frame, tier !== "low") : null;
  const inM = (p: number): boolean => id[p] === actorId && !(glow && glow[p]) && !(over && over.mask[p]);
  let x0 = w, x1 = -1, y0 = h, y1 = -1;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (inM(y * w + x)) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
  if (x1 < 0) return null;
  const pad = FC5_RING_PX + 4;
  const bx0 = Math.max(0, x0 - pad), bx1 = Math.min(w - 1, x1 + pad), by0 = Math.max(0, y0 - pad), by1 = Math.min(h - 1, y1 + pad);
  const bw = bx1 - bx0 + 1, bh = by1 - by0 + 1;
  const at = (x: number, y: number): number => (y - by0) * bw + (x - bx0);
  const region = new Uint8Array(bw * bh); // 1 body, 2 outline
  const isBoundary = (x: number, y: number, inside: (p: number) => boolean): boolean => {
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
      const xx = x + dx, yy = y + dy;
      if (xx < 0 || yy < 0 || xx >= w || yy >= h || !inside(yy * w + xx)) return true;
    }
    return false;
  };
  for (let y = by0; y <= by1; y++) for (let x = bx0; x <= bx1; x++) if (inM(y * w + x)) region[at(x, y)] = 1;
  for (let y = by0; y <= by1; y++) {
    for (let x = bx0; x <= bx1; x++) {
      if (!inM(y * w + x) || !isBoundary(x, y, inM)) continue;
      for (const [dx, dy] of OUTLINE_DISC) {
        const xx = x + dx, yy = y + dy;
        if (xx < bx0 || xx > bx1 || yy < by0 || yy > by1) continue;
        const p = yy * w + xx;
        const other = id[p] !== 0 && id[p] !== 1 && id[p] !== actorId && id[p] !== ID.POOL;
        if (region[at(xx, yy)] === 0 && !other) region[at(xx, yy)] = 2;
      }
    }
  }
  // Display luminance of one linear radiance on this actor: the legacy model tone maps only; the calibrated model adds
  // the Bloom_Set radiance at the actor's centre, the grade and the vignette.
  const cx = Math.round((x0 + x1) / 2), cy = Math.round((y0 + y1) / 2);
  const bloom = cal ? bloomRadiance(frame, tier, cx, cy, terms.bloom) : ([0, 0, 0] as Vec3);
  const show = (c: Vec3, x: number, y: number, add?: Vec3): number =>
    terms.display ? displayLum(c, tier, x, y, w, h, add) : relativeLuminance(acesFilmic(c));
  const lumOf = (c: Vec3): number => (cal ? show([c[0] + bloom[0], c[1] + bloom[1], c[2] + bloom[2]], cx, cy) : renderedLuminance(c));
  const bodyRad = cal ? actorRadiance(frame, boost) : null;
  const outlineRad = outlineColour(k, k === 0 ? 0 : outlineMixFor(boost, k - 1));
  const outlineLum = lumOf(outlineRad);
  // Clean actor pixels: the pixel and all eight neighbours are in the actor class (body or outline). The calibrated
  // model adds the Bloom_Set radiance of each pixel (bloom is added over the whole frame, actors included).
  const tone = cal && terms.faceShader;
  const edgeRad = hexToLinear(k === 0 ? "#fff1d6" : MONSTER_DISC_COLOURS[k - 1]!).map((v) => v * boost.faceEdge) as unknown as Vec3;
  // Calibrated (task 12.3): the face quad as drawn in this frame decides, per clean pixel, face texel, edge glow or body.
  const probe = cal && terms.faceQuad ? faceProbe(frame, k, terms.paintedFaces, boost.faceEdge > 0) : null;
  let sum = 0, clean = 0, faceSum = 0, facePx = 0;
  for (let y = by0 + 1; y < by1; y++) {
    for (let x = bx0 + 1; x < bx1; x++) {
      const r = region[at(x, y)]!;
      if (r === 0) continue;
      let all = true;
      for (let dy = -1; dy <= 1 && all; dy++) for (let dx = -1; dx <= 1; dx++) if (region[at(x + dx, y + dy)] === 0) { all = false; break; }
      if (!all) continue;
      const p = y * w + x;
      if (bodyRad) {
        const f = probe?.at(x, y) ?? null;
        let c: Vec3 = r === 1 ? [bodyRad[p * 3]!, bodyRad[p * 3 + 1]!, bodyRad[p * 3 + 2]!] : outlineRad;
        if (f) c = tone ? faceRadiance(f === "edge" ? edgeRad : f) : f === "edge" ? edgeRad : f;
        const b = bloomRadiance(frame, tier, x, y, terms.bloom);
        const v = f && terms.faceMeasured ? BROWSER_FACE_LUM[tier][k]! : show([c[0] + b[0], c[1] + b[1], c[2] + b[2]], x, y);
        sum += v;
        if (f) { faceSum += v; facePx++; }
      } else sum += r === 1 ? bodyLum[p]! : outlineLum;
      clean++;
    }
  }
  if (clean < 32) return null;
  let actorMean: number;
  let faceLum: number;
  if (probe) {
    actorMean = sum / clean;
    faceLum = facePx > 0 ? faceSum / facePx : 0;
  } else {
    const bodyMean = sum / clean;
    const edgeLum = lumOf(tone ? faceRadiance(edgeRad) : edgeRad);
    faceLum = (faceMeanLum(k, lumOf, cal && terms.paintedFaces, tone) + EDGE_BAND * (boost.faceEdge > 0 ? edgeLum : 0)) / (1 + (boost.faceEdge > 0 ? EDGE_BAND : 0));
    const share = Math.min(1, faceShare(k) * (1 + (boost.faceEdge > 0 ? EDGE_BAND : 0)));
    actorMean = share * faceLum + (1 - share) * bodyMean;
  }
  // Ring: ENV pixels within FC5_RING_PX of the actor class (body + outline), outside it.
  const inRing = new Uint8Array(bw * bh);
  for (let y = by0; y <= by1; y++) {
    for (let x = bx0; x <= bx1; x++) {
      if (region[at(x, y)] === 0) continue;
      const edge = [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => {
        const xx = x + dx!, yy = y + dy!;
        return xx < bx0 || xx > bx1 || yy < by0 || yy > by1 || region[at(xx, yy)] === 0;
      });
      if (!edge) continue;
      // Calibrated: the browser ring is a square (Chebyshev) dilation (metrics.ts actorCheck); legacy: a disc.
      for (const [dx, dy] of cal ? RING_SQUARE : RING_DISC) {
        const xx = x + dx, yy = y + dy;
        if (xx >= bx0 && xx <= bx1 && yy >= by0 && yy <= by1) inRing[at(xx, yy)] = 1;
      }
    }
  }
  const values: number[] = [];
  let total = 0;
  const parts = { ground: 0, wall: 0, darkWindow: 0, litWindow: 0, lamp: 0, detail: 0, discBlob: 0 };
  const byClass: Record<string, number[]> = {};
  const push = (cls: string, v: number): void => { values.push(v); total += v; (byClass[cls] ??= []).push(v); };
  // Disc pixels left out of the ring by the disc classes, except where an actor blob turns them into class `other`.
  const discBlobLum = (x: number, y: number): number | null => {
    const hit = terms.blobOverDisc ? discUnderBlob(frame, tier, x, y, terms.ownDiscMask ? k : -1, terms.otherDiscMask) : null;
    return hit ? blobbedDiscLum(tier, hit, bloomRadiance(frame, tier, x, y, terms.bloom), x, y, w, h) : null;
  };
  const layer = cal ? wallLayer(frame) : null;
  const glowAdd = lampGlowAdd(tier);
  for (let y = by0; y <= by1; y++) {
    for (let x = bx0; x <= bx1; x++) {
      const p = y * w + x;
      const isGlow = glow !== null && glow[p] === 1;
      const isOver = over !== null && over.mask[p] === 1 && id[p] !== ID.POOL && id[p] !== ID.PICKUP;
      if (!inRing[at(x, y)] || region[at(x, y)] !== 0) continue;
      if (id[p] === ID.POOL && cal) {
        // A lamp pool (class `lampPool`, left out of the ring) under an actor blob that lies on a disc: the ID frame reads `other`.
        const dl = discBlobLum(x, y);
        if (dl !== null) { push("other", dl); parts.discBlob++; }
        continue;
      }
      if (id[p] === ID.SKY && cal && terms.offSlab && !isGlow && !isOver) {
        // Past the slab edge the CPU frame is empty; the browser draws the mist over the sky dome there (class `mist`, in the ring).
        const b = bloomRadiance(frame, tier, x, y, terms.bloom);
        push("mist", show([MIST_LINEAR[0] + b[0], MIST_LINEAR[1] + b[1], MIST_LINEAR[2] + b[2]], x, y));
        continue;
      }
      if (id[p] !== ID.ENV && !isGlow && !isOver) continue;
      let v: number;
      if (layer) {
        if (isOver && !isGlow) {
          if (terms.discExclusion && inDiscClasses(frame, k, x, y)) {
            const dl = discBlobLum(x, y);
            if (dl !== null) { push("other", dl); parts.discBlob++; }
            continue;
          }
          const b = bloomRadiance(frame, tier, x, y, terms.bloom);
          const o = over!.radiance;
          let f = 1;
          if (frame.base && frame.base[p]! > 1e-9 && id[p] === ID.ENV && heightOf(frame)[p]! <= 0.5) f = groundLum[p]! / frame.base[p]!;
          if (tier === "high") f *= terms.highRing;
          if (tier === "medium") f *= terms.mediumRing;
          v = show([o[p * 3]! * f + b[0], o[p * 3 + 1]! * f + b[1], o[p * 3 + 2]! * f + b[2]], x, y);
          push("detail", v); parts.detail++;
          continue;
        }
        if (isGlow && id[p] !== ID.ENV) {
          // Glow in front of an actor pixel: class `lamp` in the ring, at the actor's colour plus the glow.
          const a = bodyRad ?? actorRadiance(frame, boost);
          const b = bloomRadiance(frame, tier, x, y, terms.bloom);
          const r = glowAdd.radiance;
          v = show([a[p * 3]! + r[0] + b[0], a[p * 3 + 1]! + r[1] + b[1], a[p * 3 + 2]! + r[2] + b[2]], x, y, tier === "low" ? glowAdd.encoded : undefined);
          push("lamp", v); parts.lamp++;
          continue;
        }
        if (terms.discExclusion && inDiscClasses(frame, k, x, y)) {
          const dl = discBlobLum(x, y);
          if (dl !== null) { push("other", dl); parts.discBlob++; }
          continue;
        }
        v = calibratedRingLum(frame, tier, layer, groundLum, p, x, y, terms, isGlow ? glowAdd : null, show);
        const kind = terms.windows ? layer.kind[p]! : 0;
        let cls = "ground";
        if (isGlow) { parts.lamp++; cls = "lamp"; }
        else if (kind === 0) parts.ground++; else if (kind === 1) { parts.wall++; cls = "wall"; } else if (layer.litByte[p] && tier !== "low") { parts.litWindow++; cls = "litWindow"; } else { parts.darkWindow++; cls = "darkWindow"; }
        push(cls, v);
        continue;
      } else {
        v = groundLum[p]!;
        if (tier !== "low") {
          const wall = wallNear(frame, groundLum, x, y);
          if (wall >= 0) v = tier === "high" ? v * HIGH_WALL_AO : v + MEDIUM_BLOOM_HALO * wall;
        }
      }
      values.push(v);
      total += v;
    }
  }
  if (!faceInId) {
    const scale = (pxPerMetre(frame) / PX_PER_M) ** 2;
    const extra = Math.round(faceOverhangMaskPx(k) * scale);
    for (let i = 0; i < extra; i++) values.push(faceLum);
    total += extra * faceLum;
  }
  if (values.length === 0) return null;
  const ringMean = total / values.length;
  const sorted = Float64Array.from(values).sort();
  const ringP95 = sorted[Math.min(sorted.length - 1, Math.floor(0.95 * sorted.length))]!;
  const ratio = (actorMean + OFFSET) / (ringMean + OFFSET);
  const ringClasses = Object.fromEntries(Object.entries(byClass).map(([cls, v]) => {
    const s = Float64Array.from(v).sort();
    return [cls, { n: v.length, mean: v.reduce((a, b) => a + b, 0) / v.length, p95: s[Math.min(s.length - 1, Math.floor(0.95 * s.length))]! }];
  }));
  return {
    actorMean, ringMean, ringP95, ratio, pass: ratio >= FC5_MIN_RATIO && actorMean > ringP95, ringPixels: values.length, cleanPixels: clean,
    ...(cal ? { ringParts: parts, ringClasses } : {}),
  };
}

/**
 * Calibrated ring pixel: the shaded radiance of the CPU frame (walls through the window grid), the contact factor of
 * the tier on ground pixels, GTAO at High, plus the Bloom_Set radiance, then ACES, grade and vignette.
 */
function calibratedRingLum(
  frame: Frame, tier: QualityTier, layer: ReturnType<typeof wallLayer>, groundLum: Float32Array, p: number, x: number, y: number,
  terms: Fc5Terms, glow: { radiance: Vec3; encoded: Vec3 } | null, show: (c: Vec3, x: number, y: number, add?: Vec3) => number,
): number {
  const { colour } = frame.raster;
  const shaded: Vec3 = [colour[p * 3]!, colour[p * 3 + 1]!, colour[p * 3 + 2]!];
  const raised = layer.kind[p] !== 0 || heightOf(frame)[p]! > 0.5;
  let rad = terms.windows ? wallRadiance(layer, p, tier, shaded) : shaded;
  let f = 1;
  if (!raised && frame.base && frame.base[p]! > 1e-9) f = groundLum[p]! / frame.base[p]!;
  if (tier === "high") f *= terms.highRing;
  if (tier === "medium") f *= terms.mediumRing;
  const b = bloomRadiance(frame, tier, x, y, terms.bloom);
  const g = glow?.radiance ?? [0, 0, 0];
  rad = [rad[0] * f + b[0] + g[0], rad[1] * f + b[1] + g[1], rad[2] * f + b[2] + g[2]];
  return show(rad, x, y, glow && tier === "low" ? glow.encoded : undefined);
}

const heights = new WeakMap<Frame, Float32Array>();
/** World height of every ENV pixel (unprojected from the depth buffer), computed once per frame. */
function heightOf(frame: Frame): Float32Array {
  let hgt = heights.get(frame);
  if (hgt) return hgt;
  const { width: w, height: h, id, depth } = frame.raster;
  hgt = new Float32Array(w * h);
  for (let p = 0; p < w * h; p++) {
    if (id[p] !== ID.ENV) continue;
    hgt[p] = unproject(frame.camera, (p % w) + 0.5, Math.floor(p / w) + 0.5, w, h, depth[p]!)[1];
  }
  heights.set(frame, hgt);
  return hgt;
}

/** Pixels per metre on the ground near the frame centre (constant enough over one stage view for a 3 m radius). */
function pxPerMetre(frame: Frame): number {
  const { pose, size } = frame;
  const a = projectToCanvas(pose, size, { x: pose.target.x, y: 0, z: pose.target.z });
  const b = projectToCanvas(pose, size, { x: pose.target.x + 1, y: 0, z: pose.target.z });
  return a && b ? Math.hypot(b.x - a.x, b.y - a.y) : 4;
}

/**
 * For a ground pixel (height at most 0.5 m): the mean luminance of the raised pixels (walls, roofs, height above 0.5 m)
 * within WALL_RADIUS_M, or -1 when there is none (the pixel is not next to a wall). Raised pixels give -1.
 */
function wallNear(frame: Frame, lum: Float32Array, x: number, y: number): number {
  const { width: w, height: h, id } = frame.raster;
  const hgt = heightOf(frame);
  if (hgt[y * w + x]! > 0.5) return -1;
  const r = Math.max(2, Math.round(WALL_RADIUS_M * pxPerMetre(frame)));
  let sum = 0, n = 0;
  for (let dy = -r; dy <= r; dy += 2) {
    for (let dx = -r; dx <= r; dx += 2) {
      const xx = x + dx, yy = y + dy;
      if (xx < 0 || yy < 0 || xx >= w || yy >= h || dx * dx + dy * dy > r * r) continue;
      const p = yy * w + xx;
      if (id[p] === ID.ENV && hgt[p]! > 0.5) { sum += lum[p]!; n++; }
    }
  }
  return n > 0 ? sum / n : -1;
}

function outlineColour(k: number, mix: number): Vec3 {
  const c = outlineColourFor(Math.max(0, k - 1), k === 0 ? 0 : mix);
  return [c.r, c.g, c.b];
}

export { frameLuminance };
