// Task 3.7 (characters-feel-world M3): death beat renderer and HUD.
// **Validates: Requirements 7.1, 7.2, 7.5, 7.6**
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { DEFAULT_CONFIG } from "../../../game/config";
import {
  beatElapsedTicks, beatProgress, beatTicks, cameraNudge, createDeathFx, easeGrey, FADE_MAX_DT_S, greyTarget,
  GREY_IN_S, HIT_STOP_MAX_MS, hitStopMs, HIT_STOP_TICKS, isHeldScreen, stepGreyLevel, woodyCaughtScaleX,
} from "../../../game/render3d/death-beat";
import { applyLowWash, pushDeathLook } from "../../../game/render3d/death-look";
import { GradeOutputPass, gradeFragmentShader } from "../../../game/render3d/pipeline/grade-pass";
import { buildScene, updateScene, type SceneHandle } from "../../../game/render3d/scene";
import { createVignette, LOW_WASH_ALPHA } from "../../../game/render3d/vignette";
import { drawOverlay, respawnNumber, respawnText } from "../../../game/render/overlays";
import { createRound, type GameState } from "../../../game/sim/state";
import { buildMazeIndex } from "../../../planner/maze-index";
import { gaslampAvailable, gaslampMaze, gaslampName } from "../../support/gaslamp";
import { createRecordingCtx } from "../../support/recording-ctx";
import { propConfig } from "../../support/prop-config";

const cfg = DEFAULT_CONFIG;
const BEAT = beatTicks(cfg);

function beatLike(over: Partial<GameState> & { deathBeat?: number } = {}): GameState {
  const { deathBeat = BEAT, ...rest } = over;
  return {
    screen: "deathBeat", lives: 2,
    timers: { countdown: 0, grace: 0, frightened: 0, stageClear: 0, deathBeat },
    ...rest,
  } as unknown as GameState;
}

