import { describe, expect, it } from "vitest";
import type { CameraPose } from "../../../../game/render3d/camera";
import {
  buildingCaps, capPosesFor, scaledHeights, streetTargets, MAX_HEIGHT,
} from "../../../../game/render3d/city/heights";
import type { Ring } from "../../../../game/render3d/city/ring";

// One east-west street on the local x axis (scene z = 0). The camera sits south (scene +z).
const maze = {
  junctions: [{ id: 0, x: -100, y: 0 }, { id: 1, x: 100, y: 0 }],
  corridors: [{ id: "c0", from: 0, to: 1, length: 200, polyline: [[-100, 0], [100, 0]] as [number, number][] }],
};
const pose: CameraPose = {
  position: { x: 0, y: 100, z: 50 }, target: { x: 0, y: 0, z: 0 }, tiltDeg: 35, fovDeg: 40, yawDeg: 0,
};
// Local rings (y north). South of the street is local y < 0, which is scene z > 0 (camera side).
const near: Ring = [[-10, -14], [10, -14], [10, -34], [-10, -34]];
const far: Ring = [[-10, 14], [10, 14], [10, 34], [-10, 34]];
const aside: Ring = [[300, -20], [320, -20], [320, -40], [300, -40]];

describe("view-direction occlusion cap", () => {
  it("samples the centreline every 3 m plus junctions", () => {
    const t = streetTargets(maze);
    expect(t.length).toBe(2 + 68);
    expect(t.every((p) => p[1] === 0 || Object.is(p[1], -0))).toBe(true);
  });

  it("caps a building flush with the camera-side sidewalk near the formula value", () => {
    const [cap] = buildingCaps([near], [[0, 0]], [pose]);
    // Sight line from (0,0) toward (0,50): enters at s = 14, rises 100/50 = 2 per metre.
    expect(cap).toBeCloseTo(28, 9);
  });

  it("leaves the far side and an unrelated building uncapped", () => {
    const caps = buildingCaps([far, aside], streetTargets(maze), [pose]);
    expect(caps).toEqual([Infinity, Infinity]);
    const h = scaledHeights([{ ring: far, height: 45 }, { ring: aside, height: 12 }], maze, [pose]);
    expect(h[0]?.height).toBe(MAX_HEIGHT);
    expect(h[1]?.height).toBe(12);
  });

  it("scales a tall near building to its cap and keeps a short one", () => {
    const h = scaledHeights([{ ring: near, height: 40 }], maze, [pose]);
    expect(h[0]?.height).toBeLessThan(40);
    expect(h[0]?.height).toBe(h[0]?.cap);
    const short = scaledHeights([{ ring: near, height: 5 }], maze, [pose]);
    expect(short[0]?.height).toBe(5);
  });

  it("uses 60 fitted poses (6 viewports x 10 drift variants) and is deterministic", () => {
    const a = capPosesFor(maze, [near, far]);
    expect(a).toHaveLength(60);
    expect(JSON.stringify(a)).toBe(JSON.stringify(capPosesFor(maze, [near, far])));
  });
});
