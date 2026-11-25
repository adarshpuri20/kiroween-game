// characters-feel-world task 2.11 (gate H, Requirements 18.2, 18.3, 18.12 to 18.15): the castle is fully on screen, costs
// Gaslamp little map size (synthetic mazes are only logged), and hides no street, junction or treat on Gaslamp.
// **Validates: Requirements 18.3, 18.12, 18.13, 18.14, 18.15**
import { describe, expect, it } from "vitest";
import type { Maze } from "../../../../maze/types";
import { toScene } from "../../../../game/render3d/world";
import { castleCorners, CASTLE_BOX } from "../../../../game/render3d/castle/castle-placement";
import { buildCastle } from "../../../../game/render3d/castle/castle-mesh";
import {
  driftVariants, fitCameraToPoints, projectToCanvas, slabFitMargins, TILT_DEG, type CameraPose,
} from "../../../../game/render3d/camera";
import { buildScene, type SceneHandle } from "../../../../game/render3d/scene";
import { buildSurroundings, SURROUND_MAX_HEIGHT_M } from "../../../../game/render3d/city/surroundings";
import { gaslampAvailable, gaslampMaze } from "../../../support/gaslamp";
import { gaslampCity } from "../../../support/gaslamp-city";
import { syntheticCity } from "../../../support/synthetic-city";
import { buildSyntheticMaze } from "../../../support/synthetic-maze";

export const VIEWPORTS = [
  { width: 1080, height: 1785 }, { width: 1920, height: 1080 }, { width: 1280, height: 720 }, { width: 1536, height: 864 },
] as const;

type Case = { name: string; h: SceneHandle };
function cases(): Case[] {
  const out: Case[] = [];
  if (gaslampAvailable && gaslampMaze) out.push({ name: "gaslamp", h: buildScene(gaslampMaze, gaslampCity(gaslampMaze)) });
  for (const p of [{ cols: 4, rows: 5, spacing: 40, seed: 11 }, { cols: 6, rows: 3, spacing: 25, seed: 4242 }]) {
    const m = buildSyntheticMaze(p);
    out.push({ name: `syn${p.cols}x${p.rows}`, h: buildScene(m, syntheticCity(m)) });
  }
  return out;
}
const dist = (p: CameraPose): number =>
  Math.hypot(p.position.x - p.target.x, p.position.y - p.target.y, p.position.z - p.target.z);

type P3 = { x: number; y: number; z: number };
type Aabb = { min: P3; max: P3 };

/** Points every `step` metres along every corridor polyline, at ground height, in Scene_Space. */
function streetSamples(maze: Maze, step: number): P3[] {
  const out: P3[] = [];
  for (const c of maze.corridors) {
    let carried = 0;
    for (let i = 1; i < c.polyline.length; i++) {
      const [ax, ay] = c.polyline[i - 1]!;
      const [bx, by] = c.polyline[i]!;
      const len = Math.hypot(bx - ax, by - ay);
      for (let d = carried; d <= len; d += step) {
        const t = len === 0 ? 0 : d / len;
        out.push(toScene(ax + (bx - ax) * t, ay + (by - ay) * t));
        carried = d + step - len;
      }
    }
  }
  return out;
}

