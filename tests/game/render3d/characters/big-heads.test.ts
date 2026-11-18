// characters-feel-world task 9.2 (F.2): every character's head part is wider than its body part, measured on the
// geometry of the parts that the built scene's rigs are made from. Ratio 1.15 is Kiro's proposal for Forest (gate F).
// **Validates: Requirements 32.3, 32.5**
import type { Mesh } from "three";
import { describe, expect, it } from "vitest";
import { buildForm, triangleCount } from "../../../../game/render3d/characters/build-geometry";
import { headAnchor } from "../../../../game/render3d/characters/faces/face-quads";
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

      // Task 9.4: the face quad (0.9 x footprint art, as built in face-quads.ts: footprint x actor scale) is wider than the torso.
      it(`${a.name} ${key}: the face quad (footprint x actor scale) is wider than the torso`, () => {
        const anchor = headAnchor(a.set, key, 0)!;
        const quad = anchor.size * a.rig.inner.scale.y;
        const torso = widthOf(a.set[key], "body", ACROSS[a.name]!, a.set.heightM[key]) * a.rig.inner.scale.y;
        console.info(`FACE QUAD ${a.name} ${key} quad ${quad.toFixed(3)} torso ${torso.toFixed(3)}`);
        expect(quad).toBeGreaterThan(torso);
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
