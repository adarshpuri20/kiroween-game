import { existsSync, readFileSync, statSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it, vi } from "vitest";
import { ACTOR_CLASSES } from "../../../../../game/render3d/frame-check/classes";
import { FACE_URLS, faceUrlsFromGlob } from "../../../../../game/render3d/characters/faces/face-assets";
import { loadFaceAtlas, packAtlasOnCanvas, vectorAtlasRaster, FACE_SOURCE_KEYS } from "../../../../../game/render3d/characters/faces/face-atlas";
import type { AtlasCanvas, CanvasAdapter } from "../../../../../game/render3d/characters/faces/face-canvas";
import {
  ART_MARGIN, ATLAS_SIZE, CELL_SIZE, FACE_ACTORS, USED_CELLS, artRect, cellIndex, cellRect, faceUv,
} from "../../../../../game/render3d/characters/faces/face-layout";
import {
  bleedEdges, cellStats, deriveFrightened, faceGain, isLime, planPack,
} from "../../../../../game/render3d/characters/faces/face-pack";
import { FRIGHT_EYE, rasteriseFrightenedFeatures, rasteriseVectorFace } from "../../../../../game/render3d/characters/faces/vector-face";

// Feature: characters-feel-world, task 9.1 (group F1). Validates: Requirements 32.2, 32.3, 32.10

const ROOT = resolve(__dirname, "../../../../..");
const LIME_IMAGE = { fill: [184, 245, 60] as const };
const PLUM_IMAGE = { fill: [90, 40, 120] as const };

type Call = { op: string; args: unknown[] };

/** A fake 2D canvas over a real RGBA buffer. A fake image fills its target rectangle with one colour. */
function fakeAdapter(opts: { noCanvas?: boolean; failDrawFor?: unknown } = {}): CanvasAdapter & { calls: Call[] } {
  const calls: Call[] = [];
  return {
    calls,
    createCanvas(w, h) {
      if (opts.noCanvas === true) return null;
      const buf = new Uint8ClampedArray(w * h * 4);
      const canvas: AtlasCanvas = {
        native: { fake: true },
        drawImage(image, x, y, dw, dh) {
          calls.push({ op: "drawImage", args: [x, y, dw, dh] });
          if (image === opts.failDrawFor) throw new Error("draw failed");
          const [r, g, b] = (image as typeof LIME_IMAGE).fill;
          for (let yy = y; yy < y + dh; yy++) for (let xx = x; xx < x + dw; xx++) buf.set([r, g, b, 255], (yy * w + xx) * 4);
        },
        getPixels(x, y, pw, ph) {
          const out = new Uint8ClampedArray(pw * ph * 4);
          for (let yy = 0; yy < ph; yy++) out.set(buf.subarray(((y + yy) * w + x) * 4, ((y + yy) * w + x + pw) * 4), yy * pw * 4);
          return out;
        },
        putPixels(x, y, pw, ph, data) {
          calls.push({ op: "putPixels", args: [x, y, pw, ph] });
          for (let yy = 0; yy < ph; yy++) buf.set(data.subarray(yy * pw * 4, (yy + 1) * pw * 4), ((y + yy) * w + x) * 4);
        },
      };
      return canvas;
    },
  };
}

const allUrls = { wolfy: "/w.png", drac: "/d.png", mummie: "/m.png" };
const okLoader = async (url: string): Promise<unknown> => (url === "/w.png" ? LIME_IMAGE : PLUM_IMAGE);

function spyConsole() {
  return (["log", "warn", "error", "info", "debug"] as const).map((m) => vi.spyOn(console, m).mockImplementation(() => {}));
}

describe("face layout", () => {
  it("uses the same actor order as ACTOR_CLASSES", () => {
    expect(ACTOR_CLASSES.map((c) => c.replace(/^actor/, "").toLowerCase())).toEqual([...FACE_ACTORS]);
  });

  it("keeps every cell and UV rectangle inside [0, 1] with no overlap, deterministically", () => {
    const seen = new Set<number>();
    for (let a = 0; a < FACE_ACTORS.length; a++) {
      for (const v of [0, 1] as const) {
        const uv = faceUv(a, v);
        expect(uv).toEqual(faceUv(a, v));
        expect(uv.u0).toBeGreaterThan(0);
        expect(uv.v0).toBeGreaterThan(0);
        expect(uv.u0 + uv.du).toBeLessThan(1);
        expect(uv.v0 + uv.dv).toBeLessThan(1);
        const cell = cellIndex(a, v);
        expect(seen.has(cell)).toBe(false);
        seen.add(cell);
        const r = cellRect(cell);
        expect(r.x + r.w).toBeLessThanOrEqual(ATLAS_SIZE);
        expect(r.y + r.h).toBeLessThanOrEqual(ATLAS_SIZE);
        // UV inset: half a texel on each side of the cell
        expect(uv.du * ATLAS_SIZE).toBeCloseTo(CELL_SIZE - 1, 6);
        expect(uv.u0 * ATLAS_SIZE).toBeCloseTo(r.x + 0.5, 6);
        const art = artRect(cell);
        expect(art.x - r.x).toBe(ART_MARGIN);
        expect(art.w).toBe(116);
      }
    }
    expect(seen.size).toBe(USED_CELLS);
    expect([...seen].sort((p, q) => p - q)).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8, 9]);
    // pairwise: cell rectangles never overlap
    for (const p of seen) for (const q of seen) {
      if (p >= q) continue;
      const a = cellRect(p);
      const b = cellRect(q);
      expect(a.x + a.w <= b.x || b.x + b.w <= a.x || a.y + a.h <= b.y || b.y + b.h <= a.y).toBe(true);
    }
  });
});