/** Each treat's position: `distance` metres along its corridor polyline, at ground height. */
function treatSamples(maze: Maze): P3[] {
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

/**
 * Clearance (m) between the camera-to-sample segment and the box: 0 when the segment crosses the box (slab test), else
 * the smallest sampled distance from a point on the segment to the box.
 */
function rayBoxClearance(cam: P3, s: P3, box: Aabb, measure = true): number {
  const d = { x: s.x - cam.x, y: s.y - cam.y, z: s.z - cam.z };
  let t0 = 0;
  let t1 = 1;
  for (const k of ["x", "y", "z"] as const) {
    if (Math.abs(d[k]) < 1e-12) {
      if (cam[k] < box.min[k] || cam[k] > box.max[k]) { t0 = 2; break; }
    } else {
      let a = (box.min[k] - cam[k]) / d[k];
      let b = (box.max[k] - cam[k]) / d[k];
      if (a > b) [a, b] = [b, a];
      t0 = Math.max(t0, a);
      t1 = Math.min(t1, b);
    }
  }
  if (t0 <= t1) return 0;
  if (!measure) return Infinity; // hit test only (many boxes): no clearance sampling
  let best = Infinity;
  for (let i = 0; i <= 200; i++) {
    const t = i / 200;
    const p = { x: cam.x + d.x * t, y: cam.y + d.y * t, z: cam.z + d.z * t };
    const dx = Math.max(box.min.x - p.x, 0, p.x - box.max.x);
    const dy = Math.max(box.min.y - p.y, 0, p.y - box.max.y);
    const dz = Math.max(box.min.z - p.z, 0, p.z - box.max.z);
    best = Math.min(best, Math.hypot(dx, dy, dz));
  }
  return best;
}

const ALL = cases();

describe("castle bounding box", () => {
  it("CASTLE_BOX holds the castle geometry", () => {
    const g = buildCastle(1).geometry;
    g.computeBoundingBox();
    const b = g.boundingBox!;
    expect(b.max.x).toBeLessThanOrEqual(CASTLE_BOX.halfX);
    expect(b.min.x).toBeGreaterThanOrEqual(-CASTLE_BOX.halfX);
    expect(b.max.z).toBeLessThanOrEqual(CASTLE_BOX.halfZ);
    expect(b.min.z).toBeGreaterThanOrEqual(-CASTLE_BOX.halfZ);
    expect(b.max.y).toBeLessThanOrEqual(CASTLE_BOX.maxY);
    expect(b.min.y).toBeGreaterThanOrEqual(CASTLE_BOX.minY);
  });
});

describe("castle on screen (B3, camera fit with the castle corners)", () => {
  for (const c of ALL) {
    it(`${c.name}: all eight projected corners are inside the viewport at four sizes, including idle-drift variants`, () => {
      const { position, scale } = c.h.castle.placement;
      const corners = castleCorners(position, scale);
      expect(c.h.data.framePoints.length).toBe(c.h.data.slabFramePoints.length + 8);
      for (const v of VIEWPORTS) {
        const pose = fitCameraToPoints(c.h.data.framePoints, v, slabFitMargins(v), TILT_DEG);
        expect(pose.tiltDeg).toBe(35);
        for (const variant of [pose, ...driftVariants(pose)]) {
          for (const p of corners) {
            const q = projectToCanvas(variant, v, p);
            expect(q, `${c.name} ${v.width}x${v.height}`).not.toBeNull();
            expect(q!.x).toBeGreaterThanOrEqual(0);
            expect(q!.x).toBeLessThanOrEqual(v.width);
            expect(q!.y).toBeGreaterThanOrEqual(0);
            expect(q!.y).toBeLessThanOrEqual(v.height);
          }
        }
      }
    });

    if (c.name === "gaslamp") {
      it("gaslamp: the surroundings (task 5.1, High) hide no street sample, junction or treat at four sizes, and keep clear of the castle", () => {
        const maze = gaslampMaze!;
        const g = buildSurroundings(c.h.slabBox, c.h.seed, "high")!;
        const p = g.getAttribute("position");
        const idx = g.index!;
        // Every building box is five quads (20 vertices); take each box's bounds from its vertices (roads are 4 vertices, y 0.03).
        const boxes: Aabb[] = [];
        for (let i = 0; i < p.count; ) {
          const top = p.getY(i);
          if (top < 0.5) { i += 4; continue; } // road quad
          const b: Aabb = { min: { x: Infinity, y: 0, z: Infinity }, max: { x: -Infinity, y: top, z: -Infinity } };
          for (let k = i; k < i + 20; k++) {
            b.min.x = Math.min(b.min.x, p.getX(k)); b.max.x = Math.max(b.max.x, p.getX(k));
            b.min.z = Math.min(b.min.z, p.getZ(k)); b.max.z = Math.max(b.max.z, p.getZ(k));
          }
          boxes.push(b);
          i += 20;
        }
        expect(boxes.length).toBeGreaterThan(50);
        expect(idx.count / 3).toBeLessThanOrEqual(8000);
        const samples = [...streetSamples(maze, 3), ...maze.junctions.map((j) => toScene(j.x, j.y)), ...treatSamples(maze)];
        let minClear = Infinity;
        for (const v of VIEWPORTS) {
          const pose = fitCameraToPoints(c.h.data.framePoints, v, slabFitMargins(v), TILT_DEG);
          for (const variant of [pose, ...driftVariants(pose)]) {
            for (const s of samples) {
              for (const b of boxes) {
                // A ray reaches a box of at most 14 m only within 14 / tan(elevation) of its ground end; 100 m is far more.
                if (Math.hypot(Math.max(b.min.x - s.x, 0, s.x - b.max.x), Math.max(b.min.z - s.z, 0, s.z - b.max.z)) > 100) continue;
                const clear = rayBoxClearance(variant.position, s, b, false);
                if (clear <= 0) expect.fail(`surroundings hide sample (${s.x.toFixed(1)}, ${s.z.toFixed(1)}) at ${v.width}x${v.height}`);
                minClear = Math.min(minClear, clear);
              }
            }
          }
        }
        // The castle box (at least 69 m up) is above every building (at most 14 m): no intersection.
        const { position, scale } = c.h.castle.placement;
        expect(position.y + CASTLE_BOX.minY * scale).toBeGreaterThan(SURROUND_MAX_HEIGHT_M);
        console.log(`SURROUNDINGS HIDE NOTHING gaslamp: ${boxes.length} boxes, ${samples.length} samples, no ray crosses a box (hit test only)`);
        expect(minClear).toBeGreaterThan(0);
      }, 300_000);

      it("gaslamp: the castle hides no street sample (every 3 m), junction or treat at four sizes, including drift variants (Req 18.15)", () => {
        const maze = gaslampMaze!;
        const { position, scale } = c.h.castle.placement;
        const box = {
          min: { x: position.x - CASTLE_BOX.halfX * scale, y: position.y + CASTLE_BOX.minY * scale, z: position.z - CASTLE_BOX.halfZ * scale },
          max: { x: position.x + CASTLE_BOX.halfX * scale, y: position.y + CASTLE_BOX.maxY * scale, z: position.z + CASTLE_BOX.halfZ * scale },
        };
        const street = streetSamples(maze, 3);
        const junctions = maze.junctions.map((j) => toScene(j.x, j.y));
        const treats = treatSamples(maze);
        expect(street.length).toBeGreaterThan(100);
        expect(junctions.length).toBe(maze.junctions.length);
        expect(treats.length).toBe(maze.treats.length);
        const samples = [...street, ...junctions, ...treats];
        let minClear = Infinity;
        let poses = 0;
        for (const v of VIEWPORTS) {
          const pose = fitCameraToPoints(c.h.data.framePoints, v, slabFitMargins(v), TILT_DEG);
          for (const variant of [pose, ...driftVariants(pose)]) {
            poses++;
            for (const s of samples) {
              const clear = rayBoxClearance(variant.position, s, box);
              if (clear <= 0) expect.fail(`castle hides sample (${s.x.toFixed(1)}, ${s.z.toFixed(1)}) at ${v.width}x${v.height}`);
              minClear = Math.min(minClear, clear);
            }
          }
        }
        console.log(`CASTLE HIDES NOTHING gaslamp: street ${street.length}, junctions ${junctions.length}, treats ${treats.length}, poses ${poses}, min ray clearance ${minClear.toFixed(2)} m`);
        expect(minClear).toBeGreaterThan(0);
      });
    }

    it(`${c.name}: map size kept (slab-only distance / slab+castle distance) is reported; Gaslamp is at least 0.94`, () => {
      const row: string[] = [];
      for (const v of VIEWPORTS) {
        const slab = fitCameraToPoints(c.h.data.slabFramePoints, v, slabFitMargins(v), TILT_DEG);
        const both = fitCameraToPoints(c.h.data.framePoints, v, slabFitMargins(v), TILT_DEG);
        const kept = dist(slab) / dist(both);
        row.push(`${v.width}x${v.height} ${(kept * 100).toFixed(1)}%`);
        expect(kept).toBeLessThanOrEqual(1 + 1e-9);
        if (c.name === "gaslamp") expect(kept).toBeGreaterThanOrEqual(0.94);
      }
      console.log(`MAP SIZE KEPT ${c.name}: scale ${c.h.castle.placement.scale.toFixed(4)} | ${row.join(" | ")}`);
      if (c.name === "gaslamp") expect(c.h.castle.placement.scale).toBe(1);
    });
  }
});
