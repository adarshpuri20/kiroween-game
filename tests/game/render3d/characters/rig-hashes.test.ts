// Geometry hashes of the four Actors that Requirement 14.6 says must not change when Drac changes.
// Each hash covers the part lists, heights, footprints and every built vertex position of every Form.
// Validates: Requirements 14.6
import { describe, expect, it } from "vitest";
import { FRANKY_SET } from "../../../../game/render3d/characters/franky";
import { MUMMIE_SET } from "../../../../game/render3d/characters/mummie";
import type { CharSet } from "../../../../game/render3d/characters/parts";
import { WOODY } from "../../../../game/render3d/characters/woody";
import { WOLFY } from "../../../../game/render3d/characters/wolfy";
import { builtForm, FORM_KEYS } from "./form-checks";

/** FNV-1a over a string. */
function fnv(text: string, seed = 0x811c9dc5): number {
  let h = seed;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h >>> 0;
}

function hashSet(set: CharSet): string {
  let h = fnv(JSON.stringify(set));
  for (const key of FORM_KEYS) {
    const g = builtForm(set, key);
    for (const geo of [g.body, g.glow, g.hull]) {
      if (!geo) continue;
      const pos = geo.getAttribute("position");
      let s = "";
      for (let i = 0; i < pos.count; i++) s += `${pos.getX(i).toFixed(4)},${pos.getY(i).toFixed(4)},${pos.getZ(i).toFixed(4)};`;
      h = fnv(s, h);
    }
  }
  return h.toString(16).padStart(8, "0");
}

const PINNED: Record<string, string> = {
  woody: "b75501a8",
  wolfy: "a0a1d2f7",
  mummie: "0af0730e",
  franky: "521f4d1b",
};

describe("Actor geometry hashes (Drac change must not touch the other four)", () => {
  const sets: Record<string, CharSet> = { woody: WOODY, wolfy: WOLFY, mummie: MUMMIE_SET, franky: FRANKY_SET };
  for (const [name, set] of Object.entries(sets)) {
    it(`${name} geometry hash is unchanged`, () => {
      expect(hashSet(set)).toBe(PINNED[name]);
    });
  }
});
