// Task 15.6 (F2): the slab contains every disc, the den and every pickup as the production renderer draws them.
// Built through buildScene, applyView (the renderer's refit) and updateScene (the renderer's frame); the discs and
// pickups are read from the scene's instance matrices, not recomputed.
import { describe, expect, it } from "vitest";
import { Matrix4, Quaternion, Vector3 } from "three";
import type { InstancedMesh } from "three";
import { DEFAULT_CONFIG } from "../../../../game/config";
import { fitCameraToPoints, slabFitMargins, TILT_DEG } from "../../../../game/render3d/camera";
import { validateCity } from "../../../../game/render3d/city/loader";
import { distanceToSegment, pointInRing } from "../../../../game/render3d/city/ring";
import type { Point, Ring } from "../../../../game/render3d/city/ring";
import { applyView, buildScene, updateScene } from "../../../../game/render3d/scene";
import type { SceneHandle } from "../../../../game/render3d/scene";
import { POOL_EDGE_CLEARANCE_M } from "../../../../game/render3d/spotlight-model";
import { createRound } from "../../../../game/sim/state";
import type { GameState } from "../../../../game/sim/state";
import { buildMazeIndex } from "../../../../planner/maze-index";
import { loadGaslampMaze } from "../../../support/gaslamp";
import { gaslampBuildings, gaslampBuildingsAvailable, gaslampBuildingsName } from "../../../support/gaslamp-buildings";

/** Required clearance between every drawn circle (discs and spotlight pools) and the slab edge. */
const DISC_CLEARANCE_M = POOL_EDGE_CLEARANCE_M;
/** Samples around each circle. */
const CIRCLE_SAMPLES = 48;
const VIEWPORTS = [
  { width: 1920, height: 1080 },
  { width: 1280, height: 720 },
  { width: 1080, height: 1920 },
] as const;

const M = new Matrix4();
const POS = new Vector3();
const SCL = new Vector3();
const Q = new Quaternion();

function distToRing(p: Point, ring: Ring): number {
  let best = Infinity;
  for (let i = 0; i < ring.length; i++) {
    best = Math.min(best, distanceToSegment(p, ring[i] as Point, ring[(i + 1) % ring.length] as Point));
  }
  return best;
}

/** Worst clearance (m) of a circle: negative when any sample lies outside the outline. */
function circleClearance(cx: number, cz: number, r: number, ring: Ring): number {
  let worst = Infinity;
  for (let k = 0; k < CIRCLE_SAMPLES; k++) {
    const a = (k / CIRCLE_SAMPLES) * 2 * Math.PI;
    const p: Point = [cx + r * Math.cos(a), cz + r * Math.sin(a)];
    const d = distToRing(p, ring);
    worst = Math.min(worst, pointInRing(p, ring) ? d : -d);
  }
  return worst;
}

/** Every drawn disc of the scene: [x, z, radius]. Hidden (zero-scale) instances are skipped. */
function drawnDiscs(h: SceneHandle): [number, number, number][] {
  const out: [number, number, number][] = [];
  for (let i = h.discs.base; i < h.discs.mesh.count; i++) { // skip the lamp pools (they sit at street lamps)
    h.discs.mesh.getMatrixAt(i, M);
    M.decompose(POS, Q, SCL);
    if (SCL.x > 0) out.push([POS.x, POS.z, SCL.x]);
  }
  return out;
}

/** Drawn pickups: instance position and the radius of the geometry's footprint at the instance scale. */
function drawnPickups(mesh: InstancedMesh): [number, number, number][] {
  const pos = mesh.geometry.getAttribute("position");
  let reach = 0;
  for (let i = 0; i < pos.count; i++) reach = Math.max(reach, Math.hypot(pos.getX(i), pos.getZ(i)));
  const out: [number, number, number][] = [];
  for (let i = 0; i < mesh.count; i++) {
    mesh.getMatrixAt(i, M);
    M.decompose(POS, Q, SCL);
    out.push([POS.x, POS.z, reach * SCL.x]);
  }
  return out;
}

