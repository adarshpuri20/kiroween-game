// Part model for the rebuilt Actors (visual-pipeline-characters, Characters section).
// Pure data and types only. No Three.js import, so part lists can be tested without a GL context.

export type CharShape = "capsule" | "sphere" | "lathe" | "roundedBox";

/** Rig kind written to the `aRig` vertex attribute: none, leg pair A, leg pair B, tail, ear. */
export type RigKind = 0 | 1 | -1 | 2 | 3;

export type CharPart = {
  name: string;
  shape: CharShape;
  /** Hex colour, baked as a linear vertex colour. */
  colour: string;
  /** Centre of the part in the Form's local frame (metres). */
  pos: readonly [number, number, number];
  /**
   * capsule: [diameter x, total length y, diameter z]. sphere: [diameter x, y, z].
   * roundedBox: [width, height, depth]. lathe: scale of the profile [x, y, z].
   */
  size: readonly [number, number, number];
  /** Euler rotation in radians (XYZ order). */
  rot?: readonly [number, number, number];
  /** Radial segments of curved parts, 16 to 24. */
  radial: number;
  /** False for eyes, nose and small decals: the part is left out of the outline hull. */
  outline: boolean;
  /** Glowing eye or spark: goes to the second (glow) geometry and the Bloom_Set. */
  bloom?: boolean;
  /** Eye, scarf, collar, face, seam or spark: must sit in the upper two thirds of the Form. */
  accent?: boolean;
  /** Snout, face or arms: the facing cue at the front (+z). */
  frontCue?: boolean;
  /**
   * Swing pivot. Legs and ears rotate about z around (x, y). The tail rotates about y,
   * so its pair is (x, z). Only used when `kind` is not 0.
   */
  rig?: { kind: RigKind; pivot: readonly [number, number] };
  /** Lathe profile as (radius, y) points. Required for "lathe". */
  lathe?: readonly (readonly [number, number])[];
};

export type CharForm = readonly CharPart[];

export type FormKey = "active" | "frightened" | "den";

export type CharSet = {
  active: CharForm;
  frightened: CharForm;
  den: CharForm;
  /** Height of each Form in metres (matches footprint-table.ts). */
  heightM: Readonly<Record<FormKey, number>>;
  /** Footprint diameter of each Form in metres (matches footprint-table.ts). */
  footprintM: Readonly<Record<FormKey, number>>;
};