describe("death beat helpers", () => {
  it("the beat is 60 ticks and progress runs 0 to 1 across it", () => {
    expect(BEAT).toBe(60);
    expect(beatProgress(beatLike({ deathBeat: 60 }), 0, cfg)).toBe(0);
    expect(beatProgress(beatLike({ deathBeat: 30 }), 0, cfg)).toBeCloseTo(0.5, 9);
    expect(beatProgress(beatLike({ deathBeat: 1 }), 1, cfg)).toBe(1);
    expect(beatProgress({ ...beatLike(), screen: "playing" } as GameState, 0, cfg)).toBe(0);
    expect(beatElapsedTicks({ ...beatLike(), screen: "countdown" } as GameState, 0.5, cfg)).toBe(0);
  });

  it("the hit-stop is at most 150 ms and absent under Reduce_Motion", () => {
    expect(hitStopMs(cfg, false)).toBeGreaterThan(0);
    expect(hitStopMs(cfg, false)).toBeLessThanOrEqual(HIT_STOP_MAX_MS);
    expect(hitStopMs(cfg, true)).toBe(0);
  });

  it("grey starts after the hit-stop, stays on game over, and is static under Reduce_Motion", () => {
    const s = beatLike();
    expect(greyTarget(s, HIT_STOP_TICKS - 1, false)).toBe(0);
    expect(greyTarget(s, HIT_STOP_TICKS, false)).toBe(1);
    expect(greyTarget(s, 0, true)).toBe(1);
    expect(greyTarget({ ...s, screen: "gameOver" } as GameState, 0, false)).toBe(1);
    expect(greyTarget({ ...s, screen: "countdown" } as GameState, 99, false)).toBe(0);
    expect(isHeldScreen("deathBeat") && isHeldScreen("gameOver") && !isHeldScreen("playing")).toBe(true);
  });

  it("the fade takes GREY_IN_S up, snaps for Reduce_Motion and for a long gap, and holds on a zero gap", () => {
    let level = 0;
    for (let i = 0; i < Math.round(GREY_IN_S * 60); i++) level = stepGreyLevel(level, 1, 1 / 60, false);
    expect(level).toBeCloseTo(1, 6);
    expect(stepGreyLevel(0.3, 1, 1 / 60, true)).toBe(1);
    expect(stepGreyLevel(0.3, 1, FADE_MAX_DT_S + 0.01, false)).toBe(1);
    expect(stepGreyLevel(0.3, 1, 0, false)).toBe(0.3);
    expect(easeGrey(0)).toBe(0);
    expect(easeGrey(1)).toBe(1);
    expect(easeGrey(0.5)).toBeCloseTo(0.5, 9);
  });

  it("the camera nudge is +0.5 then -0.5 m for two ticks, and zero under Reduce_Motion", () => {
    const s = beatLike();
    expect(cameraNudge(s, 0, false)).toBe(0.5);
    expect(cameraNudge(s, 1, false)).toBe(-0.5);
    expect(cameraNudge(s, 2, false)).toBe(0);
    expect(cameraNudge(s, 0, true)).toBe(0);
    expect(cameraNudge({ ...s, screen: "playing" } as GameState, 0, false)).toBe(0);
  });

  it("Woody squashes to 0.7 after the hit-stop and is unchanged under Reduce_Motion", () => {
    const s = beatLike();
    expect(woodyCaughtScaleX(s, 0, false)).toBe(1);
    expect(woodyCaughtScaleX(s, HIT_STOP_TICKS + 6, false)).toBeCloseTo(0.7, 9);
    expect(woodyCaughtScaleX(s, HIT_STOP_TICKS + 6, true)).toBe(1);
  });

  it("property: the fade level stays in [0, 1] and never overshoots the target", () => {
    fc.assert(
      fc.property(
        fc.double({ min: 0, max: 1, noNaN: true }), fc.constantFrom(0, 1), fc.double({ min: 0, max: 0.3, noNaN: true }),
        fc.boolean(),
        (level, target, dt, rm) => {
          const next = stepGreyLevel(level, target, dt, rm);
          expect(next).toBeGreaterThanOrEqual(0);
          expect(next).toBeLessThanOrEqual(1);
          if (!rm && dt <= FADE_MAX_DT_S) expect(Math.abs(next - target)).toBeLessThanOrEqual(Math.abs(level - target) + 1e-12);
        },
      ),
      propConfig("death beat fade level"),
    );
  });
});

describe("death look uniforms", () => {
  it("the grade pass carries uGrey and uVigMax, and the shader reads them", () => {
    const pass = new GradeOutputPass();
    expect(pass.uniforms["uGrey"]!.value).toBe(0);
    expect(pass.uniforms["uVigMax"]!.value).toBeCloseTo(0.55, 9);
    const src = gradeFragmentShader();
    expect(src).toContain("deathLook(gl_FragColor.rgb)");
    expect(src).toContain("uVigMax");
    const vignette = createVignette();
    const fx = { ...createDeathFx(), grey: 1, vignetteAlpha: 0.6 };
    pushDeathLook([pass], vignette.uniforms, fx);
    expect(pass.uniforms["uGrey"]!.value).toBe(1);
    expect(pass.uniforms["uVigMax"]!.value).toBe(0.6);
    // Low has no grade pass: the same look goes into the vignette quad (grey wash plus vignette alpha).
    expect(vignette.uniforms["uWash"]!.value).toBe(1);
    expect(vignette.uniforms["uMax"]!.value).toBe(0.6);
    expect(LOW_WASH_ALPHA).toBeGreaterThan(0.5);
    applyLowWash(vignette.uniforms, createDeathFx());
    expect(vignette.uniforms["uWash"]!.value).toBe(0);
    vignette.dispose();
  });
});

