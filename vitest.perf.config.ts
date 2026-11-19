import { defineConfig } from "vitest/config";
// Timing check only: the scene-build-time ceiling (1,500 ms) is not part of the default `npm test` run.
// Run with `npm run test:perf`, alone on a quiet machine.
export default defineConfig({
  test: {
    name: "perf",
    environment: "node",
    include: ["tests/game/render3d/scene-build-time.test.ts"],
    testTimeout: 60000,
    fileParallelism: false,
  },
});
