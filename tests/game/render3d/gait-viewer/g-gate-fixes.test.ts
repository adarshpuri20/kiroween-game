// Task 15.9: checks for the G gate capture of 2026-11-19 10:20 (one block per symptom).
// **Validates: Requirements 38.1, 38.2, 38.9, 38.24, 38.26, 38.30, 38.31**
import { describe, expect, it } from "vitest";
import { GreaterDepth, Mesh, Vector2, Vector3, type BufferGeometry, type Material, type ShaderMaterial } from "three";
import { ACTOR_RENDER_ORDER } from "../../../../game/render3d/readability";
import { HEM_Y } from "../../../../game/render3d/characters/drac";
import { FRANKY_SET } from "../../../../game/render3d/characters/franky";
import { actorHeightM, framePose, projectedHeightPx, VIEWER_FACTOR } from "../../../../game/render3d/gait-viewer/camera-frame";
import { DEFAULT_OPTIONS } from "../../../../game/render3d/gait-viewer/controls";
import { buildViewerScene, stepViewer } from "../../../../game/render3d/gait-viewer/viewer-scene";
import { createGlowMaterial } from "../../../../game/render3d/characters/glow-material";
import { GAIT_ACTORS, gaitProfile, PITCH_SCALE } from "../../../../game/render3d/characters/gait/gait-profile";
import { CHASE_LEAN_MAX } from "../../../../game/render3d/characters/anim";
import { JOINTS, limbKind } from "../../../../game/render3d/characters/joints";
import { createOutlineMaterial } from "../../../../game/render3d/characters/outline";
import { RIGGED_GLSL, TWIST_GLSL } from "../../../../game/render3d/characters/rig-glsl";
import { createGradientMap, createRigUniforms, createToonMaterial } from "../../../../game/render3d/characters/toon";
import { posedPositions } from "../../../support/rigged-cpu";

const DEG = 180 / Math.PI;
type Fake = { uniforms: Record<string, unknown>; vertexShader: string; fragmentShader: string };

function compiled(m: Material): Fake {
  const shader: Fake = {
    uniforms: {},
    vertexShader: "#include <begin_vertex>\nvoid main() {\n}",
    fragmentShader: "void main() {\n#include <opaque_fragment>\n}",
  };
  (m.onBeforeCompile as unknown as (s: Fake) => void)(shader);
  return shader;
}

function meshes(root: { traverse(f: (o: unknown) => void): void }): Mesh[] {
  const out: Mesh[] = [];
  root.traverse((o) => { if ((o as Mesh).isMesh) out.push(o as Mesh); });
  return out;
}

describe("symptom 2 (all five washed out, ghosted): the through-wall silhouette draws before the actors", () => {
  const v = buildViewerScene();
  /** three's render lists: the opaque list first, then the transparent list; inside a list by renderOrder. */
  const before = (a: Mesh, b: Mesh): boolean => {
    const ta = (a.material as Material).transparent ? 1 : 0;
    const tb = (b.material as Material).transparent ? 1 : 0;
    return ta !== tb ? ta < tb : a.renderOrder < b.renderOrder;
  };

  it("is drawn before every actor mesh and face quad, so the actor's own depth cannot pass its GreaterDepth test", () => {
    const sil = v.silhouettes.mesh;
    const others = [...v.rigs.flatMap((r) => meshes(r.root)), v.faces.mesh];
    expect(others.length).toBeGreaterThan(20);
    for (const m of others) expect(before(sil, m), m.name).toBe(true);
  });

  it("no actor mesh or face quad is in the transparent list (nothing can sort after the silhouette)", () => {
    const others = [...v.rigs.flatMap((r) => meshes(r.root)), v.faces.mesh];
    for (const m of others) expect((m.material as Material).transparent, m.name).toBe(false);
    expect(v.silhouettes.mesh.renderOrder).toBeLessThan(ACTOR_RENDER_ORDER);
  });

  it("still blends by alpha and still tests GreaterDepth without writing depth", () => {
    const m = v.silhouettes.mesh.material as ShaderMaterial;
    expect(m.blending).toBe(5); // CustomBlending: a non-transparent NormalBlending would be switched off by three
    expect(m.depthWrite).toBe(false);
    expect(m.depthFunc).toBe(GreaterDepth);
  });
});

