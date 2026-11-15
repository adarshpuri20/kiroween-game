// Task 10.1: frame-check classes, ring exclusion, fade merge and the ID wall shader (CPU only).
// Property 21. **Validates: Requirements 10.4, 10.5, 10.6, 10.7**
import { describe, expect, it } from "vitest";
import fc from "fast-check";
import {
  ACTOR_CLASSES, CLASS_ID, CLASS_NAMES, RING_EXCLUDED_CLASSES, SPOTLIGHT_CLASSES, ringExcluded,
} from "../../../game/render3d/frame-check/classes";
import { mergeFadeIds } from "../../../game/render3d/frame-check/fade-merge";
import { BY_NAME, ID_DROPPED_DEFINES, idWallFragment } from "../../../game/render3d/frame-check/id-render";
import { measureFrame } from "../../../game/render3d/frame-check/metrics";
import { CITY_WALL_FRAGMENT_SHADER } from "../../../game/render3d/wall-shader";

describe("spotlight classes", () => {
  it("sit just before other and are distinct from asphalt", () => {
    for (const c of SPOTLIGHT_CLASSES) {
      expect(CLASS_ID[c]).toBeLessThan(CLASS_ID.other);
      expect(CLASS_ID[c]).not.toBe(CLASS_ID.asphalt);
    }
    expect(CLASS_NAMES[CLASS_NAMES.length - 1]).toBe("other");
  });

  it("ringExcluded adds only the actor's own pool class", () => {
    fc.assert(fc.property(fc.constantFrom(...ACTOR_CLASSES), (actor) => {
      const own = SPOTLIGHT_CLASSES[ACTOR_CLASSES.indexOf(actor)]!;
      const ex = ringExcluded(actor);
      expect(ex).toEqual([...RING_EXCLUDED_CLASSES, own]);
      for (const other of SPOTLIGHT_CLASSES) if (other !== own) expect(ex).not.toContain(other);
    }));
  });
});

describe("mergeFadeIds", () => {
  const building = [CLASS_ID.wall, CLASS_ID.window, CLASS_ID.roof];
  it("changes exactly the sky pixels that are a building class in the solid frame", () => {
    fc.assert(fc.property(
      fc.array(fc.tuple(fc.integer({ min: 0, max: CLASS_ID.other }), fc.integer({ min: 0, max: CLASS_ID.other })), { maxLength: 64 }),
      (pairs) => {
        const apply = Uint8Array.from(pairs.map((p) => p[0]));
        const solid = Uint8Array.from(pairs.map((p) => p[1]));
        const out = mergeFadeIds(apply, solid);
        pairs.forEach(([a, s], i) => {
          const changes = a === CLASS_ID.sky && building.includes(s);
          expect(out[i]).toBe(changes ? s : a);
        });
      },
    ));
  });
});

describe("ID wall shader", () => {
  const id = idWallFragment();
  const decls = (src: string): string[] =>
    [...src.matchAll(/^\s*(?:flat\s+)?(?:uniform|varying)\s+[\w]+\s+(\w+)/gm)].map((m) => m[1]!);

  it("keeps every uniform and varying the real wall shader declares", () => {
    for (const name of decls(CITY_WALL_FRAGMENT_SHADER)) expect(id).toContain(name);
  });

  it("writes only the wall or window class, and keeps the arched window test", () => {
    expect(id).toContain(`(inWindow ? ${CLASS_ID.window}.0 : ${CLASS_ID.wall}.0) / 255.0`);
    expect(id).toContain("bool inArch");
    expect(id).not.toContain("gl_FragColor = vec4(colour");
    expect(id).not.toMatch(/#include <(tonemapping|colorspace|fog)_fragment>/);
  });

  it("drops the shadow-receive and fade defines so walls stay solid", () => {
    expect(ID_DROPPED_DEFINES).toEqual(expect.arrayContaining(["WALL_SHADOW_RECEIVE", "USE_FADE"]));
  });
});

describe("building mesh classes", () => {
  it("roof meshes are roof only; walls are never named in the flat map", () => {
    expect(BY_NAME.roofs).toBe("roof");
    expect(BY_NAME.roofDetail).toBe("roof");
    // Every building mesh name: walls (own ID shader: wall and window), roofs and roofDetail (roof only).
    // wallsLow and roofsLow are never on the MAIN layer, so the ID frame does not draw them.
    expect(BY_NAME.walls).toBeUndefined();
    expect(BY_NAME.wallsLow).toBeUndefined();
    expect(BY_NAME.roofsLow).toBeUndefined();
    expect(Object.values(BY_NAME)).not.toContain("wall");
    expect(Object.values(BY_NAME)).not.toContain("window");
  });
});

describe("building-side purity family (wall and window)", () => {
  const W = 120, H = 90;
  /** Asphalt ground, a 100 x 60 facade of dense windows (5 x 3 px on an 8 x 6 px cell). */
  function windowedFrame(wallGrey: number) {
    const ids = new Uint8Array(W * H).fill(CLASS_ID.asphalt);
    const rgba = new Uint8Array(W * H * 4);
    for (let i = 0; i < W * H; i++) { rgba[i * 4] = rgba[i * 4 + 1] = rgba[i * 4 + 2] = 40; rgba[i * 4 + 3] = 255; }
    for (let y = 5; y < 65; y++) {
      for (let x = 10; x < 110; x++) {
        const win = x % 8 < 5 && y % 6 < 3;
        const i = y * W + x;
        ids[i] = win ? CLASS_ID.window : CLASS_ID.wall;
        const g = win ? 250 : wallGrey;
        rgba[i * 4] = rgba[i * 4 + 1] = rgba[i * 4 + 2] = g;
      }
    }
    return { ids, rgba };
  }

  it("counts wall and window pixels, each above the 200 floor, on a facade of dense windows", () => {
    const { ids, rgba } = windowedFrame(200);
    const r = measureFrame(rgba, ids, new Uint8Array(W * H * 4), W, H);
    expect(r.pixelCounts.wall!).toBeGreaterThan(200);
    expect(r.pixelCounts.window!).toBeGreaterThan(200);
    expect(r.fc1.inconclusive).toBe(false);
  });

  it("FC1 uses wall pixels only and passes or fails on the wall luminance", () => {
    const bright = windowedFrame(200);
    expect(measureFrame(bright.rgba, bright.ids, new Uint8Array(W * H * 4), W, H).fc1.pass).toBe(true);
    const dim = windowedFrame(42);
    expect(measureFrame(dim.rgba, dim.ids, new Uint8Array(W * H * 4), W, H).fc1.pass).toBe(false);
  });

  it("stays strict for other classes: a roof pixel next to a wall pixel is not clean", () => {
    const ids = new Uint8Array(W * H).fill(CLASS_ID.wall);
    for (let y = 0; y < H; y++) for (let x = 0; x < W / 2; x++) ids[y * W + x] = CLASS_ID.roof;
    const r = measureFrame(new Uint8Array(W * H * 4), ids, new Uint8Array(W * H * 4), W, H);
    // The one-pixel column on each side of the roof/wall seam is excluded for both classes (frame edges are not).
    expect(r.pixelCounts.roof!).toBe(H * (W / 2 - 1));
    expect(r.pixelCounts.wall!).toBe(H * (W / 2 - 1));
  });
});
