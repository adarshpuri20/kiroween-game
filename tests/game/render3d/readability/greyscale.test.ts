// Greyscale_Test (visual-pipeline-characters task 6.5, Requirement 18, Property 21 per-Actor part).
// Renders the Gaslamp Stage at 1536x864 on the CPU (tests/support/readability-frame.ts), once per Actor, cell kind
// and variant, and measures the Luminance_Ratio of the subject Actor against its Ground_Ring at High, Medium, Low.
// Samples: 5 Actors x {junction, straight} x 3 tiers = 30 required samples (variant 0), plus a second seeded pair
// of cells per Actor (variant 1) for the property run. Pickups, other Actors and Lamp_Pool pixels are excluded from
// every ring by the `ENV`-id test of groundRing; the baked pool light stays in the ring.
//
// Not modelled by the frame (see the header of readability-frame.ts): the outline hull, the Actor_Disc, fog, lit
// windows, the neon strip glow spill and bloom, the sky dome and SMAA. The Actor_Disc and the outline would
// add a halo around the Actor, so leaving them out is the stricter case for the ratio only where the disc is
// lighter than asphalt, and neutral otherwise; fog is thin over a single stage view and bloom spill would raise
// the ring, so none of these items is used to pass the check.
// The 3:1 threshold and the 0.30 mean-luminance floor are the requirement values and are never lowered here.
import { describe, expect, it } from "vitest";
import {
  ACTOR_NAMES, buildFrame, frameLuminance, measureActor, placeActors, type ActorMeasure, type ActorName, type CellKind, type Frame,
} from "../../../support/readability-frame";
import { gaslampAvailable, gaslampMaze, gaslampName } from "../../../support/gaslamp";
import { gaslampBuildings, gaslampBuildingsAvailable, gaslampBuildingsName } from "../../../support/gaslamp-buildings";
import { validateCity, type CityInput } from "../../../../game/render3d/city/loader";
import type { QualityTier } from "../../../../game/render3d/quality/tier-selector";

const SIZE = { width: 1536, height: 864 };
const SIZE_FHD = { width: 1920, height: 1080 };
const TIERS: readonly QualityTier[] = ["high", "medium", "low"];
const KINDS: readonly CellKind[] = ["junction", "straight"];
export const MIN_RATIO = 3;
export const MIN_ACTOR_LUMINANCE = 0.3;

/** Failure message for one sample, or null when it passes. Names the Actor, the cell kind, the tier and the ratio. */
export function sampleFailure(name: string, kind: string, tier: string, m: ActorMeasure): string | null {
  const where = `${name} at ${kind}, tier ${tier}`;
  if (!(m.actorPixels > 0) || !(m.ringPixels > 0)) return `${where}: no pixels (actor ${m.actorPixels}, ring ${m.ringPixels})`;
  if (!(m.ratio >= MIN_RATIO)) return `${where}: ratio ${m.ratio.toFixed(2)} < ${MIN_RATIO}`;
  if (!(m.actorMean > m.ringMean)) return `${where}: actor ${m.actorMean.toFixed(3)} not lighter than ring ${m.ringMean.toFixed(3)}`;
  if (!(m.actorMean >= MIN_ACTOR_LUMINANCE)) return `${where}: mean luminance ${m.actorMean.toFixed(3)} < ${MIN_ACTOR_LUMINANCE}`;
  return null;
}

function runVariant(variant: number, size = SIZE, city?: CityInput): string[] {
  const failures: string[] = [];
  for (const name of ACTOR_NAMES) {
    for (const kind of KINDS) {
      const frame: Frame = buildFrame(gaslampMaze!, size, placeActors(gaslampMaze!, name as ActorName, kind, variant), city);
      for (const tier of TIERS) {
        const msg = sampleFailure(name[0]!.toUpperCase() + name.slice(1), kind, tier, measureActor(frame, tier, name, frameLuminance(frame, tier)));
        if (msg) failures.push(msg);
      }
    }
  }
  return failures;
}

describe("Greyscale_Test sample check", () => {
  const ok: ActorMeasure = { actorMean: 0.5, ringMean: 0.05, ratio: 5.5, ringPixels: 100, actorPixels: 100 };

  it("passes a bright Actor", () => {
    expect(sampleFailure("Drac", "junction", "medium", ok)).toBeNull();
  });

  it("fails a deliberately dim Actor and names the Actor, kind, tier and ratio", () => {
    const dim: ActorMeasure = { ...ok, actorMean: 0.2, ringMean: 0.04, ratio: (0.2 + 0.05) / (0.04 + 0.05) };
    expect(sampleFailure("Drac", "junction", "medium", dim)).toBe("Drac at junction, tier medium: ratio 2.78 < 3");
  });

  it("fails an Actor that is darker than its ring, and one under the 0.30 floor", () => {
    expect(sampleFailure("Wolfy", "straight", "low", { ...ok, actorMean: 0.1, ringMean: 0.4, ratio: 0.33 })).toContain("ratio");
    expect(sampleFailure("Wolfy", "straight", "low", { ...ok, actorMean: 0.29, ringMean: 0.0, ratio: 3.4 })).toContain("mean luminance");
  });
});

describe(gaslampName("Greyscale_Test at 1536x864 on the Gaslamp Stage"), () => {
  it.skipIf(!gaslampAvailable)("every Actor reads at least 3:1 against its ground ring at every tier (30 samples)", () => {
    expect(runVariant(0)).toEqual([]);
  }, 300_000);

  it.skipIf(!gaslampAvailable)("at 1920x1080 on synthetic footprints every Actor reads at least 3:1 at every tier (30 samples)", () => {
    expect(runVariant(0, SIZE_FHD)).toEqual([]);
  }, 300_000);

  it.skipIf(!gaslampAvailable || !gaslampBuildingsAvailable)(
    gaslampBuildingsName("with the real Gaslamp buildings: every Actor reads at least 3:1 at 1536x864 and 1920x1080 (60 samples)"),
    () => {
      const city = validateCity(gaslampBuildings!, gaslampMaze!);
      expect(city).not.toBeNull();
      expect(city!.buildings.length).toBeGreaterThan(0);
      expect(runVariant(0, SIZE, city!)).toEqual([]);
      expect(runVariant(0, SIZE_FHD, city!)).toEqual([]);
    },
    600_000,
  );

  it.skipIf(!gaslampAvailable)(
    "Feature: visual-pipeline-characters, Property 21: the second seeded pair of cells also reads at least 3:1 (30 samples)",
    () => {
      expect(runVariant(1)).toEqual([]);
    },
    300_000,
  );
});
