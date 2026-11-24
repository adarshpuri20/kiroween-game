// Development-only in-play scenarios for the FC5 scan (characters-feel-world task 14.3, design.md F6.4, Requirements 37.4, 37.5).
// Loaded by scripts/scan-fc5 through `/render3d/frame-check/scenario.ts`; no game code imports it, so a production build has none of it.
// Deterministic: the real sim is driven only through `createRound` and `step` with no input (Woody idle), no `Math.random()`, no clock.
// Everything a sample draws runs inside one synchronous call, so the game's own loop cannot draw in between.
import { Vector3 } from "three";
import { createRound, type GameState, type SimContext } from "../../sim/state";
import { recordIdleRound } from "./idle-round";
import { createDeathFx } from "../death-beat";
import { createTension } from "../proximity-wiring";
import { createSceneFx } from "../portal-fx-scene";
import { createTravel } from "../characters/anim-rig";
import { resetActorWalk } from "../characters/gait/walk-apply";
import { updateScene, type SceneHandle } from "../scene";
import { toScene } from "../world";
import { actorsOutState, snapActorMotion } from "./actors-out";
import type { FrameCheckReport } from "./hook";
import {
  cornerSchedule, nearestNeighbours, nearestToCorner, replayStart, sampleSchedule,
  type Pt, type ScenarioName,
} from "./scenario-schedule";
import { getFrameCheckTarget } from "./target";

/** One monster of one sample, as the scan reads it. `monster` is 1..4 (Wolfy, Drac, Mummie, Franky). */
export type ScenarioRow = {
  scenario: ScenarioName;
  /** Position in the scenario's own sample list. */
  sample: number;
  monster: number;
  ratio: number;
  actorMean: number;
  ringMean: number;
  ringP95: number;
  inconclusive: boolean;
  pixels: number;
  phase: string;
  label: string;
  tick: number;
  counted: boolean;
  /** The three largest `byClass` rows of the actor's ring. */
  topClasses: { source: string; pixels: number; share: number; meanLum?: number }[];
  otherActorsInRing: string[];
  byEffect: { source: string; pixels: number; share: number }[];
  ratioWithout: { tension: number; deathLook: number };
};

/** `ticks[i]` is the sim tick that sample `i` draws (for the scan's `--dump-tick`). */
export type Scenario = { name: ScenarioName; count: number; ticks: number[]; run: (i: number) => ScenarioRow[] };

const reset = (h: SceneHandle): void => {
  snapActorMotion(h);
  h.fx = createDeathFx();
  h.tension = createTension();
  h.travel = createTravel(1 + h.monsters.length);
  for (const w of h.walks) resetActorWalk(w);
  h.portalFx = createSceneFx(h.index);
};

function rowsOf(name: ScenarioName, sample: number, r: FrameCheckReport): ScenarioRow[] {
  return [1, 2, 3, 4].map((m) => {
    const a = r.fc5.actors[m]!;
    const ring = r.rings[m]!;
    const status = r.fc5Scope.status[m];
    return {
      scenario: name, sample, monster: m, ratio: a.ratio, actorMean: a.actorMean, ringMean: a.ringMean, ringP95: a.ringP95,
      inconclusive: a.inconclusive || status === "inconclusive", pixels: a.pixels,
      phase: r.phase.phase, label: r.phase.label, tick: r.phase.tick, counted: r.fc5Scope.counted,
      topClasses: [...ring.byClass].sort((x, y) => y.pixels - x.pixels).slice(0, 3).map((c) => ({ source: c.source, pixels: c.pixels, share: c.share, meanLum: c.meanLum })),
      otherActorsInRing: ring.otherActorsInRing,
      byEffect: ring.byEffect.map((c) => ({ source: c.source, pixels: c.pixels, share: c.share })),
      ratioWithout: ring.ratioWithout,
    };
  });
}

function context(h: SceneHandle): SimContext {
  return { maze: h.index.maze, index: h.index, config: h.config };
}

function playScenario(h: SceneHandle): Scenario {
  const states = recordIdleRound(context(h));
  const schedule = sampleSchedule(states.map((s) => s.screen));
  return {
    name: "play",
    count: schedule.length,
    ticks: schedule.map((s) => states[s.index]!.tick),
    run(i) {
      const s = schedule[i]!;
      reset(h);
      for (let j = replayStart(s); j <= s.index; j++) {
        updateScene(h, states[Math.max(0, j - 1)]!, states[j]!, 0, false, states[j]!.tick);
      }
      return rowsOf("play", i, window.__frameCheck!.run({ state: states[s.index]! }));
    },
  };
}

/** Junction positions in normalised device coordinates at the frame-check camera pose. */
function projected(h: SceneHandle): { ndc: Pt[]; metres: Pt[] } {
  const t = getFrameCheckTarget()!;
  const pos = t.camera.position.clone();
  const quat = t.camera.quaternion.clone();
  t.place();
  t.camera.updateMatrixWorld(true);
  const usable = h.index.maze.junctions.filter((j) => j.id !== h.index.maze.den).sort((a, b) => a.id - b.id);
  const ndc = usable.map((j) => {
    const p = toScene(j.x, j.y, 0);
    const v = new Vector3(p.x, p.y, p.z).project(t.camera);
    return { id: j.id, x: v.x, y: v.y };
  });
  t.camera.position.copy(pos);
  t.camera.quaternion.copy(quat);
  t.camera.updateMatrixWorld(true);
  return { ndc, metres: usable.map((j) => ({ id: j.id, x: j.x, y: j.y })) };
}

function cornersScenario(h: SceneHandle): Scenario {
  const ctx = context(h);
  const first = createRound(ctx, 0);
  const base: GameState = { ...first, screen: "playing", timers: { ...first.timers, countdown: 0, grace: 0, frightened: 0 }, releaseClock: 0 };
  const { ndc, metres } = projected(h);
  const schedule = cornerSchedule();
  return {
    name: "corners",
    count: schedule.length,
    ticks: schedule.map((c) => c.heartbeatTick),
    run(i) {
      const c = schedule[i]!;
      const franky = nearestToCorner(ndc, c.corner)!;
      const beside = nearestNeighbours(metres, franky, 4);
      // Woody, Wolfy, Drac and Mummie stand on the four nearest junctions; Franky takes the corner junction.
      const s: GameState = { ...actorsOutState(base, [beside[0]!, beside[1]!, beside[2]!, beside[3]!, franky]), tick: c.heartbeatTick };
      reset(h);
      updateScene(h, s, s, 0, false, s.tick);
      return rowsOf("corners", i, window.__frameCheck!.run({ state: s }));
    },
  };
}

export function createScenario(name: ScenarioName): Scenario {
  const t = getFrameCheckTarget();
  if (!t) throw new Error("scenario: no 3D renderer is active");
  return name === "play" ? playScenario(t.handle) : cornersScenario(t.handle);
}
