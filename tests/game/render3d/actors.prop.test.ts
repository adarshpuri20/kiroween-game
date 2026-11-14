// Feature: render-3d, Properties 12, 13, 14: facing, Wolfy form selection, character screen height
// **Validates: Requirements 9.1, 9.2, 9.3, 9.4, 9.5, 9.6, 9.7, 9.8, 9.9, 9.10, 9.11**
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { WOLFY_SCALE, WOODY_SCALE } from "../../../game/render3d/actor-meshes";
import {
  actorScaleFactor,
  ACTOR_MIN_PX_CAPPED,
  footprintCapScale,
  wantedScale,
} from "../../../game/render3d/readability";
import {
  actorScreenHeightPx,
  footprintDiameter,
  flashOn,
  MIN_ACTOR_PX,
  nextFacing,
  partsBounds,
  WOODY_HEIGHT,
  WOODY_PARTS,
  WOLFY_ACTIVE_PARTS,
  WOLFY_HEIGHT,
  wobble,
  wolfyForm,
  wolfyMaterial,
  wolfyParts,
  type WolfyForm,
} from "../../../game/render3d/actors";
import { fitCamera, RENDER3D_MARGIN, TILT_DEG } from "../../../game/render3d/camera";
import { SIDEWALK_WIDTH, STREET_WIDTH } from "../../../game/render3d/streets";
import { DEFAULT_CONFIG } from "../../../game/config";
import { mazeExtent } from "../../../game/render/extent";
import type { GameState } from "../../../game/sim/state";
import { gaslampAvailable, gaslampMaze, gaslampName } from "../../support/gaslamp";
import { propConfig } from "../../support/prop-config";

const num = (min: number, max: number) => fc.double({ min, max, noNaN: true });

describe("Property 12: facing", () => {
  it("keeps the previous yaw for a zero heading", () => {
    fc.assert(
      fc.property(num(-10, 10), (prev) => nextFacing(prev, { x: 0, y: 0 }) === prev),
      propConfig("facing zero"),
    );
  });

  it("returns a yaw whose direction matches the heading", () => {
    fc.assert(
      fc.property(num(-10, 10), num(-1, 1), num(-1, 1), (prev, x, y) => {
        const len = Math.hypot(x, y);
        if (len < 1e-3) return true;
        const yaw = nextFacing(prev, { x: x / len, y: y / len });
        return Math.abs(Math.cos(yaw) - x / len) < 1e-9 && Math.abs(Math.sin(yaw) - y / len) < 1e-9;
      }),
      propConfig("facing heading"),
    );
  });
});

function stateWith(frightened: number, denWait: number): GameState {
  return { monsters: [{ denWait }], timers: { frightened } } as unknown as GameState;
}

describe("Property 13: Wolfy form selection", () => {
  const rate = DEFAULT_CONFIG.tickRate;
  it("den wins, then frightened, else active", () => {
    fc.assert(
      fc.property(fc.integer({ min: 0, max: 2000 }), fc.integer({ min: 0, max: 2000 }), fc.boolean(), (f, d, reduce) => {
        const form = wolfyForm(stateWith(f, d), DEFAULT_CONFIG, reduce);
        if (d > 0) return form === "den";
        if (f > 0) return form === "frightened" || form === "frightenedFlash";
        return form === "active";
      }),
      propConfig("wolfy form"),
    );
  });

  it("flash form starts within the final two seconds", () => {
    expect(wolfyForm(stateWith(2 * rate, 0), DEFAULT_CONFIG, false)).toBe("frightenedFlash");
    expect(wolfyForm(stateWith(2 * rate + 1, 0), DEFAULT_CONFIG, false)).toBe("frightened");
  });

  it("frightened and den silhouettes differ from active", () => {
    const active = partsBounds(wolfyParts("active"));
    for (const form of ["frightened", "frightenedFlash", "den"] as WolfyForm[]) {
      const b = partsBounds(wolfyParts(form));
      expect(b.height !== active.height || b.width !== active.width).toBe(true);
    }
    const f = partsBounds(wolfyParts("frightened"));
    const d = partsBounds(wolfyParts("den"));
    expect(f.height !== d.height || f.width !== d.width).toBe(true);
  });

  it("with Reduce_Motion on, wobble is 0, flash is off, and the final form still differs", () => {
    fc.assert(
      fc.property(fc.integer({ min: 0, max: 100000 }), fc.integer({ min: 0, max: 200 }), (tick, left) => {
        expect(wobble(tick, true)).toBe(0);
        expect(flashOn(left, 60, tick, true)).toBe(false);
        expect(wolfyMaterial("frightenedFlash", false, true)).not.toBe(wolfyMaterial("frightened", false, true));
      }),
      propConfig("reduce motion actors"),
    );
  });

  it("without Reduce_Motion the flash alternates in the final window only", () => {
    expect(flashOn(200, 60, 0, false)).toBe(false);
    const seen = new Set<boolean>();
    for (let t = 0; t < 40; t++) seen.add(flashOn(60, 60, t, false));
    expect(seen.size).toBe(2);
    expect(wolfyMaterial("frightenedFlash", true, false)).not.toBe(wolfyMaterial("frightenedFlash", false, false));
  });
});

