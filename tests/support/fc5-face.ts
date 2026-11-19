// characters-feel-world task 9.6, split out of fc5-model.ts in task 12.2: the face quad's share of the actor silhouette
// and its mean rendered luminance, from the vector fallback face (the painted PNGs cannot be decoded in Node).
import { nextFacing } from "../../game/render3d/actors";
import { FRANKY_SET } from "../../game/render3d/characters/franky";
import { DRAC_SET } from "../../game/render3d/characters/drac";
import { MUMMIE_SET } from "../../game/render3d/characters/mummie";
import { WOLFY } from "../../game/render3d/characters/wolfy";
import { WOODY } from "../../game/render3d/characters/woody";
import type { CharSet } from "../../game/render3d/characters/parts";
import { CELL_SIZE } from "../../game/render3d/characters/faces/face-layout";
import { cellStats, faceGain, isLime } from "../../game/render3d/characters/faces/face-pack";
import {
  ATLAS_TEXELS, FACE_ALPHA_CUT, FACE_EDGE_OFFSET_TEXELS, FACE_EYE_GAIN, FACE_PEAK,
} from "../../game/render3d/characters/faces/face-material";
import { Matrix4 } from "three";
import type { Frame } from "./readability-frame";
import { inverseAces } from "../../game/render3d/characters/faces/face-tonemap";
import { rasteriseVectorFace } from "../../game/render3d/characters/faces/vector-face";
import { MONSTER_FRONT_YAW } from "../../game/render3d/monster-rigs";
import { renderedLuminance, srgbToLinear } from "../../game/render3d/pipeline/shading-model";
import type { Vec3 } from "../../game/render3d/visibility";
import { FACINGS, MASK_SIZE, maskArea, silhouetteMask } from "./silhouette";
import { faceDisc, silhouetteMaskWithFace } from "./silhouette-face";
import { existsSync } from "node:fs";
import { cellFromImage } from "./face-distinct";
import { readPng } from "./png-decode";

/** Share of the face disc area added by the edge glow band (about 1.5 texels around a 116 px art in a 128 px cell). */
export const EDGE_BAND = 0.1;

const SETS: readonly CharSet[] = [WOODY, WOLFY, DRAC_SET, MUMMIE_SET, FRANKY_SET];

/**
 * Mean display luminance of the vector fallback face (unlit, with the loader gain) over its opaque texels.
 * `lumOf` maps a texel's linear radiance to display luminance; the default is the tone-mapped luminance alone, task
 * 12.2 passes the tier's bloom, grade and vignette through it.
 */
export function faceMeanLum(actor: number, lumOf: (c: Vec3) => number = renderedLuminance, painted = false, shader = false): number {
  const px = painted ? paintedCell(actor) ?? rasteriseVectorFace(actor, 0) : rasteriseVectorFace(actor, 0);
  const gain = faceGain(cellStats(px).meanLum);
  let sum = 0, n = 0;
  for (let i = 0; i < CELL_SIZE * CELL_SIZE; i++) {
    if (px[i * 4 + 3]! < 128) continue;
    const r = px[i * 4]!, g = px[i * 4 + 1]!, b = px[i * 4 + 2]!;
    // face-material.ts: lime eye texels take FACE_EYE_GAIN, the rest the cell gain.
    const k = shader && isLime(r, g, b) ? FACE_EYE_GAIN : gain;
    const c = [r, g, b].map((v) => k * srgbToLinear(v / 255)) as unknown as Vec3;
    sum += lumOf(shader ? faceRadiance(c) : c);
    n++;
  }
  return sum / n;
}

/**
 * Task 12.3: the radiance the face shader writes for a display colour `c` (face-material.ts): `faceInverseAces(min(c,
 * FACE_PEAK))`, so the output pass's ACES maps it back to `c`. The 12.2 model tone mapped the texel colour itself, which
 * darkened pale faces (Mummie's bandage face most).
 */
export function faceRadiance(c: Vec3): Vec3 {
  return inverseAces([Math.min(FACE_PEAK, c[0]), Math.min(FACE_PEAK, c[1]), Math.min(FACE_PEAK, c[2])]) as unknown as Vec3;
}

/** Actors with a painted face PNG (face-assets.ts globs `assets-src/faces/*_neo.png`), by actor index. */
const PAINTED: Readonly<Partial<Record<number, string>>> = {
  0: "neo/woody.png", 1: "wolfy_neo.png", 2: "drac_neo.png", 3: "mummie_neo.png", 4: "neo/franky.png",
};
const paintedCache = new Map<number, Uint8ClampedArray | null>();
/**
 * Task 12.3: the atlas cell the browser draws for a painted face (the PNG scaled to the art size, as face-atlas does),
 * or null when the actor has no PNG. The 12.2 model read the vector fallback for every actor.
 */
function paintedCell(actor: number): Uint8ClampedArray | null {
  if (paintedCache.has(actor)) return paintedCache.get(actor)!;
  const file = PAINTED[actor];
  const path = file ? `assets-src/faces/${file}` : null;
  const cell = path && existsSync(path) ? cellFromImage(readPng(path)).data : null;
  paintedCache.set(actor, cell);
  return cell;
}

/**
 * Task 12.3, measured, not derived: mean display luminance of the clean face pixels in the browser (headless Chrome,
 * SwiftShader, `_to_delete/cdp-face.mjs`: the frame with the face quads drawn, over the clean actor pixels that change
 * when `actorFaces` is hidden), at the actorsOut junctions with the actors placed, lowest value over the measured
 * viewports (High portrait; Medium portrait and 1920x1080; Low portrait and 1536x864). Order woody, wolfy, drac, mummie,
 * franky. The code-derived face (atlas texel x cell gain through `faceInverseAces`, ACES, grade) gives 0.17 to 0.38;
 * the browser shows 0.37 to 0.70, also at Low (no bloom), and the face centre pixel reads paler than its atlas texel
 * (Wolfy rgb(73, 6, 26) shows as rgb(226, 195, 177)). The mechanism is not found; it is an open question (design.md F4.2).
 */
