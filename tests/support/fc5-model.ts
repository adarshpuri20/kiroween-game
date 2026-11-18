// characters-feel-world task 9.6 (Requirements 32.12 to 32.14): a CPU model of the browser FC5 (monster against its
// ground ring) that sees position and tier. Built on the readability frame (real scene, CPU rasteriser):
//   actor mean A  the "clean" pixels (all eight neighbours are the actor class) of the body, its 2.5 px outline hull
//                 and the face quad. Body pixels use the tier's lift and rim; outline pixels use the tier's outline
//                 colour; the face share and luminance come from the vector fallback face (the painted PNGs cannot be
//                 decoded in Node), with the edge glow as a band around the art.
//   ring          every ENV pixel within 12 px (FC5_RING_PX) of the actor class, with the tier's contact darkening
//                 (High GTAO, Medium and Low blobs) from readability-frame.ts. Walls, roofs, kerb and street all count.
//   tier terms    High: GTAO x 0.7 on ground within 3 m of a wall. Medium: `MEDIUM_BLOOM_HALO` (0.4 since task 11.2, see the constant).
// Not modelled: the painted face art itself, fog, SMAA, the Actor_Disc. The browser gate stays the authority.
import { nextFacing } from "../../game/render3d/actors";
import { outlineColourFor, outlineMixFor, type ActorBoost as TierBoost } from "../../game/render3d/characters/tier-boost";
import { FRANKY_SET } from "../../game/render3d/characters/franky";
import { DRAC_SET } from "../../game/render3d/characters/drac";
import { MUMMIE_SET } from "../../game/render3d/characters/mummie";
import { WOLFY } from "../../game/render3d/characters/wolfy";
import { WOODY } from "../../game/render3d/characters/woody";
import type { CharSet } from "../../game/render3d/characters/parts";
import { CELL_SIZE } from "../../game/render3d/characters/faces/face-layout";
import { cellStats, faceGain } from "../../game/render3d/characters/faces/face-pack";
import { rasteriseVectorFace } from "../../game/render3d/characters/faces/vector-face";
import { MONSTER_DISC_COLOURS } from "../../game/render3d/readability";
import { MONSTER_FRONT_YAW } from "../../game/render3d/monster-rigs";
import { hexToLinear, renderedLuminance, srgbToLinear } from "../../game/render3d/pipeline/shading-model";
import type { QualityTier } from "../../game/render3d/quality/tier-selector";
import { OUTLINE_PX } from "../../game/render3d/characters/outline";
import type { Vec3 } from "../../game/render3d/visibility";
import { projectToCanvas } from "../../game/render3d/camera";
import { ID, createRaster, unproject, type Raster } from "./cpu-raster";
import { ACTOR_IDS, drawActors, frameLuminance, type ActorName, type Frame } from "./readability-frame";
import { FACINGS, MASK_SIZE, PX_PER_M, maskArea, silhouetteMask } from "./silhouette";
import { faceDisc, silhouetteMaskWithFace } from "./silhouette-face";

export const FC5_RING_PX = 12;
export const FC5_MIN_RATIO = 3.0;
const OFFSET = 0.05;
/** Share of the face disc area added by the edge glow band (about 1.5 texels around a 116 px art in a 128 px cell). */
const EDGE_BAND = 0.1;
/**
 * Medium only: the bloom halo of lit windows, a fraction of the neighbouring wall luminance added to ground ring pixels
 * within 3 m of a wall. Task 11.2 sets it to 0.4 (was 0). It is a fit, not a measurement: the CPU frame has no lit
 * windows, so a uniform halo cannot reproduce a position-specific dip. 0.4 puts the model's Gaslamp Medium minimum
 * (before the Mummie fix) at Wolfy 3.18 / Drac 3.67 / Franky 3.47 against the gate D-F2 browser minima 3.16 / 3.60 /
 * 3.97, and takes Mummie from 4.85 to 4.65 in the right direction. The browser Mummie minimum 2.69 is not reached,
 * because Mummie has the highest ratio and a halo that low would push Wolfy under 3.1 first. The browser frame check
 * is the authority.
 */
