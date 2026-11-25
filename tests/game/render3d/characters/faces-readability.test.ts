// characters-feel-world task 9.4 (F.4): readability and budget of the faces, against the final wiring.
// **Validates: Requirements 32.5, 32.6, 32.7, 32.8**
import { afterAll, describe, expect, it, vi } from "vitest";
import { nextFacing } from "../../../../game/render3d/actors";
import { buildForm } from "../../../../game/render3d/characters/build-geometry";
import { DRAC_SET } from "../../../../game/render3d/characters/drac";
import { FACE_URLS } from "../../../../game/render3d/characters/faces/face-assets";
import { loadFaceAtlas } from "../../../../game/render3d/characters/faces/face-atlas";
import type { AtlasCanvas, CanvasAdapter } from "../../../../game/render3d/characters/faces/face-canvas";
import { CELL_SIZE } from "../../../../game/render3d/characters/faces/face-layout";
import { cellStats, faceGain } from "../../../../game/render3d/characters/faces/face-pack";
import { FACE_COUNT, setFaceAtlas } from "../../../../game/render3d/characters/faces/face-quads";
import { rasteriseVectorFace } from "../../../../game/render3d/characters/faces/vector-face";
import { FRANKY_SET } from "../../../../game/render3d/characters/franky";
import { MUMMIE_SET } from "../../../../game/render3d/characters/mummie";
import type { CharSet, FormKey } from "../../../../game/render3d/characters/parts";
import { ACTOR_LIFT, GRADIENT_BANDS } from "../../../../game/render3d/characters/toon";
import { WOLFY } from "../../../../game/render3d/characters/wolfy";
import { WOODY } from "../../../../game/render3d/characters/woody";
import { MONSTER_FRONT_YAW } from "../../../../game/render3d/monster-rigs";
import {
  ASPHALT_RENDERED_MAX_LUM, lambertRadiance, renderedLuminance, srgbToLinear,
} from "../../../../game/render3d/pipeline/shading-model";
import type { QualityTier } from "../../../../game/render3d/quality/tier-selector";
import { buildScene, disposeScene } from "../../../../game/render3d/scene";
import { countScene } from "../../../../game/render3d/scene-stats";
import type { Vec3 } from "../../../../game/render3d/visibility";
import { gaslampCity } from "../../../support/gaslamp-city";
import { gaslampAvailable, gaslampMaze, gaslampName } from "../../../support/gaslamp";
import { FACINGS, MASK_SIZE, maskArea } from "../../../support/silhouette";
import { faceDisc, silhouetteMaskWithFace } from "../../../support/silhouette-face";
import { buildSyntheticMaze } from "../../../support/synthetic-maze";
import { syntheticCity } from "../../../support/synthetic-city";
import { describeCost, FRAME_BUDGET, passCost } from "../pipeline/pass-cost";

const TIERS: readonly QualityTier[] = ["high", "medium", "low"];
const NAMES = ["Woody", "Wolfy", "Drac", "Mummie", "Franky"] as const;
const SETS: readonly CharSet[] = [WOODY, WOLFY, DRAC_SET, MUMMIE_SET, FRANKY_SET];

// ---- Atlas load and fallback against the real FACE_URLS wiring -----------------------------------------------------

const fillOf = (url: string): readonly number[] => (url.includes("wolfy") ? [184, 245, 60] : [90, 40, 120]);
function fakeAdapter(): CanvasAdapter {
  return {
    createCanvas(w, h) {
      const buf = new Uint8ClampedArray(w * h * 4);
      const c: AtlasCanvas = {
        native: { fake: true },
        drawImage(image, x, y, dw, dh) {
          const [r, g, b] = (image as { fill: number[] }).fill as [number, number, number];
          for (let yy = y; yy < y + dh; yy++) for (let xx = x; xx < x + dw; xx++) buf.set([r, g, b, 255], (yy * w + xx) * 4);
        },
        getPixels(x, y, pw, ph) {
          const out = new Uint8ClampedArray(pw * ph * 4);
          for (let yy = 0; yy < ph; yy++) out.set(buf.subarray(((y + yy) * w + x) * 4, ((y + yy) * w + x + pw) * 4), yy * pw * 4);
          return out;
        },
        putPixels(x, y, pw, ph, data) {
          for (let yy = 0; yy < ph; yy++) buf.set(data.subarray(yy * pw * 4, (yy + 1) * pw * 4), ((y + yy) * w + x) * 4);
        },
      };
      return c;
    },
  };
}
const spies = () => (["log", "warn", "error", "info", "debug"] as const).map((m) => vi.spyOn(console, m).mockImplementation(() => {}));

