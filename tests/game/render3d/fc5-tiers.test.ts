// characters-feel-world task 9.6 (Requirements 32.12 to 32.14): FC5 of every monster at every tier and position.
// **Validates: Requirements 32.12, 32.13, 32.14**
// Each monster stands on six junctions from pickActorJunctions(maze, 8) (rotating the five actors over the picks) on the
// Gaslamp scene and two synthetic mazes, at 1536x864 and 1920x1080, at High, Medium and Low (tests/support/fc5-model.ts).
// The model does not reproduce the gate D-R Medium-only dips (fc5-model.ts, MEDIUM_BLOOM_HALO), so per the task's
// fallback: the >= 3.0 assertion runs on Gaslamp, and on every maze the Medium/Low boost must raise each sample.
// Task 11.2 (Req 34.14): Medium carries a bloom-halo term (0.4) and Mummie's Medium outline mix is 1. The model shows
// the direction (halo lowers Medium, the pale outline raises Mummie) but not the browser 2.69 dip, which depends on lit
// windows the CPU frame lacks. The orchestrator's browser frame check confirms it.
// The synthetic blocks put bright roofs inside the 12 px ring and fail at every tier, High included (report only).
// Task 12.2: every row here uses the legacy model (measureFc5 model "legacy"). The calibrated model, fitted to the
// browser gates D-F2 and D-F3, is asserted in fc5-calibrated.test.ts.
import { describe, expect, it } from "vitest";
import { pickActorJunctions } from "../../../game/render3d/frame-check/actor-spots";
import { HIGH_BOOST, TIER_BOOST } from "../../../game/render3d/characters/tier-boost";
import type { QualityTier } from "../../../game/render3d/quality/tier-selector";
import type { Maze } from "../../../maze/types";
import { gradeColour, luminance } from "../../../game/render3d/pipeline/grade";
import { actorLuminance, FC5_MIN_RATIO, frameLuminance, measureFc5, MEDIUM_BLOOM_HALO, type Fc5Sample } from "../../support/fc5-model";
import { gaslampAvailable, gaslampMaze } from "../../support/gaslamp";
import { gaslampCity } from "../../support/gaslamp-city";
import { buildFrame, type ActorName, type Cell } from "../../support/readability-frame";
import { buildSyntheticMaze } from "../../support/synthetic-maze";

const TIERS: readonly QualityTier[] = ["high", "medium", "low"];
const SIZES = [{ width: 1536, height: 864 }, { width: 1920, height: 1080 }];
const NAMES: readonly ActorName[] = ["woody", "wolfy", "drac", "mummie", "franky"];
const MONSTERS = NAMES.slice(1);
const SPOTS = 6;
/** WOLFY_MIN_CONTRAST. */
const WOLFY_FLOOR = 3.1;

/** `s` with the tier's boost, `base` the same frame and ring with the High (unboosted) actor values. */
type Row = { maze: string; size: string; tier: QualityTier; name: ActorName; spot: number; s: Fc5Sample; base: Fc5Sample; legacy: Fc5Sample; cal: Fc5Sample | null };

function cellOf(maze: Maze, id: number): Cell {
  const j = maze.junctions.find((q) => q.id === id)!;
  return { kind: "junction", position: { kind: "junction", junctionId: id }, x: j.x, y: j.y };
}

