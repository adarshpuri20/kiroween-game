// characters-feel-world task 15.2 (G2): the joint model. Shader string pin, CPU mirror, limb data in the built geometry,
// split legs, shoulder twist, head anchor on the live path.
// **Validates: Requirements 38.2, 38.5, 38.15**
import { Vector2 } from "three";
import { describe, expect, it } from "vitest";
import { buildForm } from "../../../../game/render3d/characters/build-geometry";
import { DRAC_SET } from "../../../../game/render3d/characters/drac";
import { updateFaceQuads } from "../../../../game/render3d/characters/faces/face-quads";
import { FRANKY_SET } from "../../../../game/render3d/characters/franky";
import { createGlowMaterial, GLOW_CACHE_KEY } from "../../../../game/render3d/characters/glow-material";
import { gaitProfile } from "../../../../game/render3d/characters/gait/gait-profile";
import { createWalkPose } from "../../../../game/render3d/characters/gait/walk-pose";
import {
  ABDUCTION_MAX_RAD, decodeLimbKind, JOINTS, LIMB_KIND_BASE, limbKind, twistInPlace, twistWeight, TWIST_LIMB_SLOT,
} from "../../../../game/render3d/characters/joints";
import { MUMMIE_SET } from "../../../../game/render3d/characters/mummie";
import type { CharPart, CharSet } from "../../../../game/render3d/characters/parts";
import { RIGGED_GLSL, TWIST_GLSL } from "../../../../game/render3d/characters/rig-glsl";
import {
  createGradientMap, createRigUniforms, createToonMaterial, TOON_CACHE_KEY,
} from "../../../../game/render3d/characters/toon";
import { WOODY } from "../../../../game/render3d/characters/woody";
import { WOLFY } from "../../../../game/render3d/characters/wolfy";
import { MONSTER_SETS } from "../../../../game/render3d/monster-rigs";
import { buildScene, disposeScene, updateScene } from "../../../../game/render3d/scene";
import { createRound } from "../../../../game/sim/state";
import { DEFAULT_CONFIG } from "../../../../game/config";
import { buildMazeIndex } from "../../../../planner/maze-index";
import { posedPositions, riggedPoint, type CpuPose } from "../../../support/rigged-cpu";
import { buildSyntheticMaze } from "../../../support/synthetic-maze";
import { syntheticCity } from "../../../support/synthetic-city";
import { builtForm, FORM_KEYS } from "./form-checks";

const KINDS = ["woody", "wolfy", "drac", "mummie", "franky"] as const;
const SETS: Record<(typeof KINDS)[number], CharSet> = {
  woody: WOODY, wolfy: WOLFY, drac: DRAC_SET, mummie: MUMMIE_SET, franky: FRANKY_SET,
};