describe("atlas load and fallback with the real FACE_URLS, applied to a live scene", () => {
  const maze = buildSyntheticMaze({ cols: 4, rows: 4, spacing: 60, seed: 3 });
  const handle = buildScene(maze, syntheticCity(maze));
  afterAll(() => disposeScene(handle));

  it("success: all five actors are painted (normal image, frightened derived), no console output", async () => {
    const s = spies();
    const atlas = await loadFaceAtlas(FACE_URLS, async (url) => ({ fill: fillOf(url) }), fakeAdapter());
    setFaceAtlas(handle.faces, atlas);
    const kinds = (a: number) => atlas.cells.filter((c) => c.actorIndex === a).map((c) => c.kind);
    for (const a of [0, 1, 2, 3, 4]) expect(kinds(a)).toEqual(["image", "derived"]);

    // Partial: only Franky and Woody fail, the other three stay painted and those two use the vector fallback.
    const partial = await loadFaceAtlas(
      FACE_URLS,
      async (url) => (/franky|woody/.test(url) ? Promise.reject(new Error("404")) : { fill: fillOf(url) }),
      fakeAdapter(),
    );
    const pk = (a: number) => partial.cells.filter((c) => c.actorIndex === a).map((c) => c.kind);
    for (const a of [1, 2, 3]) expect(pk(a)).toEqual(["image", "derived"]);
    for (const a of [0, 4]) expect(pk(a)).toEqual(["vector", "vector"]);
    for (const spy of s) expect(spy).not.toHaveBeenCalled();
    s.forEach((spy) => spy.mockRestore());
  });

  it("failure: every image fails, the whole atlas is vector faces, the scene keeps a texture, no console output", async () => {
    const s = spies();
    const atlas = await loadFaceAtlas(FACE_URLS, () => Promise.reject(new Error("404")), fakeAdapter());
    setFaceAtlas(handle.faces, atlas);
    expect(atlas.cells.every((c) => c.kind === "vector")).toBe(true);
    expect(handle.faces.material.uniforms.uAtlas!.value).toBe(atlas.texture);
    for (const spy of s) expect(spy).not.toHaveBeenCalled();
    s.forEach((spy) => spy.mockRestore());
  });
});

// ---- Head quads in the scene graph at every tier, and the budget ---------------------------------------------------

describe.each(TIERS)("head quads and budget, tier %s (synthetic city)", (tier) => {
  const maze = buildSyntheticMaze({ cols: 4, rows: 4, spacing: 60, seed: 5 });
  const handle = buildScene(maze, syntheticCity(maze));
  afterAll(() => disposeScene(handle));

  it("actorFaces (5 instances) and its shader material are in the scene graph", () => {
    passCost(handle, tier);
    const found: unknown[] = [];
    handle.scene.traverse((o) => { if (o.name === "actorFaces") found.push(o); });
    expect(found).toEqual([handle.faces.mesh]);
    expect(handle.faces.mesh.count).toBe(FACE_COUNT);
    expect(handle.faces.mesh.parent).not.toBeNull();
    expect(handle.faces.material.uniforms.uAtlas!.value).toBeDefined();
  });

  it("the quads cost exactly 1 main-pass draw call and 10 triangles", () => {
    const c = passCost(handle, tier);
    const mesh = handle.faces.mesh;
    const parent = mesh.parent!;
    parent.remove(mesh);
    const without = passCost(handle, tier);
    parent.add(mesh);
    expect(c.drawCalls, describeCost(c)).toBe(without.drawCalls + 1);
    expect(c.triangles, describeCost(c)).toBe(without.triangles + 10);
    expect(c.drawCalls).toBeLessThanOrEqual(FRAME_BUDGET.drawCalls);
    expect(c.triangles).toBeLessThanOrEqual(FRAME_BUDGET.triangles);
  });
});

