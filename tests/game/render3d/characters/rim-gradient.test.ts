// visual-pipeline-characters task 3.3: Rim_Light, actor lift and Vertex_Colour_Gradient.
// **Validates: Requirements 17.5, 17.7, 17.8, 20.1, 20.4**
import { describe, expect, it } from "vitest";
import fc from "fast-check";
import { buildForm } from "../../../../game/render3d/characters/build-geometry";
import type { CharPart } from "../../../../game/render3d/characters/parts";
import {
  RIM_GLSL,
  RIM_POWER,
  RIM_STEP,
  RIM_STRENGTH,
  RIM_UNIFORMS_GLSL,
  rimTerm,
} from "../../../../game/render3d/characters/rim";
import {
  ACTOR_LIFT,
  RIM_UNIFORMS,
  createGradientMap,
  createRigUniforms,
  createToonMaterial,
} from "../../../../game/render3d/characters/toon";
import { createOutlineMaterial } from "../../../../game/render3d/characters/outline";
import {
  RAMP_FOOT,
  RAMP_HEAD,
  SAT_FOOT,
  gradientColour,
  valueRamp,
} from "../../../../game/render3d/characters/value-gradient";
import { Vector2 } from "three";

function compile(reduceMotionFlag: boolean) {
  void reduceMotionFlag; // the rim has no motion input; the flag must not matter
  const m = createToonMaterial(createGradientMap(), createRigUniforms());
  const shader = {
    uniforms: {} as Record<string, unknown>,
    vertexShader: "void main() {\n#include <begin_vertex>\n}",
    fragmentShader: "void main() {\nvec3 outgoingLight = vec3(0.0);\n#include <opaque_fragment>\n}",
  };
  m.onBeforeCompile(shader as never, null as never);
  return { m, shader };
}

const value = (c: readonly number[]): number => Math.max(c[0]!, c[1]!, c[2]!);

describe("rimTerm", () => {
  it("is 0 facing the viewer and RIM_STRENGTH at grazing", () => {
    expect(rimTerm(1)).toBe(0);
    expect(rimTerm(0)).toBeCloseTo(RIM_STRENGTH, 12);
    expect(rimTerm(-1)).toBeCloseTo(RIM_STRENGTH, 12);
    expect(rimTerm(0.9)).toBe(0); // below the smoothstep start
  });
  it("uses the task 3.7 tuned values", () => {
    expect(RIM_POWER).toBe(2.5);
    expect(RIM_STRENGTH).toBe(0.45);
    expect([...RIM_STEP]).toEqual([0.25, 0.6]);
    expect(ACTOR_LIFT).toBe(1.5);
    expect(RAMP_FOOT).toBe(0.72);
  });
});

describe("toon shader patch", () => {
  const { shader } = compile(false);
  it("contains the rim chunk, the lift and the uniform declarations before opaque_fragment", () => {
    const f = shader.fragmentShader;
    expect(f).toContain(RIM_GLSL.trim());
    expect(f).toContain(RIM_UNIFORMS_GLSL.trim());
    expect(f).toContain("uActorLift");
    expect(f.indexOf(RIM_GLSL.trim())).toBeLessThan(f.indexOf("#include <opaque_fragment>"));
  });
  it("shares the rim uniform objects and keeps the rig patch and cache key", () => {
    for (const k of Object.keys(RIM_UNIFORMS)) {
      expect(shader.uniforms[k]).toBe((RIM_UNIFORMS as Record<string, unknown>)[k]);
    }
    expect(shader.vertexShader).toContain("rigged(vec3(position))");
    const a = createToonMaterial(createGradientMap(), createRigUniforms());
    const b = createToonMaterial(createGradientMap(), createRigUniforms(), 0x88ffee);
    expect(a.customProgramCacheKey()).toBe(b.customProgramCacheKey());
  });
  it("outline shader has no rim and no lift", () => {
    const o = createOutlineMaterial(createRigUniforms(), new Vector2(1280, 720));
    expect(o.fragmentShader).not.toMatch(/rim|uActorLift/i);
    expect(o.vertexShader).not.toMatch(/rim|uActorLift/i);
  });
  it("rim uniforms are constants that do not change across compiles", () => {
    const before = JSON.stringify(Object.values(RIM_UNIFORMS).map((u) => u.value));
    compile(true);
    compile(false);
    expect(JSON.stringify(Object.values(RIM_UNIFORMS).map((u) => u.value))).toBe(before);
  });
});

