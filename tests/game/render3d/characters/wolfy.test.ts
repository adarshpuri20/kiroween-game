// characters-feel-world task 1.4: Wolfy's redesign (C.3), checked through the real rig inside buildScene.
// Hunched upright werewolf: long muzzle, pointed ears, long forelimbs to the ground with claws, no scarf.
// Colour: red-amber, darker and lower in lightness than Woody. The lightness cap is 0.45 (raised from the 0.35 in
// Requirement 2.2 by the task 1.4 decision, because no colour at L <= 0.35 in hue 10-40 deg reaches the 3.3:1
// FC5 target). The Mask_IoU limit is applied to the side views (east and west), as decided for task 1.4.
// **Validates: Requirements 1.1, 1.4, 2.1, 2.2, 2.3, 14.4**
import { Color, SRGBColorSpace, type BufferGeometry, type Mesh } from "three";
import { describe, expect, it } from "vitest";
import { nextFacing } from "../../../../game/render3d/actors";
import { buildForm, triangleCount } from "../../../../game/render3d/characters/build-geometry";
import type { ActorRig } from "../../../../game/render3d/characters/rig";
import { WOLFY, WOLFY_COLOURS, WOLFY_SQUASH } from "../../../../game/render3d/characters/wolfy";
import { WOODY } from "../../../../game/render3d/characters/woody";
import { ACTOR_LIFT, GRADIENT_BANDS } from "../../../../game/render3d/characters/toon";
import { ASPHALT_RENDERED_MAX_LUM, lambertRadiance, renderedLuminance } from "../../../../game/render3d/pipeline/shading-model";
import { MONSTER_FRONT_YAW } from "../../../../game/render3d/monster-rigs";
import { PUMPKIN_BODY_COLOUR } from "../../../../game/render3d/pumpkin-geometry";
import { buildScene } from "../../../../game/render3d/scene";
import { FACINGS, maskIoU, silhouetteMask } from "../../../support/silhouette";
import { buildSyntheticMaze } from "../../../support/synthetic-maze";
import { syntheticCity } from "../../../support/synthetic-city";
import { JOINTS } from "../../../../game/render3d/characters/joints";
import { riggedPoint } from "../../../support/rigged-cpu";
import { builtForm, formBox } from "./form-checks";

/** Requirement 2.1, side views. */
export const WOLFY_WOODY_IOU_MAX = 0.35;
/** Wolfy fur lightness cap (task 1.4 decision, see header) and Woody's floor (Requirement 2.2). */
export const WOLFY_FUR_L_MAX = 0.45;
export const WOLFY_FUR_DARK_L_MAX = 0.35;
export const WOODY_BODY_L_MIN = 0.6;
/** Wolfy's CPU contrast floor: user-relaxed from 3.3, gate floor 3.0, M0 bigger characters follows. */
export const WOLFY_MIN_CONTRAST = 3.1;

const maze = buildSyntheticMaze({ cols: 4, rows: 4, spacing: 60, seed: 0 });
const handle = buildScene(maze, syntheticCity(maze));
const wolfy: ActorRig = handle.monsters[0]!;

function visibleMeshes(rig: ActorRig): Mesh[] {
  const out: Mesh[] = [];
  rig.forms.active.traverse((o) => { if ((o as Mesh).isMesh && !o.name.endsWith("-outline")) out.push(o as Mesh); });
  return out;
}
const tris = (g: BufferGeometry | null): number => triangleCount(g);
const H = WOLFY.heightM.active;
const partTris = (keep: (n: string) => boolean): number => {
  const g = buildForm(WOLFY.active.filter((p) => keep(p.name)), H);
  return tris(g.body) + tris(g.glow);
};
function hsl(hex: string): { h: number; s: number; l: number } {
  const out = { h: 0, s: 0, l: 0 };
  new Color(hex).getHSL(out, SRGBColorSpace); // the hex is an sRGB value, not the linear working space
  return { h: out.h * 360, s: out.s, l: out.l };
}

