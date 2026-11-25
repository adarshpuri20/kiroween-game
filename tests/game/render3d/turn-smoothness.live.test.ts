// characters-feel-world task 3.22 (M5, Requirements 23.2, 23.3, 23.4): live-path turn smoothness.
// The real sim (`step`) and the real `updateScene` on the Gaslamp preset at 60 fps with alpha interpolation, Woody steered
// through real junction turns while the monsters are released and chase. Asserts per frame, for every actor:
//   - root.rotation.y changes by at most MAX_YAW_STEP_DEG (shortest angle);
//   - root.position (x, z) steps by at most speed x frame time x (1 + POS_TOLERANCE) + POS_TOLERANCE_M.
// Frames on which the resetEpoch changed (a snap) are not compared. The scene is built once and disposed at the end.
// **Validates: Requirements 23.2, 23.3, 23.4**
import { afterAll, describe, expect, it } from "vitest";
import { DEFAULT_CONFIG } from "../../../game/config";
import { applyView, buildScene, disposeScene, updateScene } from "../../../game/render3d/scene";
import { fitCamera, RENDER3D_MARGIN, TILT_DEG } from "../../../game/render3d/camera";
import { DIR_VECTORS, type Dir, type InputEvent } from "../../../game/sim/events";
import { createRound, type GameState, type SimContext } from "../../../game/sim/state";
import { step } from "../../../game/sim/step";
import { buildMazeIndex, type Incidence } from "../../../planner/maze-index";
import { ACTOR_SPEEDS, angleGap, PATH_DIR_MIN_SPEED_FRACTION, type ActorName } from "../../support/turn-sampler";
import { gaslampAvailable, gaslampMaze, gaslampName } from "../../support/gaslamp";

const FRAME_S = 1 / 60;
const MAX_YAW_STEP_DEG = 15;
/** Position-step tolerance: 5 % of the per-frame sim distance plus 1 mm. */
const POS_TOLERANCE = 0.05;
const POS_TOLERANCE_M = 0.001;
const ALPHA = 0.37; // frames sit part-way between ticks so the interpolation is exercised
const MAX_FRAMES = 1800;
const MIN_FRAMES = 900;
const DIRS: readonly Dir[] = ["up", "down", "left", "right"];
const NAMES: readonly ActorName[] = ["Woody", "Wolfy", "Drac", "Mummie", "Franky"];

type V = { x: number; y: number };
const angleDeg = (a: V, b: V): number =>
  (Math.acos(Math.max(-1, Math.min(1, a.x * b.x + a.y * b.y))) * 180) / Math.PI;

/** The cardinal key that selects `inc` within the turn tolerance, or null. */
function keyFor(inc: Incidence): Dir | null {
  const tol = Math.cos((DEFAULT_CONFIG.turnToleranceDeg * Math.PI) / 180);
  let best: Dir | null = null;
  let bestCos = tol;
  for (const d of DIRS) {
    const v = DIR_VECTORS[d];
    const c = v.x * inc.heading.x + v.y * inc.heading.y;
    if (c >= bestCos) { best = d; bestCos = c; }
  }
  return best;
}

/** Steering: from a stop, any leaving key; in a corridor, the key for a 75 to 105 degree exit at the next junction. */
function steer(state: GameState, ctx: SimContext): Dir | null {
  if (state.screen !== "playing") return null;
  const w = state.woody;
  if (w.pos.kind === "junction") {
    for (const inc of ctx.index.incident.get(w.pos.junctionId) ?? []) {
      const k = keyFor(inc);
      if (k) return k;
    }
    return null;
  }
  const corridor = ctx.index.corridors.get(w.pos.corridorId)!.corridor;
  const next = w.dir > 0 ? corridor.to : corridor.from;
  const arrival = { corridorId: corridor.id, end: w.dir > 0 ? "end" : "start" };
  for (const inc of ctx.index.incident.get(next) ?? []) {
    if (inc.corridorId === arrival.corridorId && inc.end === arrival.end) continue;
    const a = angleDeg(w.heading, inc.heading);
    const k = keyFor(inc);
    if (a >= 75 && a <= 105 && k) return k;
  }
  return null;
}