type Placement = { woody: number; monsters: readonly number[] };

function stateAt(h: SceneHandle, base: GameState, at: Placement): GameState {
  const junction = (id: number) => ({ kind: "junction" as const, junctionId: id });
  return {
    ...base,
    woody: { ...base.woody, pos: junction(at.woody) },
    monsters: base.monsters.map((m, i) => ({ ...m, pos: junction(at.monsters[i] ?? at.woody) })),
  };
}

function check(withCity: boolean): { worst: number; discs: number; pickups: number; den: number; which: string } {
  const maze = loadGaslampMaze()!;
  const city = withCity ? validateCity(gaslampBuildings!, maze) : null;
  const h = buildScene(maze, city);
  const ring = h.data.slab.outline as Ring;
  const base = createRound({ maze, index: buildMazeIndex(maze), config: DEFAULT_CONFIG }, 0);
  let worst = Infinity;
  let discs = 0;
  let pickups = 0;
  let den = Infinity;
  let which = "";
  const clearance = new Map<string, number>();
  for (const size of VIEWPORTS) {
    applyView(h, fitCameraToPoints(h.data.framePoints, size, slabFitMargins(size), TILT_DEG), size);
    // Round start: Woody at the puppy start, all four monsters in the den.
    const states: GameState[] = [base];
    // Every junction visited by Woody and the four monsters, five at a time.
    const ids = maze.junctions.map((j) => j.id);
    for (let i = 0; i < ids.length; i += 5) {
      const pick = (k: number) => ids[(i + k) % ids.length] as number;
      states.push(stateAt(h, base, { woody: pick(0), monsters: [pick(1), pick(2), pick(3), pick(4)] }));
    }
    for (const s of states) {
      updateScene(h, s, s, 0, false, 0);
      const circles = [...drawnDiscs(h), ...drawnPickups(h.props.treats.mesh), ...drawnPickups(h.props.powerUps.mesh)];
      discs += drawnDiscs(h).length;
      pickups += circles.length - drawnDiscs(h).length;
      circles.forEach(([x, z, r], k) => {
        // Pure in (x, z, r) for one ring; the pickups repeat unchanged in every state and viewport, so memoise.
        const key = `${x},${z},${r}`;
        let c = clearance.get(key);
        if (c === undefined) clearance.set(key, (c = circleClearance(x, z, r, ring)));
        if (c < worst) { worst = c; which = `${k < drawnDiscs(h).length ? "disc" : "pickup"} r=${r.toFixed(2)} at ${x.toFixed(1)},${z.toFixed(1)} ${size.width}x${size.height}`; }
      });
      if (s === base) {
        for (const [x, z, r] of drawnDiscs(h).slice(1)) den = Math.min(den, circleClearance(x, z, r, ring));
      }
    }
  }
  return { worst, discs, pickups, den, which };
}

describe("slab contains every rendered disc, den and pickup (F2, task 15.6)", () => {
  const available = loadGaslampMaze() !== null;
  it.skipIf(!available || !gaslampBuildingsAvailable)(gaslampBuildingsName("real Gaslamp scene with buildings"), () => {
    const r = check(true);
    expect(r.discs).toBeGreaterThan(0);
    expect(r.pickups).toBeGreaterThan(0);
    expect(r.den).toBeGreaterThanOrEqual(DISC_CLEARANCE_M);
    expect(r.worst, r.which).toBeGreaterThanOrEqual(DISC_CLEARANCE_M);
  }, 120_000);
  it.skipIf(!available)("real Gaslamp scene without buildings", () => {
    const r = check(false);
    expect(r.den).toBeGreaterThanOrEqual(DISC_CLEARANCE_M);
    expect(r.worst).toBeGreaterThanOrEqual(DISC_CLEARANCE_M);
  }, 120_000);
});