function collect(): Row[] {
  const mazes: [string, Maze, ReturnType<typeof gaslampCity> | undefined][] = [
    ["synthetic-A", buildSyntheticMaze({ cols: 5, rows: 5, spacing: 70, seed: 11 }), undefined],
    ["synthetic-B", buildSyntheticMaze({ cols: 6, rows: 4, spacing: 60, seed: 29 }), undefined],
  ];
  if (gaslampAvailable && gaslampMaze) mazes.unshift(["gaslamp", gaslampMaze, gaslampCity(gaslampMaze)]);
  const rows: Row[] = [];
  for (const [label, maze, city] of mazes) {
    const ids = pickActorJunctions(maze, 8);
    for (let r = 0; r < SPOTS; r++) {
      const cells = Object.fromEntries(NAMES.map((n, a) => [n, cellOf(maze, ids[(r + a) % ids.length]!)])) as Record<ActorName, Cell>;
      for (const size of SIZES) {
        const frame = buildFrame(maze, size, cells, city);
        for (const tier of TIERS) {
          const boost = TIER_BOOST[tier];
          const ground = frameLuminance(frame, tier);
          const body = actorLuminance(frame, boost);
          const plain = tier === "high" ? body : actorLuminance(frame, HIGH_BOOST);
          for (const name of MONSTERS) {
            // Task 12.2: these rows use the legacy (pre-calibration) model on purpose; the calibrated model is asserted in
            // fc5-calibrated.test.ts at the browser's own actorsOut placement.
            const s = measureFc5(frame, tier, name, boost, ground, body, true, "legacy");
            const base = measureFc5(frame, tier, name, HIGH_BOOST, ground, plain, true, "legacy");
            const legacy = measureFc5(frame, tier, name, boost, ground, body, false, "legacy");
            // Task 12.3: the calibrated model for Gaslamp Medium Mummie (the assertion pending from 12.2).
            const cal = label === "gaslamp" && tier === "medium" && name === "mummie" ? measureFc5(frame, tier, name, boost, ground, body, true, "calibrated") : null;
            if (s && base && legacy) rows.push({ maze: label, size: `${size.width}x${size.height}`, tier, name, spot: r, s, base, legacy, cal });
          }
        }
      }
    }
  }
  return rows;
}

