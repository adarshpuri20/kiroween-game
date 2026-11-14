// Pass-cost model (visual-pipeline-characters task 7.1, Requirement 13). Test helper, no WebGL.
// Counts the scene graph once for each pass layer mask, then adds the fixed full-screen costs of
// the three.js passes (counted from node_modules/three/examples/jsm/postprocessing, see FIXED below).
// Roofs are not on the AO layer and Baked_Lighting geometry is already inside the built scene,
// so both are handled by the real layer masks and geometries rather than by constants.
import { setBlobTier } from "../../../../game/render3d/contact-blobs";
import { AO, BLOOM, MAIN, OCCLUDER } from "../../../../game/render3d/pipeline/layers";
import type { SceneHandle } from "../../../../game/render3d/scene";
import { countScene } from "../../../../game/render3d/scene-stats";
import type { QualityTier } from "../../../../game/render3d/quality/tier-selector";

export type PassCost = { name: string; drawCalls: number; triangles: number };
export type TierCost = { tier: QualityTier; passes: PassCost[]; drawCalls: number; triangles: number };

/** Full-screen draws per pass. The FullScreenQuad of three.js is one triangle. */
const FULLSCREEN_TRIANGLE = 1;
export const FIXED = {
  /** GTAOPass default output: AO, Poisson denoise, copy of the read buffer, blend. */
  gtaoFullscreen: 4,
  /** UnrealBloomPass: high-pass 1, blur 5 mips x 2, composite 1, additive blend into its buffer 1. */
  unrealBloom: 13,
  /** SelectiveBloomPass additive blend onto the read buffer. */
  bloomBlend: 1,
  /** OutputPass (tone mapping and sRGB). MSAA is in the render targets and costs no draw call. */
  output: 1,
  /** The vignette is a 2-triangle plane drawn straight to the screen in every tier. */
  vignette: 1,
} as const;
const VIGNETTE_TRIANGLES = 2;

function fullscreen(name: string, calls: number): PassCost {
  return { name, drawCalls: calls, triangles: calls * FULLSCREEN_TRIANGLE };
}

/** Cost of one frame at `tier`. Sets the contact-blob visibility for the tier first. */
export function passCost(handle: SceneHandle, tier: QualityTier): TierCost {
  setBlobTier(handle.blobs, tier);
  const passes: PassCost[] = [{ name: "main", ...countScene(handle.scene, MAIN) }];
  if (tier === "high") {
    passes.push({ name: "gtao normal render", ...countScene(handle.scene, AO) });
    passes.push(fullscreen("gtao full-screen", FIXED.gtaoFullscreen));
  }
  if (tier !== "low") {
    passes.push({ name: "bloom emitter render", ...countScene(handle.scene, BLOOM | OCCLUDER) });
    passes.push(fullscreen("unreal bloom + blend", FIXED.unrealBloom + FIXED.bloomBlend));
    passes.push(fullscreen("output", FIXED.output));
  }
  passes.push({ name: "vignette", drawCalls: FIXED.vignette, triangles: VIGNETTE_TRIANGLES });
  return {
    tier,
    passes,
    drawCalls: passes.reduce((a, p) => a + p.drawCalls, 0),
    triangles: passes.reduce((a, p) => a + p.triangles, 0),
  };
}

/** One readable line per tier, for failure messages. */
export function describeCost(c: TierCost): string {
  const parts = c.passes.map((p) => `${p.name} ${p.drawCalls}/${p.triangles}`).join("; ");
  return `${c.tier}: ${c.drawCalls} draw calls, ${c.triangles} triangles (${parts})`;
}

export const FRAME_BUDGET = { drawCalls: 80, triangles: 250_000 } as const;

/** Empty string when the cost fits the Frame_Budget, otherwise a message with the totals. */
export function budgetFailure(costs: readonly TierCost[]): string {
  const bad = costs.filter((c) => c.drawCalls > FRAME_BUDGET.drawCalls || c.triangles > FRAME_BUDGET.triangles);
  if (bad.length === 0) return "";
  return `Frame_Budget (${FRAME_BUDGET.drawCalls} calls, ${FRAME_BUDGET.triangles} triangles) exceeded.\n` +
    costs.map(describeCost).join("\n");
}
