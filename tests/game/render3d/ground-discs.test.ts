// Feature: render-3d-readability, Property 9: Ground discs
// **Validates: Requirements 4.5, 4.6, 4.7, 4.8, 4.9, 4.10, 4.11, 4.12, 9.10**
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import type { WolfyForm } from "../../../game/render3d/actors";
import { WOLFY, WOLFY_FRIGHTENED } from "../../../game/render3d/characters/wolfy";
import { WOODY_FOOTPRINT_M } from "../../../game/render3d/characters/woody";
import { monsterFootprint } from "../../../game/render3d/monster-rigs";
import { syntheticCity } from "../../support/synthetic-city";
import { createGroundDiscs, writeDisc } from "../../../game/render3d/ground-discs";
import {
  ACTOR_FOOTPRINT_CAP_M,
  ACTOR_RENDER_ORDER,
  DISC_RENDER_ORDER,
  DISC_SCALE,
  discColour,
  discDiameter,
  discPulse,
  footprintCapScale,
  FRIGHTENED_DISC_COLOUR,
  PICKUP_RENDER_ORDER,
  WOLFY_DISC_COLOUR,
  WOODY_DISC_COLOUR,
} from "../../../game/render3d/readability";
import { palette } from "../../../game/render/palette";
import { buildScene } from "../../../game/render3d/scene";
import { gaslampAvailable, gaslampMaze, gaslampName } from "../../support/gaslamp";
import { propConfig } from "../../support/prop-config";

const FORMS: WolfyForm[] = ["active", "frightened", "frightenedFlash", "den"];
const formArb = fc.constantFrom(...FORMS);

describe("ground discs", () => {
  it("Property 9: diameter = DISC_SCALE x footprint x model scale x actor scale", () => {
    fc.assert(
      fc.property(formArb, fc.double({ min: 1, max: 4.5, noNaN: true }), (form, scale) => {
        const m = monsterFootprint(0, form);
        expect(discDiameter(m, scale)).toBeCloseTo(DISC_SCALE * WOLFY.footprintM[form === "frightenedFlash" ? "frightened" : form] * scale, 9);
      }),
      propConfig(),
    );
    expect(discDiameter(WOODY_FOOTPRINT_M, 2)).toBeCloseTo(DISC_SCALE * WOODY_FOOTPRINT_M * 2, 9);
  });

  it("a capped actor gets a capped disc", () => {
    const m = monsterFootprint(0, "frightened");
    const scale = footprintCapScale(m);
    expect(discDiameter(m, scale)).toBeLessThanOrEqual(DISC_SCALE * Math.max(m, ACTOR_FOOTPRINT_CAP_M) + 1e-9);
  });

  it("Property 9: discColour depends only on the current form", () => {
    fc.assert(
      fc.property(fc.array(formArb, { minLength: 1, maxLength: 12 }), (forms) => {
        for (const f of forms) {
          const frightened = f === "frightened" || f === "frightenedFlash";
          expect(discColour("wolfy", f)).toBe(frightened ? palette.frightenedWolfy : "#ff4040");
          expect(discColour("woody", f)).toBe("#fff1d6");
        }
      }),
      propConfig(),
    );
    expect(discColour("wolfy", "frightened")).toBe(palette.frightenedWolfy);
    expect(discColour("wolfy", "active")).toBe("#ff4040");
    expect(discColour("monster", "active", "#123456")).toBe("#123456");
    expect(discColour("monster", "frightened", "#123456")).toBe(palette.frightenedWolfy);
  });

  it("colour constants are defined and exact", () => {
    expect(WOODY_DISC_COLOUR).toBe("#fff1d6");
    expect(WOLFY_DISC_COLOUR).toBe("#ff4040");
    expect(FRIGHTENED_DISC_COLOUR).toBe(palette.frightenedWolfy);
    for (const c of [WOODY_DISC_COLOUR, WOLFY_DISC_COLOUR, FRIGHTENED_DISC_COLOUR]) expect(c).toBeDefined();
  });

  it("Property 9: discPulse is exactly 1 under Reduce_Motion and varies otherwise", () => {
    fc.assert(fc.property(fc.integer({ min: 0, max: 100000 }), (t) => discPulse(t, true) === 1), propConfig());
    expect(discPulse(16, false)).not.toBe(1);
    expect(discPulse(0, false)).toBe(1);
  });

  it("the frightened shape cue is kept (squat sphere body, drooping ears, no glow eyes)", () => {
    const parts = WOLFY_FRIGHTENED;
    expect(parts.find((p) => p.name === "body")?.shape).toBe("sphere");
    expect(parts.find((p) => p.name === "earLeft")?.rot?.[0]).not.toBe(0);
    expect(parts.some((p) => p.bloom)).toBe(false);
    expect(WOLFY.heightM.frightened).toBeLessThan(WOLFY.heightM.active);
  });

  it("the disc mesh is unlit, depth-test off, opaque, at y 0.08, render order 10", () => {
    const discs = createGroundDiscs(2);
    const mat = discs.mesh.material as import("three").MeshBasicMaterial;
    expect(mat.depthTest).toBe(false);
    expect(mat.depthWrite).toBe(false);
    expect(mat.fog).toBe(false);
    expect(mat.transparent).toBe(false);
    expect(discs.mesh.renderOrder).toBe(DISC_RENDER_ORDER);
    expect((discs.mesh.geometry as import("three").CircleGeometry).parameters.segments).toBe(24);
    writeDisc(discs, 0, 3, 4, 10, "#ff4040");
    expect(discs.mesh.instanceMatrix.array[12]).toBeCloseTo(3);
    expect(discs.mesh.instanceMatrix.array[13]).toBeCloseTo(0.08);
    expect(discs.mesh.instanceMatrix.array[14]).toBeCloseTo(4);
  });

  it(gaslampName("render orders: buildings 0, disc 10, pickups 15, actors 20"), () => {
    expect([0, DISC_RENDER_ORDER, PICKUP_RENDER_ORDER, ACTOR_RENDER_ORDER]).toEqual([0, 10, 15, 20]);
    if (!gaslampAvailable || !gaslampMaze) return;
    const h = buildScene(gaslampMaze);
    const city = buildScene(gaslampMaze, syntheticCity(gaslampMaze));
    expect(city.walls?.renderOrder).toBe(0);
    expect(city.roofs?.renderOrder).toBe(0);
    expect(h.props.treats.mesh.renderOrder).toBe(15);
    expect(h.props.powerUps.mesh.renderOrder).toBe(15);
    for (const rig of [h.woody, h.wolfy]) {
      let n = 0;
      rig.root.traverse((o) => {
        if ((o as import("three").Mesh).isMesh) {
          n++;
          expect(o.renderOrder).toBe(20);
        }
      });
      expect(n).toBeGreaterThan(0);
    }
  });
});
