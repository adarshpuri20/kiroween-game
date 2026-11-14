// Feature: monster-agents, Property 23: monster disc colours are distinct
// **Validates: Requirements 14.9, 14.13**
import { describe, expect, it } from "vitest";
import {
  DRAC_DISC_COLOUR,
  FRANKY_DISC_COLOUR,
  FRIGHTENED_DISC_COLOUR,
  MONSTER_DISC_COLOURS,
  MUMMIE_DISC_COLOUR,
  WOLFY_DISC_COLOUR,
  WOODY_DISC_COLOUR,
} from "../../../game/render3d/readability";

function lab(hex: string): [number, number, number] {
  const n = parseInt(hex.slice(1), 16);
  const lin = (v: number): number => {
    const c = v / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  };
  const r = lin((n >> 16) & 255), g = lin((n >> 8) & 255), b = lin(n & 255);
  const x = (0.4124 * r + 0.3576 * g + 0.1805 * b) / 0.95047;
  const y = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  const z = (0.0193 * r + 0.1192 * g + 0.9505 * b) / 1.08883;
  const f = (t: number): number => (t > 216 / 24389 ? Math.cbrt(t) : (24389 / 27 * t + 16) / 116);
  return [116 * f(y) - 16, 500 * (f(x) - f(y)), 200 * (f(y) - f(z))];
}

/** CIE76 colour difference. */
export function deltaE(a: string, b: string): number {
  const [l1, a1, b1] = lab(a);
  const [l2, a2, b2] = lab(b);
  return Math.hypot(l1 - l2, a1 - a2, b1 - b2);
}

describe("Property 23: disc colours", () => {
  it("the four monster colours are the agreed values, in slot order", () => {
    expect(WOLFY_DISC_COLOUR).toBe("#ff4040");
    expect(DRAC_DISC_COLOUR).toBe("#a35cff");
    expect(MUMMIE_DISC_COLOUR).toBe("#e8c547");
    expect(FRANKY_DISC_COLOUR).toBe("#3f7bff");
    expect(MONSTER_DISC_COLOURS).toEqual([WOLFY_DISC_COLOUR, DRAC_DISC_COLOUR, MUMMIE_DISC_COLOUR, FRANKY_DISC_COLOUR]);
  });

  it("every pair of the six colours differs by deltaE >= 25", () => {
    const all = [...MONSTER_DISC_COLOURS, WOODY_DISC_COLOUR, FRIGHTENED_DISC_COLOUR];
    for (let i = 0; i < all.length; i++) {
      for (let j = i + 1; j < all.length; j++) {
        expect(deltaE(all[i]!, all[j]!), `${all[i]} vs ${all[j]}`).toBeGreaterThanOrEqual(25);
      }
    }
  });
});
