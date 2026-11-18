// visual-city-shape task 2.1: measures the real Triangle_Split of the CURRENT (old city) Gaslamp scene.
// Counts triangles and draw calls per category for every pass of every tier, using the same layer masks
// as pass-cost.ts. Changes no Actor geometry. Prints a table (`TRIANGLE-SPLIT ...`) for design.md.
// **Validates: Requirements 15.1, 15.2, 15.3, 14.5**
import type { BufferGeometry, InstancedMesh, Object3D } from "three";
import { describe, expect, it } from "vitest";
import { applyWolfyForm } from "../../../../game/render3d/actor-meshes";
import { SHADOW_CAMERA_MASK } from "../../../../game/render3d/actor-silhouettes";
import { AO, BLOOM, MAIN, OCCLUDER } from "../../../../game/render3d/pipeline/layers";
import type { QualityTier } from "../../../../game/render3d/quality/tier-selector";
import { buildScene, type SceneHandle } from "../../../../game/render3d/scene";
import { gaslampAvailable, gaslampMaze, gaslampName } from "../../../support/gaslamp";
import { gaslampCity } from "../../../support/gaslamp-city";
import { FIXED, passCost } from "./pass-cost";

export const CATEGORIES = ["buildings", "streets", "slab", "trees", "actors", "other"] as const;
export type Category = (typeof CATEGORIES)[number];
export type Cell = { calls: number; tris: number };
export type PassSplit = { pass: string; cells: Record<Category, Cell>; fixedCalls: number; fixedTris: number };

/** Mesh name to category. Actor rigs are found by ancestry (see `actorRoots`). Old-city names only. */
const BY_NAME: Record<string, Category> = {
  walls: "buildings", wallsLow: "buildings", roofs: "buildings", roofsLow: "buildings",
  asphalt: "streets", sidewalk: "streets", streetDetail: "streets",
  deck: "slab", mist: "slab",
  trees: "trees",
  actorSilhouettes: "actors", actorFaces: "actors",
};

function visibleChain(o: Object3D): boolean {
  for (let p: Object3D | null = o; p; p = p.parent) if (!p.visible) return false;
  return true;
}

function triangles(g: BufferGeometry): number {
  const index = g.getIndex();
  return Math.floor((index ? index.count : g.getAttribute("position").count) / 3);
}

function emptyCells(): Record<Category, Cell> {
  return Object.fromEntries(CATEGORIES.map((c) => [c, { calls: 0, tris: 0 }])) as Record<Category, Cell>;
}

function categoryOf(o: Object3D, actors: ReadonlySet<Object3D>): Category {
  for (let p: Object3D | null = o; p; p = p.parent) if (actors.has(p)) return "actors";
  return BY_NAME[o.name] ?? "other";
}

export function splitPass(h: SceneHandle, mask: number, castOnly = false): Record<Category, Cell> {
  const actors = new Set<Object3D>([h.woody.root, ...h.monsters.map((m) => m.root)]);
  const cells = emptyCells();
  h.scene.traverse((o) => {
    const r = o as Object3D & { isMesh?: boolean; isPoints?: boolean; geometry?: BufferGeometry };
    if ((!r.isMesh && !r.isPoints) || !r.geometry || !visibleChain(o)) return;
    if ((o.layers.mask & mask) === 0) return;
    if (castOnly && (!r.isMesh || !o.castShadow)) return;
    const copies = (o as InstancedMesh).isInstancedMesh === true ? (o as InstancedMesh).count : 1;
    if (copies <= 0) return;
    const cell = cells[categoryOf(o, actors)];
    cell.calls += 1;
    if (r.isMesh) cell.tris += triangles(r.geometry) * copies;
  });
  return cells;
}