describe("FC5 of the monsters per tier and position (CPU model)", () => {
  const rows = collect();

  it("samples at least 6 positions per monster at every tier", () => {
    for (const tier of TIERS) {
      for (const name of MONSTERS) {
        const spots = new Set(rows.filter((r) => r.tier === tier && r.name === name).map((r) => `${r.maze}/${r.spot}`));
        expect(spots.size, `${name} ${tier}`).toBeGreaterThanOrEqual(6);
      }
    }
  });

  it("reports the minimum ratio per monster and tier", () => {
    for (const maze of [...new Set(rows.map((r) => r.maze))]) {
      for (const pick of ["base", "legacy", "s"] as const) {
        const line = TIERS.map((t) => `${t}: ${MONSTERS.map((n) => {
          const v = rows.filter((r) => r.maze === maze && r.tier === t && r.name === n);
          return `${n} ${Math.min(...v.map((r) => r[pick].ratio)).toFixed(2)}`;
        }).join(" ")}`);
        console.info(`F4 FC5 MODEL min ratio ${maze} ${pick === "s" ? "after (faces in ID frame)" : pick === "legacy" ? "gate D-F (faces hidden in ID frame)" : "before boost"} | ${line.join(" | ")}`);
      }
    }
    expect(rows.length).toBeGreaterThan(0);
  });

  // Gate D-R reference (browser): the model does not reproduce the Medium-only dips (see the task 9.6 report), so the
  // pass/fail assertion runs on the Gaslamp stage only, and the synthetic mazes are a report and a monotonic guard.
  it.skipIf(!gaslampAvailable).each(TIERS)(
    "Gaslamp, tier %s: every monster at every sampled position reads at least 3.0 (Wolfy 3.1) and above the ring's 95th percentile",
    (tier) => {
      const bad = rows
        .filter((r) => r.maze === "gaslamp" && r.tier === tier)
        .filter((r) => !r.s.pass || (r.name === "wolfy" && r.s.ratio < WOLFY_FLOOR))
        .map((r) => `${r.name} ${r.size} spot ${r.spot}: ratio ${r.s.ratio.toFixed(2)} actor ${r.s.actorMean.toFixed(3)} ring ${r.s.ringMean.toFixed(3)} p95 ${r.s.ringP95.toFixed(3)}`);
      expect(bad).toEqual([]);
    },
  );

  it.each(["medium", "low"] as const)("tier %s: the boost raises FC5 at every sample of every maze (never lowers it)", (tier) => {
    const worse = rows
      .filter((r) => r.tier === tier && !(r.s.ratio > r.base.ratio))
      .map((r) => `${r.name} ${r.maze} ${r.size} spot ${r.spot}: ${r.base.ratio.toFixed(3)} -> ${r.s.ratio.toFixed(3)}`);
    expect(worse).toEqual([]);
  });

  // Task 10.2: the gate D-F direction. Face pixels left out of the actor class in the ID frame can only raise the ring.
  it.each(TIERS)("tier %s: hiding the faces from the ID frame never raises FC5 (gate D-F direction)", (tier) => {
    const worse = rows.filter((r) => r.tier === tier && r.legacy.ratio > r.s.ratio + 1e-9);
    expect(worse.map((r) => `${r.name} ${r.maze} ${r.size} spot ${r.spot}`)).toEqual([]);
  });

  // Task 11.2 asserted "Gaslamp, Medium Mummie: at least 3.0 at every sample" on the legacy model. Task 12.2 calibrated
  // the model against browser gate D-F3, and the calibrated model puts the shipped configuration at 2.5 to 2.8, as the
  // browser does, so that assertion is false for the shipped configuration and is pending task 12.3 (the fix). It is not
  // weakened: 12.3 re-adds it on the calibrated model with the 3.3 margin (fc5-calibrated.test.ts).
  it.skipIf(!gaslampAvailable)("Gaslamp, Medium Mummie (calibrated model, task 12.3 fix): at least 3.3 at every sample and viewport", () => {
    const m = rows.filter((r) => r.maze === "gaslamp" && r.tier === "medium" && r.name === "mummie");
    expect(new Set(m.map((r) => r.size)).size).toBe(2);
    const bad = m.filter((r) => !r.cal || r.cal.ratio < 3.3).map((r) => `${r.size} spot ${r.spot}: ${r.cal?.ratio.toFixed(2)}`);
    console.info(`F4 FC5 CALIBRATED Gaslamp Medium Mummie, six rotated spots | ${m.map((r) => `${r.size} ${r.spot} ${r.cal?.ratio.toFixed(2)}`).join(" | ")}`);
    expect(bad).toEqual([]);
  });
  it.skipIf(!gaslampAvailable)("Gaslamp, Medium Mummie on the legacy model: still at least 3.0 (the model gap task 12.2 measured)", () => {
    const m = rows.filter((r) => r.maze === "gaslamp" && r.tier === "medium" && r.name === "mummie");
    expect(new Set(m.map((r) => r.size)).size).toBe(2);
    for (const r of m) expect(r.s.ratio, `spot ${r.spot} ${r.size}`).toBeGreaterThanOrEqual(FC5_MIN_RATIO);
  });

  it("the Medium bloom halo lowers Medium below Low for the same boost on Gaslamp (direction of the browser dip)", () => {
    expect(MEDIUM_BLOOM_HALO).toBeGreaterThan(0);
    const lowest = (tier: QualityTier, n: ActorName): number => Math.min(...rows.filter((r) => r.maze === "gaslamp" && r.tier === tier && r.name === n).map((r) => r.base.ratio));
    if (!gaslampAvailable) return;
    for (const n of MONSTERS) expect(lowest("medium", n), n).toBeLessThan(lowest("low", n));
  });

  it("the grade pass costs a bone-white pixel under 12% of its luminance (suspect checked, not the cause)", () => {
    const pale: [number, number, number] = [0.93, 0.9, 0.82];
    const loss = 1 - luminance(gradeColour(pale)) / luminance(pale);
    console.info(`F3.2 grade clamp loss on a pale pixel: ${(loss * 100).toFixed(2)}%`);
    expect(loss).toBeLessThan(0.12);
  });

  it("High is unboosted: its samples equal the base samples", () => {
    for (const r of rows.filter((q) => q.tier === "high")) expect(r.s.ratio).toBe(r.base.ratio);
  });
}, 600_000);