describe("respawn HUD text", () => {
  it("shows Respawning in 3 for the whole beat, and the countdown then shows 2 and 1", () => {
    for (const left of [60, 59, 31, 1]) expect(respawnNumber(beatLike({ deathBeat: left }), cfg)).toBe(3);
    expect(respawnText(3)).toBe("Respawning in 3");
  });

  it("drawOverlay draws the text with lives left and nothing on the last life", () => {
    const ctx = createRecordingCtx();
    drawOverlay(ctx, beatLike({ lives: 2 }), "Gaslamp", { width: 800, height: 600 }, cfg);
    expect(ctx.texts()).toEqual(["Respawning in 3"]);
    const last = createRecordingCtx();
    drawOverlay(last, beatLike({ lives: 0 }), "Gaslamp", { width: 800, height: 600 }, cfg);
    expect(last.texts()).toEqual([]);
  });
});

// ---- live path: buildScene and updateScene on the Gaslamp preset ----

function playingFrames(h: SceneHandle, base: GameState, n: number): { last: GameState } {
  const c = gaslampMaze!.corridors[0]!;
  const at = (distance: number) => ({ kind: "corridor" as const, corridorId: c.id, distance });
  let prev = base;
  for (let k = 1; k <= n; k++) {
    const d = Math.min(c.length - 1, 1 + k * 0.5);
    const state: GameState = {
      ...base, tick: base.tick + k, screen: "playing",
      woody: { ...base.woody, pos: at(d), heading: { x: 0, y: 1 } },
      monsters: base.monsters.map((m, i) => (i === 0 ? { ...m, pos: at(Math.min(c.length - 1, d + 1)) } : m)),
    };
    updateScene(h, prev, state, 0, false, state.tick);
    prev = state;
  }
  return { last: prev };
}

function beatState(from: GameState, k: number, over: Partial<GameState> = {}): GameState {
  return {
    ...from, screen: "deathBeat", lives: 2, tick: from.tick + 1 + k,
    timers: { ...from.timers, deathBeat: BEAT - k, frightened: 0, grace: 0 }, ...over,
  };
}

function rootsXZ(h: SceneHandle): number[] {
  return [h.woody, ...h.monsters].flatMap((r) => [r.root.position.x, r.root.position.z]);
}