describe("planPack", () => {
  it("is deterministic and orders cells 0 to 9", () => {
    const avail = { wolfy: true, drac: true, mummie: true };
    expect(planPack(avail)).toEqual(planPack({ ...avail }));
    expect(planPack(avail).map((e) => e.cell)).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8, 9]);
  });

  it("uses images for present actors, derives their frightened cells, and vectors for the rest", () => {
    const kinds = planPack({ wolfy: true, drac: true, mummie: true }).map((e) => e.kind);
    expect(kinds).toEqual(["vector", "vector", "image", "derived", "image", "derived", "image", "derived", "vector", "vector"]);
  });

  it("prefers a real frightened image over derivation", () => {
    const e = planPack({ wolfy: true, wolfy_frightened: true }).find((p) => p.cell === 3);
    expect(e).toMatchObject({ kind: "image", source: "wolfy_frightened" });
  });
});

describe("pure pixel functions", () => {
  it("derives a frightened face with no lime texels and keeps alpha", () => {
    const px = new Uint8ClampedArray(CELL_SIZE * CELL_SIZE * 4);
    for (let i = 0; i < 100; i++) px.set([184, 245, 60, 255], i * 4);
    const out = deriveFrightened(px);
    expect(out.slice(0, 4)).not.toEqual(px.slice(0, 4));
    expect(isLime(out[0]!, out[1]!, out[2]!)).toBe(false);
    expect(out[3]).toBe(255);
    expect(out[400 + 3]).toBe(0);
  });

  it("bleeds edge colour into transparent texels within the radius only", () => {
    const w = 12;
    const px = new Uint8ClampedArray(w * w * 4);
    px.set([200, 10, 10, 255], (6 * w + 6) * 4);
    bleedEdges(px, w, w, 2);
    const at = (x: number, y: number) => [...px.slice((y * w + x) * 4, (y * w + x) * 4 + 4)];
    expect(at(7, 6)).toEqual([200, 10, 10, 0]);
    expect(at(8, 6)).toEqual([200, 10, 10, 0]);
    expect(at(9, 6)).toEqual([0, 0, 0, 0]);
    expect(at(6, 6)).toEqual([200, 10, 10, 255]);
  });

  it("measures mean luminance and the two lime eye centres", () => {
    const px = new Uint8ClampedArray(CELL_SIZE * CELL_SIZE * 4);
    for (const [x, y] of [[32, 40], [96, 40]] as const) px.set([184, 245, 60, 255], (y * CELL_SIZE + x) * 4);
    const s = cellStats(px);
    expect(s.eyes).toHaveLength(2);
    expect(s.eyes[0]!.x).toBeLessThan(0.5);
    expect(s.eyes[1]!.x).toBeGreaterThan(0.5);
    expect(s.meanLum).toBeGreaterThan(0.5);
    expect(cellStats(new Uint8ClampedArray(CELL_SIZE * CELL_SIZE * 4))).toEqual({ meanLum: 0, eyes: [] });
  });

  it("faceGain lifts dark faces, dims bright ones and stays within 0.8 to 1.5", () => {
    expect(faceGain(0.05)).toBe(1.9); // task 15.10: cap 1.5 -> 1.9
    expect(faceGain(0.9)).toBe(0.8);
    expect(faceGain(0.2)).toBeCloseTo(1, 6);
    expect(faceGain(0)).toBe(1);
  });
});

