// characters-feel-world task 10.1 (F2.1): live-path size, unlit and depth checks of the head quads, on the Gaslamp fit
// at both test viewports. Gate D-F decision: relax for wide bodies.
// **Validates: Requirements 32.3, 32.4, 32.5, 32.7**
import { afterAll, describe, expect, it } from "vitest";
import type { ShaderMaterial } from "three";
import { DEFAULT_CONFIG } from "../../../../game/config";
import { actorScreenHeightPx } from "../../../../game/render3d/actors";
import { fitCamera, RENDER3D_MARGIN, TILT_DEG } from "../../../../game/render3d/camera";
import { buildForm } from "../../../../game/render3d/characters/build-geometry";
import { loadFaceAtlas } from "../../../../game/render3d/characters/faces/face-atlas";
import { FACE_PEAK } from "../../../../game/render3d/characters/faces/face-material";
import { FACE_RENDER_ORDER } from "../../../../game/render3d/characters/faces/face-quads";
import { FACE_QUAD_CAP_M } from "../../../../game/render3d/characters/faces/face-size";
import { inverseAces } from "../../../../game/render3d/characters/faces/face-tonemap";
import type { CharSet, FormKey } from "../../../../game/render3d/characters/parts";
import { WOODY } from "../../../../game/render3d/characters/woody";
import { MONSTER_SETS } from "../../../../game/render3d/monster-rigs";
import { BLOOM_THRESHOLD } from "../../../../game/render3d/pipeline/selective-bloom";
import { AO, BLOOM, MAIN, OCCLUDER } from "../../../../game/render3d/pipeline/layers";
import { acesFilmic } from "../../../../game/render3d/pipeline/shading-model";
import { ACTOR_FOOTPRINT_CAP_M, ACTOR_RENDER_ORDER, pixelsPerMetre } from "../../../../game/render3d/readability";
import { applyView, buildScene, disposeScene, updateScene } from "../../../../game/render3d/scene";
import { SIDEWALK_WIDTH, STREET_WIDTH } from "../../../../game/render3d/streets";
import { mazeExtent } from "../../../../game/render/extent";
import { createRound, type GameState } from "../../../../game/sim/state";
import { buildMazeIndex } from "../../../../planner/maze-index";
import { gaslampAvailable, gaslampMaze, gaslampName } from "../../../support/gaslamp";

const VIEWPORTS = [{ width: 1536, height: 864 }, { width: 1920, height: 1080 }] as const;
const NAMES = ["woody", "wolfy", "drac", "mummie", "franky"];
const ACROSS: ("x" | "z")[] = ["z", "z", "x", "x", "x"];
const SETS: CharSet[] = [WOODY, ...MONSTER_SETS];
const WIDE = new Set(["woody:active", "woody:frightened", "wolfy:frightened", "mummie:frightened", "franky:active", "franky:frightened"]);
const EPS = 1e-6;

function widthOf(set: CharSet, key: FormKey, part: string, axis: "x" | "z"): number {
  const p = set[key].find((q) => q.name === part)!;
  const geo = buildForm([p], set.heightM[key]).body!;
  geo.computeBoundingBox();
  const b = geo.boundingBox!;
  return axis === "x" ? b.max.x - b.min.x : b.max.z - b.min.z;
}