export const MEDIUM_BLOOM_HALO = 0.4;
/** High only: GTAO darkens ground within WALL_RADIUS_M of a wall (design F4: x 0.7). */
export const HIGH_WALL_AO = 0.7;
export const WALL_RADIUS_M = 3;

const SETS: readonly CharSet[] = [WOODY, WOLFY, DRAC_SET, MUMMIE_SET, FRANKY_SET];

/** Mean rendered luminance of the vector fallback face (unlit, with the loader gain) over its opaque texels. */
function faceMeanLum(actor: number): number {
  const px = rasteriseVectorFace(actor, 0);
  const gain = faceGain(cellStats(px).meanLum);
  let sum = 0, n = 0;
  for (let i = 0; i < CELL_SIZE * CELL_SIZE; i++) {
    if (px[i * 4 + 3]! < 128) continue;
    const c = [px[i * 4]!, px[i * 4 + 1]!, px[i * 4 + 2]!].map((v) => gain * srgbToLinear(v / 255)) as unknown as Vec3;
    sum += renderedLuminance(c);
    n++;
  }
  return sum / n;
}

/** Share of the actor silhouette covered by the face quad (east view, as faces-readability.test.ts). */
function faceShare(k: number): number {
  const set = SETS[k]!;
  const frontYaw = k === 0 ? 0 : MONSTER_FRONT_YAW[k - 1]!;
  const facing = nextFacing(0, FACINGS.east);
  const d = faceDisc(set, facing, frontYaw);
  let discPx = 0;
  for (let y = 0; y < MASK_SIZE; y++) for (let x = 0; x < MASK_SIZE; x++) if ((x + 0.5 - d.x) ** 2 + (y + 0.5 - d.y) ** 2 <= d.r * d.r) discPx++;
  return discPx / maskArea(silhouetteMaskWithFace(set, facing, frontYaw));
}

/** Face disc pixels (mask pixels) that lie outside the body mask: the part of the head quad that overhangs the body. */
function faceOverhangMaskPx(k: number): number {
  const set = SETS[k]!;
  const frontYaw = k === 0 ? 0 : MONSTER_FRONT_YAW[k - 1]!;
  const facing = nextFacing(0, FACINGS.east);
  const d = faceDisc(set, facing, frontYaw);
  const body = silhouetteMask(set, facing, frontYaw);
  let n = 0;
  for (let y = 0; y < MASK_SIZE; y++) for (let x = 0; x < MASK_SIZE; x++) {
    if ((x + 0.5 - d.x) ** 2 + (y + 0.5 - d.y) ** 2 <= d.r * d.r && !body.data[y * MASK_SIZE + x]) n++;
  }
  return n;
}

const discOffsets = (r: number): [number, number][] => {
  const out: [number, number][] = [];
  const n = Math.ceil(r);
  for (let dy = -n; dy <= n; dy++) for (let dx = -n; dx <= n; dx++) if (dx * dx + dy * dy <= r * r) out.push([dx, dy]);
  return out;
};
const OUTLINE_DISC = discOffsets(OUTLINE_PX);
const RING_DISC = discOffsets(FC5_RING_PX);

export type Fc5Sample = { actorMean: number; ringMean: number; ringP95: number; ratio: number; pass: boolean; ringPixels: number; cleanPixels: number };

const actorRasters = new Map<string, Raster>();
function scratchRaster(w: number, h: number): Raster {
  const key = `${w}x${h}`;
  let r = actorRasters.get(key);
  if (!r) actorRasters.set(key, (r = createRaster(w, h)));
  r.depth.fill(Infinity); r.colour.fill(0); r.id.fill(0);
  return r;
}

