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
  // characters-feel-world 1.8: Woody refinement (body capsule [5.8, 12, 5.8]). Was "b75501a8".
  // characters-feel-world 3.11 (narrower forms so ACTOR_SIZE_FACTOR fits the 28 m cap), changed on purpose:
  // Woody ears tucked and head narrowed. Was "38d9f70a".
  woody: "51d5c787",
  // 3.11: Wolfy frightened and den narrowed. Was "a7ab6bd7".
  // 3.16: Wolfy digitigrade legs (thigh, shin, foot per side), changed on purpose. Was "c0b7d1a0".
  // 3.23 second pass (Forest 2026-11-17 21:54): Wolfy 18 m, squashed in x and y (frightened 13.5 m). Was "f01b670e".
  // characters-feel-world 9.2 (big heads, changed on purpose): head 4.4 to 5.4 m across, frightened body narrower
  // across (7.5 to 6.4 m) and head as wide as the frightened footprint. Was "272c0e0d".
  wolfy: "09110b7a",
  // 3.11: Mummie shorter arms, less stoop, narrower frightened and den. Was "91f58c9d".
  // 3.23 shape language: two trailing wraps, head and eye pulled back 0.3 m, arms 0.5 m back. Was "da4c64fc".
  // 3.23 second pass: Mummie 25 m, tilt 0.15, longer wraps, active footprint 8.4. Was "6bb4ae82".
  // 9.2 (big heads, on purpose): active head 5.0 to 5.8 m across, frightened body 6.8 to 5.6 m and head 6.0 to 6.6 m.
  // Was "1990036b".
  mummie: "a880dd2a",
  // 3.11: Franky wider torso, arms tucked in, narrower frightened and den. Was "8f70b923".
  // 3.23 shape language: squarer torso depth 6.4 (was 6.0), panels and spark moved to the new front, arms swing
  // forward 1.0 rad (was 0.7). Was "702fca97".
  // 3.23 second pass: Franky 20 m, lean legs, heavy arms, small head. Was "f965f67f".
  // 9.2 (big heads, on purpose): torso 9.4 to 8.2 m across, upper body 1.4 m lower, head 5.6 to 9.45 m across,
  // bolts lean out beside the head; frightened torso 8.4 to 7.2 m and head 6.8 to 8.4 m. Was "9aaab9af".
  franky: "1f444976",
};

describe("Actor geometry hashes (Drac change must not touch the other four)", () => {
  const sets: Record<string, CharSet> = { woody: WOODY, wolfy: WOLFY, mummie: MUMMIE_SET, franky: FRANKY_SET };
  for (const [name, set] of Object.entries(sets)) {
    it(`${name} geometry hash is unchanged`, () => {
      expect(hashSet(set)).toBe(PINNED[name]);
    });
  }
});
