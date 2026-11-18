import { describe, it, expect } from "vitest";
import fc from "fast-check";
import {
  smoothFacing, smoothPosition, normaliseAngle, MAX_LAG_M, stepMotion, createMotion, SNAP_JUMP_M, SNAP_DT_S,
} from "../../../game/render3d/smooth-motion";
import { propConfig } from "../../support/prop-config";

const TAU = Math.PI * 2;

/** Shortest angular distance between two angles, in [0, pi]. */
function angDist(a: number, b: number): number {
  const d = normaliseAngle(a - b);
  return Math.min(d, TAU - d);
}

// Any finite radians in a range where double precision still resolves 1e-9; dt in (0, 1].
const angle = fc.double({ min: -1e4, max: 1e4, noNaN: true, noDefaultInfinity: true });
const dt = fc.double({ min: 1e-3, max: 1, noNaN: true });

/** Shortest signed difference a - b, in (-pi, pi]. */
function signedDiff(a: number, b: number): number {
  let d = normaliseAngle(a - b);
  if (d > Math.PI) d -= TAU;
  return d;
}

const DEG = Math.PI / 180;

describe("smoothFacing yaw rate cap", () => {
  /**
   * Feature: characters-feel-world, Property 15: yaw rate cap
   * **Validates: Requirements 6.1, 23.3, 23.5**
   */
  it("Property 15: one step turns at most 15 degrees for dt up to 1/60 + 0.0012", () => {
    const stepDt = fc.double({ min: 1e-4, max: 1 / 60 + 0.0012, noNaN: true });
    fc.assert(
      fc.property(angle, angle, stepDt, (prev, target, dtSec) => {
        const out = smoothFacing(prev, target, dtSec, false);
        expect(Math.abs(signedDiff(out, prev))).toBeLessThanOrEqual(15 * DEG + 1e-9);
      }),
      propConfig("Feature: characters-feel-world, Property 15: yaw rate cap"),
    );
  });

  it("Property 15: a 90 degree turn at 1/60 s gets within 5 degrees in at most 9 frames", () => {
    fc.assert(
      fc.property(angle, fc.boolean(), (start, clockwise) => {
        const target = normaliseAngle(start + (clockwise ? -1 : 1) * (Math.PI / 2));
        let yaw = normaliseAngle(start);
        let frames = 0;
        while (frames < 9 && Math.abs(signedDiff(target, yaw)) > 5 * DEG) {
          yaw = smoothFacing(yaw, target, 1 / 60, false);
          frames++;
        }
        expect(Math.abs(signedDiff(target, yaw))).toBeLessThanOrEqual(5 * DEG);
      }),
      propConfig("Feature: characters-feel-world, Property 15: yaw rate cap"),
    );
  });
});

describe("smoothFacing properties", () => {
  /**
   * Feature: characters-feel-world, Property 2: smoothFacing converges and stays normalised
   * **Validates: Requirements 6.1, 6.2**
   */
  it("Property 2: output in [0, 2pi), distance to target shrinks, reduce motion snaps", () => {
    fc.assert(
      fc.property(angle, angle, dt, (prev, target, dtSec) => {
        const out = smoothFacing(prev, target, dtSec, false);
        expect(out).toBeGreaterThanOrEqual(0);
        expect(out).toBeLessThan(TAU);
        const before = angDist(prev, target);
        const after = angDist(out, target);
        expect(after).toBeLessThanOrEqual(before + 1e-9);
        if (before > 1e-9) expect(after).toBeLessThan(before);
        expect(smoothFacing(prev, target, dtSec, true)).toBe(normaliseAngle(target));
      }),
      propConfig("Feature: characters-feel-world, Property 2: smoothFacing converges and stays normalised"),
    );
  });

  it("Property 2: a non-finite or negative dt returns the input unchanged", () => {
    const badDt = fc.oneof(
      fc.constant(NaN),
      fc.constant(Infinity),
      fc.constant(-Infinity),
      fc.constant(0),
      fc.double({ min: -1e6, max: -1e-9, noNaN: true }),
    );
    fc.assert(
      fc.property(angle, angle, badDt, (prev, target, bad) => {
        expect(smoothFacing(prev, target, bad, false)).toBe(prev);
      }),
      propConfig("Feature: characters-feel-world, Property 2: smoothFacing converges and stays normalised"),
    );
  });
});

describe("smoothPosition properties", () => {
  const coord = fc.double({ min: -2000, max: 2000, noNaN: true, noDefaultInfinity: true });
  const vec = fc.record({ x: coord, y: coord });
  const posDt = fc.double({ min: 1e-3, max: 1, noNaN: true });

  /**
   * Feature: characters-feel-world, Property 3: smoothPosition follows within the lag bound
   * **Validates: Requirements 6.3, 6.5**
   */
  it("Property 3: output is no farther from p than q, within MAX_LAG_M of p", () => {
    fc.assert(
      fc.property(vec, vec, posDt, (q, p, dtSec) => {
        const out = smoothPosition(q, p, dtSec, false);
        const before = Math.hypot(p.x - q.x, p.y - q.y);
        const after = Math.hypot(p.x - out.x, p.y - out.y);
        expect(after).toBeLessThanOrEqual(before + 1e-9);
        expect(after).toBeLessThanOrEqual(MAX_LAG_M + 1e-9);
      }),
      propConfig("Feature: characters-feel-world, Property 3: smoothPosition follows within the lag bound"),
    );
  });

  it("Property 3: reduce motion returns p exactly", () => {
    fc.assert(
      fc.property(vec, vec, posDt, (q, p, dtSec) => {
        expect(smoothPosition(q, p, dtSec, true)).toEqual({ x: p.x, y: p.y });
      }),
      propConfig("Feature: characters-feel-world, Property 3: smoothPosition follows within the lag bound"),
    );
  });

  it("Property 3: a non-finite or negative dt returns q", () => {
    const badDt = fc.oneof(
      fc.constant(NaN),
      fc.constant(Infinity),
      fc.constant(-Infinity),
      fc.double({ min: -1e6, max: -1e-9, noNaN: true }),
    );
    fc.assert(
      fc.property(vec, vec, badDt, (q, p, bad) => {
        expect(smoothPosition(q, p, bad, false)).toEqual({ x: q.x, y: q.y });
      }),
      propConfig("Feature: characters-feel-world, Property 3: smoothPosition follows within the lag bound"),
    );
  });
});