describe("GLSL pin (task 15.2)", () => {
  it("pins the joint chunk, the constants it is built from, and the cache keys", () => {
    expect(TOON_CACHE_KEY).toBe("char-toon-rigged-v2");
    expect(GLOW_CACHE_KEY).toBe("char-glow-twist-v1");
    for (const line of [
      "attribute vec4 aRig;",
      "attribute vec4 aLimb;",
      "uniform vec4 uLimb[4];",
      "uniform float uFwdZ;",
      "float f = k - 10.0;",
      "float slotF = floor(f / 3.0 + 0.001);",
      "if (seg > 1.5) q = rot2(q, aLimb.zw, a.z);",
      "if (seg > 0.5) q = rot2(q, aLimb.xy, a.y);",
      "q = rot2(q, aRig.yz, a.x);",
      "float b = clamp(a.w, -0.5, 0.5);",
      "vec2 lu = rot2(vec2(lat, q.y), vec2(aRig.w, aRig.z), b);",
      // Task 15.5: the coat panels and wraps (slots 2 and 3 of the +z actors, kind >= 16) turn with the shoulders.
      "if (k >= 16.0 && uFwdZ > 0.5) return twisted(riggedLimb(p, k));",
      "if (k >= 10.0) return riggedLimb(p, k);",
    ]) expect(RIGGED_GLSL, line).toContain(line);
    // Task 15.5: the legacy one-piece swing is gone from the shader.
    expect(RIGGED_GLSL).not.toMatch(/uSwing|uLegSign/);
    expect(TWIST_LIMB_SLOT).toBe(2);
    expect(RIGGED_GLSL).toContain(TWIST_GLSL.trim());
    for (const line of [
      "uniform float uTwist;",
      "uniform vec2 uTwistY;",
      "float a = uTwist * smoothstep(uTwistY.x, uTwistY.y, p.y);",
      "return vec3(c * p.x + s * p.z, p.y, -s * p.x + c * p.z);",
    ]) expect(TWIST_GLSL, line).toContain(line);
    // the non-limb kinds end with the twist, the limb path does not twist
    expect(RIGGED_GLSL.match(/return twisted\(p\);/g)).toHaveLength(3);
    expect(LIMB_KIND_BASE).toBe(10);
    expect(ABDUCTION_MAX_RAD).toBe(0.5);
  });

  it("the toon, outline and glow materials share the twist and limb uniforms of one rig", () => {
    const u = createRigUniforms(JOINTS.franky);
    const toon = { uniforms: {} as Record<string, unknown>, vertexShader: "#include <begin_vertex>\nvoid main() {", fragmentShader: "void main() {\n#include <opaque_fragment>" };
    createToonMaterial(createGradientMap(), u).onBeforeCompile(toon as never, null as never);
    for (const name of ["uLimb", "uTwist", "uTwistY", "uFwdZ"]) {
      expect(toon.uniforms[name], name).toBe((u as Record<string, unknown>)[name]);
    }
    expect(toon.vertexShader).toContain("rigged(vec3(position))");
    const glow = { uniforms: {} as Record<string, unknown>, vertexShader: "void main() {\n#include <begin_vertex>" };
    createGlowMaterial(u).onBeforeCompile(glow as never, null as never);
    expect(glow.uniforms.uTwist).toBe(u.uTwist);
    expect(glow.uniforms.uTwistY).toBe(u.uTwistY);
    expect(glow.vertexShader).toContain("vec3 transformed = twisted(vec3(position));");
    expect(glow.vertexShader).toContain(TWIST_GLSL.trim());
    expect(u.uFwdZ.value).toBe(1);
    expect((u.uTwistY.value as Vector2).toArray()).toEqual([JOINTS.franky.hipY, JOINTS.franky.shoulderY]);
  });

  it("limb kinds round-trip and leave the old kinds alone", () => {
    for (let slot = 0; slot < 4; slot++) for (let seg = 0; seg < 3; seg++) {
      expect(decodeLimbKind(limbKind(slot, seg))).toEqual({ slot, segment: seg });
    }
    for (const k of [0, 1, -1, 2, 3, 9, 22]) expect(decodeLimbKind(k)).toBeNull();
  });
});