describe("Property 14: character screen height", () => {
  const sizes = [
    { width: 1920, height: 1080 },
    { width: 1080, height: 1729 },
    { width: 1280, height: 720 },
  ];
  const models = [
    { height: WOODY_HEIGHT, footprint: footprintDiameter("woody") * WOODY_SCALE },
    { height: WOLFY_HEIGHT, footprint: footprintDiameter("active") * WOLFY_SCALE },
  ];
  it.skipIf(!gaslampAvailable)(gaslampName("Woody and Wolfy reach the pixel floor everywhere in the Gaslamp maze"), () => {
    if (gaslampMaze === null) return;
    const e = mazeExtent(gaslampMaze);
    const pad = STREET_WIDTH / 2 + SIDEWALK_WIDTH;
    const ext = { minX: e.minX - pad, minY: e.minY - pad, maxX: e.maxX + pad, maxY: e.maxY + pad };
    const poses = sizes.map((s) => ({ s, pose: fitCamera(ext, s, RENDER3D_MARGIN, TILT_DEG) }));
    fc.assert(
      fc.property(num(0, 1), num(0, 1), (u, v) => {
        const x = e.minX + u * (e.maxX - e.minX);
        const z = -(e.minY + v * (e.maxY - e.minY));
        for (const { s, pose } of poses) {
          for (const m of models) {
            const k = actorScaleFactor(pose, s, x, z, m.height, m.footprint);
            const capped = footprintCapScale(m.footprint) < wantedScale(pose, s, x, z, m.height);
            const floor = capped ? ACTOR_MIN_PX_CAPPED : MIN_ACTOR_PX;
            if (actorScreenHeightPx(pose, s, { x, y: 0, z }, m.height * k) < floor) return false;
          }
        }
        return true;
      }),
      propConfig("actor height"),
    );
  });
});

describe("actor parts", () => {
  it("name the required primitives and reference no external file", () => {
    const names = (parts: readonly { name: string }[]) => parts.map((p) => p.name);
    expect(names(WOODY_PARTS)).toEqual(expect.arrayContaining(["body", "head", "earLeft", "earRight", "tail"]));
    expect(names(WOLFY_ACTIVE_PARTS)).toEqual(expect.arrayContaining(["body", "earLeft", "earRight", "eyeLeft", "eyeRight"]));
    const all = [...WOODY_PARTS, ...WOLFY_ACTIVE_PARTS, ...wolfyParts("frightened"), ...wolfyParts("den")];
    expect(JSON.stringify(all)).not.toMatch(/\.(png|jpe?g|gif|glb|gltf|obj|fbx|webp)|https?:|\//i);
    expect(WOLFY_ACTIVE_PARTS.filter((p) => p.material === "glowEye")).toHaveLength(2);
  });
});
