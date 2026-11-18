// Task 7.2: two scenes built from the same maze and updated with the same states are identical.
// **Feature: visual-pipeline-characters, Property 12: Rendering is deterministic**
// **Validates: Requirements 14.1**
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { buildScene, updateScene, type SceneHandle } from "../../../game/render3d/scene";
import { gaslampAvailable, gaslampMaze, gaslampName } from "../../support/gaslamp";
import { roundStates } from "../../support/render-round";

function snapshot(h: SceneHandle) {
  const rigUniforms = h.rigs.map((r) => Object.entries(r).map(([k, u]) => [k, JSON.stringify((u as { value: unknown }).value)]));
  const actors = [h.woody, ...h.monsters].map((a) => ({
    pos: a.root.position.toArray(),
    yaw: a.root.rotation.y,
    visible: a.root.visible,
    innerY: a.inner.position.y,
    lean: a.inner.rotation.z,
    scale: a.inner.scale.toArray(),
  }));
  return {
    treats: Array.from(h.props.treats.mesh.instanceMatrix.array), treatCount: h.props.treats.mesh.count,
    pumpkins: Array.from(h.props.powerUps.mesh.instanceMatrix.array), pumpkinCount: h.props.powerUps.mesh.count,
    pools: Array.from(h.discs.mesh.instanceMatrix.array),
    poolColours: Array.from(h.discs.mesh.instanceColor?.array ?? []),
    poolAttr: Array.from(h.discs.pool.array),
    rigUniforms, actors,
  };
}

describe("render determinism", () => {
  it(gaslampName("Property 12: same maze, same states, same instance matrices, rig uniforms and actor transforms"), () => {
    if (!gaslampAvailable || !gaslampMaze) return;
    const maze = gaslampMaze;
    const a = buildScene(maze);
    const b = buildScene(maze);
    expect(snapshot(a)).toEqual(snapshot(b));
    fc.assert(
      fc.property(
        fc.record({
          corridor: fc.nat({ max: 500 }),
          from: fc.double({ min: 0, max: 1, noNaN: true }),
          to: fc.double({ min: 0, max: 1, noNaN: true }),
          tick: fc.nat({ max: 20_000 }),
          eatMod: fc.integer({ min: 1, max: 9 }),
          frightened: fc.constantFrom(0, 30, 100, 240),
          powerUpFlags: fc.array(fc.boolean(), { minLength: 1, maxLength: 4 }),
          resetEpoch: fc.constantFrom(0, 1),
        }),
        fc.double({ min: 0, max: 1, noNaN: true }),
        fc.boolean(),
        (params, alpha, reduceMotion) => {
          const { prev, state } = roundStates(maze, params);
          updateScene(a, prev, state, alpha, reduceMotion, state.tick);
          updateScene(b, prev, state, alpha, reduceMotion, state.tick);
          expect(snapshot(a)).toEqual(snapshot(b));
        },
      ),
      { numRuns: 100 },
    );
  });
});
