import { defineConfig } from "vitest/config";
// Three projects: the 30 s timeout applies only to property-test files, and timing-sensitive files run alone.
// shadow-flags.prop stalls under full parallel load (passes alone in ~8 s), so it runs serially too.
// readability-frame's 5 s wall check: ~1.1 s alone (wall = CPU), but 5.0 to 6.1 s under full parallel load, where a
// probe measured wall 5012 ms against CPU 3469 ms for the same section (roof build 50 to 125 ms of it). The cost is
// machine contention, not the code, so the file runs serially; its 5 s ceiling is unchanged.
// readability-occlusion.prop and greyscale are the heaviest CPU files (occlusion: 7.6 s alone, 23 s under full load;
// greyscale: 41 s under load). Run alone they stay fast, so they run serially after the parallel projects.
const SERIAL_FILES = [
  "tests/game/render3d/readability-occlusion.prop.test.ts",
  "tests/game/render3d/readability/greyscale.test.ts",
  "tests/game/render3d/shadow/shadow-flags.prop.test.ts",
  "tests/game/render3d/world.prop.test.ts", // Property 12 builds 100 full scenes (~8 s alone); fails under full load
  "tests/support/readability-frame.test.ts",
  // Heap-growth checks of the Walk_Pose (Property 56, tasks 15.1 and 15.3). Alone both measure 40 B/frame with and
  // without legs; under full parallel load the JIT warms up later, unoptimised frames box numbers and the median
  // growth passed the 4 MB / 200 KB limits (task 15.5: 7.0 MB once). The limits are unchanged; the files run alone.
  "tests/game/render3d/characters/gait/walk-pose.prop.test.ts",
  "tests/game/render3d/characters/gait/legs-ik.prop.test.ts",
  // Task 15.7: the no-allocation check of stepWalkPose (median growth under 1 B/frame), in a file of its own.
  "tests/game/render3d/characters/gait/walk-alloc.test.ts",
];
// scene-build-time has a 1,500 ms CPU ceiling that fails under full-suite load, so it is not in any default project.
// Run it alone with `npm run test:perf` (vitest.perf.config.ts).
const PERF_FILE = "tests/game/render3d/scene-build-time.test.ts";
export default defineConfig({
  test: {
    projects: [
      {
        test: {
          name: "unit",
          environment: "node",
          include: ["tests/**/*.test.ts"],
          exclude: ["tests/**/*.prop.test.ts", "**/node_modules/**", PERF_FILE, ...SERIAL_FILES],
          testTimeout: 60000,
        },
      },
      {
        test: {
          name: "prop",
          environment: "node",
          include: ["tests/**/*.prop.test.ts"],
          exclude: ["**/node_modules/**", ...SERIAL_FILES],
          testTimeout: 30000,
        },
      },
      {
        // Runs after the parallel projects (higher groupOrder), one file at a time, so CPU contention cannot skew it.
        test: {
          name: "serial",
          environment: "node",
          include: SERIAL_FILES,
          testTimeout: 60000,
          fileParallelism: false,
          sequence: { groupOrder: 1 },
        },
      },
    ],
  },
});