describe("Wolfy in the built scene", () => {
  it("is the first monster and its active form has geometry", () => {
    expect(wolfy.root.name).toBe("wolfy");
    expect(visibleMeshes(wolfy).length).toBeGreaterThan(0);
  });

  it("built geometry contains the six claws: triangles match every part, and drop without the claws", () => {
    const built = visibleMeshes(wolfy).reduce((n, m) => n + tris(m.geometry), 0);
    expect(built).toBe(partTris(() => true));
    expect(partTris((n) => !n.startsWith("claw"))).toBeLessThan(built);
    const claws = WOLFY.active.filter((p) => p.name.startsWith("claw"));
    expect(claws.map((p) => p.name).sort()).toEqual(["clawL1", "clawL2", "clawL3", "clawR1", "clawR2", "clawR3"]);
    for (const c of claws) {
      expect(c.rot).toEqual([Math.PI, 0, 0]);
      expect(c.outline).toBe(false);
      expect(c.colour).toBe(WOLFY_COLOURS.furDark);
      expect(c.pos[1]).toBeGreaterThanOrEqual(1);
      expect(c.pos[1]).toBeLessThanOrEqual(2.5);
    }
  });

  it("each claw sits on a forelimb paw, not floating", () => {
    for (const side of ["L", "R"] as const) {
      const arm = WOLFY.active.find((p) => p.name === (side === "L" ? "armLeft" : "armRight"))!;
      for (const c of WOLFY.active.filter((p) => p.name.startsWith(`claw${side}`))) {
        expect(Math.hypot(c.pos[0] - arm.pos[0], c.pos[1] - arm.pos[1], c.pos[2] - arm.pos[2])).toBeLessThan(1.2);
      }
    }
  });

  it("has no scarf and the hunched body at y = 9.5", () => {
    expect(WOLFY.active.some((p) => p.name.startsWith("scarf"))).toBe(false);
    // task 3.23 second pass: authored at 22 m, squashed in x and y to the 17.5 m table height
    expect(WOLFY.active.find((p) => p.name === "body")!.pos[1]).toBeCloseTo(9.5 * WOLFY_SQUASH, 6);
    expect(WOLFY.active.find((p) => p.name === "snout")!.size[0]).toBeCloseTo(5.8 * WOLFY_SQUASH, 6);
  });

  it("uses the red fur: hue 5-30 deg (task 3.10, was 10-40), fur L <= 0.45, darker fur L <= 0.35", () => {
    expect(WOLFY.active.find((p) => p.name === "body")!.colour).toBe(WOLFY_COLOURS.fur);
    expect(WOLFY_COLOURS.fur).toBe("#e54f00");
    expect(WOLFY_COLOURS.furDark).toBe("#a63800");
    for (const hex of [WOLFY_COLOURS.fur, WOLFY_COLOURS.furDark]) {
      const c = hsl(hex);
      expect(c.h, hex).toBeGreaterThanOrEqual(5);
      expect(c.h, hex).toBeLessThanOrEqual(30);
    }
    // Visibly redder than the pumpkin reward orange (#ff9a3c, hue 30.2 deg): at least 8 deg apart.
    expect(hsl(PUMPKIN_BODY_COLOUR).h - hsl(WOLFY_COLOURS.fur).h).toBeGreaterThanOrEqual(8);
    expect(hsl(WOLFY_COLOURS.fur).l).toBeLessThanOrEqual(WOLFY_FUR_L_MAX);
    expect(hsl(WOLFY_COLOURS.furDark).l).toBeLessThanOrEqual(WOLFY_FUR_DARK_L_MAX);
  });

  it("CPU contrast against the rendered asphalt is at least WOLFY_MIN_CONTRAST in every form", () => {
    const top = GRADIENT_BANDS[GRADIENT_BANDS.length - 1]! / 255;
    for (const key of ["active", "frightened", "den"] as const) {
      const g = buildForm(WOLFY[key], WOLFY.heightM[key]).body!;
      const col = g.getAttribute("color"), pos = g.getAttribute("position"), idx = g.getIndex()!;
      let area = 0;
      const c = [0, 0, 0];
      for (let i = 0; i < idx.count; i += 3) {
        const [a, b, d] = [idx.getX(i), idx.getX(i + 1), idx.getX(i + 2)] as const;
        const ux = pos.getX(b) - pos.getX(a), uy = pos.getY(b) - pos.getY(a), uz = pos.getZ(b) - pos.getZ(a);
        const vx = pos.getX(d) - pos.getX(a), vy = pos.getY(d) - pos.getY(a), vz = pos.getZ(d) - pos.getZ(a);
        const ar = 0.5 * Math.hypot(uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx);
        for (const v of [a, b, d]) {
          c[0]! += (ar / 3) * col.getX(v); c[1]! += (ar / 3) * col.getY(v); c[2]! += (ar / 3) * col.getZ(v);
        }
        area += ar;
      }
      const albedo: [number, number, number] = [c[0]! / area, c[1]! / area, c[2]! / area];
      const l = lambertRadiance(albedo);
      const lum = renderedLuminance([
        l[0] * top + albedo[0] * ACTOR_LIFT, l[1] * top + albedo[1] * ACTOR_LIFT, l[2] * top + albedo[2] * ACTOR_LIFT,
      ]);
      expect((lum + 0.05) / (ASPHALT_RENDERED_MAX_LUM + 0.05), key).toBeGreaterThanOrEqual(WOLFY_MIN_CONTRAST);
    }
  });

  it("live path: the built scene's Wolfy body mesh carries the new fur colour in its vertex colours", () => {
    const body = visibleMeshes(wolfy).find((m) => m.name.endsWith("-body")) ?? visibleMeshes(wolfy)[0]!;
    const col = body.geometry.getAttribute("color");
    const fur = new Color(WOLFY_COLOURS.fur); // linear working space, like the vertex colours
    const furDark = new Color(WOLFY_COLOURS.furDark);
    let nearFur = 0, nearDark = 0;
    for (let i = 0; i < col.count; i++) {
      const [r, g, b] = [col.getX(i), col.getY(i), col.getZ(i)];
      // The value gradient scales the base colour, so the hue is kept: test the chromaticity ratio g/r.
      if (r > 0.02) {
        if (Math.abs(g / r - fur.g / fur.r) < 0.03 && b < 0.02) nearFur++;
        if (Math.abs(g / r - furDark.g / furDark.r) < 0.03 && b < 0.02) nearDark++;
      }
    }
    expect(nearFur).toBeGreaterThan(0);
    expect(nearFur + nearDark).toBeGreaterThan(col.count / 2);
    expect(col.count).toBeGreaterThan(0);
  });

  it("puts both lime eyes in the bloom set, and they end up in the glow geometry", () => {
    const eyes = WOLFY.active.filter((p) => p.bloom);
    expect(eyes.map((p) => p.name).sort()).toEqual(["eyeLeft", "eyeRight"]);
    for (const e of eyes) expect(e.colour).toBe("#b8f53c");
    const g = buildForm(WOLFY.active, H);
    expect(tris(g.glow)).toBeGreaterThan(0);
    expect(visibleMeshes(wolfy).some((m) => m.name.endsWith("-glow"))).toBe(true);
  });

  it("stands on the ground, matches the table height and footprint within 2%, and stays under 4,000 triangles", () => {
    const g = builtForm(WOLFY, "active");
    const box = formBox(g);
    expect(Math.abs(box.minY)).toBeLessThan(0.05);
    expect(Math.abs(box.maxY / H - 1)).toBeLessThanOrEqual(0.02);
    expect(Math.abs((box.maxZ - box.minZ) / WOLFY.footprintM.active - 1)).toBeLessThanOrEqual(0.02);
    expect(tris(g.body) + tris(g.glow) + tris(g.hull)).toBeLessThanOrEqual(4000);
  });
});

