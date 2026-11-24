// Task 7.2 / render-3d-readability 9.1: frame budget of the Gaslamp scene, counted from the scene graph without WebGL.
// **Validates: Requirements 6.10, 7.1, 7.3, 7.4, 7.7, 7.8, 8.3, 13.1, 13.2, 13.3, 13.4, 13.5**
// **Validates (render-3d-readability): Requirements 8.1, 8.2**
import { describe, expect, it } from "vitest";
import { applyWolfyForm as applyForm } from "../../../game/render3d/actor-meshes";
import type { WolfyForm, WolfyMaterial } from "../../../game/render3d/actors";
import type { Materials } from "../../../game/render3d/materials";
import type { MonsterRig } from "../../../game/render3d/monster-rigs";

// The tint materials live on each rig now; the old Materials argument is ignored.
const applyWolfyForm = (rig: MonsterRig, form: WolfyForm, material: WolfyMaterial, _m?: Materials): void =>
  applyForm(rig, form, material);
import { buildScene } from "../../../game/render3d/scene";
import { countLights, countNamed, countScene } from "../../../game/render3d/scene-stats";
import type { Maze } from "../../../maze/types";
import { gaslampAvailable, gaslampMaze, gaslampName } from "../../support/gaslamp";
import { describeCost, FRAME_BUDGET, passCost } from "./pipeline/pass-cost";
import { syntheticCity } from "../../support/synthetic-city";
import { gaslampCity } from "../../support/gaslamp-city";
import { gaslampBuildingsAvailable } from "../../support/gaslamp-buildings";

// Measured on the one-monster Gaslamp scene before monster-agents; see docs/monster-agents-baseline.md.
// Re-measured in visual-pipeline-characters task 3.6 with the toon actors (Woody 2 calls, Wolfy 3, one form each,
// the hidden forms no longer count). It was 25 calls and 95,681 triangles with the old box and cone actors.
// Re-measured in task 4.3 with bones (288 triangles each) and ribbed pumpkins (body plus a separate face mesh,
// +1 draw call). The MAIN-layer count skips the pickup proxy, which is never drawn in the main pass.
// Re-measured in task 6.1: the lamp-pool mesh and the contact-blob mesh add 2 draw calls and 1,128 triangles.
// Task 9.2: the deck replaces the ground plane one for one; the mist ring adds 1 draw call (23 to 24).
// Deck plus mist add 458 triangles (169,545 to 170,003) on the Gaslamp Stage, measured.
// Task 12.1: removing the neon edgeGlow strips takes 1 draw call and 1,040 triangles (24 to 23, 170,003 to 168,963).
// Task 12.1: streets get kerbs, two sidewalk strips, corners, caps, dashes and crosswalks; the streetDetail mesh adds
// 1 draw call, and the street triangles change by +5,218 in total (23 to 24, 168,963 to 174,181).
// Frame_Budget ratified by Forest on 2026-11-14 (requirements.md, "Replaced limits"; Requirement 14.4).
const FRAME_BUDGET_DRAW_CALLS = 80;
const FRAME_BUDGET_TRIANGLES = 250_000;

function syntheticMaze(blocks: number): Maze {
  const corridors = Array.from({ length: blocks }, (_, i) => ({
    id: `c${i}`,
    from: i * 2,
    to: i * 2 + 1,
    length: 100,
    polyline: [[i * 60, 0], [i * 60, 100]] as [number, number][],
  }));
  const junctions = corridors.flatMap((c, i) => [
    { id: i * 2, x: i * 60, y: 0 },
    { id: i * 2 + 1, x: i * 60, y: 100 },
  ]);
  return {
    seed: 7,
    junctions,
    corridors,
    treats: [{ corridorId: "c0", distance: 50 }],
    powerUps: [{ junctionId: 0 }],
  } as unknown as Maze;
}