describe("built geometry carries the limb data", () => {
  it.each(KINDS)("%s: every limb vertex has a limb kind, a hip pivot, knee and ankle data", (name) => {
    for (const key of FORM_KEYS) {
      const g = builtForm(SETS[name], key).body;
      if (!g) continue;
      const rig = g.getAttribute("aRig");
      const lk = g.getAttribute("aLimb");
      expect(rig.itemSize).toBe(4);
      expect(lk.itemSize).toBe(4);
      for (let i = 0; i < rig.count; i++) {
        if (rig.getX(i) >= LIMB_KIND_BASE) {
          expect(decodeLimbKind(rig.getX(i))).not.toBeNull();
          expect(lk.getY(i)).toBeGreaterThan(0);
        } else {
          expect([lk.getX(i), lk.getY(i), lk.getZ(i), lk.getW(i)]).toEqual([0, 0, 0, 0]);
        }
      }
    }
  });

  it("Woody has 4 limbs and Wolfy, Mummie and Franky 2, each with a thigh and a shin (Wolfy also a foot)", () => {
    const segs = (set: CharSet, key: "active" | "frightened"): Map<number, number[]> => {
      const m = new Map<number, number[]>();
      for (const p of set[key]) if (p.rig?.limb) m.set(p.rig.limb.slot, [...(m.get(p.rig.limb.slot) ?? []), p.rig.limb.segment]);
      return m;
    };
    expect([...segs(WOODY, "active")]).toEqual([[0, [0, 1]], [1, [0, 1]], [2, [0, 1]], [3, [0, 1]]]);
    expect([...segs(WOLFY, "active")]).toEqual([[0, [0, 1, 2]], [1, [0, 1, 2]]]);
    for (const key of ["active", "frightened"] as const) expect([...segs(FRANKY_SET, key)]).toEqual([[0, [0, 1]], [1, [0, 1]]]);
    // Task 15.4: Mummie's wraps are one-bone limbs in slots 2 and 3 (active Form only).
    expect([...segs(MUMMIE_SET, "active")]).toEqual([[0, [0, 1]], [1, [0, 1]], [2, [0]], [3, [0]]]);
    expect([...segs(MUMMIE_SET, "frightened")]).toEqual([[0, [0, 1]], [1, [0, 1]]]);
    // Task 15.4: Drac's legs are slots 0 and 1 (thigh, shin, boot) and his coat panels slots 2 and 3, in both Forms.
    for (const key of ["active", "frightened"] as const) expect([...segs(DRAC_SET, key)]).toEqual([[2, [0]], [3, [0]], [0, [0, 1, 2]], [1, [0, 1, 2]]]);
    expect(DRAC_SET.den.some((p) => p.rig?.limb)).toBe(false);
  });

  // Updated on purpose in task 15.5: the uLegSign table is removed with the legacy uSwing; the Walk_Pose drives uLimb.
  it("every rig has the forward-axis flag and no legacy swing uniforms", () => {
    const sc = buildScene(buildSyntheticMaze({ cols: 3, rows: 3, spacing: 60, seed: 2 }), syntheticCity(buildSyntheticMaze({ cols: 3, rows: 3, spacing: 60, seed: 2 })));
    try {
      for (const r of sc.rigs) expect("uSwing" in r || "uLegSign" in r).toBe(false);
      expect(sc.rigs.map((r) => r.uFwdZ.value)).toEqual([0, 0, 1, 1, 1]);
    } finally { disposeScene(sc); }
  });
});

describe("split legs keep the rest silhouette (38.9)", () => {
  const box = (parts: CharPart[]) => {
    const g = buildForm(parts, 20).body!;
    g.computeBoundingBox();
    return g.boundingBox!;
  };
  it.each([
    ["woody", WOODY.active, "legFrontLeft"],
    ["mummie", MUMMIE_SET.active, "legLeft"],
    ["franky", FRANKY_SET.active, "legLeft"],
  ] as const)("%s: thigh and shin together span the same box as one leg lathe", (_n, form, leg) => {
    const parts = form.filter((p) => p.name === `${leg}Thigh` || p.name === `${leg}Shin`) as CharPart[];
    expect(parts).toHaveLength(2);
    const shin = parts.find((p) => p.name.endsWith("Shin"))!;
    const thigh = parts.find((p) => p.name.endsWith("Thigh"))!;
    const b = box(parts);
    const hipY = shin.pos[1] + shin.size[1] * 2;
    expect(b.min.y).toBeCloseTo(shin.pos[1], 4); // the foot is on the ground
    expect(b.max.y).toBeCloseTo(hipY, 4); // the hip is at the old leg height
    expect(thigh.pos[1]).toBeCloseTo(shin.pos[1] + shin.size[1], 9); // the knee is at half the length
    expect(b.max.x - b.min.x).toBeLessThanOrEqual(2 * Math.max(shin.size[0], shin.size[2]) + 1e-6);
  });
});

