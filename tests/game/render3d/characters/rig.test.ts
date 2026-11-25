// visual-pipeline-characters task 3.6: the actor rig, its layers, draw calls, build-once identity, rim on every Form
// and the pose written by updateScene.
// **Validates: Requirements 7.2, 7.3, 7.5, 7.6, 7.7, 7.8, 9.5, 10.1, 10.2, 10.4, 10.5, 16.1, 17.5, 17.7, 17.8**
import fc from "fast-check";
import { Vector2, type Mesh, type MeshToonMaterial } from "three";
import { describe, expect, it } from "vitest";
import { DEFAULT_CONFIG } from "../../../../game/config";
import { applyWolfyForm } from "../../../../game/render3d/actor-meshes";
import { nextFacing } from "../../../../game/render3d/actors";
import { normaliseAngle } from "../../../../game/render3d/smooth-motion";
import { createActorRig, TINT_COLOURS, type ActorRig } from "../../../../game/render3d/characters/rig";
import { RIM_GLSL, RIM_STRENGTH } from "../../../../game/render3d/characters/rim";
import { createGradientMap, RIM_UNIFORMS } from "../../../../game/render3d/characters/toon";
import { WOODY } from "../../../../game/render3d/characters/woody";
import { AO, BLOOM, MAIN } from "../../../../game/render3d/pipeline/layers";
import { MONSTER_FRONT_YAW, MONSTER_SETS } from "../../../../game/render3d/monster-rigs";
import { buildScene, updateScene } from "../../../../game/render3d/scene";
import { countScene } from "../../../../game/render3d/scene-stats";
import { positionToXY, buildMazeIndex } from "../../../../planner/maze-index";
import { createRound, type GameState } from "../../../../game/sim/state";
import { gaslampAvailable, gaslampMaze, gaslampName } from "../../../support/gaslamp";
import { propConfig } from "../../../support/prop-config";

const shared = { gradientMap: createGradientMap(), viewportCss: new Vector2(1280, 720) };
const NAMES = ["woody", "wolfy", "drac", "mummie", "franky"];
const SETS = [WOODY, ...MONSTER_SETS];
const FORMS = ["active", "frightened", "den"] as const;

const buildAll = (): ActorRig[] => SETS.map((s, i) => createActorRig(NAMES[i]!, s, shared));
const meshes = (rig: ActorRig): Mesh[] => {
  const out: Mesh[] = [];
  rig.root.traverse((o) => { if ((o as Mesh).isMesh) out.push(o as Mesh); });
  return out;
};

function compileFragment(m: MeshToonMaterial): { fragment: string; uniforms: Record<string, unknown> } {
  const shader = {
    uniforms: {} as Record<string, unknown>,
    vertexShader: "void main() {\n#include <begin_vertex>\n}",
    fragmentShader: "void main() {\nvec3 outgoingLight = vec3(0.0);\n#include <opaque_fragment>\n}",
  };
  m.onBeforeCompile(shader as never, null as never);
  return { fragment: shader.fragmentShader, uniforms: shader.uniforms };
}