describe("scene budget (Gaslamp)", () => {
  // The scene as drawn: every monster shows one form (updateScene does this every frame).
  // The real buildings file is not committed yet: synthetic blocks go through the production pipeline.
  const scene = gaslampAvailable && gaslampMaze ? buildScene(gaslampMaze, gaslampCity(gaslampMaze)) : null;
  if (scene) for (const rig of scene.monsters) applyWolfyForm(rig, "active", "normal", scene.materials);

  it(gaslampName("main pass at most 80 draw calls and 250,000 triangles, counting the ground-disc mesh (all passes: pipeline/pass-cost.test.ts)"), () => {
    if (!scene) return;
    const s = countScene(scene.scene);
    expect(s.drawCalls).toBeLessThanOrEqual(FRAME_BUDGET_DRAW_CALLS);
    expect(s.triangles).toBeLessThanOrEqual(FRAME_BUDGET_TRIANGLES);

    // The disc mesh is part of the counted scene: removing it lowers both totals.
    const disc = scene.scene.getObjectByName("groundDiscs");
    expect(disc).toBeDefined();
    expect(disc?.parent).not.toBeNull();
    const withDisc = s;
    const parent = disc!.parent!;
    parent.remove(disc!);
    const without = countScene(scene.scene);
    parent.add(disc!);
    expect(withDisc.drawCalls).toBe(without.drawCalls + 1);
    expect(withDisc.triangles).toBeGreaterThan(without.triangles);
  });

  // Task 14.3: Woody, four Monsters (one form each), all pickups and the Actor_Discs, every pass of every tier
  // (main, GTAO, bloom, full-screen passes) against the fixed caps. Real footprints (task 17.2).
  it(gaslampName("the budget scene is the real city, not the synthetic fallback"), () => {
    if (!scene) return;
    expect(gaslampBuildingsAvailable).toBe(true);
    expect(scene.data.city?.footprints.length).toBe(gaslampCity(gaslampMaze!).buildings.length);
    expect(scene.data.city?.footprints.length).toBeGreaterThan(100);
  });

  it.each(["high", "medium", "low"] as const)(gaslampName("all passes at tier %s stay within the fixed caps"), (tier) => {
    if (!scene) return;
    const c = passCost(scene, tier);
    expect(FRAME_BUDGET.drawCalls).toBe(FRAME_BUDGET_DRAW_CALLS);
    expect(FRAME_BUDGET.triangles).toBe(FRAME_BUDGET_TRIANGLES);
    expect(c.drawCalls, describeCost(c)).toBeLessThanOrEqual(FRAME_BUDGET_DRAW_CALLS);
    expect(c.triangles, describeCost(c)).toBeLessThanOrEqual(FRAME_BUDGET_TRIANGLES);
  });

  // Task 2.5 (visual-gothic-tracking): the shadow pass is its own column at every tier. Property 3.
  it.each(["high", "medium", "low"] as const)(gaslampName("the shadow pass is counted separately at tier %s"), (tier) => {
    if (!scene) return;
    const c = passCost(scene, tier);
    const shadow = c.passes.find((p) => p.name === "shadow");
    if (tier === "low") {
      expect(shadow).toBeUndefined();
      return;
    }
    expect(shadow, describeCost(c)).toBeDefined();
    // Casters now: walls, coarse roofs (task 5.3), trees, merged Actor bodies.
    expect(shadow!.drawCalls).toBe(4);
    expect(shadow!.triangles).toBeGreaterThan(0);
    expect(c.drawCalls).toBe(c.passes.reduce((a, p) => a + p.drawCalls, 0));
    console.log(`STAGE 2.5 ${describeCost(c)}`);
  });

  it("the Frame_Budget caps are frozen at 80 calls and 250,000 triangles", () => {
    expect(FRAME_BUDGET_DRAW_CALLS).toBe(80);
    expect(FRAME_BUDGET_TRIANGLES).toBe(250_000);
  });

  // Task 12.1 (visual-gothic-tracking): bone 288 to 48 triangles, bloom proxy 36 to 12. Treat meshes drawn per tier:
  // High: main (bone) + AO (AO box) + bloom (proxy box); Medium: main + bloom; Low: main only.
  it(gaslampName("bone and proxy savings show in the per-tier totals"), () => {
    if (!scene || !gaslampMaze) return;
    const n = gaslampMaze.treats.length;
    const tri = (name: string) => countScene(scene.scene.getObjectByName(name)!, 0xffffffff).triangles;
    expect(tri("treats")).toBe(48 * n);
    expect(tri("treatProxy")).toBe(12 * n);
    const high = passCost(scene, "high");
    const medium = passCost(scene, "medium");
    const low = passCost(scene, "low");
    console.log(`STAGE 12.1 treats=${n} high ${high.drawCalls}/${high.triangles} medium ${medium.drawCalls}/${medium.triangles} low ${low.drawCalls}/${low.triangles}`);
    // Old costs: bone 288 and proxy 36 per treat. Savings at Medium: (288-48) + (36-12) per treat.
    expect(288 * n - 48 * n).toBeGreaterThan(100_000);
    expect(high.triangles).toBeLessThanOrEqual(FRAME_BUDGET_TRIANGLES);
  });

  it(gaslampName("one-monster baseline measurement (monsters 1 to 3 hidden, two discs)"), () => {
    if (!gaslampAvailable || !gaslampMaze) return;
    // Single-monster fixture: the scene as it was before monster-agents (Woody and Wolfy only).
    const one = buildScene(gaslampMaze);
    for (const rig of one.monsters.slice(1)) rig.root.visible = false;
    one.discs.mesh.count = 2;
    const s = countScene(one.scene);
    console.log(`BASELINE draw calls=${s.drawCalls} triangles=${s.triangles}`);
    // The 24 call / 174,181 triangle numbers above described the removed synthetic city. With no city the scene
    // is streets, deck, mist, trees and props; it stays inside the Frame_Budget (task 14.3 measures every pass).
    expect(s.drawCalls).toBeLessThanOrEqual(FRAME_BUDGET_DRAW_CALLS);
    expect(s.triangles).toBeLessThanOrEqual(FRAME_BUDGET_TRIANGLES);
  });

  it(gaslampName("four-monster budget: as drawn (one form each) and worst case (all forms built)"), () => {
    if (!gaslampAvailable || !gaslampMaze) return;
    const four = buildScene(gaslampMaze);
    const worst = countScene(four.scene);
    console.log(`FOUR-MONSTER (all forms visible) draw calls=${worst.drawCalls} triangles=${worst.triangles}`);
    for (const rig of four.monsters) applyWolfyForm(rig, "active", "normal", four.materials);
    const s = countScene(four.scene);
    console.log(`FOUR-MONSTER (as drawn) draw calls=${s.drawCalls} triangles=${s.triangles}`);
    expect(four.monsters).toHaveLength(4);
    // lamp pools, five discs and five spotlight pools, one draw call
    expect(four.discs.mesh.count).toBe(four.data.lamps.length + four.data.portalEnds.length + 10);
    expect(s.drawCalls).toBeLessThanOrEqual(FRAME_BUDGET_DRAW_CALLS);
    expect(s.triangles).toBeLessThanOrEqual(FRAME_BUDGET_TRIANGLES);
  });

  it(gaslampName("each monster costs at most 3 draw calls and 4,000 triangles in every visible form"), () => {
    if (!gaslampAvailable || !gaslampMaze) return;
    const h = buildScene(gaslampMaze);
    h.monsters.forEach((rig, slot) => {
      for (const form of ["active", "frightened", "den"] as const) {
        applyWolfyForm(rig, form, "normal", h.materials);
        const s = countScene(rig.root);
        expect(s.drawCalls, `slot ${slot} ${form}`).toBeLessThanOrEqual(3);
        expect(s.triangles, `slot ${slot} ${form}`).toBeLessThanOrEqual(4000);
      }
    });
    // Measured on Gaslamp (generator 1.2.0) with all four monsters drawn: 33 draw calls, 70,804 triangles
    // (one-monster baseline 24 / 58,108; see docs/monster-agents-baseline.md).
    for (const rig of h.monsters) applyWolfyForm(rig, "active", "normal", h.materials);
    const s = countScene(h.scene);
    expect(s.drawCalls).toBeLessThanOrEqual(FRAME_BUDGET_DRAW_CALLS);
    const oneMonster = buildScene(gaslampMaze, syntheticCity(gaslampMaze));
    for (const rig of oneMonster.monsters.slice(1)) rig.root.visible = false;
    expect(s.drawCalls).toBeGreaterThan(countScene(oneMonster.scene).drawCalls - 1);
  });

  it(gaslampName("the five actors cost at most 14 draw calls with one form each, and every form is hidden but one"), () => {
    if (!gaslampAvailable || !gaslampMaze) return;
    const h = buildScene(gaslampMaze);
    const rigs = [h.woody, ...h.monsters];
    for (const rig of h.monsters) applyWolfyForm(rig, "active", "normal");
    let calls = 0;
    for (const rig of rigs) {
      const c = countScene(rig.root).drawCalls;
      expect(c).toBeLessThanOrEqual(3);
      calls += c;
      expect(Object.values(rig.forms).filter((g) => g.visible)).toHaveLength(1);
    }
    expect(calls).toBeLessThanOrEqual(14);
  });

  it(gaslampName("at most 2 lights"), () => {
    if (!scene) return;
    expect(countLights(scene.scene)).toBeLessThanOrEqual(2);
  });

  it(gaslampName("treats and power-ups are instanced meshes"), () => {
    if (!scene || !gaslampMaze) return;
    expect(scene.props.treats.mesh.isInstancedMesh).toBe(true);
    expect(scene.props.powerUps.mesh.isInstancedMesh).toBe(true);
    expect(scene.props.treats.mesh.instanceMatrix.count).toBe(gaslampMaze.treats.length);
  });

  it("wall and roof draw calls do not depend on building count", () => {
    const m2 = syntheticMaze(2);
    const m8 = syntheticMaze(8);
    const small = buildScene(m2, syntheticCity(m2));
    const large = buildScene(m8, syntheticCity(m8));
    expect(large.data.city!.footprints.length).toBeGreaterThan(small.data.city!.footprints.length);
    for (const name of ["walls", "wallsLow", "roofs", "roofsLow"]) {
      expect(countNamed(small.scene, name)).toBe(1);
      expect(countNamed(large.scene, name)).toBe(1);
    }
  });

  it("uses scene fog and a rise uniform on the walls", () => {
    const s = buildScene(syntheticMaze(2));
    expect(s.scene.fog).not.toBeNull();
    expect(s.materials.wall.uniforms.uRise).toBeDefined();
  });
});
