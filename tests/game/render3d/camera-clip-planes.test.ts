import { readFileSync } from "node:fs";
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { generateMaze, parsePreset } from "../../../maze";
import { buildSceneData } from "../../../game/render3d/scene-data";
import {
  clipPlanes,
  fitCameraToPoints,
  frameRadius,
  MIN_FAR_M,
  slabFitMargins,
  TILT_DEG,
} from "../../../game/render3d/camera";

// The renderer had a fixed 2,000 m far plane. On a phone in portrait the fit puts the camera about 2.4 km from
// the Gaslamp maze, so the whole map was clipped away (only the actors drew). These checks keep every frame
// point between the near and far planes at desktop, portrait-monitor and phone canvas sizes.

const preset = parsePreset(readFileSync("maze/presets/gaslamp.json", "utf8"));
if (!preset.ok) throw new Error("gaslamp preset");
const maze = generateMaze(preset.value, 0);
if (!maze.ok) throw new Error("gaslamp maze");
const data = buildSceneData(maze.value, null);

const SIZES = [
  { width: 1536, height: 864 },
  { width: 847, height: 1400 },
  { width: 390, height: 844 },
  { width: 320, height: 640 },
];

describe("camera clip planes", () => {
  it("keeps every Gaslamp frame point inside the near and far planes at every canvas size", () => {
    for (const size of SIZES) {
      const pose = fitCameraToPoints(data.framePoints, size, slabFitMargins(size), TILT_DEG);
      const t = pose.target;
      const p = pose.position;
      const distance = Math.hypot(p.x - t.x, p.y - t.y, p.z - t.z);
      const { near, far } = clipPlanes(distance, frameRadius(data.framePoints, t));
      for (const q of data.framePoints) {
        const d = Math.hypot(q.x - p.x, q.y - p.y, q.z - p.z);
        expect(d, `${size.width}x${size.height}`).toBeGreaterThan(near);
        expect(d, `${size.width}x${size.height}`).toBeLessThan(far);
      }
    }
  });

  it("the phone portrait fit is farther than the old fixed far plane (the bug this guards)", () => {
    const size = { width: 390, height: 844 };
    const pose = fitCameraToPoints(data.framePoints, size, slabFitMargins(size), TILT_DEG);
    const distance = Math.hypot(pose.position.x - pose.target.x, pose.position.y - pose.target.y, pose.position.z - pose.target.z);
    expect(distance).toBeGreaterThan(MIN_FAR_M);
  });

  it("is ordered, never below the old far plane, and holds the whole sphere of frame points", () => {
    fc.assert(
      fc.property(fc.double({ min: 1, max: 20000, noNaN: true }), fc.double({ min: 0, max: 0.9, noNaN: true }), (distance, share) => {
        const radius = distance * share;
        const { near, far } = clipPlanes(distance, radius);
        expect(near).toBeGreaterThanOrEqual(1);
        expect(far).toBeGreaterThan(near);
        expect(far).toBeGreaterThanOrEqual(MIN_FAR_M);
        expect(far).toBeGreaterThan(distance + radius);
        if (distance - radius > 1) expect(near).toBeLessThan(distance - radius);
      }),
    );
  });

  it("is deterministic", () => {
    expect(clipPlanes(1764, 431)).toEqual(clipPlanes(1764, 431));
  });
});