describe("actor rig structure", () => {
  const rigs = buildAll();

  it("has root, inner and three Form groups; only the active Form is visible", () => {
    for (const rig of rigs) {
      expect(rig.root.children).toContain(rig.inner);
      for (const k of FORMS) expect(rig.inner.children).toContain(rig.forms[k]);
      expect(rig.forms.active.visible).toBe(true);
      expect(rig.forms.frightened.visible).toBe(false);
      expect(rig.forms.den.visible).toBe(false);
    }
  });

  it("has one outline mesh per Form and at most 3 draw calls per visible Form", () => {
    for (const rig of rigs) {
      expect(rig.outlines).toHaveLength(3);
      for (const k of FORMS) {
        const g = rig.forms[k];
        expect(g.children.filter((c) => c.name.endsWith("outline"))).toHaveLength(1);
        applyWolfyForm(rig, k, "normal");
        expect(countScene(rig.root).drawCalls).toBeLessThanOrEqual(3);
      }
    }
  });

  it("the five actors cost at most 14 draw calls with one Form each", () => {
    let calls = 0;
    for (const rig of buildAll()) calls += countScene(rig.root).drawCalls;
    expect(calls).toBeLessThanOrEqual(14);
  });

  it("puts bodies on MAIN|AO, glow on MAIN|BLOOM and outlines on MAIN only", () => {
    for (const rig of rigs) {
      for (const m of meshes(rig)) {
        const want = m.name.endsWith("outline") ? MAIN : m.name.endsWith("glow") ? MAIN | BLOOM : MAIN | AO;
        expect(m.layers.mask, m.name).toBe(want);
      }
    }
  });

  it("only monsters have glow, only in the active Form", () => {
    for (const rig of rigs.slice(1)) {
      expect(rig.forms.active.children.some((c) => c.name.endsWith("glow"))).toBe(true);
      expect(rig.forms.frightened.children.some((c) => c.name.endsWith("glow"))).toBe(false);
      expect(rig.forms.den.children.some((c) => c.name.endsWith("glow"))).toBe(false);
    }
    expect(meshes(rigs[0]!).some((m) => m.name.endsWith("glow"))).toBe(false);
  });

  it("shares one RigUniforms object between every toon variant and the outline", () => {
    for (const rig of rigs) {
      for (const m of Object.values(rig.tintMaterials)) {
        expect(compileFragment(m).uniforms.uLimb).toBe(rig.rig.uLimb);
      }
      expect(rig.outlineMaterial.uniforms.uLimb).toBe(rig.rig.uLimb);
      expect(rig.outlineMaterial.uniforms.uViewportCss!.value).toBe(shared.viewportCss);
    }
  });

  it("tints follow the wolfyMaterial mapping and the active Form stays white", () => {
    const rig = rigs[1]!;
    expect(rig.tintMaterials.normal.color.getHexString()).toBe("ffffff");
    expect(rig.tintMaterials.pale.color.getHexString()).toBe(TINT_COLOURS.pale.slice(1));
    applyWolfyForm(rig, "frightened", "paleBright");
    expect(rig.tints.frightened!.material).toBe(rig.tintMaterials.paleBright);
    applyWolfyForm(rig, "den", "sleepy");
    expect(rig.tints.den!.material).toBe(rig.tintMaterials.sleepy);
    applyWolfyForm(rig, "active", "normal");
  });

  it("faces +x: Drac, Mummie and Franky turn a quarter turn, Wolfy and Woody do not", () => {
    expect(MONSTER_FRONT_YAW).toEqual([0, Math.PI / 2, Math.PI / 2, Math.PI / 2]);
    const r = createActorRig("drac", SETS[2]!, shared, MONSTER_FRONT_YAW[1]);
    expect(r.forms.active.rotation.y).toBeCloseTo(Math.PI / 2, 12);
  });
});

describe("Feature: visual-pipeline-characters, Property 15: Rim_Light is bounded, monotone and constant in time (every Form of every built rig)", () => {
  const rigs = buildAll();
  const toonMaterials = rigs.flatMap((r) => Object.values(r.tintMaterials));

  it("every Form's toon material carries the rim chunk and the shared, constant rim uniforms", () => {
    for (const rig of rigs) {
      for (const k of FORMS) {
        const body = rig.forms[k].children.find((c) => c.name.endsWith("body")) as Mesh;
        const { fragment, uniforms } = compileFragment(body.material as MeshToonMaterial);
        expect(fragment, `${rig.root.name} ${k}`).toContain(RIM_GLSL.trim());
        for (const key of Object.keys(RIM_UNIFORMS)) {
          expect(uniforms[key]).toBe((RIM_UNIFORMS as Record<string, unknown>)[key]);
        }
      }
      expect(rig.outlineMaterial.fragmentShader).not.toMatch(/uRim/);
    }
  });

  it("whatever tint, tick or Reduce_Motion, the rim strength is unchanged and the rim weight stays within bounds", () => {
    const before = JSON.stringify(Object.values(RIM_UNIFORMS).map((u) => u.value));
    fc.assert(
      fc.property(
        fc.integer({ min: 0, max: 100000 }), fc.boolean(), fc.integer({ min: 0, max: rigs.length - 1 }),
        fc.constantFrom(...FORMS), fc.constantFrom(...(Object.keys(TINT_COLOURS) as (keyof typeof TINT_COLOURS)[])),
        (tick, reduce, which, form, tint) => {
          const rig = rigs[which]!;
          rig.rig.uLimb.value[0]!.x = reduce ? 0 : Math.sin(tick);
          applyWolfyForm(rig, form, tint);
          const strength = RIM_UNIFORMS.uRimStrength.value;
          return strength === RIM_STRENGTH && strength >= 0 && strength <= 1 &&
            JSON.stringify(Object.values(RIM_UNIFORMS).map((u) => u.value)) === before;
        },
      ),
      propConfig("rim constant on built rigs"),
    );
    expect(toonMaterials.length).toBe(rigs.length * Object.keys(TINT_COLOURS).length);
  });
});

