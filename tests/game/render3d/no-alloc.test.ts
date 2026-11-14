// Task 7.2: updateScene allocates no geometry, material, texture, render target or vector, and runs no bake.
// **Validates: Requirements 14.2, 21.3, 21.4**
import { describe, expect, it, vi } from "vitest";

const spy = vi.hoisted(() => ({
  ctor: {} as Record<string, number>,
  bake: {} as Record<string, number>,
  COUNTED: /(Geometry|Material|Texture|RenderTarget)$|^(Vector[234]|Matrix[34]|Quaternion|Euler|Color)$/,
}));

vi.mock("three", async (importOriginal) => {
  const actual = await importOriginal<typeof import("three")>();
  const out: Record<string, unknown> = { ...actual };
  for (const [name, value] of Object.entries(actual)) {
    if (typeof value !== "function" || !spy.COUNTED.test(name)) continue;
    const Base = value as new (...a: unknown[]) => object;
    out[name] = class extends Base {
      constructor(...args: unknown[]) {
        super(...args);
        spy.ctor[name] = (spy.ctor[name] ?? 0) + 1;
      }
    };
  }
  return out;
});

async function counted<T extends object>(importOriginal: () => Promise<T>): Promise<T> {
  const real = await importOriginal();
  const out: Record<string, unknown> = { ...(real as Record<string, unknown>) };
  for (const [name, value] of Object.entries(real)) {
    if (typeof value !== "function") continue;
    out[name] = (...args: unknown[]) => {
      spy.bake[name] = (spy.bake[name] ?? 0) + 1;
      return (value as (...a: unknown[]) => unknown)(...args);
    };
  }
  return out as T;
}
vi.mock("../../../game/render3d/baked/bake-apply", (importOriginal) => counted(importOriginal as never));
vi.mock("../../../game/render3d/baked/bake-lighting", (importOriginal) => counted(importOriginal as never));
vi.mock("../../../game/render3d/baked/env-geometry", (importOriginal) => counted(importOriginal as never));

import { applyView, buildScene, updateScene } from "../../../game/render3d/scene";
import { fitCamera, RENDER3D_MARGIN, TILT_DEG } from "../../../game/render3d/camera";
import { gaslampAvailable, gaslampMaze, gaslampName } from "../../support/gaslamp";
import { roundStates, scriptedRound } from "../../support/render-round";

describe("no per-frame allocation", () => {
  it(gaslampName("100 updateScene calls construct nothing countable and call no bake function"), () => {
    if (!gaslampAvailable || !gaslampMaze) return;
    const scene = buildScene(gaslampMaze);
    expect(Object.values(spy.bake).reduce((a, b) => a + b, 0)).toBeGreaterThan(0); // the spy sees the build bake
    const size = { width: 1536, height: 864 };
    applyView(scene, fitCamera(scene.data.extent, size, RENDER3D_MARGIN, TILT_DEG), size);
    const round = scriptedRound();
    const pairs = round.map((p) => roundStates(gaslampMaze!, p));
    updateScene(scene, pairs[0]!.prev, pairs[0]!.state, 0.5, false, 0); // warm-up
    spy.ctor = {};
    spy.bake = {};
    for (let i = 0; i < 100; i++) {
      const { prev, state } = pairs[i % pairs.length]!;
      updateScene(scene, prev, state, (i % 10) / 10, i % 7 === 0, state.tick + i);
    }
    expect(spy.ctor).toEqual({});
    expect(spy.bake).toEqual({});
  });
});