/** Scene passes of a tier, as in pass-cost.ts, with the fixed full-screen cost of the post passes. */
export function tierSplit(h: SceneHandle, tier: QualityTier): PassSplit[] {
  passCost(h, tier); // sets the contact-blob visibility for the tier
  const out: PassSplit[] = [{ pass: "main", cells: splitPass(h, MAIN), fixedCalls: 0, fixedTris: 0 }];
  // Spec C task 2.5: the shadow pass is its own column at High and Medium; Low has none.
  if (tier !== "low") {
    out.push({ pass: "shadow", cells: splitPass(h, SHADOW_CAMERA_MASK, true), fixedCalls: 0, fixedTris: 0 });
  }
  if (tier === "high") {
    out.push({ pass: "gtao normal render", cells: splitPass(h, AO), fixedCalls: FIXED.gtaoFullscreen, fixedTris: FIXED.gtaoFullscreen });
  }
  if (tier !== "low") {
    const post = FIXED.unrealBloom + FIXED.bloomBlend + FIXED.output;
    out.push({ pass: "bloom emitter render", cells: splitPass(h, BLOOM | OCCLUDER), fixedCalls: post, fixedTris: post });
  }
  // The vignette is folded into the grade pass (counted in `post` above) at High and Medium; only Low draws it.
  if (tier === "low") out.push({ pass: "vignette", cells: emptyCells(), fixedCalls: FIXED.vignette, fixedTris: 2 });
  return out;
}

function row(splits: readonly PassSplit[], c: Category): string {
  const tri = splits.map((s) => Math.round(s.cells[c].tris / 100) / 10).join(" / ");
  const total = splits.reduce((a, s) => a + s.cells[c].tris, 0);
  const calls = splits.map((s) => s.cells[c].calls).join(" / ");
  const exact = splits.map((s) => s.cells[c].tris).join(",");
  return `${c}: ${tri} (sum ${(total / 1000).toFixed(1)}k) calls ${calls} exact ${exact}`;
}

function drawnScene(): SceneHandle {
  // Task 17.2: the real committed gaslamp.buildings.json, read from disk.
  const h = buildScene(gaslampMaze!, gaslampCity(gaslampMaze!));
  for (const rig of h.monsters) applyWolfyForm(rig, "active", "normal");
  return h;
}

describe("Triangle_Split of the built Gaslamp scene (new city, real footprints)", () => {
  it.each(["high", "medium", "low"] as const)(gaslampName("%s: categories add up to the pass-cost totals"), (tier) => {
    if (!gaslampAvailable) return;
    const h = drawnScene();
    const splits = tierSplit(h, tier);
    const cost = passCost(h, tier);
    const tris = splits.reduce((a, s) => a + s.fixedTris + CATEGORIES.reduce((b, c) => b + s.cells[c].tris, 0), 0);
    const calls = splits.reduce((a, s) => a + s.fixedCalls + CATEGORIES.reduce((b, c) => b + s.cells[c].calls, 0), 0);
    expect(tris).toBe(cost.triangles);
    expect(calls).toBe(cost.drawCalls);
    // Task 14.3: every pass counted (including GTAO) against the fixed caps. Never raise them.
    expect(cost.drawCalls, `${tier} calls`).toBeLessThanOrEqual(80);
    expect(cost.triangles, `${tier} triangles`).toBeLessThanOrEqual(250_000);
    const lines = [`TRIANGLE-SPLIT ${tier} passes: ${splits.map((s) => s.pass).join(" / ")}`];
    for (const c of CATEGORIES) lines.push(`TRIANGLE-SPLIT ${tier} ${row(splits, c)}`);
    lines.push(`TRIANGLE-SPLIT ${tier} fixed full-screen: ${splits.reduce((a, s) => a + s.fixedTris, 0)} tris, ${splits.reduce((a, s) => a + s.fixedCalls, 0)} calls`);
    lines.push(`TRIANGLE-SPLIT ${tier} TOTAL ${cost.triangles} tris, ${cost.drawCalls} calls`);
    console.log(lines.join("\n"));
  });

  it(gaslampName("the measurement changes no Actor geometry: Actor rigs are only read"), () => {
    if (!gaslampAvailable) return;
    const h = drawnScene();
    const before = splitPass(h, MAIN).actors;
    tierSplit(h, "high");
    expect(splitPass(h, MAIN).actors).toEqual(before);
  });
});