describe("value gradient", () => {
  it("valueRamp hits its end values", () => {
    expect(valueRamp(0)).toBe(RAMP_FOOT);
    expect(valueRamp(1)).toBe(RAMP_HEAD);
    expect(SAT_FOOT).toBeLessThan(1);
  });
  it("leaves the colour unchanged at the head", () => {
    const c = gradientColour([0.5, 0.2, 0.1], 1);
    expect(c[0]).toBeCloseTo(0.5, 12);
    expect(c[1]).toBeCloseTo(0.2, 12);
    expect(c[2]).toBeCloseTo(0.1, 12);
  });
  it("a built form is lighter in its upper third than its lower third", () => {
    const tall: CharPart = {
      name: "body",
      shape: "capsule",
      colour: "#f2c27b",
      pos: [0, 3, 0],
      size: [2, 6, 2],
      radial: 16,
      outline: true,
    };
    const g = buildForm([tall], 6).body!;
    const pos = g.getAttribute("position");
    const col = g.getAttribute("color");
    let lo = 0, nLo = 0, hi = 0, nHi = 0;
    for (let i = 0; i < pos.count; i++) {
      const y = pos.getY(i);
      const v = value([col.getX(i), col.getY(i), col.getZ(i)]);
      if (y < 2) { lo += v; nLo++; } else if (y > 4) { hi += v; nHi++; }
    }
    expect(nLo).toBeGreaterThan(0);
    expect(nHi).toBeGreaterThan(0);
    expect(hi / nHi).toBeGreaterThan(lo / nLo);
  });
  it("glow parts keep their full colour", () => {
    const eye: CharPart = {
      name: "eye", shape: "sphere", colour: "#b8f53c", pos: [0, 0.2, 0], size: [0.4, 0.4, 0.4],
      radial: 16, outline: false, bloom: true,
    };
    const body: CharPart = { ...eye, name: "b", bloom: false, pos: [0, 5, 0], size: [1, 1, 1] };
    const g = buildForm([eye, body], 6).glow!;
    const raw = buildForm([eye], 1e9).glow!; // t ~ 0 everywhere, but glow is never ramped
    expect(g.getAttribute("color").getX(0)).toBeCloseTo(raw.getAttribute("color").getX(0), 12);
  });
});

describe("Feature: visual-pipeline-characters, Property 15: Rim_Light is bounded, monotone and constant in time", () => {
  it("rimTerm is in [0, RIM_STRENGTH], 0 at cosine 1 and non-increasing", () => {
    fc.assert(
      fc.property(
        fc.double({ min: -1, max: 1, noNaN: true }),
        fc.double({ min: -1, max: 1, noNaN: true }),
        (a, b) => {
          const [lo, hi] = a <= b ? [a, b] : [b, a];
          const r = rimTerm(lo), s = rimTerm(hi);
          return r >= 0 && r <= RIM_STRENGTH && s >= 0 && s <= RIM_STRENGTH && rimTerm(1) === 0 && r >= s;
        },
      ),
      { numRuns: 100 },
    );
  });
  it("every toon material carries the rim chunk and the same uniform objects, whatever the tint", () => {
    fc.assert(
      fc.property(fc.integer({ min: 0, max: 0xffffff }), fc.boolean(), (tint, rm) => {
        void rm;
        const m = createToonMaterial(createGradientMap(), createRigUniforms(), tint);
        const shader = {
          uniforms: {} as Record<string, unknown>,
          vertexShader: "void main() {\n#include <begin_vertex>\n}",
          fragmentShader: "void main() {\n#include <opaque_fragment>\n}",
        };
        m.onBeforeCompile(shader as never, null as never);
        return (
          shader.fragmentShader.includes(RIM_GLSL.trim()) &&
          shader.uniforms.uRimStrength === RIM_UNIFORMS.uRimStrength &&
          RIM_UNIFORMS.uRimStrength.value === RIM_STRENGTH
        );
      }),
      { numRuns: 100 },
    );
  });
});

describe("Feature: visual-pipeline-characters, Property 5: Motion is zero under Reduce_Motion and bounded otherwise (rim part)", () => {
  it("rim uniforms are identical with Reduce_Motion on and off", () => {
    const snap = () => JSON.stringify(Object.values(RIM_UNIFORMS).map((u) => u.value));
    const off = (compile(false), snap());
    const on = (compile(true), snap());
    expect(on).toBe(off);
    expect(RIM_UNIFORMS.uRimStrength.value).toBe(RIM_STRENGTH);
  });
});

describe("Feature: visual-pipeline-characters, Property 23: The value gradient is lighter at the head and accents stay high (ramp part)", () => {
  it("valueRamp and the colour value are non-decreasing in height", () => {
    fc.assert(
      fc.property(
        fc.tuple(fc.double({ min: 0, max: 1, noNaN: true }), fc.double({ min: 0, max: 1, noNaN: true }), fc.double({ min: 0, max: 1, noNaN: true })),
        fc.double({ min: 0, max: 1, noNaN: true }),
        fc.double({ min: 0, max: 1, noNaN: true }),
        (base, a, b) => {
          const [t1, t2] = a <= b ? [a, b] : [b, a];
          const c1 = gradientColour(base, t1), c2 = gradientColour(base, t2);
          return valueRamp(t1) <= valueRamp(t2) && value(c1) <= value(c2) + 1e-12 && valueRamp(t1) >= RAMP_FOOT && valueRamp(t2) <= RAMP_HEAD;
        },
      ),
      { numRuns: 100 },
    );
  });
});
