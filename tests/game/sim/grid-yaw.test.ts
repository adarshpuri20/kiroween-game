// Grid_Yaw (play-feel Requirement 3): the camera turns each map so its main streets line up with the screen, and the
// arrow keys follow the same turn.
// **Validates: Requirements 2.3, 3.1, 3.2, 3.4, 3.5**
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { DEFAULT_CONFIG } from "../../../game/config";
import { PerspectiveCamera, Vector3 } from "three";
import { cameraUp, fitCameraToPointsYawed, nudgeOffset } from "../../../game/render3d/camera-yaw";
import { FOV_DEG, projectToCanvas, slabFitMargins, TILT_DEG } from "../../../game/render3d/camera";
import { buildSceneData } from "../../../game/render3d/scene-data";
import { toScene } from "../../../game/render3d/world";
import { nearestArrows, toScreen } from "../../../game/sim/compass";
import type { Dir } from "../../../game/sim/events";
import { GRID_STRENGTH_MIN, gridDirection, gridYawDeg, intoScreenAxes } from "../../../game/sim/grid-yaw";
import type { SimContext, WoodyState } from "../../../game/sim/state";
import { advanceWoody } from "../../../game/sim/woody";
import { buildStageMaze, resolveStage, STAGE_LIST, STAGE_REGISTRY } from "../../../game/stages";
import type { Maze } from "../../../maze/types";
import { buildMazeIndex } from "../../../planner/maze-index";

const SCALE = DEFAULT_CONFIG.compassNorthScale!;

function stageMaze(i: number): Maze {
  const r = resolveStage(STAGE_REGISTRY[i]!);
  if (!r.ok) throw new Error(r.error.message);
  const b = buildStageMaze(r.value.preset);
  if (!b.ok) throw new Error(b.error.message);
  return b.value;
}

/** A square grid of `n` x `n` blocks, every street turned by `deg`. */
function grid(deg: number, n = 4, block = 50): Maze {
  const a = (deg * Math.PI) / 180;
  const turn = (x: number, y: number): [number, number] => [x * Math.cos(a) - y * Math.sin(a), x * Math.sin(a) + y * Math.cos(a)];
  const junctions: Maze["junctions"] = [];
  const id = (i: number, j: number) => i * (n + 1) + j;
  for (let i = 0; i <= n; i++) for (let j = 0; j <= n; j++) {
    const [x, y] = turn(i * block, j * block);
    junctions.push({ id: id(i, j), x, y });
  }
  const corridors: Maze["corridors"] = [];
  const add = (p: number, q: number) => {
    const A = junctions[p]!;
    const B = junctions[q]!;
    corridors.push({ id: `c${p}-${q}`, from: p, to: q, length: block, polyline: [[A.x, A.y], [B.x, B.y]] });
  };
  for (let i = 0; i <= n; i++) for (let j = 0; j <= n; j++) {
    if (i < n) add(id(i, j), id(i + 1, j));
    if (j < n) add(id(i, j), id(i, j + 1));
  }
  return {
    generatorVersion: "t", attribution: "t", neighbourhoodId: "t", seed: 0,
    bbox: { south: 0, west: 0, north: 1, east: 1 }, origin: { lat: 0, lon: 0 },
    junctions, corridors, treats: [], powerUps: [], puppyStart: 0, den: 0,
  };
}

/** Share of street length within 15 degrees of a screen axis after turning by `yaw`. */
function alignedShare(maze: Maze, yaw: number): number {
  let near = 0;
  let total = 0;
  for (const c of maze.corridors) {
    for (let k = 1; k < c.polyline.length; k++) {
      const a = c.polyline[k - 1]!;
      const b = c.polyline[k]!;
      const v = intoScreenAxes({ x: b[0] - a[0], y: b[1] - a[1] }, yaw);
      const w = Math.hypot(v.x, v.y);
      if (!(w > 0)) continue;
      const deg = Math.abs((Math.atan2(v.y, v.x) * 180) / Math.PI) % 90;
      if (Math.min(deg, 90 - deg) <= 15) near += w;
      total += w;
    }
  }
  return near / total;
}

