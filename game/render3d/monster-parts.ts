// Shared part types for every actor model (Woody and the four monsters). Pure descriptions, no Three.js.

export type PartShape = "box" | "sphere" | "cone" | "cylinder";
export type PartMaterial = "fur" | "furDark" | "ear" | "nose" | "eye" | "body" | "bodyDark" | "fang" | "glowEye" | "spark";
export type Part = {
  name: string;
  shape: PartShape;
  material: PartMaterial;
  /** Centre. */
  pos: readonly [number, number, number];
  /** Full size along x, y, z (a sphere uses its x as the diameter scaled by y and z for an ellipsoid). */
  size: readonly [number, number, number];
  /** Rotation about z in radians (tilts ears, tail). */
  rotZ?: number;
};

/** The three part lists a monster needs: normal, frightened and Den_Wait. */
export type MonsterPartSet = {
  active: readonly Part[];
  frightened: readonly Part[];
  den: readonly Part[];
};