// Task 3.16: digitigrade legs. Side view, x forward: thigh forward and down, shin back from the joint, foot on the toes.
/** The hip pivot, authored at (-1, 8) and squashed with the rest of the model (task 3.23 second pass). */
const HIP: [number, number] = [-1 * WOLFY_SQUASH, 8 * WOLFY_SQUASH];
const LEG_NAMES = ["thighLeft", "shinLeft", "footLeft", "thighRight", "shinRight", "footRight"];
/** The lathe axis of a limb part (its +y after the rotation about z) as an (x, y) direction. */
const axis = (p: { rot?: readonly number[] }): [number, number] => [-Math.sin(p.rot?.[2] ?? 0), Math.cos(p.rot?.[2] ?? 0)];

describe("Wolfy digitigrade legs (task 3.16)", () => {
  it("has a thigh, a shin and a foot per side, all sharing the hip pivot and the rig kind", () => {
    for (const [side, kind] of [["Left", 1], ["Right", -1]] as const) {
      for (const n of ["thigh", "shin", "foot"]) {
        const p = WOLFY.active.find((q) => q.name === `${n}${side}`)!;
        expect(p, `${n}${side}`).toBeDefined();
        expect(p.rig).toMatchObject({ kind, pivot: HIP });
        // task 15.2: limb slot 0 left, 1 right; thigh, shin and foot are segments 0, 1, 2 of the same limb
        expect(p.rig!.limb).toMatchObject({ slot: side === "Left" ? 0 : 1, segment: ["thigh", "shin", "foot"].indexOf(n) });
        expect(Math.abs(p.pos[2])).toBeCloseTo(1.8, 9);
        expect(p.radial).toBeGreaterThanOrEqual(16);
        expect(p.radial).toBeLessThanOrEqual(24);
      }
    }
    expect(WOLFY.active.some((p) => /^leg(Left|Right)$/.test(p.name))).toBe(false);
  });

  it("the shin bends backward from the joint: thigh forward and down, shin back and down, foot forward", () => {
    for (const s of ["Left", "Right"]) {
      const thigh = axis(WOLFY.active.find((p) => p.name === `thigh${s}`)!);
      const shin = axis(WOLFY.active.find((p) => p.name === `shin${s}`)!);
      const foot = axis(WOLFY.active.find((p) => p.name === `foot${s}`)!);
      expect(thigh[0]).toBeGreaterThan(0.2); // forward (+x)
      expect(thigh[1]).toBeLessThan(0);
      expect(shin[0]).toBeLessThan(-0.2); // backward
      expect(shin[1]).toBeLessThan(0);
      expect(foot[0]).toBeGreaterThan(0.9); // points to +x
      expect(foot[1]).toBeLessThanOrEqual(0);
      // each part starts where the previous one ends, and the hock is the rearmost point of the leg
      const thighP = WOLFY.active.find((p) => p.name === `thigh${s}`)!;
      const shinP = WOLFY.active.find((p) => p.name === `shin${s}`)!;
      const footP = WOLFY.active.find((p) => p.name === `foot${s}`)!;
      expect(thighP.pos[0] + thigh[0] * thighP.size[1]).toBeCloseTo(shinP.pos[0], 9);
      expect(thighP.pos[1] + thigh[1] * thighP.size[1]).toBeCloseTo(shinP.pos[1], 9);
      expect(shinP.pos[0] + shin[0] * shinP.size[1]).toBeCloseTo(footP.pos[0], 9);
      expect(shinP.pos[1] + shin[1] * shinP.size[1]).toBeCloseTo(footP.pos[1], 9);
      expect(footP.pos[0]).toBeLessThan(shinP.pos[0]);
    }
  });

  it("live path: the built Wolfy geometry holds the six leg parts and the leg swing moves them", () => {
    const body = visibleMeshes(wolfy).find((m) => m.name.endsWith("-body"))!;
    const pos = body.geometry.getAttribute("position");
    const rig = body.geometry.getAttribute("aRig");
    const expected = buildForm(WOLFY.active.filter((p) => LEG_NAMES.includes(p.name)), H).body!;
    const legVerts: number[] = [];
    for (let i = 0; i < rig.count; i++) if (rig.getX(i) >= 10) legVerts.push(i);
    expect(legVerts.length).toBe(expected.getAttribute("position").count);
    for (const i of legVerts) expect([rig.getY(i), rig.getZ(i)]).toEqual(HIP.map((v) => Math.fround(v)));
    // CPU mirror of rigged() (tests/support/rigged-cpu.ts). Updated on purpose in task 15.5: the legacy uSwing and its
    // sign table are gone, so the two legs get opposite hip angles in uLimb (slot 0 left +a, slot 1 right -a).
    const swung = (i: number, a: number): [number, number] => {
      const p = { x: pos.getX(i), y: pos.getY(i), z: pos.getZ(i) };
      const lk = body.geometry.getAttribute("aLimb");
      const limb = [a, 0, 0, 0, -a, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0];
      riggedPoint(p, [rig.getX(i), rig.getY(i), rig.getZ(i), rig.getW(i)], [lk.getX(i), lk.getY(i), lk.getZ(i), lk.getW(i)], {
        limb, cfg: JOINTS.wolfy,
      });
      return [p.x, p.y];
    };
    // the toes (lowest vertices) swing the opposite way on the two sides and the hock-to-toe shape is kept
    const slotOf = (i: number): number => Math.floor((rig.getX(i) - 10) / 3);
    const lowest = (slot: number) => legVerts.filter((i) => slotOf(i) === slot).sort((a, b) => pos.getY(a) - pos.getY(b))[0]!;
    const [l, r] = [lowest(0), lowest(1)];
    const moved = (i: number): number => Math.hypot(swung(i, 0.4)[0] - pos.getX(i), swung(i, 0.4)[1] - pos.getY(i));
    expect(moved(l)).toBeGreaterThan(1);
    expect(moved(r)).toBeGreaterThan(1);
    expect(Math.sign(swung(l, 0.4)[0] - pos.getX(l))).toBe(-Math.sign(swung(r, 0.4)[0] - pos.getX(r)));
    expect(swung(l, 0)).toEqual([pos.getX(l), pos.getY(l)].map((v) => expect.closeTo(v, 5)));
    // the real uniform the rig exposes is the one the shader reads
    expect(wolfy.rig.uLimb).toBe(wolfy.outlineMaterial.uniforms.uLimb);
  });

  it("prints the active triangle count and stays within 4,000", () => {
    const g = builtForm(WOLFY, "active");
    const total = tris(g.body) + tris(g.glow) + tris(g.hull);
    console.log(`Wolfy active triangles: body ${tris(g.body)}, glow ${tris(g.glow)}, hull ${tris(g.hull)}, total ${total}`);
    expect(total).toBeLessThanOrEqual(4000);
  });
});

describe("Wolfy and Woody are clearly different (Requirement 2)", () => {
  it("side-view Mask_IoU at the play camera is at most 0.35 (east and west)", () => {
    for (const f of ["east", "west"] as const) {
      const woody = silhouetteMask(WOODY, nextFacing(0, FACINGS[f]), 0);
      const wolf = silhouetteMask(WOLFY, nextFacing(0, FACINGS[f]), MONSTER_FRONT_YAW[0]!);
      console.log(`Wolfy-Woody ${f} IoU ${maskIoU(woody, wolf).toFixed(4)}`);
      expect(maskIoU(woody, wolf), f).toBeLessThanOrEqual(WOLFY_WOODY_IOU_MAX);
    }
  });

  it("Woody's body is light (L >= 0.60) and Wolfy's fur is darker (L <= 0.45)", () => {
    const woody = WOODY.active.find((p) => p.name === "body")!;
    expect(hsl(woody.colour).l).toBeGreaterThanOrEqual(WOODY_BODY_L_MIN);
    expect(hsl(WOLFY.active.find((p) => p.name === "body")!.colour).l).toBeLessThanOrEqual(WOLFY_FUR_L_MAX);
  });
});