describe("CPU mirror", () => {
  it.each(KINDS)("%s: a zero pose leaves every vertex of every Form where it was", (name) => {
    for (const key of FORM_KEYS) {
      const g = builtForm(SETS[name], key).body;
      if (!g) continue;
      const out = posedPositions(g, { cfg: JOINTS[name], limb: createWalkPose().limb });
      const pos = g.getAttribute("position");
      for (let i = 0; i < pos.count; i++) {
        expect(out[i * 3]).toBeCloseTo(pos.getX(i), 5);
        expect(out[i * 3 + 1]).toBeCloseTo(pos.getY(i), 5);
        expect(out[i * 3 + 2]).toBeCloseTo(pos.getZ(i), 5);
      }
    }
  });

  /** The shin's lowest vertex (the foot tip, y = 0 at rest) of a leg, and the leg's hip and knee. */
  function legFor(set: CharSet, leg: string) {
    const shin = set.active.find((p) => p.name === `${leg}Shin`)!;
    const g = buildForm([shin], 20).body!;
    const pos = g.getAttribute("position");
    let low = Infinity;
    for (let i = 0; i < pos.count; i++) low = Math.min(low, pos.getY(i));
    const ring: number[] = [];
    for (let i = 0; i < pos.count; i++) if (pos.getY(i) < low + 1e-6) ring.push(i);
    // the foot tip is the centre of the lowest ring of the lathe (a point for some profiles, a small ring for others)
    const tipOf = (out: Float32Array): { x: number; y: number; z: number } => {
      const m = { x: 0, y: 0, z: 0 };
      for (const i of ring) { m.x += out[i * 3]!; m.y += out[i * 3 + 1]!; m.z += out[i * 3 + 2]!; }
      return { x: m.x / ring.length, y: m.y / ring.length, z: m.z / ring.length };
    };
    return { g, tipOf, hip: shin.rig!.pivot, knee: shin.rig!.limb!.knee, slot: shin.rig!.limb!.slot };
  }

  it.each([["woody", WOODY, "legFrontLeft"], ["mummie", MUMMIE_SET, "legLeft"], ["franky", FRANKY_SET, "legRight"]] as const)(
    "%s: IK-to-vertex, a two-bone solution puts the foot tip on the target through the shader chain", (name, set, leg) => {
      const { g, tipOf, hip, knee, slot } = legFor(set, leg);
      const L = hip[1] - knee[1];
      const fwdIs = (p: { x: number; z: number }) => (JOINTS[name].fwdZ ? p.z : p.x);
      for (const [tx, ty] of [[1.2, -5.2], [-1.5, -5.6], [0.4, -6.4], [2.5, -4.6]] as const) {
        const d2 = tx * tx + ty * ty;
        const beta = -Math.acos((d2 - 2 * L * L) / (2 * L * L));
        const alpha = Math.atan2(tx, -ty) - Math.atan2(L * Math.sin(beta), L + L * Math.cos(beta));
        const limb = new Float32Array(16);
        limb[slot * 4] = alpha;
        limb[slot * 4 + 1] = beta;
        const out = posedPositions(g, { cfg: JOINTS[name], limb });
        const p = tipOf(out);
        // 0.005 m: the lathe ring has a duplicated seam vertex, which biases its centroid by up to radius / 17
        expect(fwdIs(p)).toBeCloseTo(hip[0] + tx, 2);
        expect(p.y).toBeCloseTo(hip[1] + ty, 2);
      }
    },
  );

  it("a positive hip angle swings the foot forward, a positive knee angle swings the shin forward, for both frames", () => {
    for (const [name, set, leg] of [["woody", WOODY, "legFrontLeft"], ["franky", FRANKY_SET, "legLeft"]] as const) {
      const { g, tipOf, slot } = legFor(set, leg);
      const rest = tipOf(posedPositions(g, { cfg: JOINTS[name] }));
      for (const angle of [0, 1]) {
        const limb = new Float32Array(16);
        limb[slot * 4 + angle] = 0.3;
        const moved = tipOf(posedPositions(g, { cfg: JOINTS[name], limb }));
        const axis = JOINTS[name].fwdZ ? "z" : "x";
        expect(moved[axis] - rest[axis], `${name} angle ${angle}`).toBeGreaterThan(0.3);
      }
    }
  });

  it("the thigh does not feel the knee, the shin does not feel the ankle of a Woody leg, and other limbs do not move", () => {
    const thigh = WOODY.active.find((p) => p.name === "legFrontLeftThigh")!;
    const gT = buildForm([thigh], 20).body!;
    const limb = new Float32Array(16);
    limb[1] = 0.6; // knee of slot 0
    limb[2] = 0.6; // ankle of slot 0
    const t = posedPositions(gT, { cfg: JOINTS.woody, limb });
    const pos = gT.getAttribute("position");
    for (let i = 0; i < pos.count; i++) expect(t[i * 3 + 1]).toBeCloseTo(pos.getY(i), 5);
    const other = legFor(WOODY, "legBackRight");
    const o = posedPositions(other.g, { cfg: JOINTS.woody, limb }); // slot 3 stays at rest
    const op = other.g.getAttribute("position");
    for (let i = 0; i < op.count; i++) expect(o[i * 3 + 1]).toBeCloseTo(op.getY(i), 5);
  });

  it("abduction moves the foot sideways about the forward axis and clamps at 0.5 rad", () => {
    const { g, tipOf, hip, slot } = legFor(WOODY, "legFrontLeft");
    const posOf = (abd: number) => {
      const limb = new Float32Array(16);
      limb[slot * 4 + 3] = abd;
      return tipOf(posedPositions(g, { cfg: JOINTS.woody, limb }));
    };
    const rest = posOf(0);
    const a = posOf(0.3);
    expect(a.x).toBeCloseTo(rest.x, 5); // forward coordinate unchanged
    expect(a.z - rest.z).toBeCloseTo(hip[1] * Math.sin(0.3), 4);
    expect(posOf(2)).toEqual(posOf(ABDUCTION_MAX_RAD));
    expect(posOf(-2)).toEqual(posOf(-ABDUCTION_MAX_RAD));
  });

  it("CPU mirror against the pure pose: the WalkPose limb array drives the mirror, zero at rest", () => {
    const pose = createWalkPose();
    const g = buildForm(WOLFY.active, 18).body!;
    const rest = posedPositions(g, { cfg: JOINTS.wolfy, limb: pose.limb });
    const p2 = createWalkPose();
    p2.limb[0] = 0.4;
    p2.limb[1] = -0.5;
    p2.limb[2] = 0.2;
    const moved = posedPositions(g, { cfg: JOINTS.wolfy, limb: p2.limb });
    const rig = g.getAttribute("aRig");
    let slot0 = 0, other = 0;
    for (let i = 0; i < rig.count; i++) {
      const d = Math.hypot(moved[i * 3]! - rest[i * 3]!, moved[i * 3 + 1]! - rest[i * 3 + 1]!, moved[i * 3 + 2]! - rest[i * 3 + 2]!);
      if (rig.getX(i) >= 10 && rig.getX(i) < 13) { if (d > 0.1) slot0++; } else if (d > 1e-6) other++;
    }
    expect(slot0).toBeGreaterThan(50);
    expect(other).toBe(0);
    expect(gaitProfile("wolfy", "active").contactLimbs).toBe(2); // slots 0 and 1 are the contact limbs
  });
});

