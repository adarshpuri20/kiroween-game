// characters-feel-world task 17.3 (V.2): the painted moon is fully on screen and covers no street, junction, treat,
// castle or HUD box at the four reference viewports on Gaslamp (including idle drift), at about 3x the old size.
// **Validates: Requirements 12.1, 12.2, 33.4**
import { describe, expect, it } from "vitest";
import type { Mesh, ShaderMaterial } from "three";
import type { Maze } from "../../../../maze/types";
import { toScene, type Vec3 } from "../../../../game/render3d/world";
import { castleCorners } from "../../../../game/render3d/castle/castle-placement";
import { applyView, buildScene } from "../../../../game/render3d/scene";
import { driftVariants, fitCameraToPoints, projectToCanvas, slabFitMargins, TILT_DEG } from "../../../../game/render3d/camera";
import { MOON_POSITION } from "../../../../game/render3d/lighting";
import {
  convexHull, distToHull, distToRect, hudBoxes, MOON_GLOW_RATIO, MOON_PAD_PX, MOON_SIZE_RATIO, moonPlacementFor, oldMoonDiameterPx,
  MOON_MIN_RATIO, surroundingsBox, driftHull,
} from "../../../../game/render3d/world/moon-placement";
import { moonPlacementOf, showMoonArt } from "../../../../game/render3d/world/moon-billboard";
import { badgeRect, castleCardRect, hudRects, introPromptRect } from "../../../../game/render/layout";
import { FACE_EDGES, faceCardRect } from "../../../../game/ui/face-pop/face-pop-placement";
import { gaslampAvailable, gaslampMaze } from "../../../support/gaslamp";
import { gaslampCity } from "../../../support/gaslamp-city";

const VIEWPORTS = [
  { width: 1080, height: 1785 }, { width: 1920, height: 1080 }, { width: 1280, height: 720 }, { width: 1536, height: 864 },
] as const;
/**
 * Old moon (sphere radius 16 m) on-screen diameters on Gaslamp (probe, px). Task 17.2 (B) re-measured the three landscape
 * values on purpose (was 51.5, 32.4, 40.0): the taller leaned castle changes the camera fit a little, and the old moon's
 * size follows the camera distance.
 */
// Re-measured on purpose in task 17.2c (the lowered castle box changed the camera fit): 49.9, 31.4, 38.8 -> 50.9, 32.0, 39.6.
const OLD_DIAMETER_PX = [44.4, 50.9, 32.0, 39.6];

function streetPoints(maze: Maze, step: number): Vec3[] {
  const out: Vec3[] = [];
  for (const c of maze.corridors) {
    for (let i = 1; i < c.polyline.length; i++) {
      const [ax, ay] = c.polyline[i - 1]!;
      const [bx, by] = c.polyline[i]!;
      const n = Math.max(1, Math.ceil(Math.hypot(bx - ax, by - ay) / step));
      for (let k = 0; k <= n; k++) out.push(toScene(ax + ((bx - ax) * k) / n, ay + ((by - ay) * k) / n));
    }
  }
  return out;
}

function treatPoints(maze: Maze): Vec3[] {
  const byId = new Map(maze.corridors.map((c) => [c.id, c]));
  return maze.treats.map((t) => {
    const c = byId.get(t.corridorId)!;
    let left = t.distance;
    for (let i = 1; i < c.polyline.length; i++) {
      const [ax, ay] = c.polyline[i - 1]!;
      const [bx, by] = c.polyline[i]!;
      const len = Math.hypot(bx - ax, by - ay);
      if (left <= len || i === c.polyline.length - 1) {
        const f = len === 0 ? 0 : Math.min(1, left / len);
        return toScene(ax + (bx - ax) * f, ay + (by - ay) * f);
      }
      left -= len;
    }
    return toScene(c.polyline[0]![0], c.polyline[0]![1]);
  });
}

