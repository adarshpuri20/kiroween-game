// Task 10.5: IP review of the three new monster designs.
// **Validates: Requirements 14.10**
// The forbidden words are assembled from pieces so this file does not contain them as plain literals.
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { DRAC_SET as DRAC_PARTS } from "../game/render3d/characters/drac";
import { FRANKY_SET as FRANKY_PARTS } from "../game/render3d/characters/franky";
import { MUMMIE_SET as MUMMIE_PARTS } from "../game/render3d/characters/mummie";
import type { CharPart as Part } from "../game/render3d/characters/parts";
import { palette } from "../game/render/palette";

const FORBIDDEN_NAMES = [["Pac", "-?", "\\s?", "Man"], ["Bl", "in", "ky"], ["Pi", "n", "ky"], ["I", "n", "ky"], ["Cl", "y", "de"]].map(
  (pieces) => new RegExp(pieces.join(""), "i"),
);
// "collar" is no longer banned: the approved characters-feel-world spec (Req 1.1, 1.10) requires Drac's high collar.
const BANNED_PART_NAMES = /bolt|electrode|neckbolt|widow/i;
// Franky only: bolts are allowed (characters-feel-world 1.7). Was /bolt|electrode|neckbolt|widow/i for all three.
const FRANKY_BANNED_PART_NAMES = /electrode|widow/i;

const FILES = [
  "game/render3d/characters/drac.ts",
  "game/render3d/characters/mummie.ts",
  "game/render3d/characters/franky.ts",
  "game/render3d/characters/parts.ts",
  "game/render/monster-sprites.ts",
  "game/render/palette.ts",
  "tests/game/render3d/monster-drac.test.ts",
  "tests/game/render3d/monster-mummie.test.ts",
  "tests/game/render3d/monster-franky.test.ts",
];
const FORMS = ["active", "frightened", "den"] as const;
const SETS = { drac: DRAC_PARTS, mummie: MUMMIE_PARTS, franky: FRANKY_PARTS };

/** True when a "#rrggbb" colour has green as its strictly largest channel. */
function greenDominant(hex: string): boolean {
  const n = parseInt(hex.replace(/^#|^0x/i, ""), 16);
  const r = (n >> 16) & 255;
  const g = (n >> 8) & 255;
  const b = n & 255;
  return g > r && g > b;
}

function colourLiterals(text: string): string[] {
  return text.match(/#[0-9a-fA-F]{6}\b|0x[0-9a-fA-F]{6}\b/g) ?? [];
}

describe("IP review: new monster designs", () => {
  it("self-check: the green test detects green", () => {
    expect(greenDominant("#3fbf3f")).toBe(true);
    expect(greenDominant("#3f7bff")).toBe(false);
  });

  it("names no protected character or game in any new monster file, test, palette or string", () => {
    const bad: string[] = [];
    for (const file of FILES) {
      const text = readFileSync(file, "utf8");
      for (const re of FORBIDDEN_NAMES) if (re.test(text)) bad.push(`${file}: ${re.source}`);
    }
    expect(bad).toEqual([]);
  });

  it("uses no banned part name in any part list", () => {
    const bad: string[] = [];
    for (const [monster, set] of Object.entries(SETS)) {
      for (const form of FORMS) {
        for (const p of set[form]) {
          // Franky's neck bolts are required (characters-feel-world Req 1.1); every other ban still applies to him.
          const banned = monster === "franky" ? FRANKY_BANNED_PART_NAMES : BANNED_PART_NAMES;
          if (banned.test(p.name)) bad.push(`${monster}.${form}.${p.name}`);
        }
      }
    }
    expect(bad).toEqual([]);
  });

  // Was: "gives Franky no neck-bolt part and no green body colour" (asserted no /bolt|neck|electrode/ part in any form).
  it("gives Franky neck bolts in the active form only, no electrode part and no green body colour", () => {
    for (const form of FORMS) {
      expect(FRANKY_PARTS[form].some((p: Part) => /electrode/i.test(p.name))).toBe(false);
      expect(FRANKY_PARTS[form].some((p: Part) => /bolt/i.test(p.name))).toBe(form === "active");
    }
    expect(greenDominant(palette.franky)).toBe(false);
    // 2D sprite fills: palette colours and any literal colour in the sprite file.
    const sprites = readFileSync("game/render/monster-sprites.ts", "utf8");
    for (const c of colourLiterals(sprites)) expect(greenDominant(c), c).toBe(false);
    // 3D part list: skin colours (everything except the lime eyes) must not be green.
    for (const form of FORMS) {
      for (const p of FRANKY_PARTS[form]) {
        if (!p.bloom && !/^eye/.test(p.name)) expect(greenDominant(p.colour), `${form}.${p.name}`).toBe(false);
      }
    }
  });

  it("gives Drac no widow's-peak or hairline part", () => {
    for (const form of FORMS) {
      expect(DRAC_PARTS[form].some((p: Part) => /widow|hairline/i.test(p.name))).toBe(false);
    }
  });
});