describe("live-path turn smoothness (M5)", () => {
  let handle: ReturnType<typeof buildScene> | null = null;
  afterAll(() => { if (handle) disposeScene(handle); });

  it.skipIf(!gaslampAvailable)(gaslampName("yaw and position steps stay bounded through real turns"), () => {
    const maze = gaslampMaze!;
    const ctx: SimContext = { maze, index: buildMazeIndex(maze), config: DEFAULT_CONFIG };
    const scene = buildScene(maze);
    handle = scene;
    const size = { width: 1536, height: 864 };
    applyView(scene, fitCamera(scene.data.extent, size, RENDER3D_MARGIN, TILT_DEG), size);

    const rigs = [scene.woody, ...scene.monsters];
    let state = createRound(ctx, 0);
    let prevState = state;
    let lastEpoch = state.resetEpoch;
    let last: { yaw: number; x: number; z: number; on: boolean }[] | null = null;
    let lastDir: (V | null)[] = rigs.map(() => null);
    const maxYaw = rigs.map(() => 0);
    const maxPath = rigs.map(() => 0);
    const moved = rigs.map(() => 0);
    let worstPos = 0;
    let turns = 0;
    let compared = 0;
    let maxTurnPathDeg = 0;
    const minLen = (i: number): number => PATH_DIR_MIN_SPEED_FRACTION * ACTOR_SPEEDS[NAMES[i]!] * FRAME_S;
    const bound = (i: number): number => ACTOR_SPEEDS[NAMES[i]!] * FRAME_S * (1 + POS_TOLERANCE) + POS_TOLERANCE_M;

    for (let f = 0; f < MAX_FRAMES; f++) {
      const key = steer(state, ctx);
      const events: InputEvent[] = key ? [{ type: "dir", dir: key }] : [];
      prevState = state;
      state = step(state, ctx, events).state;
      if (state.resetEpoch === prevState.resetEpoch && state.screen === "playing") {
        const a = prevState.woody.heading;
        const b = state.woody.heading;
        if ((a.x !== 0 || a.y !== 0) && (b.x !== 0 || b.y !== 0)) {
          const turn = angleDeg(a, b);
          if (turn >= 75 && turn <= 105) turns++;
        }
      }
      updateScene(scene, prevState, state, ALPHA, false, state.tick);
      const now = rigs.map((r, i) => ({
        yaw: r.root.rotation.y, x: r.root.position.x, z: r.root.position.z, on: i === 0 || state.monsters[i - 1]!.released,
      }));
      const snap = state.resetEpoch !== lastEpoch;
      if (last && !snap) {
        compared++;
        now.forEach((n, i) => {
          const p = last![i]!;
          // A monster still waiting in the castle (task 2.5) is hidden or in the air: its root does not walk the street.
          if (!n.on || !p.on) { lastDir[i] = null; return; }
          const yawStep = angleGap(n.yaw, p.yaw) * (180 / Math.PI);
          const dx = n.x - p.x;
          const dz = n.z - p.z;
          const len = Math.hypot(dx, dz);
          expect(yawStep, `${NAMES[i]} frame ${f} yaw step (deg)`).toBeLessThanOrEqual(MAX_YAW_STEP_DEG);
          expect(len, `${NAMES[i]} frame ${f} position step (m), bound ${bound(i)}`).toBeLessThanOrEqual(bound(i));
          maxYaw[i] = Math.max(maxYaw[i]!, yawStep);
          worstPos = Math.max(worstPos, len / bound(i));
          moved[i] = moved[i]! + len;
          if (len >= minLen(i)) {
            const d = { x: dx / len, y: dz / len };
            const pd = lastDir[i];
            if (pd) maxPath[i] = Math.max(maxPath[i]!, angleDeg(pd, d));
            lastDir[i] = d;
          } else lastDir[i] = null;
        });
      } else lastDir = rigs.map(() => null);
      lastEpoch = state.resetEpoch;
      last = now;
      if (f >= MIN_FRAMES && turns >= 1) break;
    }

    maxTurnPathDeg = Math.max(...maxPath);
    // eslint-disable-next-line no-console
    console.info(
      `[3.22] frames compared ${compared}; 90-degree sim turns ${turns}; max yaw step deg ${NAMES.map((n, i) => `${n} ${maxYaw[i]!.toFixed(2)}`).join(", ")}; ` +
        `max path-direction change deg ${NAMES.map((n, i) => `${n} ${maxPath[i]!.toFixed(2)}`).join(", ")} (overall ${maxTurnPathDeg.toFixed(2)}); ` +
        `worst position step / bound ${worstPos.toFixed(3)}`,
    );
    expect(turns, "Woody made at least one real 90-degree sim turn").toBeGreaterThanOrEqual(1);
    expect(state.monsters.every((m) => m.released) || moved.slice(1).every((d) => d > 1), "monsters released and moving").toBe(true);
    moved.slice(1).forEach((d, i) => expect(d, `${NAMES[i + 1]} travelled`).toBeGreaterThan(1));
  }, 30000);
});