describe("gridYawDeg", () => {
  it("a grid turned by any angle gets the yaw that lines it up with the screen (property)", () => {
    fc.assert(
      fc.property(fc.double({ min: -44, max: 44, noNaN: true }), (deg) => {
        const maze = grid(deg);
        expect(gridDirection(maze).strength).toBeGreaterThan(0.99);
        expect(gridYawDeg(maze)).toBeCloseTo(deg, 6);
        expect(alignedShare(maze, gridYawDeg(maze))).toBeCloseTo(1, 9);
      }),
      { numRuns: 60 },
    );
  });

  it("stays in (-45, 45] and is deterministic", () => {
    for (const deg of [-89, -45, -30, 0, 30, 45, 60, 90, 135]) {
      const y = gridYawDeg(grid(deg));
      expect(y).toBeGreaterThan(-45 - 1e-9);
      expect(y).toBeLessThanOrEqual(45 + 1e-9);
      expect(gridYawDeg(grid(deg))).toBe(y);
    }
  });

  it("a map with no dominant direction keeps yaw 0", () => {
    // Spokes every 22.5 degrees: four directions mod 90 that cancel out.
    const junctions: Maze["junctions"] = [{ id: 0, x: 0, y: 0 }];
    const corridors: Maze["corridors"] = [];
    for (let k = 0; k < 16; k++) {
      const a = (k * 22.5 * Math.PI) / 180;
      junctions.push({ id: k + 1, x: 100 * Math.cos(a), y: 100 * Math.sin(a) });
      corridors.push({ id: `s${k}`, from: 0, to: k + 1, length: 100, polyline: [[0, 0], [100 * Math.cos(a), 100 * Math.sin(a)]] });
    }
    const maze = { ...grid(0), junctions, corridors };
    expect(gridDirection(maze).strength).toBeLessThan(GRID_STRENGTH_MIN);
    expect(gridYawDeg(maze)).toBe(0);
  });

  it("lines up at least 85% of street length within 15 degrees on Manhattan, Eixample and Gaslamp (3.5)", () => {
    for (const name of ["Midtown Manhattan", "Eixample", "Gaslamp"]) {
      const i = STAGE_LIST.findIndex((s) => s.displayName.startsWith(name));
      const maze = stageMaze(i);
      expect(alignedShare(maze, gridYawDeg(maze)), name).toBeGreaterThanOrEqual(0.85);
    }
  });
});

describe("what the player sees is what the arrows do (3.4)", () => {
  const CANVAS = { width: 1920, height: 1080 };
  STAGE_REGISTRY.forEach((_, i) => {
    const name = STAGE_LIST[i]!.displayName;
    it(`${name}: each street's direction on screen matches the compass direction`, () => {
      const maze = stageMaze(i);
      const yaw = gridYawDeg(maze);
      const data = buildSceneData(maze, null);
      const pose = fitCameraToPointsYawed(data.framePoints, CANVAS, slabFitMargins(CANVAS), TILT_DEG, yaw);
      expect(pose.yawDeg).toBeCloseTo(yaw, 9);
      const index = buildMazeIndex(maze);
      let checked = 0;
      const gaps: number[] = [];
      for (const j of maze.junctions) {
        const a = projectToCanvas(pose, CANVAS, toScene(j.x, j.y));
        if (!a) continue;
        for (const inc of index.incident.get(j.id) ?? []) {
          const b = projectToCanvas(pose, CANVAS, toScene(j.x + 5 * inc.heading.x, j.y + 5 * inc.heading.y));
          if (!b) continue;
          const seen = { x: b.x - a.x, y: a.y - b.y }; // canvas y points down
          const n = Math.hypot(seen.x, seen.y);
          if (!(n > 0)) continue;
          const compass = toScreen(inc.heading, SCALE, yaw);
          const cos = (seen.x * compass.x + seen.y * compass.y) / n;
          const deg = (Math.acos(Math.max(-1, Math.min(1, cos))) * 180) / Math.PI;
          gaps.push(deg);
          // The nearest arrow agrees wherever the street is clearly closer to one arrow than to the next.
          const off = Math.abs(((Math.atan2(compass.y, compass.x) * 180) / Math.PI) % 90);
          if (Math.min(off, 90 - off) < 35) {
            expect(nearestArrows({ x: seen.x / n, y: seen.y / n }), `${name} junction ${j.id}`).toEqual(nearestArrows(compass));
          }
          checked += 1;
        }
      }
      expect(checked).toBeGreaterThan(50);
      // The compass models the tilt as a flat squash; the real camera has perspective, so streets near the screen
      // edges look up to about 15 degrees off; the arrow each street points to still agrees (checked above).
      gaps.sort((x, y) => x - y);
      const p95 = gaps[Math.floor(0.95 * (gaps.length - 1))]!;
      expect(p95, `${name}: 95th-percentile gap (degrees)`).toBeLessThan(16);
      expect(gaps[gaps.length - 1]!, `${name}: worst gap (degrees)`).toBeLessThan(30);
    });
  });
});