describe("stepMotion snap properties", () => {
  const coord = fc.double({ min: -1000, max: 1000, noNaN: true, noDefaultInfinity: true });
  const vec = fc.record({ x: coord, y: coord });
  const yawIn = fc.double({ min: -100, max: 100, noNaN: true, noDefaultInfinity: true });
  const t0 = fc.double({ min: 0, max: 1000, noNaN: true });
  const smallDt = fc.double({ min: 1e-3, max: SNAP_DT_S, noNaN: true });
  const epoch0 = fc.integer({ min: 0, max: 50 });
  const key = "Feature: characters-feel-world, Property 16: stepMotion never smooths across a jump";

  // Prior state: a snap from a random start, then one small smooth step.
  const prior = fc.record({
    start: vec, yaw0: yawIn, t: t0, epoch: epoch0,
    nudge: fc.record({ x: fc.double({ min: -1, max: 1, noNaN: true }), y: fc.double({ min: -1, max: 1, noNaN: true }) }),
    yaw1: yawIn, dt1: smallDt,
  }).map((r) => {
    const first = stepMotion(createMotion(), r.start, r.yaw0, r.t, r.epoch, false);
    const p1 = { x: r.start.x + r.nudge.x, y: r.start.y + r.nudge.y };
    const m = stepMotion(first, p1, r.yaw1, r.t + r.dt1, r.epoch, false);
    return { m, epoch: r.epoch };
  });

  const expectSnap = (out: ReturnType<typeof stepMotion>, p: { x: number; y: number }, yaw: number, t: number, epoch: number) => {
    expect(out.x).toBe(p.x);
    expect(out.z).toBe(p.y);
    expect(out.yaw).toBe(normaliseAngle(yaw));
    expect(out.lastT).toBe(t);
    expect(out.epoch).toBe(epoch);
    expect(out.ready).toBe(true);
  };

  /**
   * Feature: characters-feel-world, Property 16: stepMotion never smooths across a jump
   * **Validates: Requirements 6.2, 6.4, 6.5**
   */
  it("Property 16: a state that is not ready snaps to the target", () => {
    fc.assert(
      fc.property(vec, yawIn, t0, epoch0, (p, yaw, t, epoch) => {
        expectSnap(stepMotion(createMotion(), p, yaw, t, epoch, false), p, yaw, t, epoch);
      }),
      propConfig(key),
    );
  });

  it("Property 16: a different resetEpoch snaps to the target", () => {
    fc.assert(
      fc.property(prior, vec, yawIn, smallDt, fc.integer({ min: 1, max: 20 }), ({ m, epoch }, p, yaw, dtSec, bump) => {
        const t = m.lastT + dtSec;
        // Stay under the jump limit so only the epoch change can cause the snap.
        const near = { x: m.lastPx + (p.x % 1), y: m.lastPz + (p.y % 1) };
        expectSnap(stepMotion(m, near, yaw, t, epoch + bump, false), near, yaw, t, epoch + bump);
      }),
      propConfig(key),
    );
  });

  it("Property 16: a sim jump over SNAP_JUMP_M snaps to the target", () => {
    fc.assert(
      fc.property(
        prior, fc.double({ min: SNAP_JUMP_M + 0.01, max: 500, noNaN: true }),
        fc.double({ min: 0, max: Math.PI * 2, noNaN: true }), yawIn, smallDt,
        ({ m, epoch }, dist, theta, yaw, dtSec) => {
          const p = { x: m.lastPx + dist * Math.cos(theta), y: m.lastPz + dist * Math.sin(theta) };
          const t = m.lastT + dtSec;
          expectSnap(stepMotion(m, p, yaw, t, epoch, false), p, yaw, t, epoch);
        },
      ),
      propConfig(key),
    );
  });

  it("Property 16: a frame gap over SNAP_DT_S snaps to the target", () => {
    fc.assert(
      fc.property(
        prior, fc.double({ min: SNAP_DT_S + 0.001, max: 100, noNaN: true }),
        fc.record({ x: fc.double({ min: -1, max: 1, noNaN: true }), y: fc.double({ min: -1, max: 1, noNaN: true }) }), yawIn,
        ({ m, epoch }, gap, off, yaw) => {
          const p = { x: m.lastPx + off.x, y: m.lastPz + off.y };
          const t = m.lastT + gap;
          expectSnap(stepMotion(m, p, yaw, t, epoch, false), p, yaw, t, epoch);
        },
      ),
      propConfig(key),
    );
  });

  it("Property 16: a zero or negative frame gap returns the state unchanged", () => {
    fc.assert(
      fc.property(
        prior, fc.double({ min: 0, max: 100, noNaN: true }), vec, yawIn,
        ({ m, epoch }, back, p, yaw) => {
          // Same epoch: a differing epoch is a separate snap condition.
          const out = stepMotion(m, p, yaw, m.lastT - back, epoch, false);
          expect(out).toBe(m);
        },
      ),
      propConfig(key),
    );
  });
});