// Task 17.2 (B, 2026-11-24): the tall leaned castle has 1,204 triangles (was 1,420), so every tier drops by 216 on purpose;
// calls unchanged. Before: High 78 / 199,326, Medium 63 / 167,943, Low 35 / 96,982.
// Task 17.4 (painted sky backdrop): the 240-triangle sky dome becomes a 1-triangle full-screen backdrop in the same
// call slot, so every tier drops by 239 triangles on purpose; calls unchanged.
// Before: High 78 / 199,110, Medium 63 / 167,727, Low 35 / 96,766.
// Task 17.5 (screen-space stars): the star instances go from 400 to 600 quads (2 triangles each) in the same single call,
// so every tier rises by 400 triangles on purpose; calls unchanged.
// Before: High 78 / 198,871, Medium 63 / 167,488, Low 35 / 96,527.
const EXPECTED_TOTALS: Record<QualityTier, [number, number]> = { high: [78, 199_271], medium: [63, 167_888], low: [35, 96_927] };
// Task 17.3 (painted moon): the blue halo sphere (SphereGeometry(30,12,8) = 168 triangles, one MAIN call) is removed on
// purpose. The painted billboard is hidden until its image loads and then replaces the sphere, so it adds no call at any
// time: -1 call and -168 triangles at every tier (was High 79 / 199,494, Medium 64 / 168,111, Low 36 / 97,150).
// Task 17.2 (castle rebuilt to the key art: crag, keep with needle spire, hall, five spired towers, lit windows; still
// one merged mesh and one call, cap 4,000): +896 triangles at every tier on purpose, calls unchanged at 79 / 64 / 36
// (was High 79 / 198,598, Medium 64 / 167,215, Low 36 / 96,254).
// Task 5.5 (refined stars: one InstancedMesh of 400 PlaneGeometry quads = 800 triangles replaces the Points draw, which
// counted 1 call and 0 triangles): +800 triangles at every tier, calls unchanged at 79 / 64 / 36
// (was High 79 / 197,798, Medium 64 / 166,415, Low 36 / 95,454).
// Task 5.3 (refined moon: SphereGeometry(16,16,16) = 480 triangles replaces SphereGeometry(16,12,8) = 168, same two
// MAIN calls with the halo): +312 triangles at every tier, calls unchanged at 79 / 64 / 36. The bloom proxy is built
// but not added to the scene (it would be bloom-pass call 80 on High and 65 on Medium).
// Task 5.1 (surroundings merged into the `roofs` mesh, no new call): triangles only. High 192,910 -> 197,486 (+4,576),
// Medium 163,807 -> 166,103 (+2,296), Low unchanged (surroundings are null at Low). Calls stay 79 / 64 / 36.
// Task 2.8 follow-up, Forest's 15:00 decision of 2026-11-24 (roofs + roofDetail merge, -1 main call per tier;
// Requirement 14.6 target remains "at most 78", we keep looking for merges): High 80 -> 79, Medium 65 -> 64,
// Low 37 -> 36, triangles unchanged (192,910 / 163,807 / 95,142). The shadow pass is unchanged (4 / 38,314 at High and
// Medium) because the coarse roofs still cast through a shadow-only twin (layer SHADOW_ONLY).
// Task 2.10 (painterly-neon castle: 14 circuit-line boxes, +144 triangles, castle 380 -> 524; still one call):
// High 80 / 192,766 -> 80 / 192,910; Medium 65 / 163,663 -> 65 / 163,807; Low 37 / 94,998 -> 37 / 95,142.
// Task 2.3 (castle mesh, one MAIN-layer call, 380 triangles; was High 79 / 192,386, Medium 64 / 163,283, Low 36 / 94,618):
// +1 call and +380 triangles at every tier. The bloom proxy is not in the scene yet (it would make High 81; task 2.8).
// Task 2.8 (castle and surroundings merge, orchestrator correction 2026-11-24): EXPECTED_TOTALS deliberately kept at
// High 80 / 192,766, Medium 65 / 163,663, Low 37 / 94,998 (old = new). The castle is already one call; surroundings are
// a null placeholder; the bloom proxy stays out of the scene (it would be call 81 on High).
// Task 3.10 (generator 1.2.0, smaller Gaslamp maze: 38 junctions, 59 corridors, one ribbon per collapsed carriageway
// pair; was High 194,104, Medium 164,563, Low 95,691): -1,718 / -1,280 / -1,073 triangles, calls unchanged.
// Measured totals; the brief's 192,360 / 163,217 / 94,552 were 26 / 66 / 66 lower (the pads and glows of the 3 links).
// Task 15.2 (leg split into thigh and shin, was High 189,824, Medium 161,339, Low 93,023): +1,464 / +1,112 / +908
// triangles, calls unchanged. Committed bounds (design G.7): High 196,000, Medium 166,000, Low 98,000.
// Task 15.4 (Drac's legs and boots, hem panels as limbs; was High 191,288, Medium 162,451, Low 93,931): +2,816 / +2,112 /
// +1,760 triangles, calls unchanged. All three stay under the committed bounds.

