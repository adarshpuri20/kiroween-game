// visual-pipeline-characters task 3.1: geometry builder, toon material, outline.
// **Validates: Requirements 2.4, 7.1, 7.2, 7.3, 7.4, 7.7, 7.8, 20.5**
import { describe, expect, it } from "vitest";
import fc from "fast-check";
import { Vector2, Vector3 } from "three";
import type { BufferGeometry } from "three";
import { buildForm, triangleCount } from "../../../../game/render3d/characters/build-geometry";
import type { CharPart, CharShape } from "../../../../game/render3d/characters/parts";
import {
  GRADIENT_BANDS,
  RIGGED_GLSL,
  createGradientMap,
  createRigUniforms,
  createToonMaterial,
} from "../../../../game/render3d/characters/toon";
import {
  OUTLINE_PX,
  createOutlineMaterial,
  outlineClipOffset,
} from "../../../../game/render3d/characters/outline";

const LATHE: [number, number][] = [[0.05, 0], [0.5, 0.2], [0.4, 0.7], [0.05, 1]];

function part(shape: CharShape, over: Partial<CharPart> = {}): CharPart {
  return {
    name: shape,
    shape,
    colour: "#f2c27b",
    pos: [0, 1, 0],
    size: [2, 3, 2],
    radial: 16,
    outline: true,
    ...(shape === "lathe" ? { lathe: LATHE } : {}),
    ...over,
  };
}

function normalsAreUnit(g: BufferGeometry): boolean {
  const n = g.getAttribute("normal");
  for (let i = 0; i < n.count; i++) {
    const l = new Vector3().fromBufferAttribute(n, i).length();
    if (Math.abs(l - 1) > 1e-4) return false;
  }
  return true;
}

const SHAPES: CharShape[] = ["capsule", "sphere", "lathe", "roundedBox"];

describe("buildForm", () => {
  const form = [
    part("capsule"),
    part("sphere", { pos: [0, 3, 1], rig: { kind: 2, pivot: [0, -1] } }),
    part("lathe", { rig: { kind: 3, pivot: [0.5, 2] } }),
    part("roundedBox", { rig: { kind: -1, pivot: [1, 2] } }),
    part("sphere", { name: "eye", bloom: true, outline: false, colour: "#b8f53c", size: [0.4, 0.4, 0.4] }),
    part("sphere", { name: "nose", outline: false, size: [0.3, 0.3, 0.3] }),
  ];
  const g = buildForm(form);

  it("merges a form body into one draw group", () => {
    expect(g.body!.groups).toHaveLength(1);
    expect(g.body!.groups[0]!.count).toBe(g.body!.getIndex()!.count);
  });

  it("puts bloom parts in the glow geometry and leaves outline:false parts out of the hull", () => {
    expect(g.glow).not.toBeNull();
    expect(triangleCount(g.glow)).toBeGreaterThan(0);
    const solo = buildForm(form.filter((p) => p.outline && !p.bloom));
    expect(triangleCount(g.hull)).toBe(triangleCount(solo.hull));
    expect(triangleCount(g.hull)).toBe(triangleCount(solo.body));
    expect(triangleCount(g.body)).toBeGreaterThan(triangleCount(g.hull));
  });

  it("has unit normals on body, glow and hull", () => {
    for (const geo of [g.body!, g.glow!, g.hull!]) expect(normalsAreUnit(geo)).toBe(true);
  });

  it("writes aRig per rig kind and 0 for parts without a rig", () => {
    const rig = g.body!.getAttribute("aRig");
    const kinds = new Set<number>();
    for (let i = 0; i < rig.count; i++) kinds.add(rig.getX(i));
    expect([...kinds].sort()).toEqual([-1, 0, 2, 3]);
    const solo = buildForm([part("capsule", { rig: { kind: 1, pivot: [0.25, 0.75] } })]).body!.getAttribute("aRig");
    expect([solo.getX(0), solo.getY(0), solo.getZ(0)]).toEqual([1, 0.25, 0.75]);
  });

  it("carries linear vertex colours and no uv", () => {
    expect(g.body!.getAttribute("color").count).toBe(g.body!.getAttribute("position").count);
    expect(g.body!.getAttribute("uv")).toBeUndefined();
  });

  it("returns null geometries for empty groups", () => {
    const e = buildForm([part("sphere", { outline: false })]);
    expect(e.hull).toBeNull();
    expect(e.glow).toBeNull();
  });
});

describe("toon material", () => {
  it("has a 4-band nearest-filtered gradient", () => {
    const t = createGradientMap();
    expect(new Set(t.image.data as Uint8Array).size).toBe(4);
    expect(GRADIENT_BANDS).toHaveLength(4);
    expect(t.minFilter).toBe(1003);
    expect(t.magFilter).toBe(1003);
    expect(t.generateMipmaps).toBe(false);
  });

  it("uses vertex colours, no fog, and one program key for all tint variants", () => {
    const grad = createGradientMap();
    const u = createRigUniforms();
    const mats = [0xffffff, 0xaaffee, 0x888888].map((c) => createToonMaterial(grad, u, c));
    for (const m of mats) {
      expect(m.vertexColors).toBe(true);
      expect(m.fog).toBe(false);
      expect(m.customProgramCacheKey()).toBe(mats[0]!.customProgramCacheKey());
    }
  });

  it("injects the rig chunk and shares the uniform objects", () => {
    const u = createRigUniforms();
    const m = createToonMaterial(createGradientMap(), u);
    const shader = {
      uniforms: {} as Record<string, unknown>,
      vertexShader: "void main() {\n#include <begin_vertex>\n}",
      fragmentShader: "void main() {\n#include <opaque_fragment>\n}",
    };
    m.onBeforeCompile(shader as never, null as never);
    expect(shader.vertexShader).toContain("rigged(vec3(position))");
    expect(shader.vertexShader).toContain(RIGGED_GLSL.trim());
    expect(shader.uniforms.uLimb).toBe(u.uLimb); // task 15.5: uSwing is gone, the legs read uLimb
    expect(shader.uniforms.uTail).toBe(u.uTail);
    expect(shader.uniforms.uEar).toBe(u.uEar);
  });
});

