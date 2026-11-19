// Small builders and lathe profiles shared by the Actor part lists (drac.ts, mummie.ts, franky.ts).
// Pure data, no Three.js import. Lathe profiles are (radius, y) points with y rising from 0 to 1;
// the part's `size` scales them, so for a lathe `size` is [radius x, height, radius z] and `pos` is the BASE.
import type { CharPart } from "./parts";

export type V3 = readonly [number, number, number];
export type Profile = readonly (readonly [number, number])[];

const MIN_R = 0.02;

function arc(n: number, a0: number, a1: number, base: number): Profile {
  const pts: [number, number][] = [];
  for (let i = 0; i < n; i++) {
    const a = a0 + ((a1 - a0) * i) / (n - 1);
    pts.push([Math.max(MIN_R, Math.cos(a)), base + (1 - base) * Math.sin(a)]);
  }
  return pts;
}

/** Full ellipsoid, 5 points (4 profile segments). */
export const ELLIPSOID: Profile = arc(5, -Math.PI / 2, Math.PI / 2, 0).map(([r, s]) => [r, (1 + s) / 2] as [number, number]);
/** Flat-based dome, 5 points. */
export const DOME: Profile = arc(5, 0, Math.PI / 2, 0);
/** Cone: base radius 1 at y = 0, tip at y = 1. */
export const CONE: Profile = [[1, 0], [0.5, 0.5], [MIN_R, 1]];
/** Rounded limb, 6 points, round tip at y = 1. */
export const LIMB: Profile = [[0.05, 0], [0.85, 0.04], [1, 0.18], [0.92, 0.75], [0.6, 0.95], [MIN_R, 1]];
/** Cheap limb, 4 points (3 profile segments). */
export const LIMB4: Profile = [[0.05, 0], [1, 0.14], [0.92, 0.78], [MIN_R, 1]];
/** Cheap flat dome, 3 points. */
export const DOME3: Profile = [[1, 0], [0.7, 0.72], [MIN_R, 1]];
/** Thin spindle, 3 points (seams on Franky). */
export const SPINDLE: Profile = [[MIN_R, 0], [1, 0.5], [MIN_R, 1]];
/** Thin rounded tube (seams). */
export const TUBE: Profile = [[MIN_R, 0], [1, 0.06], [1, 0.94], [MIN_R, 1]];
/** Slightly proud ring band (radius 0.96 to 1.08 of the scale). */
export const BAND: Profile = [[0.96, 0], [1.08, 0.35], [1.08, 0.65], [0.96, 1]];

export const EYE_LIME = "#b8f53c";
/** Frightened eye: a mid violet, dark enough to read on the pale face and light enough to keep the head lighter than the feet. */
export const EYE_DARK = "#5b43a8";

/**
 * Scales a part by `s` in x and y and leaves z (across the street) alone, so a model gets lower and longer without
 * getting narrower. Valid for parts that are rotated about z or not at all (angles in the x-y plane are kept).
 */
export function squashXY(p: CharPart, s: number): CharPart {
  const out: CharPart = { ...p, pos: [p.pos[0] * s, p.pos[1] * s, p.pos[2]], size: [p.size[0] * s, p.size[1] * s, p.size[2]] };
  if (p.rig) {
    out.rig = { kind: p.rig.kind, pivot: [p.rig.pivot[0] * s, p.rig.pivot[1] * s] };
    const l = p.rig.limb;
    if (l) out.rig.limb = { ...l, knee: [l.knee[0] * s, l.knee[1] * s], ankle: [l.ankle[0] * s, l.ankle[1] * s] };
  }
  return out;
}

/** Radius of a lathe profile at height t in [0, 1] (linear between points). */
function radiusAt(profile: Profile, t: number): number {
  for (let i = 1; i < profile.length; i++) {
    const [r0, t0] = profile[i - 1]!;
    const [r1, t1] = profile[i]!;
    if (t <= t1) return t1 === t0 ? r1 : r0 + ((r1 - r0) * (t - t0)) / (t1 - t0);
  }
  return profile[profile.length - 1]![0];
}