describe("budget per tier on the Gaslamp scene with the faces", () => {
  const scene = gaslampAvailable && gaslampMaze ? buildScene(gaslampMaze, gaslampCity(gaslampMaze)) : null;
  afterAll(() => { if (scene) disposeScene(scene); });
  it.each(TIERS)(gaslampName("tier %s: at most 80 calls and 250,000 triangles, and the face mesh is counted"), (tier) => {
    if (!scene) return;
    const c = passCost(scene, tier);
    console.info(`F4 BUDGET ${describeCost(c)}`);
    expect(c.drawCalls, describeCost(c)).toBeLessThanOrEqual(80);
    expect(c.triangles, describeCost(c)).toBeLessThanOrEqual(250_000);
    // Task 10.3: the totals after 10.1 and 10.2 (the quad size change adds no geometry; unchanged from task 9.6).
    expect([c.drawCalls, c.triangles], describeCost(c)).toEqual(EXPECTED_TOTALS[tier]);
    expect(countScene(scene.faces.mesh).drawCalls).toBe(1);
    expect(countScene(scene.faces.mesh).triangles).toBe(10);
  });
});

// ---- FC5 on the CPU with the faces in place -------------------------------------------------------------------------

const TOP_BAND = GRADIENT_BANDS[GRADIENT_BANDS.length - 1]! / 255;
const FC5_OFFSET = 0.05;

/** Area-weighted mean rendered luminance of an actor's active body (top band, lift), as in contrast-actors.test.ts. */
function bodyMeanLum(set: CharSet, key: FormKey = "active"): number {
  const g = buildForm(set[key], set.heightM[key]).body!;
  const col = g.getAttribute("color");
  const pos = g.getAttribute("position");
  const idx = g.getIndex()!;
  let area = 0, lum = 0;
  for (let i = 0; i < idx.count; i += 3) {
    const [a, b, d] = [idx.getX(i), idx.getX(i + 1), idx.getX(i + 2)] as const;
    const ux = pos.getX(b) - pos.getX(a), uy = pos.getY(b) - pos.getY(a), uz = pos.getZ(b) - pos.getZ(a);
    const vx = pos.getX(d) - pos.getX(a), vy = pos.getY(d) - pos.getY(a), vz = pos.getZ(d) - pos.getZ(a);
    const ar = 0.5 * Math.hypot(uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx);
    for (const v of [a, b, d]) {
      const albedo: Vec3 = [col.getX(v), col.getY(v), col.getZ(v)];
      const l = lambertRadiance(albedo);
      lum += (ar / 3) * renderedLuminance([
        l[0] * TOP_BAND + albedo[0] * ACTOR_LIFT, l[1] * TOP_BAND + albedo[1] * ACTOR_LIFT, l[2] * TOP_BAND + albedo[2] * ACTOR_LIFT,
      ]);
    }
    area += ar;
  }
  g.dispose();
  return lum / area;
}

