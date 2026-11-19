// Gait_Viewer loop script (task 15.8.1, Requirement 38.32): straight, 90 degree corner, U-turn, stop and start, repeating.
// **Validates: Requirements 38.32**
import { describe, expect, it } from "vitest";
import {
  advanceLoop, createLoop, LEG_STARTS, LEGS, LOOP_LENGTH_M, sampleLoop, STOP_S, turnDegrees,
} from "../../../../game/render3d/gait-viewer/loop-script";

describe("loop script", () => {
  it("closes: the legs sum to nothing, so the actor never drifts", () => {
    const end = LEGS.reduce((p, l) => ({ x: p.x + l.dir.x * l.lengthM, y: p.y + l.dir.y * l.lengthM }), { x: 0, y: 0 });
    expect(end).toEqual({ x: 0, y: 0 });
    expect(LEG_STARTS[0]).toEqual({ x: 0, y: 0 });
  });

  it("contains a straight run, a 90 degree corner, a U-turn, a stop and a start", () => {
    const turns = LEGS.map((l, i) => turnDegrees(LEGS[(i + LEGS.length - 1) % LEGS.length]!.dir, l.dir));
    expect(turns.filter((t) => Math.abs(t - 90) < 1e-9).length).toBeGreaterThanOrEqual(2); // corners
    expect(turns.some((t) => Math.abs(t - 180) < 1e-9)).toBe(true); // U-turn
    expect(LEGS.some((l) => l.stopS === STOP_S && STOP_S > 0)).toBe(true);
    expect(LEGS[0]!.lengthM).toBeGreaterThanOrEqual(100); // a real straight
    expect(LEGS.map((l) => l.label)).toContain("start");
  });

  it("stands still for STOP_S at the end of the stop leg, then starts again", () => {
    const s = createLoop();
    const stopAt = LEGS.slice(0, 4).reduce((m, l) => m + l.lengthM, 0);
    advanceLoop(s, stopAt / 40, 40); // arrives at the stop point
    const a = sampleLoop(s);
    expect(a.moving).toBe(false);
    expect(a.label).toBe("stop");
    advanceLoop(s, STOP_S / 2, 40);
    const b = sampleLoop(s);
    expect(b).toMatchObject({ x: a.x, y: a.y, moving: false });
    expect(b.heading).toEqual({ x: -1, y: 0 }); // keeps the heading while standing
    advanceLoop(s, STOP_S / 2 + 0.5, 40);
    const c = sampleLoop(s);
    expect(c.moving).toBe(true);
    expect(c.label).toBe("start");
    expect(c.x).toBeLessThan(a.x);
  });

  it("gives the same state however the time is chopped", () => {
    const one = createLoop();
    const many = createLoop();
    advanceLoop(one, 12, 45);
    for (let i = 0; i < 720; i++) advanceLoop(many, 1 / 60, 45);
    const p = sampleLoop(one), q = sampleLoop(many);
    expect(q.x).toBeCloseTo(p.x, 6);
    expect(q.y).toBeCloseTo(p.y, 6);
    expect(many.leg).toBe(one.leg);
  });

  it("counts a lap after LOOP_LENGTH_M of travel plus the stop, and returns to the origin", () => {
    const s = createLoop();
    advanceLoop(s, LOOP_LENGTH_M / 50 + STOP_S + 1e-6, 50);
    expect(s.laps).toBe(1);
    const p = sampleLoop(s);
    expect(Math.hypot(p.x, p.y)).toBeLessThan(0.01);
  });

  it("takes twice as long at half the speed, and does nothing for a zero speed or time", () => {
    const fast = createLoop(), slow = createLoop();
    advanceLoop(fast, 3, 40);
    advanceLoop(slow, 6, 20);
    expect(sampleLoop(slow).x).toBeCloseTo(sampleLoop(fast).x, 6);
    const idle = createLoop();
    advanceLoop(idle, 5, 0);
    advanceLoop(idle, 0, 40);
    expect(idle).toEqual(createLoop());
  });
});
