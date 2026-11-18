// Face quad size rule (task 10.1, Requirements 32.3, 32.5, 32.7; gate D-F decision: relax for wide bodies).
// Pure apart from the part-width measurement, which builds each head and body part once and caches the result.
//
// The quad is a world-size square (metres, after the actor scale) and never exceeds ACTOR_FOOTPRINT_CAP_M (28 m).
//  - Narrow bodies (the active Wolfy, Drac and Mummie): quad >= 1.8 x torso width.
//  - Wide bodies (Woody, Franky, the frightened Wolfy and Mummie): quad >= 2.5 x head sphere width, or the 28 m cap
//    when 2.5 x the head sphere does not fit; the 1.8 x torso rule also applies below the cap.
//  - Every actor and Form: quad >= half of the character's on-screen height (see halfHeightQuadM).
// Body footprints (footprint-table.ts) are not touched; the quad no longer follows them.
import { TILT_DEG } from "../../camera";
import { ACTOR_FOOTPRINT_CAP_M } from "../../readability";
import { buildForm } from "../build-geometry";
import type { CharPart, CharSet, FormKey } from "../parts";

export const FACE_TORSO_RATIO = 1.8;
export const FACE_WIDE_HEAD_RATIO = 2.5;
/** Share of the character's on-screen height the quad must reach. */
export const FACE_HEIGHT_SHARE = 0.5;
/**
 * Safety margin on the half-height rule. The character's vertical extent projects at sin(tilt) per metre, but the
 * head is nearer the camera than the feet, so the billboard quad draws a little larger than that estimate says;
 * the margin keeps the measured share at or above FACE_HEIGHT_SHARE at both test viewports.
 */
export const FACE_HEIGHT_MARGIN = 1.1;
export const FACE_QUAD_CAP_M = ACTOR_FOOTPRINT_CAP_M;

/** Actors in atlas order (face-layout FACE_ACTORS): woody, wolfy, drac, mummie, franky. */
const ACROSS_AXIS: readonly ("x" | "z")[] = ["z", "z", "x", "x", "x"];
/** Wide-body decision (gate D-F): `actorIndex:form`. */
const WIDE = new Set(["0:active", "0:frightened", "1:frightened", "3:frightened", "4:active", "4:frightened"]);

export type FaceMetrics = {
  /** Torso (body part) width across the street, model metres at actor scale 1. */
  torsoM: number;
  /** Head sphere width across the street, model metres at actor scale 1. */
  headM: number;
  /** Form height, model metres at actor scale 1. */
  heightM: number;
  wide: boolean;
};

const widthCache = new WeakMap<CharPart, { x: number; z: number }>();

function partWidths(p: CharPart): { x: number; z: number } {
  const hit = widthCache.get(p);
  if (hit) return hit;
  const g = buildForm([p], 1);
  const geo = g.body;
  let out = { x: 0, z: 0 };
  if (geo) {
    geo.computeBoundingBox();
    const b = geo.boundingBox!;
    out = { x: b.max.x - b.min.x, z: b.max.z - b.min.z };
    geo.dispose();
  }
  g.glow?.dispose();
  g.hull?.dispose();
  widthCache.set(p, out);
  return out;
}

/** Torso and head widths of one Form of actor `actorIndex` (0 Woody, 1 to 4 the monsters). Null for a Form with no head. */
export function faceMetrics(set: CharSet, actorIndex: number, key: FormKey): FaceMetrics | null {
  if (key === "den") return null;
  const parts = set[key];
  const head = parts.find((p) => p.name === "head") ?? parts.find((p) => p.name === "face");
  const body = parts.find((p) => p.name === "body");
  if (!head || !body) return null;
  const axis = ACROSS_AXIS[actorIndex] ?? "x";
  return {
    torsoM: partWidths(body)[axis],
    headM: partWidths(head)[axis],
    heightM: set.heightM[key],
    wide: WIDE.has(`${actorIndex}:${key}`),
  };
}

/** Smallest quad (metres) whose billboard height is FACE_HEIGHT_SHARE of the character's projected height. */
export function halfHeightQuadM(heightWorldM: number): number {
  return FACE_HEIGHT_SHARE * FACE_HEIGHT_MARGIN * heightWorldM * Math.sin((TILT_DEG * Math.PI) / 180);
}

/** Quad edge in metres for an actor drawn at `scale` (the inner group's y scale). */
export function faceQuadSize(m: FaceMetrics, scale: number): number {
  let want = Math.max(FACE_TORSO_RATIO * m.torsoM * scale, halfHeightQuadM(m.heightM * scale));
  if (m.wide) want = Math.max(want, FACE_WIDE_HEAD_RATIO * m.headM * scale);
  return Math.min(FACE_QUAD_CAP_M, want);
}