describe.skipIf(!gaslampAvailable)("painted moon placement on Gaslamp", () => {
  const maze = gaslampMaze!;
  const h = buildScene(maze, gaslampCity(maze));
  const street = streetPoints(maze, 3);
  const junctions = maze.junctions.map((j) => toScene(j.x, j.y));
  const treats = treatPoints(maze);
  const { position, scale } = h.castle.placement;
  const castle = castleCorners(position, scale);
  const board = h.scene.getObjectByName("moonBillboard") as Mesh;
  const sphere = h.scene.getObjectByName("moon") as Mesh;
  const sky = h.scene.getObjectByName("sky")!;
  const moonWorld = { x: sky.position.x + MOON_POSITION.x, y: MOON_POSITION.y, z: sky.position.z + MOON_POSITION.z };

  const rows: string[] = [];
  VIEWPORTS.forEach((v, i) => {
    it(`${v.width}x${v.height}: fully on screen, clear of streets, junctions, treats, castle and every HUD box (with drift)`, () => {
      const pose = fitCameraToPoints(h.data.framePoints, v, slabFitMargins(v), TILT_DEG);
      applyView(h, pose, v);
      const p = moonPlacementOf(board);
      expect(p, "a placement exists").not.toBeNull();
      const r = p!.diameter / 2;
      // On screen, with the pad.
      expect(p!.cx - r).toBeGreaterThanOrEqual(MOON_PAD_PX);
      expect(p!.cy - r).toBeGreaterThanOrEqual(MOON_PAD_PX);
      expect(p!.cx + r).toBeLessThanOrEqual(v.width - MOON_PAD_PX);
      expect(p!.cy + r).toBeLessThanOrEqual(v.height - MOON_PAD_PX);
      // No street sample, junction or treat under the disc, for the fit and all ten drift variants.
      let minGap = Infinity;
      for (const variant of [pose, ...driftVariants(pose)]) {
        for (const s of [...street, ...junctions, ...treats]) {
          const q = projectToCanvas(variant, v, s)!;
          const gap = Math.hypot(q.x - p!.cx, q.y - p!.cy) - r;
          if (gap <= 0) expect.fail(`moon covers (${s.x.toFixed(1)}, ${s.z.toFixed(1)}) at ${v.width}x${v.height}`);
          minGap = Math.min(minGap, gap);
        }
        // The castle's projected box corners, as a convex hull, stay clear of the disc.
        const hull = convexHull(castle.map((c) => projectToCanvas(variant, v, c)!));
        expect(distToHull(p!.cx, p!.cy, hull)).toBeGreaterThan(r);
        // Disc plus glow clear of the slab, the surroundings (slab box + 60 m, up to 14 m) and the castle hulls.
        for (const world of [h.data.slabFramePoints, surroundingsBox(h.data.slabFramePoints), castle]) {
          const hh = convexHull(world.map((c) => projectToCanvas(variant, v, c)).filter((q): q is NonNullable<typeof q> => q !== null));
          expect(distToHull(p!.cx, p!.cy, hh)).toBeGreaterThan(r * MOON_GLOW_RATIO);
        }
      }
      // Disc plus glow on screen too.
      expect(p!.cx - r * MOON_GLOW_RATIO).toBeGreaterThanOrEqual(0);
      expect(p!.cy - r * MOON_GLOW_RATIO).toBeGreaterThanOrEqual(0);
      expect(p!.cx + r * MOON_GLOW_RATIO).toBeLessThanOrEqual(v.width);
      expect(p!.cy + r * MOON_GLOW_RATIO).toBeLessThanOrEqual(v.height);
      // HUD boxes straight from layout.ts and the face-card placement (not through `hudBoxes`).
      const hud = hudRects(v);
      const boxes = [
        hud.score, hud.highScore, hud.stageName, hud.timers, hud.lives, badgeRect(v), castleCardRect(v), introPromptRect(v),
        ...FACE_EDGES.map((e) => faceCardRect(e, v)),
        { x: v.width * 0.2, y: 72, width: v.width * 0.6, height: 36 }, // announcer banner (top 72 px, max 60% wide)
      ];
      for (const b of boxes) expect(distToRect(p!.cx, p!.cy, b)).toBeGreaterThan(r);
      expect(hudBoxes(v).length).toBeGreaterThanOrEqual(boxes.length);
      rows.push(`${v.width}x${v.height}: centre (${p!.cx}, ${p!.cy}) diameter ${p!.diameter.toFixed(1)} px, nearest street/treat ${minGap.toFixed(0)} px`);
    });

    it(`${v.width}x${v.height}: the disc is ${MOON_SIZE_RATIO}x the old moon (old ${OLD_DIAMETER_PX[i]} px)`, () => {
      const pose = fitCameraToPoints(h.data.framePoints, v, slabFitMargins(v), TILT_DEG);
      const old = oldMoonDiameterPx(pose, v, moonWorld);
      expect(old).toBeCloseTo(OLD_DIAMETER_PX[i]!, 0);
      applyView(h, pose, v);
      const p = moonPlacementOf(board)!;
      // 3x where it fits clear of map, surroundings and castle; otherwise shrunk at this viewport only, never below 2x.
      expect(p.ratio).toBeLessThanOrEqual(MOON_SIZE_RATIO);
      expect(p.ratio).toBeGreaterThanOrEqual(MOON_MIN_RATIO);
      if (i === 0) expect(p.ratio).toBe(MOON_SIZE_RATIO);
      expect(p.diameter / old).toBeCloseTo(p.ratio, 6);
      console.log(`MOON SIZE ${v.width}x${v.height}: old ${old.toFixed(1)} px -> new ${p.diameter.toFixed(1)} px, centre (${p.cx}, ${p.cy})`);
    });
  });

  it("sits in the upper part of the free sky band (above the highest projected map/surroundings/castle point)", () => {
    for (const v of VIEWPORTS) {
      const pose = fitCameraToPoints(h.data.framePoints, v, slabFitMargins(v), TILT_DEG);
      const p = moonPlacementFor(pose, v, moonWorld, h.data.slabFramePoints, castle)!;
      let skyBottom = Infinity; // smallest projected y of anything the moon must avoid, over drift
      for (const variant of [pose, ...driftVariants(pose)]) {
        for (const w of [h.data.slabFramePoints, surroundingsBox(h.data.slabFramePoints), castle]) {
          for (const c of w) skyBottom = Math.min(skyBottom, projectToCanvas(variant, v, c)!.y);
        }
      }
      console.log(`MOON SKY ${v.width}x${v.height}: centre y ${p.cy}, disc ${p.cy - p.diameter / 2}..${p.cy + p.diameter / 2}, free sky 0..${skyBottom.toFixed(0)}`);
      // Nothing higher: the same disc moved 16 px up (two grid cells) in the same column breaks a keep-out (HUD box,
      // viewport edge with glow, or a hull with glow), so the chosen spot is the highest free one in its column.
      const r = p.diameter / 2;
      const up = p.cy - 16;
      const hulls = [h.data.slabFramePoints, surroundingsBox(h.data.slabFramePoints), castle].map((w) => driftHull(pose, v, w));
      const blocked = up < r * MOON_GLOW_RATIO
        || hudBoxes(v).some((b) => distToRect(p.cx, up, b) < r + MOON_PAD_PX)
        || hulls.some((hh) => distToHull(p.cx, up, hh) < r * MOON_GLOW_RATIO + MOON_PAD_PX);
      if (v.width > v.height) expect(blocked).toBe(true); // portrait keeps its 17.3 spot (689, 297) by request

    }
  });

  it("is deterministic: the same fit gives the same placement", () => {
    for (const v of VIEWPORTS) {
      const pose = fitCameraToPoints(h.data.framePoints, v, slabFitMargins(v), TILT_DEG);
      const a = moonPlacementFor(pose, v, moonWorld, h.data.slabFramePoints, castle);
      const b = moonPlacementFor(pose, v, moonWorld, h.data.slabFramePoints, castle);
      expect(a).toEqual(b);
    }
  });

  it("after the art loads and a fit has run, the billboard shows at the placement and the sphere hides; no halo in the graph", () => {
    const v = VIEWPORTS[1];
    applyView(h, fitCameraToPoints(h.data.framePoints, v, slabFitMargins(v), TILT_DEG), v);
    expect(board.visible).toBe(false);
    expect(sphere.visible).toBe(true);
    showMoonArt(board, sphere, { width: 515, height: 515 });
    const p = moonPlacementOf(board)!;
    expect(board.visible).toBe(true);
    expect(sphere.visible).toBe(false);
    const u = (board.material as ShaderMaterial).uniforms;
    expect((u.uCentreNdc!.value as { x: number }).x).toBeCloseTo((p.cx / v.width) * 2 - 1, 9);
    expect((u.uCentreNdc!.value as { y: number }).y).toBeCloseTo(1 - (p.cy / v.height) * 2, 9);
    let halo = 0;
    h.scene.traverse((o) => { if (/halo/i.test(o.name)) halo++; });
    expect(halo).toBe(0);
    let calls = 0;
    h.scene.traverse((o) => { if ((o.name === "moon" || o.name === "moonBillboard") && o.visible) calls++; });
    expect(calls).toBe(1); // one moon draw at a time: the removed halo frees a slot
    console.log(`MOON PLACEMENT\n${rows.join("\n")}`);
  });
});