describe("vector fallback face", () => {
  it("is deterministic, 128 x 128, transparent in the margin and opaque in the middle, for every actor and variant", () => {
    for (let a = 0; a < FACE_ACTORS.length; a++) {
      for (const v of [0, 1] as const) {
        const px = rasteriseVectorFace(a, v);
        expect(px).toEqual(rasteriseVectorFace(a, v));
        expect(px.length).toBe(CELL_SIZE * CELL_SIZE * 4);
        for (let i = 0; i < CELL_SIZE; i++) {
          for (const [x, y] of [[i, 0], [i, ART_MARGIN - 1], [0, i], [ART_MARGIN - 1, i], [i, CELL_SIZE - 1], [CELL_SIZE - 1, i]] as const) {
            expect(px[(y * CELL_SIZE + x) * 4 + 3], `actor ${a} variant ${v} at ${x},${y}`).toBe(0);
          }
        }
        expect(px[(68 * CELL_SIZE + 64) * 4 + 3]).toBe(255);
      }
    }
  });

  it("draws lime eyes on normal monster faces and none on frightened faces", () => {
    const limeCount = (a: number, v: 0 | 1) => cellStats(rasteriseVectorFace(a, v)).eyes.length;
    for (const a of [1, 2, 3, 4]) {
      expect(limeCount(a, 0)).toBeGreaterThan(0);
      expect(limeCount(a, 1)).toBe(0);
    }
    expect(rasteriseVectorFace(1, 1)).not.toEqual(rasteriseVectorFace(1, 0));
  });

  it("keeps the frightened eye colour equal to EYE_DARK in part-kit", () => {
    const src = readFileSync(resolve(ROOT, "game/render3d/characters/part-kit.ts"), "utf8");
    expect(src).toContain(`EYE_DARK = "${FRIGHT_EYE}"`);
    expect(rasteriseFrightenedFeatures().some((v) => v !== 0)).toBe(true);
  });
});

describe("packAtlasOnCanvas with a fake adapter", () => {
  it("draws each present image into its art rectangle in plan order", () => {
    const adapter = fakeAdapter();
    const packed = packAtlasOnCanvas({ wolfy: LIME_IMAGE, drac: PLUM_IMAGE, mummie: PLUM_IMAGE }, adapter)!;
    const draws = adapter.calls.filter((c) => c.op === "drawImage").map((c) => c.args);
    expect(draws).toEqual([2, 4, 6].map((cell) => { const r = artRect(cell); return [r.x, r.y, r.w, r.h]; }));
    expect(packed.cells.map((c) => c.kind)).toEqual(["vector", "vector", "image", "derived", "image", "derived", "image", "derived", "vector", "vector"]);
    expect(packed.cells.map((c) => c.painted)).toEqual([false, false, true, true, true, true, true, true, false, false]);
  });

  it("is deterministic: the same inputs give the same call sequence", () => {
    const run = () => { const a = fakeAdapter(); packAtlasOnCanvas({ wolfy: LIME_IMAGE }, a); return a.calls; };
    expect(run()).toEqual(run());
  });

  it("falls back to the vector face for a cell whose draw throws", () => {
    const packed = packAtlasOnCanvas({ wolfy: LIME_IMAGE, drac: PLUM_IMAGE }, fakeAdapter({ failDrawFor: LIME_IMAGE }))!;
    expect(packed.cells[2]!.kind).toBe("vector");
    expect(packed.cells[4]!.kind).toBe("image");
  });

  it("returns null when no canvas can be created", () => {
    expect(packAtlasOnCanvas({}, fakeAdapter({ noCanvas: true }))).toBeNull();
  });
});