/** Actor-only raster at the tier's lift and rim, as per-pixel luminance. Same pixels as the frame's actors. */
export function actorLuminance(frame: Frame, boost: { lift: number; rim: number }): Float32Array {
  const r = scratchRaster(frame.size.width, frame.size.height);
  drawActors(r, frame.camera, frame.handle, boost);
  const out = new Float32Array(r.width * r.height);
  for (let p = 0; p < out.length; p++) {
    if (r.id[p] === 0) continue;
    out[p] = renderedLuminance([r.colour[p * 3]!, r.colour[p * 3 + 1]!, r.colour[p * 3 + 2]!]);
  }
  return out;
}

/** FC5 of one monster (`k` in 1..4 of woody, wolfy, drac, mummie, franky) at `tier`. Null when it is not visible. */
export function measureFc5(
  frame: Frame, tier: QualityTier, name: ActorName, boost: TierBoost, groundLum: Float32Array, bodyLum: Float32Array,
  /**
   * true (task 10.2 fix): the ID frame classes face pixels as the actor. false (gate D-F, `actorFaces` hidden in the ID
   * frame): the face pixels that overhang the body are ring pixels at face luminance.
   */
  faceInId = true,
): Fc5Sample | null {
  const { width: w, height: h, id } = frame.raster;
  const actorId = ACTOR_IDS[name];
  const k = ["woody", "wolfy", "drac", "mummie", "franky"].indexOf(name);
  const inM = (p: number): boolean => id[p] === actorId;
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
  const outlineLum = renderedLuminance(outlineColour(k, k === 0 ? 0 : outlineMixFor(boost, k - 1)));
  // Clean actor pixels: the pixel and all eight neighbours are in the actor class (body or outline).
  let sum = 0, clean = 0;
  for (let y = by0 + 1; y < by1; y++) {
    for (let x = bx0 + 1; x < bx1; x++) {
      const r = region[at(x, y)]!;
      if (r === 0) continue;
      let all = true;
      for (let dy = -1; dy <= 1 && all; dy++) for (let dx = -1; dx <= 1; dx++) if (region[at(x + dx, y + dy)] === 0) { all = false; break; }
      if (!all) continue;
      sum += r === 1 ? bodyLum[y * w + x]! : outlineLum;
      clean++;
    }
  }
  if (clean < 32) return null;
  const bodyMean = sum / clean;
  const edgeLum = renderedLuminance(hexToLinear(k === 0 ? "#fff1d6" : MONSTER_DISC_COLOURS[k - 1]!).map((v) => v * boost.faceEdge) as unknown as Vec3);
  const faceLum = (faceMeanLum(k) + EDGE_BAND * (boost.faceEdge > 0 ? edgeLum : 0)) / (1 + (boost.faceEdge > 0 ? EDGE_BAND : 0));
  const share = Math.min(1, faceShare(k) * (1 + (boost.faceEdge > 0 ? EDGE_BAND : 0)));
  const actorMean = share * faceLum + (1 - share) * bodyMean;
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
      for (const [dx, dy] of RING_DISC) {
        const xx = x + dx, yy = y + dy;
        if (xx >= bx0 && xx <= bx1 && yy >= by0 && yy <= by1) inRing[at(xx, yy)] = 1;
      }
    }
  }
  const values: number[] = [];
  let total = 0;
  for (let y = by0; y <= by1; y++) {
    for (let x = bx0; x <= bx1; x++) {
      const p = y * w + x;
      if (!inRing[at(x, y)] || region[at(x, y)] !== 0 || id[p] !== ID.ENV) continue;
      let v = groundLum[p]!;
      if (tier !== "low") {
        const wall = wallNear(frame, groundLum, x, y);
        if (wall >= 0) v = tier === "high" ? v * HIGH_WALL_AO : v + MEDIUM_BLOOM_HALO * wall;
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
  return { actorMean, ringMean, ringP95, ratio, pass: ratio >= FC5_MIN_RATIO && actorMean > ringP95, ringPixels: values.length, cleanPixels: clean };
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