describe("the renderer's three.js camera matches the camera model at every yaw", () => {
  it("projects like projectToCanvas when its up vector is cameraUp(yaw) (a north-up vector would undo the turn)", () => {
    const pts = [{ x: -300, y: 0, z: -200 }, { x: 300, y: 0, z: -200 }, { x: 300, y: 0, z: 250 }, { x: -300, y: 0, z: 250 }];
    const size = { width: 1920, height: 1080 };
    for (const yaw of [-44.8, -27.6, 0, 12, 26.7, 45]) {
      const pose = fitCameraToPointsYawed(pts, size, slabFitMargins(size), TILT_DEG, yaw);
      const cam = new PerspectiveCamera(FOV_DEG, size.width / size.height, 1, 10000);
      const up = cameraUp(yaw);
      cam.up.set(up.x, up.y, up.z);
      cam.position.set(pose.position.x, pose.position.y, pose.position.z);
      cam.lookAt(pose.target.x, pose.target.y, pose.target.z);
      cam.updateMatrixWorld();
      cam.updateProjectionMatrix();
      for (const p of [{ x: 0, y: 0, z: 0 }, { x: 120, y: 0, z: -40 }, { x: -200, y: 30, z: 150 }]) {
        const v = new Vector3(p.x, p.y, p.z).project(cam);
        const q = projectToCanvas(pose, size, p)!;
        expect(((v.x + 1) / 2) * size.width, `yaw ${yaw}`).toBeCloseTo(q.x, 3);
        expect(((1 - v.y) / 2) * size.height, `yaw ${yaw}`).toBeCloseTo(q.y, 3);
      }
    }
  });
});

describe("the death-beat nudge follows the turned screen (kiro-review-fixes 3)", () => {
  it("is (m, 0, 0) at yaw 0 and moves along screen-right at any yaw", () => {
    expect(nudgeOffset(0.5, 0)).toEqual({ x: 0.5, y: 0, z: 0 });
    const size = { width: 1920, height: 1080 };
    const pts = [{ x: -300, y: 0, z: -200 }, { x: 300, y: 0, z: 250 }];
    for (const yaw of [-27.6, 26.7, 44.8]) {
      const pose = fitCameraToPointsYawed(pts, size, slabFitMargins(size), TILT_DEG, yaw);
      const d = nudgeOffset(20, yaw);
      const a = projectToCanvas(pose, size, pose.target)!;
      const b = projectToCanvas(pose, size, { x: pose.target.x + d.x, y: pose.target.y, z: pose.target.z + d.z })!;
      expect(b.x - a.x, `yaw ${yaw}`).toBeGreaterThan(0);
      expect(Math.abs(b.y - a.y), `yaw ${yaw}`).toBeLessThan(1e-6 + Math.abs(b.x - a.x) * 0.01);
    }
  });
});

describe("screen steering keeps Left and Right on the screen (2.3)", () => {
  it("heading down the screen, Right takes the screen-right street and Left the screen-left street", () => {
    // T-junction at 0: Woody arrives from the north (heading down); "east" leaves to screen right, "west" to screen left.
    const maze: Maze = {
      ...grid(0),
      junctions: [{ id: 0, x: 0, y: 0 }, { id: 1, x: 0, y: 50 }, { id: 2, x: 50, y: 0 }, { id: 3, x: -50, y: 0 }],
      corridors: [
        { id: "north", from: 1, to: 0, length: 50, polyline: [[0, 50], [0, 0]] },
        { id: "east", from: 0, to: 2, length: 50, polyline: [[0, 0], [50, 0]] },
        { id: "west", from: 0, to: 3, length: 50, polyline: [[0, 0], [-50, 0]] },
      ],
    };
    const ctx: SimContext = { maze, index: buildMazeIndex(maze), config: { ...DEFAULT_CONFIG, steering: "screen" } };
    const woody: WoodyState = {
      pos: { kind: "junction", junctionId: 0 }, dir: 1, heading: { x: 0, y: -1 },
      arrivedBy: { corridorId: "north", end: "end" }, trail: [],
    };
    const leave = (press: Dir) => {
      const r = advanceWoody({ woody, input: press, treatsEaten: [], powerUpsTaken: [] }, ctx, 1);
      return r.woody.pos.kind === "corridor" ? r.woody.pos.corridorId : null;
    };
    expect(leave("right")).toBe("east");
    expect(leave("left")).toBe("west");
  });
});