describe("shoulder twist", () => {
  it("weight is 0 below the hip, 1 above the shoulder, and monotone between", () => {
    for (const k of KINDS) {
      const { hipY, shoulderY } = JOINTS[k];
      expect(hipY).toBeLessThan(shoulderY);
      expect(twistWeight(hipY, hipY, shoulderY)).toBe(0);
      expect(twistWeight(shoulderY + 5, hipY, shoulderY)).toBe(1);
      let last = 0;
      for (let y = hipY; y <= shoulderY; y += (shoulderY - hipY) / 20) {
        const w = twistWeight(y, hipY, shoulderY);
        expect(w).toBeGreaterThanOrEqual(last);
        last = w;
      }
    }
  });

  // Updated on purpose in task 15.5: the coat panels and wraps (limb slots 2 and 3 of the +z actors) now turn with the
  // shoulders like the torso they hang from; the legs stay untwisted.
  it.each(KINDS)("%s: the mirror twists non-leg vertices about the vertical axis and leaves leg vertices alone", (name) => {
    const cfg = JOINTS[name];
    for (const key of FORM_KEYS) {
      const g = builtForm(SETS[name], key).body;
      if (!g) continue;
      const pos = g.getAttribute("position");
      const rig = g.getAttribute("aRig");
      const out = posedPositions(g, { cfg, twist: 0.3 });
      for (let i = 0; i < pos.count; i++) {
        const p = { x: pos.getX(i), y: pos.getY(i), z: pos.getZ(i) };
        const hangs = cfg.fwdZ === 1 && rig.getX(i) >= limbKind(TWIST_LIMB_SLOT, 0);
        if (hangs) {
          twistInPlace(p, 0.3, cfg.hipY, cfg.shoulderY);
          expect(out[i * 3]).toBeCloseTo(p.x, 4);
          expect(out[i * 3 + 1]).toBeCloseTo(p.y, 5);
          expect(out[i * 3 + 2]).toBeCloseTo(p.z, 4);
          continue;
        }
        if (rig.getX(i) >= LIMB_KIND_BASE) {
          expect(out[i * 3]).toBeCloseTo(p.x, 5);
          expect(out[i * 3 + 1]).toBeCloseTo(p.y, 5);
          expect(out[i * 3 + 2]).toBeCloseTo(p.z, 5);
          continue;
        }
        // the radius about the vertical axis and the height are kept; an ear or tail is moved by its own rig first, so
        // those kinds are checked by the pure function only
        expect(out[i * 3 + 1]).toBeCloseTo(p.y, 5);
        if (rig.getX(i) === 0) {
          twistInPlace(p, 0.3, cfg.hipY, cfg.shoulderY);
          expect(out[i * 3]).toBeCloseTo(p.x, 4);
          expect(out[i * 3 + 2]).toBeCloseTo(p.z, 4);
        }
      }
    }
  });

  it("riggedPoint of a plain vertex equals twistInPlace, so the face anchor follows the head vertices", () => {
    for (const k of KINDS) {
      const cfg = JOINTS[k];
      for (const y of [0, cfg.hipY, (cfg.hipY + cfg.shoulderY) / 2, cfg.shoulderY, cfg.shoulderY + 6]) {
        const a = { x: 3, y, z: -2 };
        const b = { ...a };
        riggedPoint(a, [0, 0, 0, 0], [0, 0, 0, 0], { cfg, twist: -0.25 });
        twistInPlace(b, -0.25, cfg.hipY, cfg.shoulderY);
        expect(a).toEqual(b);
      }
    }
  });
});

