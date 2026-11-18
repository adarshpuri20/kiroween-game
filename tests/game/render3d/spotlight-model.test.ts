import fc from "fast-check";
import { describe, expect, it } from "vitest";
import type { WolfyForm } from "../../../game/render3d/actors";
import {
  discPulse, DRAC_DISC_COLOUR, FRANKY_DISC_COLOUR, FRIGHTENED_DISC_COLOUR, MUMMIE_DISC_COLOUR, WOLFY_DISC_COLOUR,
  WOODY_DISC_COLOUR,
} from "../../../game/render3d/readability";
import {
  DEN_DIM, MONSTER_POOL_GAIN, POOL_EDGE_CLEARANCE_M, POOL_RING_MIN_M, POOL_SCALE, spotlightFor, type SpotlightActor, type SpotlightInput,
} from "../../../game/render3d/spotlight-model";
import { propConfig } from "../../support/prop-config";

const FAR = (): number => 1000;
const ACTORS: SpotlightActor[] = ["woody", "wolfy", "drac", "mummie", "franky"];
const FORMS: WolfyForm[] = ["active", "frightened", "frightenedFlash", "den"];
const SIGNATURE: Record<SpotlightActor, string> = {
  woody: WOODY_DISC_COLOUR, wolfy: WOLFY_DISC_COLOUR, drac: DRAC_DISC_COLOUR,
  mummie: MUMMIE_DISC_COLOUR, franky: FRANKY_DISC_COLOUR,
};

const inputArb = fc.record({
  actor: fc.constantFrom(...ACTORS),
  form: fc.constantFrom(...FORMS),
  den: fc.boolean(),
  x: fc.double({ min: -500, max: 500, noNaN: true }),
  z: fc.double({ min: -500, max: 500, noNaN: true }),
  discDiameter: fc.double({ min: 1, max: 25, noNaN: true }),
  tick: fc.integer({ min: 0, max: 100000 }),
  reduceMotion: fc.boolean(),
});

const base: SpotlightInput = {
  actor: "drac", form: "active", den: false, x: 0, z: 0, discDiameter: 10, tick: 7, reduceMotion: false,
};

describe("spotlightFor", () => {
  it("uses the signature colour and scales the disc by 1.8 (or adds the minimum ring)", () => {
    for (const a of ACTORS) {
      const out = spotlightFor({ ...base, actor: a }, FAR);
      expect(out.colour).toBe(SIGNATURE[a]);
      expect(out.diameter).toBeCloseTo(Math.max(10 * POOL_SCALE, 10 + 2 * POOL_RING_MIN_M), 9);
    }
  });

  it("is cyan for frightened monsters and never for Woody", () => {
    expect(spotlightFor({ ...base, form: "frightened" }, FAR).colour).toBe(FRIGHTENED_DISC_COLOUR);
    expect(spotlightFor({ ...base, form: "frightenedFlash" }, FAR).colour).toBe(FRIGHTENED_DISC_COLOUR);
    expect(spotlightFor({ ...base, actor: "woody", form: "frightened" }, FAR).colour).toBe(WOODY_DISC_COLOUR);
  });

  it("dims in the den and is static under Reduce_Motion", () => {
    expect(spotlightFor({ ...base, den: true, reduceMotion: true }, FAR).intensity).toBeCloseTo(DEN_DIM * MONSTER_POOL_GAIN, 12);
    expect(spotlightFor({ ...base, reduceMotion: true }, FAR).intensity).toBe(MONSTER_POOL_GAIN);
  });

  it("brightens monster pools only; Woody's pool is unchanged (Req 8)", () => {
    expect(MONSTER_POOL_GAIN).toBeGreaterThan(1);
    expect(spotlightFor({ ...base, actor: "woody", reduceMotion: true }, FAR).intensity).toBe(1);
    expect(spotlightFor({ ...base, actor: "wolfy", reduceMotion: true }, FAR).intensity).toBe(MONSTER_POOL_GAIN);
  });

  it("shrinks to stay inside the slab, and is zero at the edge", () => {
    expect(spotlightFor(base, () => POOL_EDGE_CLEARANCE_M + 5).diameter).toBeCloseTo(10, 9);
    expect(spotlightFor(base, () => 3).diameter).toBe(0);
  });

  it("keeps a minimum ring width around small discs", () => {
    const out = spotlightFor({ ...base, discDiameter: 4 }, FAR);
    expect(out.diameter).toBeCloseTo(4 + 2 * POOL_RING_MIN_M, 9);
  });

  // Feature: visual-gothic-tracking, Property 17: Spotlight model
  it("Property 17: colour, dimming, pulse and slab limit hold", () => {
    fc.assert(
      fc.property(inputArb, fc.double({ min: -50, max: 100, noNaN: true }), (i, dist) => {
        const out = spotlightFor(i, () => dist);
        const frightened = i.actor !== "woody" && (i.form === "frightened" || i.form === "frightenedFlash");
        expect(out.colour).toBe(frightened ? FRIGHTENED_DISC_COLOUR : SIGNATURE[i.actor]);
        const gain = i.actor === "woody" ? 1 : MONSTER_POOL_GAIN;
        expect(out.intensity).toBe((i.den ? DEN_DIM : 1) * gain * discPulse(i.tick, i.reduceMotion));
        if (i.reduceMotion) expect(out.intensity).toBe((i.den ? DEN_DIM : 1) * gain);
        expect(out.diameter).toBeGreaterThanOrEqual(0);
        expect(out.diameter).toBeLessThanOrEqual(
          Math.max(POOL_SCALE * i.discDiameter, i.discDiameter + 2 * POOL_RING_MIN_M) + 1e-9,
        );
        expect(out.diameter / 2).toBeLessThanOrEqual(Math.max(0, dist - POOL_EDGE_CLEARANCE_M) + 1e-9);
      }),
      propConfig("Property 17"),
    );
  });

  // Feature: visual-gothic-tracking, Property 15: spotlightFor leaves inputs unchanged
  it("Property 15: does not mutate its input and is deterministic", () => {
    fc.assert(
      fc.property(inputArb, (i) => {
        const copy = JSON.stringify(i);
        const a = spotlightFor(i, FAR);
        expect(JSON.stringify(i)).toBe(copy);
        expect(spotlightFor(i, FAR)).toEqual(a);
      }),
      propConfig("Property 15 spotlight"),
    );
  });
});