/** Mean rendered luminance of a vector fallback face (unlit, with the loader's cell gain) over its opaque texels. */
function faceMeanLum(actor: number, variant: 0 | 1): number {
  const px = rasteriseVectorFace(actor, variant);
  const gain = faceGain(cellStats(px).meanLum);
  let sum = 0, n = 0;
  for (let i = 0; i < CELL_SIZE * CELL_SIZE; i++) {
    if (px[i * 4 + 3]! < 128) continue;
    const c = [px[i * 4]!, px[i * 4 + 1]!, px[i * 4 + 2]!].map((v) => gain * srgbToLinear(v / 255)) as unknown as Vec3;
    sum += renderedLuminance(c);
    n++;
  }
  return sum / n;
}

/** Actor mean with the face drawn over the body: the face disc's share of the head-and-body pixels. */
function actorMean(k: number): number {
  const set = SETS[k]!;
  const frontYaw = k === 0 ? 0 : MONSTER_FRONT_YAW[k - 1]!;
  const facing = nextFacing(0, FACINGS.east);
  const d = faceDisc(set, facing, frontYaw);
  let discPx = 0;
  for (let y = 0; y < MASK_SIZE; y++) for (let x = 0; x < MASK_SIZE; x++) if ((x + 0.5 - d.x) ** 2 + (y + 0.5 - d.y) ** 2 <= d.r * d.r) discPx++;
  const faceShare = discPx / maskArea(silhouetteMaskWithFace(set, facing, frontYaw));
  return faceShare * faceMeanLum(k, 0) + (1 - faceShare) * bodyMeanLum(set);
}

describe("FC5 on the CPU with the faces in place (actor against the rendered asphalt maximum)", () => {
  const ratio = (lum: number): number => (lum + FC5_OFFSET) / (ASPHALT_RENDERED_MAX_LUM + FC5_OFFSET);
  const results = SETS.map((_, k) => actorMean(k));
  // Task 10.3: the face share uses the real quad (support/silhouette-face.ts). Ratios, old (footprint quad) -> new (10.1 quad):
  // Woody 7.73 -> 6.79 | Wolfy 3.64 -> 3.73 | Drac 4.09 -> 4.11 | Mummie 5.95 -> 5.89 | Franky 4.44 -> 4.38. All >= 3.0 at every tier.
  it("reports the values", () => {
    console.info(`F4 FC5 CPU (tier independent: no tier input exists before task 9.6) ${NAMES.map((n, k) => `${n} ${ratio(results[k]!).toFixed(2)}`).join(" | ")}`);
    expect(results).toHaveLength(5);
  });
  it.each(TIERS.flatMap((t) => NAMES.map((n, k) => ({ t, n, k }))))("$n at $t: ratio at least 3.0", ({ k }) => {
    expect(ratio(results[k]!)).toBeGreaterThanOrEqual(3.0);
  });
  // Report only: FC5 is measured on the whole actor, and the painted faces cannot be decoded in Node. Measured with the
  // vector fallback faces, Drac normal (2.50) and Franky normal (2.95) are below 3.0 on their own; the actor mean passes.
  it("reports the fallback face ratios alone (normal, frightened)", () => {
    const line = NAMES.map((n, k) => `${n} ${ratio(faceMeanLum(k, 0)).toFixed(2)}/${ratio(faceMeanLum(k, 1)).toFixed(2)}`);
    console.info(`F4 FC5 CPU fallback faces alone: ${line.join(" | ")}`);
    expect(line).toHaveLength(5);
  });
});