function states(): { prev: GameState; state: GameState } | null {
  if (!gaslampAvailable || !gaslampMaze) return null;
  const maze = gaslampMaze;
  const base = createRound({ maze, index: buildMazeIndex(maze), config: DEFAULT_CONFIG }, 0);
  const c = maze.corridors[0]!;
  const at = (distance: number) => ({ kind: "corridor" as const, corridorId: c.id, distance });
  const prev = { ...base, woody: { ...base.woody, pos: at(1) }, monsters: base.monsters.map((m, i) => ({ ...m, released: true, pos: at(2 + i) })) };
  const state = {
    ...prev, tick: 30, woody: { ...prev.woody, pos: at(4), heading: { x: 0, y: 1 } },
    monsters: prev.monsters.map((m, i) => ({ ...m, released: true, pos: at(5 + 2 * i) })),
  };
  return { prev, state };
}

describe("updateScene drives the rig", () => {
  it(gaslampName("builds meshes once: 100 updates reuse the same objects"), () => {
    const s = states();
    if (!s || !gaslampMaze) return;
    const scene = buildScene(gaslampMaze);
    const snapshot = () => [scene.woody, ...scene.monsters].flatMap(meshes).flatMap((m) => [m, m.geometry, m.material]);
    const first = snapshot();
    for (let t = 0; t < 100; t++) updateScene(scene, s.prev, s.state, (t % 10) / 10, false, t);
    const after = snapshot();
    expect(after).toHaveLength(first.length);
    after.forEach((o, i) => expect(o).toBe(first[i]));
  });

  // Updated on purpose in task 15.5: the legs are the Walk_Pose (uLimb), not the legacy uSwing, and Reduce_Motion keeps
  // a calmer walk (0.4 times, Requirement 4.4 and 38.11) with the tail and ears still, instead of a zero pose.
  const limbs = (r: { uLimb: { value: { toArray(): number[] }[] } }): number[] => r.uLimb.value.flatMap((v) => v.toArray());

  it(gaslampName("the five rigs' limb uniforms change as the actors move; under Reduce_Motion the tail and ears stay still"), () => {
    const s = states();
    if (!s || !gaslampMaze) return;
    const scene = buildScene(gaslampMaze);
    expect(scene.rigs).toHaveLength(5);
    updateScene(scene, s.prev, s.state, 0.5, false, 7);
    const a = scene.rigs.map(limbs);
    // The legs follow distance travelled, so the second frame (later alpha) moves the actors and their legs.
    updateScene(scene, s.prev, s.state, 0.9, false, 13);
    const b = scene.rigs.map(limbs);
    scene.rigs.forEach((_, i) => expect(a[i]).not.toEqual(b[i]));
    updateScene(scene, s.prev, s.state, 0.5, true, 13);
    for (const r of scene.rigs) expect([r.uTail.value, r.uEar.value]).toEqual([0, 0]);
    for (const w of scene.walks) expect(w.pose.amp).toBeLessThanOrEqual(0.4);
  });

  it(gaslampName("moving actors step, stopped actors ease to rest, and a moving monster keeps turning to its direction"), () => {
    const s = states();
    if (!s || !gaslampMaze) return;
    const scene = buildScene(gaslampMaze);
    updateScene(scene, s.prev, s.state, 0.5, false, 5);
    updateScene(scene, s.prev, s.state, 0.9, false, 5);
    expect(limbs(scene.rigs[1]!).some((v) => v !== 0)).toBe(true);
    for (let i = 0; i < 4; i++) {
      const before = positionToXY(scene.index, s.prev.monsters[i]!.pos);
      const after = positionToXY(scene.index, s.state.monsters[i]!.pos);
      const want = normaliseAngle(nextFacing(0, { x: after.x - before.x, y: after.y - before.y }));
      expect(scene.monsters[i]!.root.rotation.y).toBeCloseTo(want, 9);
    }
    // Standing: the eased channels go to the stop pose over 0.25 s (G.4) instead of dropping in one frame.
    for (let k = 1; k <= 60; k++) updateScene(scene, s.state, { ...s.state, tick: s.state.tick + k }, 0, false, 5);
    expect(scene.walks[1]!.pose.amp).toBeLessThan(0.01);
  });
});