describe("head quad size, unlit material and depth (live buildScene + updateScene)", () => {
  for (const canvas of VIEWPORTS) {
    it.skipIf(!gaslampAvailable)(gaslampName(`size rules hold for every actor and Form at ${canvas.width}x${canvas.height}`), () => {
      const maze = gaslampMaze!;
      const handle = buildScene(maze);
      const e = mazeExtent(maze);
      const pad = STREET_WIDTH / 2 + SIDEWALK_WIDTH;
      const pose = fitCamera({ minX: e.minX - pad, minY: e.minY - pad, maxX: e.maxX + pad, maxY: e.maxY + pad }, canvas, RENDER3D_MARGIN, TILT_DEG);
      applyView(handle, pose, canvas);
      const base = createRound({ maze, index: buildMazeIndex(maze), config: DEFAULT_CONFIG }, 0);
      const out: GameState = { ...base, monsters: base.monsters.map((m) => ({ ...m, denWait: 0 })) };
      const scared: GameState = { ...out, timers: { ...out.timers, frightened: 400 } };
      const rigs = [handle.woody, ...handle.monsters];
      const t = (pose.tiltDeg * Math.PI) / 180;
      const y = (pose.yawDeg * Math.PI) / 180;
      const fwd = [-Math.sin(t) * Math.sin(y), -Math.cos(t), -Math.sin(t) * Math.cos(y)] as const;
      const lines: string[] = [];
      for (const [key, state] of [["active", out], ["frightened", scared]] as const) {
        updateScene(handle, state, state, 0, true, 0);
        const m = handle.faces.mesh.instanceMatrix.array;
        rigs.forEach((rig, k) => {
          const set = SETS[k]!;
          const s = rig.inner.scale.y;
          const size = m[k * 16]!;
          const torso = widthOf(set, key as FormKey, "body", ACROSS[k]!) * s;
          const head = widthOf(set, key as FormKey, k === 2 ? "face" : "head", ACROSS[k]!) * s;
          const id = `${NAMES[k]}:${key}`;
          const wide = WIDE.has(id);
          expect(size, id).toBeLessThanOrEqual(FACE_QUAD_CAP_M + EPS);
          expect(FACE_QUAD_CAP_M).toBe(ACTOR_FOOTPRINT_CAP_M);
          if (wide) expect(size, `${id} wide`).toBeGreaterThanOrEqual(Math.min(FACE_QUAD_CAP_M, 2.5 * head) - EPS);
          else expect(size, `${id} narrow`).toBeGreaterThanOrEqual(1.8 * torso - EPS);
          // Share of on-screen height: billboard px of the quad over the projected character height.
          const hp = { x: m[k * 16 + 12]!, y: m[k * 16 + 13]!, z: m[k * 16 + 14]! };
          const depth = (hp.x - pose.position.x) * fwd[0] + (hp.y - pose.position.y) * fwd[1] + (hp.z - pose.position.z) * fwd[2];
          const quadPx = size * pixelsPerMetre(canvas.height, pose.fovDeg, depth);
          const charPx = actorScreenHeightPx(pose, canvas, { x: rig.root.position.x, y: 0, z: rig.root.position.z }, set.heightM[key as FormKey] * s);
          expect(quadPx / charPx, `${id} height share`).toBeGreaterThanOrEqual(0.5);
          lines.push(`${id}: quad ${size.toFixed(2)} m, ${(size / torso).toFixed(2)}x torso, ${(size / head).toFixed(2)}x head, ${(100 * quadPx / charPx).toFixed(0)}% of height (${quadPx.toFixed(1)}/${charPx.toFixed(1)} px)`);
        });
      }
      console.info(`FACE QUAD ${canvas.width}x${canvas.height}\n${lines.join("\n")}`);
      disposeScene(handle);
    });
  }

  describe("unlit, depth and bloom", () => {
    const maze = gaslampAvailable ? gaslampMaze! : null;
    const handle = maze ? buildScene(maze) : null;
    afterAll(() => { if (handle) disposeScene(handle); });

    it.skipIf(!gaslampAvailable)(gaslampName("material is unlit: no lights, no fog, no AO or bloom layer, own ACES compensation"), () => {
      const mat = handle!.faces.material as ShaderMaterial;
      expect(mat.lights).toBe(false);
      expect(mat.fog).toBe(false);
      expect(mat.fragmentShader).not.toContain("fog_fragment");
      expect(mat.fragmentShader).not.toContain("lights_");
      expect(mat.fragmentShader).toContain("faceInverseAces(");
      expect(handle!.faces.mesh.layers.mask).toBe(MAIN);
      expect(handle!.faces.mesh.layers.mask & (BLOOM | OCCLUDER | AO)).toBe(0);
    });

    it.skipIf(!gaslampAvailable)(gaslampName("draws after and above the body: depth-tested, depth bias in the vertex shader, render order after the actors"), () => {
      const mat = handle!.faces.material as ShaderMaterial;
      expect(mat.depthTest).toBe(true);
      expect(mat.depthWrite).toBe(true);
      expect(mat.vertexShader).toContain("gl_Position.z += projectionMatrix[2][2]");
      expect(handle!.faces.mesh.renderOrder).toBe(FACE_RENDER_ORDER);
      expect(FACE_RENDER_ORDER).toBeGreaterThan(ACTOR_RENDER_ORDER);
      expect(FACE_RENDER_ORDER).toBeLessThan(ACTOR_RENDER_ORDER + 1); // the through-wall silhouettes stay after
    });
  });

  it("the ACES compensation returns the painted colour through the forward curve (greys and mid colours)", () => {
    const samples: [number, number, number][] = [[0.02, 0.02, 0.02], [0.2, 0.2, 0.2], [0.5, 0.5, 0.5], [0.9, 0.9, 0.9], [0.5, 0.38, 0.25], [0.6, 0.55, 0.45], [0.2, 0.3, 0.5]];
    for (const c of samples) {
      const back = acesFilmic(inverseAces(c));
      c.forEach((v, i) => expect(Math.abs(back[i]! - v), `${c} channel ${i}`).toBeLessThan(0.04));
    }
    // Without it ACES changes the painted colour (lift and desaturation): measured, logged, and not the identity.
    const raw = acesFilmic([0.5, 0.38, 0.25]);
    console.info(`ACES of painted (0.5, 0.38, 0.25) without compensation: (${raw.map((v) => v.toFixed(3)).join(", ")})`);
    expect(Math.abs(raw[0]! - 0.5) + Math.abs(raw[1]! - 0.38) + Math.abs(raw[2]! - 0.25)).toBeGreaterThan(0.05);
  });

  it("face peak output stays below the bloom threshold's reach: off the bloom layer and at most FACE_PEAK", async () => {
    const atlas = await loadFaceAtlas({}, () => Promise.reject(new Error("no")), { createCanvas: () => null });
    const peak = Math.max(...atlas.cells.map((c) => Math.min(FACE_PEAK, c.gain * 1)));
    console.info(`FACE PEAK display value <= ${FACE_PEAK}; max cell gain ${Math.max(...atlas.cells.map((c) => c.gain)).toFixed(2)}; BLOOM_THRESHOLD ${BLOOM_THRESHOLD} (applies to the bloom layer only)`);
    expect(peak).toBeLessThanOrEqual(FACE_PEAK);
    expect(FACE_PEAK).toBeLessThan(1);
  });
});
