// Feature: render-3d-readability, Properties 8, 10, 11: actor scale, pickup size, power-up pulse
// **Validates: Requirements 4.1, 4.2, 4.3, 4.4, 4.13, 5.1, 5.2, 5.3, 5.4, 5.5, 5.7, 7.1, 8.5, 9.5, 9.6, 9.7, 9.11, 9.15**
import { describe, expect, it } from "vitest";
import {
  actorScreenHeightPx,
  MIN_ACTOR_PX,
  WOLFY_HEIGHT,
  WOODY_HEIGHT,
} from "../../../game/render3d/actors";
import { WOODY_FOOTPRINT_M } from "../../../game/render3d/characters/woody";
import { monsterFootprint } from "../../../game/render3d/monster-rigs";
import { fitCamera, projectToCanvas, RENDER3D_MARGIN, TILT_DEG } from "../../../game/render3d/camera";
import { createMaterials } from "../../../game/render3d/materials";
import { powerUpPulseScale } from "../../../game/render3d/pickups";
import {
  actorScaleFactor,
  ACTOR_FOOTPRINT_CAP_M,
  ACTOR_MIN_PX,
  ACTOR_MIN_PX_CAPPED,
  footprintCapScale,
  pickupScale,
  POWERUP_TARGET_PX,
  POWERUP_WIDTH_M,
  TREAT_TARGET_PX,
  TREAT_WIDTH_M,
  wantedScale,
} from "../../../game/render3d/readability";
import { SIDEWALK_WIDTH, STREET_WIDTH } from "../../../game/render3d/streets";
import { mazeExtent } from "../../../game/render/extent";
import { gaslampAvailable, gaslampMaze, gaslampName } from "../../support/gaslamp";
import { TEST_VIEWPORTS } from "../../support/test-viewports";

const VIEWPORTS = TEST_VIEWPORTS;

const MODELS = [
  { name: "Woody", height: WOODY_HEIGHT, footprint: WOODY_FOOTPRINT_M },
  { name: "Wolfy", height: WOLFY_HEIGHT, footprint: monsterFootprint(0, "active") },
];

function setup(canvas: { width: number; height: number }) {
  if (gaslampMaze === null) throw new Error("gaslamp missing");
  const e = mazeExtent(gaslampMaze);
  const pad = STREET_WIDTH / 2 + SIDEWALK_WIDTH;
  const ext = { minX: e.minX - pad, minY: e.minY - pad, maxX: e.maxX + pad, maxY: e.maxY + pad };
  return { e, ext, pose: fitCamera(ext, canvas, RENDER3D_MARGIN, TILT_DEG) };
}

describe("actor scale on Gaslamp", () => {
  it("uses the raised floor constant", () => {
    expect(MIN_ACTOR_PX).toBe(28);
    expect(ACTOR_MIN_PX).toBe(28);
    expect(ACTOR_MIN_PX_CAPPED).toBe(24);
    expect(ACTOR_FOOTPRINT_CAP_M).toBe(28);
  });

  it("footprints come from the frozen table (metres, across the street)", () => {
    // Task 3.11 values (Woody was 10.18867924528302, Wolfy frightened 13.836477987421386, den 12.452830188679247).
    expect(WOODY_FOOTPRINT_M).toBe(7.67);
    expect(monsterFootprint(0, "active")).toBe(8.6);
    expect(monsterFootprint(0, "frightened")).toBe(7.5);
    expect(monsterFootprint(0, "den")).toBe(8.4);
  });

  for (const canvas of VIEWPORTS) {
    it.skipIf(!gaslampAvailable)(gaslampName(`Woody and Wolfy reach the pixel floor at ${canvas.width}x${canvas.height}`), () => {
      const { e, pose } = setup(canvas);
      const N = 12;
      for (const m of MODELS) {
        let capped = false;
        let min = Infinity;
        const px: number[] = [];
        const caps: boolean[] = [];
        for (let i = 0; i <= N; i++) {
          for (let j = 0; j <= N; j++) {
            const x = e.minX + (i / N) * (e.maxX - e.minX);
            const z = -(e.minY + (j / N) * (e.maxY - e.minY));
            const k = actorScaleFactor(pose, canvas, x, z, m.height, m.footprint);
            expect(actorScaleFactor(pose, canvas, x, z, m.height, m.footprint)).toBe(k);
            const bound = footprintCapScale(m.footprint) < wantedScale(pose, canvas, x, z, m.height);
            capped ||= bound;
            caps.push(bound);
            const h = actorScreenHeightPx(pose, canvas, { x, y: 0, z }, m.height * k);
            px.push(h);
            min = Math.min(min, h);
            expect(m.footprint * k).toBeLessThanOrEqual(Math.max(ACTOR_FOOTPRINT_CAP_M, m.footprint) + 1e-9);
          }
        }
        const floor = capped ? ACTOR_MIN_PX_CAPPED : ACTOR_MIN_PX;
        console.log(`${m.name} ${canvas.width}x${canvas.height}: min ${min.toFixed(2)} px, cap binds: ${capped}`);
        expect(min).toBeGreaterThanOrEqual(floor);
        // Positions where the cap does not bind measure the target, so they reach the full floor.
        px.forEach((h, i) => {
          if (!caps[i]) expect(h).toBeGreaterThanOrEqual(ACTOR_MIN_PX);
        });
      }
    });
  }
});

describe("pickup size and materials", () => {
  for (const canvas of VIEWPORTS)
  it.skipIf(!gaslampAvailable)(gaslampName(`treat >= 6 px and power-up >= 14 px at ${canvas.width}x${canvas.height}`), () => {
    const { e, ext, pose } = setup(canvas);
    const width = (w: number, target: number, y: number, x: number, z: number) => {
      const k = pickupScale(pose, canvas, ext, w, target);
      const a = projectToCanvas(pose, canvas, { x: x - (w * k) / 2, y: y * k, z });
      const b = projectToCanvas(pose, canvas, { x: x + (w * k) / 2, y: y * k, z });
      return Math.abs((b?.x ?? 0) - (a?.x ?? 0));
    };
    for (const [x, z] of [
      [e.minX, -e.minY], [e.maxX, -e.minY], [e.minX, -e.maxY], [e.maxX, -e.maxY],
    ] as const) {
      expect(width(TREAT_WIDTH_M, TREAT_TARGET_PX, 1.6, x, z)).toBeGreaterThanOrEqual(6);
      expect(width(POWERUP_WIDTH_M, POWERUP_TARGET_PX, 2.4, x, z)).toBeGreaterThanOrEqual(14);
    }
  });

  it("treat and power-up materials are emissive", () => {
    const m = createMaterials();
    for (const mat of [m.treat, m.pumpkin]) {
      expect(mat.emissiveIntensity).toBeGreaterThan(0);
      expect(mat.emissive.getHex()).not.toBe(0);
    }
  });

  it("power-up pulse is 1 under Reduce_Motion and varies within 1..1.12 otherwise", () => {
    const seen = new Set<number>();
    for (let t = 0; t < 200; t++) {
      expect(powerUpPulseScale(t, true)).toBe(1);
      const s = powerUpPulseScale(t, false);
      expect(s).toBeGreaterThanOrEqual(1);
      expect(s).toBeLessThanOrEqual(1.12);
      seen.add(s);
    }
    expect(seen.size).toBeGreaterThanOrEqual(2);
  });
});