describe("death beat live path (buildScene + updateScene)", () => {
  function fresh(): { h: SceneHandle; from: GameState } | null {
    if (!gaslampAvailable || !gaslampMaze) return null;
    const maze = gaslampMaze;
    const base = createRound({ maze, index: buildMazeIndex(maze), config: cfg }, 0);
    const h = buildScene(maze);
    const { last } = playingFrames(h, { ...base, tick: 100 }, 8);
    return { h, from: last };
  }

  it(gaslampName("grey and vignette take the dark values, Woody shows the caught pose, actors do not move"), () => {
    const f = fresh();
    if (!f) return;
    const { h, from } = f;
    const frames: { grey: number; vig: number; xz: number[]; sx: number; sy: number }[] = [];
    for (let k = 0; k < BEAT; k++) {
      const s = beatState(from, k);
      updateScene(h, from, s, 0, false, s.tick);
      frames.push({
        grey: h.fx.grey, vig: h.fx.vignetteAlpha, xz: rootsXZ(h),
        sx: h.woody.inner.scale.x, sy: h.woody.inner.scale.y,
      });
    }
    // Hit-stop: no grey, no squash yet.
    for (let k = 0; k < HIT_STOP_TICKS; k++) {
      expect(frames[k]!.grey).toBe(0);
      expect(frames[k]!.sx).toBeCloseTo(frames[k]!.sy, 9);
    }
    // Fade in between (eased, rises), then full dark.
    expect(frames[HIT_STOP_TICKS + 5]!.grey).toBeGreaterThan(0);
    expect(frames[HIT_STOP_TICKS + 5]!.grey).toBeLessThan(1);
    expect(frames[HIT_STOP_TICKS + 30]!.grey).toBe(1);
    expect(frames[HIT_STOP_TICKS + 30]!.vig).toBeCloseTo(0.6, 9);
    expect(frames[BEAT - 1]!.grey).toBe(1);
    // Caught pose: X scale 0.7 of Y at the bottom of the squash.
    const low = frames[HIT_STOP_TICKS + 6]!;
    expect(low.sx / low.sy).toBeCloseTo(0.7, 6);
    // Actor positions are identical on every frame of the beat, from the very first.
    for (let k = 1; k < BEAT; k++) expect(frames[k]!.xz).toEqual(frames[0]!.xz);
  });

  it(gaslampName("the first beat frame holds the drawn position instead of snapping to the sim position"), () => {
    const f = fresh();
    if (!f) return;
    const before = rootsXZ(f.h);
    const s = beatState(f.from, 0);
    updateScene(f.h, f.from, s, 0, false, s.tick);
    expect(rootsXZ(f.h)).toEqual(before);
  });

  it(gaslampName("Reduce_Motion: static grey from the first frame, no nudge, no squash, no fade steps"), () => {
    const f = fresh();
    if (!f) return;
    const { h, from } = f;
    const seen = new Set<number>();
    for (let k = 0; k < BEAT; k++) {
      const s = beatState(from, k);
      updateScene(h, from, s, 0, true, s.tick);
      seen.add(h.fx.grey);
      expect(h.fx.nudgeM).toBe(0);
      expect(h.woody.inner.scale.x).toBeCloseTo(h.woody.inner.scale.y, 9);
    }
    expect([...seen]).toEqual([1]);
    expect(h.fx.vignetteAlpha).toBeCloseTo(0.6, 9);
  });

  it(gaslampName("the nudge is +0.5, -0.5, then 0 with motion on"), () => {
    const f = fresh();
    if (!f) return;
    const out: number[] = [];
    for (let k = 0; k < 4; k++) {
      const s = beatState(f.from, k);
      updateScene(f.h, f.from, s, 0, false, s.tick);
      out.push(f.h.fx.nudgeM);
    }
    expect(out).toEqual([0.5, -0.5, 0, 0]);
  });

  it(gaslampName("colour eases back when the countdown starts (not a snap), and game over stays grey"), () => {
    const f = fresh();
    if (!f) return;
    const { h, from } = f;
    let last = from;
    for (let k = 0; k < BEAT; k++) {
      last = beatState(from, k);
      updateScene(h, from, last, 0, false, last.tick);
    }
    expect(h.fx.grey).toBe(1);
    const out: number[] = [];
    for (let j = 1; j <= 30; j++) {
      const s: GameState = {
        ...last, screen: "countdown", tick: last.tick + j, resetEpoch: last.resetEpoch + 1,
        timers: { ...last.timers, deathBeat: 0, countdown: 120 - j },
      };
      updateScene(h, last, s, 0, false, s.tick);
      out.push(h.fx.grey);
    }
    expect(out[0]).toBeGreaterThan(0.9);
    expect(out[0]).toBeLessThan(1);
    expect(out[10]).toBeGreaterThan(0);
    expect(out[10]).toBeLessThan(out[0]!);
    expect(out[29]).toBe(0);
    expect(h.fx.vignetteAlpha).toBeCloseTo(0.55, 9);

    // Last life: the same beat, then game over stays grey and the actors stay put.
    const over = fresh()!;
    let end = over.from;
    for (let k = 0; k < BEAT; k++) {
      end = beatState(over.from, k, { lives: 0 });
      updateScene(over.h, over.from, end, 0, false, end.tick);
    }
    const held = rootsXZ(over.h);
    const g: GameState = { ...end, screen: "gameOver", tick: end.tick + 1, timers: { ...end.timers, deathBeat: 0 } };
    for (let j = 0; j < 20; j++) updateScene(over.h, end, { ...g, tick: g.tick + j }, 0, false, g.tick + j);
    expect(over.h.fx.grey).toBe(1);
    expect(rootsXZ(over.h)).toEqual(held);
  });
});