export const BROWSER_FACE_LUM: Readonly<Record<"high" | "medium" | "low", readonly number[]>> = {
  high: [0.66, 0.609, 0.434, 0.56, 0.588],
  medium: [0.607, 0.562, 0.403, 0.553, 0.545],
  low: [0.691, 0.446, 0.373, 0.503, 0.488],
};

/** The atlas cell the browser draws for actor `k`: the painted PNG when there is one, else the vector fallback. */
export function faceCell(k: number, painted: boolean): Uint8ClampedArray {
  return (painted ? paintedCell(k) : null) ?? rasteriseVectorFace(k, 0);
}

export type FaceProbe = {
  /** Display colour of the face at pixel (x, y), or null where the quad is transparent or absent. "edge" = edge glow. */
  at: (x: number, y: number) => Vec3 | "edge" | null;
};

/**
 * Task 12.3: the face quad as the browser draws it in this frame (face-quads.ts instance `k`, face-material.ts): a
 * camera-facing square of side `d` at the head anchor, the atlas cell mapped over it, texels below FACE_ALPHA_CUT
 * discarded except the edge-glow band (FACE_EDGE_OFFSET_TEXELS) when `edge` is on. Replaces the 12.2 east-view face
 * share (a silhouette-mask ratio that put Mummie's face at 54% of her clean pixels).
 */
export function faceProbe(frame: Frame, k: number, painted: boolean, edge: boolean): FaceProbe {
  const m = new Matrix4();
  frame.handle.faces.mesh.getMatrixAt(k, m);
  const e = m.elements;
  const d = Math.hypot(e[0]!, e[1]!, e[2]!);
  if (!(d > 0)) return { at: () => null };
  const c: [number, number, number] = [e[12]!, e[13]!, e[14]!];
  const cam = frame.camera, { width: w, height: h } = frame.raster;
  const cell = faceCell(k, painted);
  const gain = faceGain(cellStats(cell).meanLum);
  const alpha = (cx: number, cy: number): number => {
    if (cx < 0 || cy < 0 || cx >= CELL_SIZE || cy >= CELL_SIZE) return 0;
    return cell[(cy * CELL_SIZE + cx) * 4 + 3]!;
  };
  const off = Math.round(FACE_EDGE_OFFSET_TEXELS * (CELL_SIZE / ATLAS_TEXELS) * 4);
  const cut = FACE_ALPHA_CUT * 255;
  // Plane through c facing the camera (normal f): ray eye + t * dir, t = ((c - eye) . f) / (dir . f).
  const cf = (c[0] - cam.eye[0]) * cam.f[0] + (c[1] - cam.eye[1]) * cam.f[1] + (c[2] - cam.eye[2]) * cam.f[2];
  return {
    at(x, y) {
      const kx = ((x + 0.5) / w * 2 - 1) * cam.tanHalfY * cam.aspect, ky = (1 - (y + 0.5) / h * 2) * cam.tanHalfY;
      const dir = [0, 1, 2].map((i) => cam.f[i]! + cam.r[i]! * kx + cam.u[i]! * ky);
      const t = cf / (dir[0]! * cam.f[0] + dir[1]! * cam.f[1] + dir[2]! * cam.f[2]);
      const p = [0, 1, 2].map((i) => cam.eye[i]! + dir[i]! * t - c[i]!);
      const qx = (p[0]! * cam.r[0] + p[1]! * cam.r[1] + p[2]! * cam.r[2]) / d;
      const qy = (p[0]! * cam.u[0] + p[1]! * cam.u[1] + p[2]! * cam.u[2]) / d;
      if (Math.abs(qx) > 0.5 || Math.abs(qy) > 0.5) return null;
      const cx = Math.min(CELL_SIZE - 1, Math.floor((qx + 0.5) * CELL_SIZE)), cy = Math.min(CELL_SIZE - 1, Math.floor((0.5 - qy) * CELL_SIZE));
      const i = (cy * CELL_SIZE + cx) * 4;
      if (cell[i + 3]! < cut) {
        if (!edge) return null;
        const n = Math.max(alpha(cx + off, cy), alpha(cx - off, cy), alpha(cx, cy + off), alpha(cx, cy - off));
        return n >= cut ? "edge" : null;
      }
      const r = cell[i]!, g = cell[i + 1]!, b = cell[i + 2]!;
      const s = isLime(r, g, b) ? FACE_EYE_GAIN : gain;
      return [s * srgbToLinear(r / 255), s * srgbToLinear(g / 255), s * srgbToLinear(b / 255)];
    },
  };
}

/** Share of the actor silhouette covered by the face quad (east view, as faces-readability.test.ts). */
export function faceShare(k: number): number {
  const set = SETS[k]!;
  const frontYaw = k === 0 ? 0 : MONSTER_FRONT_YAW[k - 1]!;
  const facing = nextFacing(0, FACINGS.east);
  const d = faceDisc(set, facing, frontYaw);
  let discPx = 0;
  for (let y = 0; y < MASK_SIZE; y++) for (let x = 0; x < MASK_SIZE; x++) if ((x + 0.5 - d.x) ** 2 + (y + 0.5 - d.y) ** 2 <= d.r * d.r) discPx++;
  return discPx / maskArea(silhouetteMaskWithFace(set, facing, frontYaw));
}

/** Face disc pixels (mask pixels) that lie outside the body mask: the part of the head quad that overhangs the body. */
export function faceOverhangMaskPx(k: number): number {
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