export type LegSpec = {
  name: string;
  colour: string;
  /** Foot centre on the ground (y = 0). */
  base: V3;
  /** [radius x, leg length, radius z], as for the unsplit lathe. */
  size: V3;
  profile: Profile;
  slot: 0 | 1 | 2 | 3;
  /** True when the part list faces +z (pivots are then given as (z, y)). */
  fwdZ: boolean;
  /** Sign of the legacy one-piece `uSwing` for this limb: +1, -1 or 0 (never swung). */
  sign: 0 | 1 | -1;
  outline?: boolean;
  /** Radial segments of both lathes (default 16). */
  radial?: number;
};

/**
 * One straight leg as a thigh and a shin lathe split at the middle (task 15.2, design G.7). Both halves keep the
 * original radius profile. The thigh ends in a hemispherical cap centred on the knee, so the joint stays round when
 * the shin turns (the cap lies inside the shin at rest, so the rest silhouette is the unsplit leg).
 * Returns [thigh, shin]. The knee is at half the leg length, the hip at the top, the ankle on the ground.
 */
export function splitLeg(s: LegSpec): [CharPart, CharPart] {
  const [rx, len, rz] = s.size;
  const half = len / 2;
  const rKnee = radiusAt(s.profile, 0.5);
  const lower: [number, number][] = [];
  const upper: [number, number][] = [];
  for (const [r, t] of s.profile) {
    if (t < 0.5 - 1e-9) lower.push([r, t * 2]);
    else if (t > 0.5 + 1e-9) upper.push([r, (t - 0.5) * 2]);
  }
  const capH = Math.min(rKnee * rx, 0.8 * half) / half;
  const shinProfile: Profile = [...lower, [rKnee, 1]];
  const thighProfile: Profile = [
    [MIN_R, -capH], [Math.max(MIN_R, rKnee * Math.SQRT1_2), -capH * Math.SQRT1_2], [rKnee, 0], ...upper,
  ];
  const fwd = s.fwdZ ? s.base[2] : s.base[0];
  const limb = (segment: 0 | 1): NonNullable<NonNullable<CharPart["rig"]>["limb"]> => ({
    slot: s.slot, segment, knee: [fwd, s.base[1] + half], ankle: [fwd, s.base[1]], lat: s.fwdZ ? s.base[0] : s.base[2],
  });
  const rig = (segment: 0 | 1): CharPart["rig"] => ({ kind: s.sign, pivot: [fwd, s.base[1] + len], limb: limb(segment) });
  const outline = s.outline ?? true;
  const radial = s.radial ?? 16;
  const thigh = lathe(`${s.name}Thigh`, s.colour, [s.base[0], s.base[1] + half, s.base[2]], [rx, half, rz], thighProfile, { outline, radial, rig: rig(0) });
  const shin = lathe(`${s.name}Shin`, s.colour, s.base, [rx, half, rz], shinProfile, { outline, radial, rig: rig(1) });
  return [thigh, shin];
}

export function mk(name: string, shape: CharPart["shape"], colour: string, pos: V3, size: V3, o: Partial<CharPart> = {}): CharPart {
  return { name, shape, colour, pos, size, radial: 16, outline: true, ...o };
}

export function lathe(name: string, colour: string, pos: V3, size: V3, profile: Profile, o: Partial<CharPart> = {}): CharPart {
  return mk(name, "lathe", colour, pos, size, { lathe: profile, ...o });
}

/** Un-rotated ellipsoid built as a small lathe (96 triangles at 16 radial), centred on `c` with radii `r`. */
export function blob(name: string, colour: string, c: V3, r: V3, o: Partial<CharPart> = {}): CharPart {
  return lathe(name, colour, [c[0], c[1] - r[1], c[2]], [r[0], 2 * r[1], r[2]], ELLIPSOID, o);
}

/** A glowing eye (second geometry, bloom set, accent, left out of the outline). */
export function glowEye(name: string, c: V3, r: V3): CharPart {
  return blob(name, EYE_LIME, c, r, { outline: false, bloom: true, accent: true });
}

/** A plain dark eye for the frightened Forms (big, round, no glow). */
export function darkEye(name: string, c: V3, r: V3): CharPart {
  return blob(name, EYE_DARK, c, r, { outline: false, accent: true });
}