describe("symptom 1 (Woody's legs): every GPU path applies the same chain as the CPU mirror", () => {
  const v = buildViewerScene();
  const uniforms = createRigUniforms();
  const toon = compiled(createToonMaterial(createGradientMap(), uniforms));
  const outline = createOutlineMaterial(uniforms, new Vector2(100, 100));

  it("the body and the outline compile the one RIGGED_GLSL chunk, the glow the twist chunk", () => {
    expect(toon.vertexShader).toContain(RIGGED_GLSL);
    expect(toon.vertexShader).toContain("vec3 transformed = rigged(vec3(position));");
    expect(outline.vertexShader).toContain(RIGGED_GLSL);
    expect(outline.vertexShader).toContain("vec3 p = rigged(position);");
    const glow = compiled(createGlowMaterial(uniforms));
    expect(glow.vertexShader).toContain(TWIST_GLSL);
    expect(glow.vertexShader).toContain("twisted(vec3(position))");
  });

  it("the chain order is foot about the ankle, shin about the knee, limb about the hip, then abduction", () => {
    const i = [
      "rot2(q, aLimb.zw, a.z)", "rot2(q, aLimb.xy, a.y)", "rot2(q, aRig.yz, a.x)", "vec2(aRig.w, aRig.z), b)",
    ].map((s) => RIGGED_GLSL.indexOf(s));
    for (const k of i) expect(k).toBeGreaterThan(0);
    expect([...i].sort((a, b) => a - b)).toEqual(i);
  });

  it("every body, outline and glow geometry of every Form carries aRig and aLimb (vec4) for every vertex", () => {
    for (const rig of v.rigs) {
      for (const m of meshes(rig.root)) {
        const g: BufferGeometry = m.geometry;
        const n = g.getAttribute("position").count;
        for (const a of ["aRig", "aLimb"]) {
          expect(g.getAttribute(a)?.itemSize, `${m.name} ${a}`).toBe(4);
          expect(g.getAttribute(a)!.count, `${m.name} ${a}`).toBe(n);
        }
      }
    }
  });

  it("the shin ends where the thigh cap is: the posed knee ring stays on the cap sphere at every flex", () => {
    const body = meshes(v.rigs[0]!.root).find((m) => m.name === "woody-active-body")!;
    const g = body.geometry;
    const rig = g.getAttribute("aRig"), lk = g.getAttribute("aLimb"), pos = g.getAttribute("position");
    const shin = limbKind(0, 1), thigh = limbKind(0, 0);
    const knee = new Vector3(lk.getX(0), lk.getY(0), 0);
    let kneeF = 0, kneeU = 0;
    for (let i = 0; i < pos.count; i++) if (rig.getX(i) === shin) { kneeF = lk.getX(i); kneeU = lk.getY(i); break; }
    knee.set(kneeF, kneeU, 0);
    for (const [hip, kn] of [[0.4, -1.0], [-0.3, -1.9], [0.8, -0.2], [0, 0]] as const) {
      const p = posedPositions(g, { limb: [hip, kn, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0], cfg: JOINTS.woody });
      // posed knee: the knee point turned about the hip pivot by `hip`
      let hipF = 0, hipU = 0;
      for (let i = 0; i < pos.count; i++) if (rig.getX(i) === shin) { hipF = rig.getY(i); hipU = rig.getZ(i); break; }
      const dx = kneeF - hipF, dy = kneeU - hipU;
      const kx = hipF + Math.cos(hip) * dx - Math.sin(hip) * dy, ky = hipU + Math.sin(hip) * dx + Math.cos(hip) * dy;
      let ring = 0, worst = 0, capMax = 0;
      for (let i = 0; i < pos.count; i++) {
        if (rig.getX(i) === shin && Math.abs(pos.getY(i) - kneeU) < 1e-4) {
          ring++;
          const d = Math.hypot(p[3 * i]! - kx, p[3 * i + 1]! - ky, p[3 * i + 2]! - rig.getW(i));
          worst = Math.max(worst, Math.abs(d - 1.3));
        }
        if (rig.getX(i) === thigh && pos.getY(i) < kneeU - 1e-4) {
          capMax = Math.max(capMax, Math.hypot(p[3 * i]! - kx, p[3 * i + 1]! - ky, p[3 * i + 2]! - rig.getW(i)));
        }
      }
      expect(ring).toBeGreaterThan(8);
      expect(worst, `shin ring at hip ${hip} knee ${kn}`).toBeLessThan(1e-3);
      expect(capMax, `cap at hip ${hip} knee ${kn}`).toBeLessThan(1.3 + 1e-3); // every cap vertex lies within the sphere
    }
  });
});

function walk(actor: (typeof GAIT_ACTORS)[number], seconds: number, each: (w: ReturnType<typeof buildViewerScene>["walks"][number], f: number) => void): void {
  const v = buildViewerScene();
  const slot = GAIT_ACTORS.indexOf(actor);
  const o = { ...DEFAULT_OPTIONS, actor };
  for (let f = 0; f < seconds * 60; f++) {
    stepViewer(v, 1 / 60, o);
    if (f >= 120) each(v.walks[slot]!, f);
  }
}

