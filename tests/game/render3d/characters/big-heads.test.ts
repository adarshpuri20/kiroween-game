// characters-feel-world task 9.2 (F.2): every character's head part is wider than its body part, measured on the
// geometry of the parts that the built scene's rigs are made from. Ratio 1.15 is Kiro's proposal for Forest (gate F).
// **Validates: Requirements 32.3, 32.5**
import type { Mesh } from "three";
import { describe, expect, it } from "vitest";
import { buildForm, triangleCount } from "../../../../game/render3d/characters/build-geometry";
import {
  FACE_QUAD_CAP_M, FACE_TORSO_RATIO, FACE_WIDE_HEAD_RATIO, faceMetrics, faceQuadSize, halfHeightQuadM,
} from "../../../../game/render3d/characters/faces/face-size";
import type { ActorRig } from "../../../../game/render3d/characters/rig";
import type { CharForm, CharSet, FormKey } from "../../../../game/render3d/characters/parts";
import { WOODY } from "../../../../game/render3d/characters/woody";
import { MONSTER_SETS } from "../../../../game/render3d/monster-rigs";
import { buildScene } from "../../../../game/render3d/scene";
import { buildSyntheticMaze } from "../../../support/synthetic-maze";
import { ACTOR_TRIANGLE_CAP, FORM_KEYS, builtForm, totalTriangles } from "./form-checks";
import { syntheticCity } from "../../../support/synthetic-city";

const maze = buildSyntheticMaze({ cols: 4, rows: 4, spacing: 60, seed: 0 });
const handle = buildScene(maze, syntheticCity(maze));

/** Authoring axis across the street: Woody and Wolfy face +x (across is z), the others face +z (across is x). */
const ACROSS: Record<string, "x" | "z"> = { woody: "z", wolfy: "z", drac: "x", mummie: "x", franky: "x" };
const ACTORS: { name: string; set: CharSet; rig: ActorRig }[] = [
  { name: "woody", set: WOODY, rig: handle.woody },
  ...["wolfy", "drac", "mummie", "franky"].map((name, i) => ({ name, set: MONSTER_SETS[i]!, rig: handle.monsters[i]! })),
];
const FORMS: FormKey[] = ["active", "frightened"];

function widthOf(form: CharForm, part: string, axis: "x" | "z", height: number): number {
  const p = form.find((q) => q.name === part);
  if (!p) throw new Error(`no part ${part}`);
  const g = buildForm([p], height);
  const geo = g.body!;
  geo.computeBoundingBox();
  const b = geo.boundingBox!;
  return axis === "x" ? b.max.x - b.min.x : b.max.z - b.min.z;
}

const HEAD_NAME: Record<string, string> = { drac: "face" };

describe("big heads (task 9.2)", () => {
  for (const a of ACTORS) {
    for (const key of FORMS) {
      it(`${a.name} ${key}: the head part is wider than the body part (ratio at least 1.15)`, () => {
        const head = HEAD_NAME[a.name] ?? "head";
        const h = a.set.heightM[key];
        const ratio = widthOf(a.set[key], head, ACROSS[a.name]!, h) / widthOf(a.set[key], "body", ACROSS[a.name]!, h);
        expect(ratio).toBeGreaterThanOrEqual(1.15);
      });

      // Task 10.3 (was 9.4: quad = footprint x scale, only "wider than the torso"). Now the real faceQuadSize from the
      // built rig's metrics: narrow bodies >= 1.8 x torso, wide bodies >= min(28 m, 2.5 x head), never above the 28 m
      // cap, and at least the half-height quad. Gate D-F decision: relax for wide bodies.
      it(`${a.name} ${key}: the real face quad follows the 10.1 size rules`, () => {
        const idx = ACTORS.indexOf(a);
        const metrics = faceMetrics(a.set, idx, key)!;
        const s = a.rig.inner.scale.y;
        const quad = faceQuadSize(metrics, s);
        const torso = widthOf(a.set[key], "body", ACROSS[a.name]!, a.set.heightM[key]) * s;
        const head = widthOf(a.set[key], HEAD_NAME[a.name] ?? "head", ACROSS[a.name]!, a.set.heightM[key]) * s;
        console.info(`FACE QUAD ${a.name} ${key} quad ${quad.toFixed(2)} m, ${(quad / torso).toFixed(2)}x torso, ${(quad / head).toFixed(2)}x head, wide ${metrics.wide}`);
        expect(quad).toBeLessThanOrEqual(FACE_QUAD_CAP_M + 1e-6);
        expect(quad).toBeGreaterThanOrEqual(halfHeightQuadM(metrics.heightM * s) - 1e-6);
        if (metrics.wide) expect(quad).toBeGreaterThanOrEqual(Math.min(FACE_QUAD_CAP_M, FACE_WIDE_HEAD_RATIO * metrics.headM * s) - 1e-6);
        else expect(quad).toBeGreaterThanOrEqual(FACE_TORSO_RATIO * metrics.torsoM * s - 1e-6);
      });
    }

    it(`${a.name}: every Form stays at or below ${ACTOR_TRIANGLE_CAP} triangles`, () => {
      const counts = FORM_KEYS.map((k) => totalTriangles(builtForm(a.set, k)));
      console.info(`BIGHEAD TRIS ${a.name} ${FORM_KEYS.map((k, i) => `${k} ${counts[i]}`).join(" ")}`);
      for (const n of counts) expect(n).toBeLessThanOrEqual(ACTOR_TRIANGLE_CAP);
    });

    it(`${a.name}: the built rig is made from this part list`, () => {
      let built = 0;
      a.rig.forms.active.traverse((o) => {
        const m = o as Mesh;
        if (m.isMesh && !o.name.endsWith("-outline")) built += triangleCount(m.geometry);
      });
      const g = buildForm(a.set.active, a.set.heightM.active);
      expect(built).toBe(triangleCount(g.body) + triangleCount(g.glow));
    });
  }
});