describe("outline", () => {
  const viewports = [[1280, 720], [1920, 1080], [1080, 1729], [1536, 864]] as const;

  it("OUTLINE_PX is within 2 to 3 CSS pixels", () => {
    expect(OUTLINE_PX).toBeGreaterThanOrEqual(2);
    expect(OUTLINE_PX).toBeLessThanOrEqual(3);
  });

  for (const [w, h] of viewports) {
    it(`offset converts back to OUTLINE_PX CSS pixels at ${w}x${h}, any buffer ratio`, () => {
      const [ox, oy] = outlineClipOffset(OUTLINE_PX, { width: w, height: h });
      for (const ratio of [1, 1.25, 2]) {
        // clip span 2 units over the CSS size; buffer pixels = css * ratio; back to CSS = / ratio
        expect(((ox * w * ratio) / 2) / ratio).toBeCloseTo(OUTLINE_PX, 9);
        expect(((oy * h * ratio) / 2) / ratio).toBeCloseTo(OUTLINE_PX, 9);
      }
    });
  }

  it("fragment shader ends with the tone mapping and colour space includes (design: Colour pipeline)", () => {
    const frag = createOutlineMaterial(createRigUniforms(), new Vector2(1280, 720)).fragmentShader;
    const tone = frag.indexOf("#include <tonemapping_fragment>");
    const colour = frag.indexOf("#include <colorspace_fragment>");
    expect(tone).toBeGreaterThan(frag.indexOf("gl_FragColor"));
    expect(colour).toBeGreaterThan(tone);
  });

  it("material is back-sided, dark, and shares the rig uniforms", () => {
    const u = createRigUniforms();
    const m = createOutlineMaterial(u, new Vector2(1280, 720));
    expect(m.side).toBe(1);
    expect(m.uniforms.uLimb).toBe(u.uLimb);
    expect(m.uniforms.uPx!.value).toBe(OUTLINE_PX);
    expect(m.fragmentShader).not.toMatch(/rim/i);
  });
});

describe("Feature: visual-pipeline-characters, Property 7: Outline width is 2 to 3 CSS pixels at any viewport", () => {
  it("holds at any viewport size and buffer ratio", () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 320, max: 4096 }),
        fc.integer({ min: 240, max: 4096 }),
        fc.double({ min: 1, max: 3, noNaN: true }),
        (w, h, ratio) => {
          const [ox, oy] = outlineClipOffset(OUTLINE_PX, { width: w, height: h });
          const cssX = (ox * w * ratio) / 2 / ratio;
          const cssY = (oy * h * ratio) / 2 / ratio;
          return Math.abs(cssX - OUTLINE_PX) < 1e-9 && Math.abs(cssY - OUTLINE_PX) < 1e-9 && cssX >= 2 && cssX <= 3;
        },
      ),
      { numRuns: 100 },
    );
  });
});

describe("Feature: visual-pipeline-characters, Property 8: Curved parts are smooth and detailed", () => {
  it("curved parts have 16+ radial segments, unit normals and finite positions", () => {
    fc.assert(
      fc.property(
        fc.constantFrom(...SHAPES),
        fc.integer({ min: 16, max: 24 }),
        fc.double({ min: 0.5, max: 4, noNaN: true }),
        fc.double({ min: 0.5, max: 4, noNaN: true }),
        (shape, radial, a, b) => {
          const geo = buildForm([part(shape, { radial, size: [a, Math.max(a, b), a] })]).body!;
          const pos = geo.getAttribute("position");
          for (let i = 0; i < pos.count; i++) if (!Number.isFinite(pos.getX(i) + pos.getY(i) + pos.getZ(i))) return false;
          const curvedDetail = shape === "roundedBox" || triangleCount(geo) >= 2 * radial * 3;
          return normalsAreUnit(geo) && curvedDetail;
        },
      ),
      { numRuns: 100 },
    );
  });

  it("sphere normals point away from the centre (smooth, not faceted)", () => {
    fc.assert(
      fc.property(fc.integer({ min: 16, max: 24 }), fc.double({ min: 0.5, max: 4, noNaN: true }), (radial, d) => {
        const geo = buildForm([part("sphere", { radial, size: [d, d, d], pos: [0, 0, 0] })]).body!;
        const p = geo.getAttribute("position");
        const n = geo.getAttribute("normal");
        for (let i = 0; i < p.count; i++) {
          const dir = new Vector3().fromBufferAttribute(p, i).normalize();
          if (dir.dot(new Vector3().fromBufferAttribute(n, i)) < 0.99) return false;
        }
        return true;
      }),
      { numRuns: 100 },
    );
  });
});
