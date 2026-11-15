// Environment_Value_Band_B: the single module holding the environment value numbers
// (Requirement 10.10). Pure data, no GL, no three.

/** Inclusive luminance range of one surface class. */
export interface ValueRange {
  readonly min: number;
  readonly max: number;
}

export const BAND_B = {
  asphalt: { min: 0.02, max: 0.04 },
  /** Kerb and sidewalk; parks and plazas use it too. */
  kerbWalk: { min: 0.04, max: 0.08 },
  /** min is 2 x asphalt.max, so Requirement 10.2 holds at the band edges. */
  wall: { min: 0.08, max: 0.16 },
  roof: { min: 0.08, max: 0.18 },
  /** Not named in the requirements; Kiro's proposal. */
  slabTop: { min: 0.02, max: 0.05 },
  satMax: 0.4,
  hueBanned: { from: 240, to: 300 },
  /** CPU target for the chosen colours (the frame check floor is 2.0). */
  wallOverGroundCpuMin: 2.5,
  /** CPU target for the chosen colours (the frame check floor is 1.3). */
  kerbOverGroundCpuMin: 1.5,
} as const;

/** True when `value` lies inside `range` (inclusive). */
export function inRange(value: number, range: ValueRange): boolean {
  return value >= range.min && value <= range.max;
}