describe("loadFaceAtlas", () => {
  it("success path: one texture, painted cells for the three present actors, no console output", async () => {
    const spies = spyConsole();
    const atlas = await loadFaceAtlas(allUrls, okLoader, fakeAdapter());
    expect(atlas.mode).toBe("canvas");
    expect(atlas.texture).toBeDefined();
    expect(atlas.cells).toHaveLength(USED_CELLS);
    expect(atlas.cells[2]!.painted).toBe(true);
    expect(atlas.cells[2]!.eyes.length).toBeGreaterThan(0);
    expect(atlas.cells[3]!.eyes).toHaveLength(0); // derived frightened face: the lime eyes are gone
    for (const s of spies) expect(s).not.toHaveBeenCalled();
    spies.forEach((s) => s.mockRestore());
  });

  it("failure path: every load rejects, the vector fallback is used, no console output, no throw", async () => {
    const spies = spyConsole();
    const atlas = await loadFaceAtlas(allUrls, () => Promise.reject(new Error("404")), fakeAdapter());
    expect(atlas.cells.every((c) => c.kind === "vector" && !c.painted)).toBe(true);
    for (const s of spies) expect(s).not.toHaveBeenCalled();
    spies.forEach((s) => s.mockRestore());
  });

  it("failure path: a loader that throws synchronously is also survived", async () => {
    const atlas = await loadFaceAtlas(allUrls, () => { throw new Error("boom"); }, fakeAdapter());
    expect(atlas.cells.every((c) => c.kind === "vector")).toBe(true);
  });

  it("partial path: Wolfy, Drac and Mummie present, Franky and Woody use the fallback, no errors", async () => {
    const spies = spyConsole();
    const atlas = await loadFaceAtlas(allUrls, okLoader, fakeAdapter());
    const byActor = (a: number) => atlas.cells.filter((c) => c.actorIndex === a).map((c) => c.kind);
    expect(byActor(0)).toEqual(["vector", "vector"]);
    expect(byActor(4)).toEqual(["vector", "vector"]);
    for (const a of [1, 2, 3]) expect(byActor(a)).toEqual(["image", "derived"]);
    for (const s of spies) expect(s).not.toHaveBeenCalled();
    spies.forEach((s) => s.mockRestore());
  });

  it("partial path: one image fails, only its cells fall back", async () => {
    const loader = (url: string) => (url === "/d.png" ? Promise.reject(new Error("bad")) : okLoader(url));
    const atlas = await loadFaceAtlas(allUrls, loader, fakeAdapter());
    expect(atlas.cells.filter((c) => c.actorIndex === 2).map((c) => c.kind)).toEqual(["vector", "vector"]);
    expect(atlas.cells.filter((c) => c.actorIndex === 1).map((c) => c.kind)).toEqual(["image", "derived"]);
  });

  it("no canvas: the whole atlas is vector faces and the load still resolves", async () => {
    const atlas = await loadFaceAtlas(allUrls, okLoader, fakeAdapter({ noCanvas: true }));
    expect(atlas.mode).toBe("raster");
    expect(atlas.cells.every((c) => c.kind === "vector")).toBe(true);
  });

  it("empty URL record makes no request", async () => {
    const loader = vi.fn(okLoader);
    await loadFaceAtlas({}, loader, fakeAdapter());
    expect(loader).not.toHaveBeenCalled();
  });

  it("raster atlas matches the per-cell vector faces", () => {
    const { data, cells } = vectorAtlasRaster();
    const r = cellRect(cellIndex(1, 0));
    const px = rasteriseVectorFace(1, 0);
    expect(data.slice(((r.y + 68) * ATLAS_SIZE + r.x) * 4, ((r.y + 68) * ATLAS_SIZE + r.x + CELL_SIZE) * 4)).toEqual(px.slice(68 * CELL_SIZE * 4, 69 * CELL_SIZE * 4));
    expect(cells).toHaveLength(USED_CELLS);
    expect(FACE_SOURCE_KEYS).toHaveLength(10);
  });
});

describe("face assets and provenance", () => {
  it("maps glob paths to actor keys and ignores anything else", () => {
    expect(faceUrlsFromGlob({
      "../a/wolfy_neo.png": "/u/w.png",
      "../a/drac_neo_frightened.png": "/u/df.png",
      "../a/odd.png": "/u/o.png",
      "../a/mummie_neo.png": 5,
    })).toEqual({ wolfy: "/u/w.png", drac_frightened: "/u/df.png" });
    expect(faceUrlsFromGlob({})).toEqual({});
  });

  it("maps neo/franky.png and neo/woody.png to their actor keys, and ignores the other files in neo/", () => {
    expect(faceUrlsFromGlob({
      "../a/neo/franky.png": "/u/f.png",
      "../a/neo/woody.png": "/u/wo.png",
      "../a/neo/wolfy.png": "/u/ignored.png",
    })).toEqual({ franky: "/u/f.png", woody: "/u/wo.png" });
  });

  it("finds all five painted faces from the real glob (task 16.1)", () => {
    expect(Object.keys(FACE_URLS).sort()).toEqual(["drac", "franky", "mummie", "wolfy", "woody"]);
  });

  it("the Franky and Woody source PNGs exist, with their sizes recorded", () => {
    const sizes = ["franky", "woody"].map((n) => statSync(resolve(ROOT, `assets-src/faces/neo/${n}.png`)).size);
    expect(sizes.every((s) => s > 0)).toBe(true);
    expect(sizes.reduce((a, b) => a + b, 0)).toBeLessThan(700_000); // measured 572,502 bytes (349,073 + 223,429) at task 16.1
  });

  it("the three source PNGs exist and their total size is recorded", () => {
    const sizes = ["wolfy", "drac", "mummie"].map((n) => statSync(resolve(ROOT, `assets-src/faces/${n}_neo.png`)).size);
    expect(sizes.every((s) => s > 0)).toBe(true);
    expect(sizes.reduce((a, b) => a + b, 0)).toBeGreaterThan(500_000); // measured 933,872 bytes at task 9.1
  });

  it("docs/face-assets.md exists and names the model id and licence", () => {
    const p = resolve(ROOT, "docs/face-assets.md");
    expect(existsSync(p)).toBe(true);
    const text = readFileSync(p, "utf8");
    expect(text).toContain("FLUX.1-schnell");
    expect(text).toContain("Apache-2.0");
    expect(readFileSync(resolve(ROOT, "README.md"), "utf8")).toContain("FLUX.1-schnell");
  });
});
