// characters-feel-world task 9.4 (orchestrator decision): the actors' faces are told apart by art and colour, because the
// silhouette limits are measured on body parts only. Every pair of the five normal-variant face tiles (atlas cell, 128 px
// downsampled to 48 px) is compared with two alpha-weighted measures (definitions in tests/support/face-distinct.ts):
//   colour: Euclidean distance between mean linear-RGB colours (0..sqrt 3)
//   pattern: mean absolute difference of the 8 x 8 linear-luminance grids, transparent = black (0..1)
// A pair passes if EITHER measure clears its threshold. Sources: all five painted PNGs (Wolfy, Drac, Mummie from
// assets-src/faces/*_neo.png; Woody and Franky from assets-src/faces/neo/, task 16.1).
// **Validates: Requirements 32.5, 32.7**
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { CELL_SIZE } from "../../../../game/render3d/characters/faces/face-layout";
import { rasteriseVectorFace } from "../../../../game/render3d/characters/faces/vector-face";
import { FACE_PEAK } from "../../../../game/render3d/characters/faces/face-material";
import { inverseAces } from "../../../../game/render3d/characters/faces/face-tonemap";
import { acesFilmic } from "../../../../game/render3d/pipeline/shading-model";
import { cellFromImage, colourDistance, meanColour, patternDistance, tileOf } from "../../../support/face-distinct";
import { decodePng, type Rgba } from "../../../support/png-decode";

const NAMES = ["Woody", "Wolfy", "Drac", "Mummie", "Franky"] as const;
// Painted source per actor index (task 16.1: Woody and Franky are painted too, under assets-src/faces/neo/).
const NEO: Record<number, string> = {
  0: "neo/woody.png", 1: "wolfy_neo.png", 2: "drac_neo.png", 3: "mummie_neo.png", 4: "neo/franky.png",
};

function cellOf(actor: number): Rgba {
  const file = NEO[actor];
  if (file !== undefined) {
    const url = new URL(`../../../../assets-src/faces/${file}`, import.meta.url);
    return cellFromImage(decodePng(new Uint8Array(readFileSync(fileURLToPath(url)))));
  }
  return { width: CELL_SIZE, height: CELL_SIZE, data: rasteriseVectorFace(actor, 0) };
}

// Task 16.1 (painted Woody and Franky), colour / pattern: Woody-Wolfy 0.8691/0.2472, Woody-Drac 0.6827/0.1900,
// Woody-Mummie 0.4060/0.1313, Woody-Franky 0.9142/0.2520, Wolfy-Franky 0.2204/0.0303, Drac-Franky 0.2716/0.0989,
// Mummie-Franky 0.5940/0.1557; the three pairs without Woody or Franky are unchanged. Wolfy-Franky now passes on
// pattern only (0.0303 against 0.03, margin 1.01x; colour 0.2204 is under 0.26). Thresholds are NOT lowered.
// Old values with the vector fallback faces (before 16.1): Woody-Wolfy 0.4527/0.1369, Woody-Drac 0.4236/0.0808, Woody-Mummie 0.0596/0.0965,
// Woody-Franky 0.7807/0.0972, Wolfy-Drac 0.3720/0.0798, Wolfy-Mummie 0.4988/0.1631, Wolfy-Franky 0.6837/0.0441,
// Drac-Mummie 0.4489/0.1172, Drac-Franky 0.3917/0.0615, Mummie-Franky 0.8058/0.1362.
// Thresholds are 0.7 x the smallest value that every pair needs from that measure: colour 0.26 (0.7 x 0.372, the smallest
// colour among the nine pairs other than Woody-Mummie, whose mean colours are close) and pattern 0.03 (0.7 x 0.0441,
// the smallest pattern distance). A pair passes if EITHER clears; all ten pass on pattern with a 1.47x margin, nine
// also on colour. Woody vs Wolfy must clear BOTH (margins 1.74x colour, 4.5x pattern).
export const COLOUR_MIN = 0.26;
export const PATTERN_MIN = 0.03;

const tiles = NAMES.map((_, k) => tileOf(cellOf(k)));
const pairs = NAMES.flatMap((a, i) => NAMES.slice(i + 1).map((b, j) => ({ a, b, i, j: i + 1 + j })));

describe("face distinctness (normal variant, 48 px tiles)", () => {
  const rows = pairs.map((p) => ({ ...p, colour: colourDistance(tiles[p.i]!, tiles[p.j]!), pattern: patternDistance(tiles[p.i]!, tiles[p.j]!) }));
  it("reports every pair", () => {
    for (const r of rows) console.info(`FACE PAIR ${r.a}-${r.b} colour ${r.colour.toFixed(4)} pattern ${r.pattern.toFixed(4)}`);
    expect(rows).toHaveLength(10);
  });
  it("is deterministic", () => {
    const again = NAMES.map((_, k) => tileOf(cellOf(k)));
    expect(again.map((t) => Array.from(t.data))).toEqual(tiles.map((t) => Array.from(t.data)));
  });
  it.each(rows)("$a vs $b differs clearly (colour or pattern)", ({ colour, pattern }) => {
    expect(colour >= COLOUR_MIN || pattern >= PATTERN_MIN).toBe(true);
  });
  // Task 10.3: the shader now draws inverseAces(painted) so the display curve returns the painted colour. The atlas cells
  // did not change; this checks the colour the player sees (mean linear colour through inverseAces then ACES, capped at
  // FACE_PEAK) is the atlas colour within 0.04 per channel and that every pair still clears the same thresholds.
  describe("displayed colours (after the tone-map compensation)", () => {
    const shown = tiles.map((t) => {
      const m = meanColour(t).map((v) => Math.min(FACE_PEAK, v)) as [number, number, number];
      return { m, d: acesFilmic(inverseAces(m)) };
    });
    it("the displayed mean colour equals the atlas mean colour within 0.04 per channel", () => {
      shown.forEach((s, k) => s.m.forEach((v, c) => expect(Math.abs(s.d[c]! - v), `${NAMES[k]} channel ${c}`).toBeLessThan(0.04)));
    });
    it.each(pairs)("$a vs $b: displayed colour distance, or the pattern distance, clears the thresholds", ({ a, b, i, j }) => {
      const p = shown[i]!.d, q = shown[j]!.d;
      const dist = Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]);
      const pattern = patternDistance(tiles[i]!, tiles[j]!);
      console.info(`FACE PAIR displayed ${a}-${b} colour ${dist.toFixed(4)} (atlas ${colourDistance(tiles[i]!, tiles[j]!).toFixed(4)}) pattern ${pattern.toFixed(4)}`);
      expect(dist >= COLOUR_MIN || pattern >= PATTERN_MIN).toBe(true);
    });
  });
  it("Woody vs Wolfy differs clearly (Wolfy must not look like Woody)", () => {
    const r = rows.find((x) => x.a === "Woody" && x.b === "Wolfy")!;
    expect(r.colour).toBeGreaterThanOrEqual(COLOUR_MIN);
    expect(r.pattern).toBeGreaterThanOrEqual(PATTERN_MIN);
  });
});
