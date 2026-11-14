import { describe, it, expect } from "vitest";
import fc from "fast-check";
import { advance } from "../../../game/loop/accumulator";
import { propConfig } from "../../support/prop-config";

// Feature: game-loop, Property 26: Fixed timestep accumulation
// **Validates: Requirements 3.1, 3.2, 3.3**

const DT = 1000 / 60;
const MAX = 250;

function run(frames: number[], dt = DT): { ticks: number; acc: number } {
  let acc = 0;
  let ticks = 0;
  for (const f of frames) {
    const r = advance(acc, f, dt, MAX);
    acc = r.acc;
    ticks += r.ticks;
  }
  return { ticks, acc };
}

describe("Property 26: Fixed timestep accumulation", () => {
  it("ticks equal floor(clamped total / dt) and leftover is in [0, dt]", () => {
    fc.assert(
      fc.property(fc.array(fc.integer({ min: 0, max: 1000 }), { maxLength: 60 }), (frames) => {
        const clampedTotal = frames.reduce((s, f) => s + Math.min(f, MAX), 0);
        const { ticks, acc } = run(frames);
        const expected = Math.floor(clampedTotal / DT + 1e-9);
        expect(Math.abs(ticks - expected)).toBeLessThanOrEqual(0);
        expect(acc).toBeGreaterThanOrEqual(0);
        expect(acc).toBeLessThanOrEqual(DT);
      }),
      propConfig("accumulator tick count"),
    );
  });

  it("splitting the same total differently gives the same tick count", () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 1, max: 20 }),
        fc.integer({ min: 1, max: 20 }),
        (a, b) => {
          // Equal total of a*b*1000/... : split one total into a vs b equal frames, each <= 250 ms.
          const total = 240 * a * b;
          const fa = Array.from({ length: a * 1 * b }, () => 240);
          const fb = Array.from({ length: total / 120 }, () => 120);
          expect(run(fa).ticks).toBe(run(fb).ticks);
        },
      ),
      propConfig("accumulator split invariance"),
    );
  });

  it("one second yields 60 Ticks at 60 Hz and at 144 Hz", () => {
    expect(run(Array.from({ length: 60 }, () => 1000 / 60)).ticks).toBe(60);
    expect(run(Array.from({ length: 144 }, () => 1000 / 144)).ticks).toBe(60);
  });
});