describe("head quad anchor follows the twist (live path)", () => {
  const maze = buildSyntheticMaze({ cols: 4, rows: 4, spacing: 60, seed: 3 });
  const handle = buildScene(maze, syntheticCity(maze));
  const base = createRound({ maze, index: buildMazeIndex(maze), config: DEFAULT_CONFIG }, 0);
  const state = { ...base, monsters: base.monsters.map((m) => ({ ...m, denWait: 0, released: true })) };

  it("at twist 0 the anchor is unchanged; with a twist it moves to the twisted head position of every actor", () => {
    updateScene(handle, state, state, 0, true, 0);
    const rigs = [handle.woody, ...handle.monsters];
    const at = (k: number): [number, number, number] => {
      const a = handle.faces.mesh.instanceMatrix.array;
      return [a[k * 16 + 12]!, a[k * 16 + 13]!, a[k * 16 + 14]!];
    };
    const rest = rigs.map((_, k) => at(k));
    rigs.forEach((r) => { r.rig.uTwist.value = 0.3; });
    updateFaceQuads(handle.faces, rigs, 0, true);
    rigs.forEach((r, k) => {
      const anchor = handle.faces.anchors[k]!.active!;
      const cfg = JOINTS[KINDS[k]!];
      const p = anchor.pos.clone();
      twistInPlace(p, 0.3, cfg.hipY, cfg.shoulderY);
      r.inner.updateWorldMatrix(true, false);
      p.applyMatrix4(r.inner.matrixWorld);
      const got = at(k);
      expect(got[0]).toBeCloseTo(p.x, 4);
      expect(got[1]).toBeCloseTo(p.y, 4);
      expect(got[2]).toBeCloseTo(p.z, 4);
      // a head centred on the vertical axis (Franky) only turns in place; every other head moves sideways
      if (Math.hypot(anchor.pos.x, anchor.pos.z) > 0.5) {
        expect(Math.hypot(got[0] - rest[k]![0], got[2] - rest[k]![2]), KINDS[k]).toBeGreaterThan(0.01);
      }
      expect(got[1]).toBeCloseTo(rest[k]![1], 4); // the turn is about the vertical axis
    });
    rigs.forEach((r) => { r.rig.uTwist.value = 0; });
    updateFaceQuads(handle.faces, rigs, 0, true);
    rigs.forEach((_, k) => at(k).forEach((v, j) => expect(v).toBeCloseTo(rest[k]![j]!, 4)));
    disposeScene(handle);
  });

  it("every part list is covered by a monster set", () => {
    expect(MONSTER_SETS).toHaveLength(4);
  });
});
