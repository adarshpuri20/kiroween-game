// Turn_Hints drawing (play-feel 4.3 to 4.5, 4.7): size, highlight, dimming and the 0.2 s fade.
// **Validates: Requirements 4.3, 4.4, 4.5, 4.7**
import { describe, expect, it } from "vitest";
import { createHintFader, drawTurnHints, DIM_ALPHA, FADE_S, HIGHLIGHT_SCALE, KEYCAP_PX } from "../../../game/render/turn-hints-draw";
import type { HintModel } from "../../../game/sim/turn-hints";

function fakeCtx() {
  const calls: { op: string; args: number[]; alpha: number }[] = [];
  const ctx = {
    globalAlpha: 1, fillStyle: "", strokeStyle: "", lineWidth: 1,
    save() {}, restore() {}, beginPath() {}, closePath() {}, fill() {}, stroke() {},
    moveTo(x: number, y: number) { calls.push({ op: "moveTo", args: [x, y], alpha: ctx.globalAlpha }); },
    lineTo() {}, arcTo() {}, rotate() {},
    translate(x: number, y: number) { calls.push({ op: "translate", args: [x, y], alpha: ctx.globalAlpha }); },
  };
  return { ctx: ctx as unknown as CanvasRenderingContext2D, calls };
}

const inc = (id: string) => ({ corridorId: id, end: "start" as const, other: 1, length: 10, lengthMm: 10000, heading: { x: 1, y: 0 } });
const model = (buffered: HintModel["buffered"]): HintModel => ({
  junctionId: 7,
  buffered,
  hints: [
    { incidence: inc("a"), arrows: ["left"], at: { x: 0, y: 0 } },
    { incidence: inc("b"), arrows: ["right", "down"], at: { x: 100, y: 0 } },
  ],
});

describe("drawTurnHints", () => {
  it("draws one cap per arrow, at least 18 px, at the projected points", () => {
    expect(KEYCAP_PX).toBeGreaterThanOrEqual(18);
    const { ctx, calls } = fakeCtx();
    const n = drawTurnHints(ctx, model(null), 1, (v) => ({ x: v.x, y: 50 }));
    expect(n).toBe(3);
    const centres = calls.filter((c) => c.op === "translate").map((c) => c.args);
    expect(centres[0]).toEqual([0, 50]);
    expect(centres[1]![1]).toBe(50);
    expect(centres[1]![0]).toBeLessThan(100);
    expect(centres[2]![0]).toBeGreaterThan(100);
  });

  it("highlights the buffered arrow's street and dims the rest", () => {
    const { ctx, calls } = fakeCtx();
    drawTurnHints(ctx, model("left"), 1, (v) => ({ x: v.x, y: 0 }));
    const t = calls.filter((c) => c.op === "translate");
    expect(t[0]!.alpha).toBe(1);
    expect(t[1]!.alpha).toBeCloseTo(DIM_ALPHA);
    expect(HIGHLIGHT_SCALE).toBeGreaterThan(1);
  });

  it("skips hints that are off screen and draws nothing at opacity 0", () => {
    const { ctx } = fakeCtx();
    expect(drawTurnHints(ctx, model(null), 1, () => null)).toBe(0);
    expect(drawTurnHints(ctx, model(null), 0, (v) => ({ x: v.x, y: 0 }))).toBe(0);
  });
});

describe("createHintFader", () => {
  it("fades in and out over 0.2 s, keeping the last model while it fades out", () => {
    const f = createHintFader();
    const m = model(null);
    expect(f.step(m, 0, false).opacity).toBe(0);
    expect(f.step(m, FADE_S / 2, false).opacity).toBeCloseTo(0.5);
    expect(f.step(m, FADE_S, false).opacity).toBeCloseTo(1);
    const out = f.step(null, FADE_S * 1.5, false);
    expect(out.model).toBe(m);
    expect(out.opacity).toBeCloseTo(0.5);
    const gone = f.step(null, FADE_S * 3, false);
    expect(gone.opacity).toBe(0);
    expect(gone.model).toBeNull();
  });

  it("with Reduce motion, hints appear and vanish at once", () => {
    const f = createHintFader();
    expect(f.step(model(null), 0, true).opacity).toBe(1);
    expect(f.step(null, 0.01, true).opacity).toBe(0);
  });
});