describe("symptom 3 and 4 (crouch, hunch, lean): the stance knee, the hip rise and the pitch", () => {
  for (const actor of GAIT_ACTORS) {
    it(`${actor} on a straight: stance knee under 30 degrees, hip rise at most 2% of the leg, pitch within its scale`, () => {
      const prof = gaitProfile(actor, "active");
      let kneeMin = 9, riseMax = 0, pitchMin = 0, hipMin = 9, hipMax = 0;
      walk(actor, 6, (w) => {
        // Straight running only: in a turn the full 15.3 lean and drop return on purpose (walk-pose.ts TURN_FULL_RATE).
        if (Math.abs(w.state.turnRate) > 0.02) return;
        if (w.pose.contact[0] === 1) {
          kneeMin = Math.min(kneeMin, Math.abs(w.pose.limb[1]!));
          hipMin = Math.min(hipMin, 1 + w.pose.bobY / prof.legLenM);
          hipMax = Math.max(hipMax, 1 + w.pose.bobY / prof.legLenM);
        }
        riseMax = Math.max(riseMax, w.state.plant.drop[1]!);
        pitchMin = Math.min(pitchMin, w.pose.pitch);
      });
      console.log(`G15.9 ${actor}: stance knee min ${(kneeMin * DEG).toFixed(1)} deg, body height ${hipMin.toFixed(3)}..${hipMax.toFixed(3)} x rest hip height, ` +
        `hip rise ${riseMax.toFixed(3)} model, pitch ${(pitchMin * DEG).toFixed(1)} deg`);
      expect(kneeMin * DEG, "stance knee").toBeLessThan(30);
      // PITCH_RISE_FRAC is 1% of L; the residual turn weight the filter lets through and the roll add a little.
      expect(riseMax, "hip rise").toBeLessThanOrEqual(0.02 * prof.legLenM);
      expect(pitchMin, "forward lean").toBeLessThanOrEqual(0);
      // The filter lets a turn rate up to 0.02 rad/s through, which lifts the scale by at most 0.01 of the rest.
      const sc = PITCH_SCALE[GAIT_ACTORS.indexOf(actor)]!;
      expect(pitchMin).toBeGreaterThanOrEqual(-CHASE_LEAN_MAX * (sc + 0.011 * (1 - sc)) - 1e-9);
    });
  }

  it("every Form turned by its front yaw faces +x, the axis the pitch leans towards", () => {
    const v = buildViewerScene();
    v.rigs.forEach((r, i) => {
      const f = new Vector3(0, 0, JOINTS[GAIT_ACTORS[i]!].fwdZ ? 1 : 0).add(new Vector3(JOINTS[GAIT_ACTORS[i]!].fwdZ ? 0 : 1, 0, 0));
      f.applyAxisAngle(new Vector3(0, 1, 0), r.forms.active.rotation.y);
      expect(f.x, GAIT_ACTORS[i]).toBeCloseTo(1, 6);
    });
  });
});

describe("symptom 4: Drac's legs and the framing", () => {
  it("the legs under the hem are at least 15% of his height, and the gait row uses the same leg length", () => {
    expect((2 * HEM_Y) / actorHeightM("drac")).toBeGreaterThanOrEqual(0.15);
    expect(gaitProfile("drac", "active").legLenM).toBe(HEM_Y);
  });

  it("the framed height is the height of the geometry that is drawn (body and glow parts), 300 to 500 px", () => {
    const canvas = { width: 1080, height: 1729 };
    const v = buildViewerScene();
    v.rigs.forEach((rig, i) => {
      const actor = GAIT_ACTORS[i]!;
      let top = 0;
      for (const m of meshes(rig.forms.active)) {
        if (m.name.endsWith("outline")) continue;
        const p = posedPositions(m.geometry, { cfg: JOINTS[actor] });
        for (let k = 1; k < p.length; k += 3) top = Math.max(top, p[k]!);
      }
      const drawn = top * VIEWER_FACTOR;
      expect(Math.abs(drawn / actorHeightM(actor) - 1), `${actor} drawn ${drawn} vs framed ${actorHeightM(actor)}`).toBeLessThan(0.03);
      for (const side of [false, true]) {
        const at = { x: 5, y: 0, z: 3 };
        const px = projectedHeightPx(framePose(canvas, actor, side, at), canvas, at, drawn);
        expect(px, `${actor} side=${side}`).toBeGreaterThan(300);
        expect(px, `${actor} side=${side}`).toBeLessThan(500);
      }
    });
  });
});

describe("symptom 5: Franky's head sits over the torso, not behind it", () => {
  it("the head centre is forward of the torso centre and its front is within 0.5 m of the torso front", () => {
    const part = (n: string) => FRANKY_SET.active.find((p) => p.name === n)!;
    const head = part("head"), body = part("body");
    expect(head.pos[2]).toBeGreaterThanOrEqual(body.pos[2]);
    const front = (p: typeof head): number => p.pos[2] + p.size[2] / 2;
    expect(front(body) - front(head)).toBeLessThan(0.5);
  });
});
