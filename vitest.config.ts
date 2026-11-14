import { defineConfig } from "vitest/config";

// Two projects so the 30 s timeout applies only to property-test files.
export default defineConfig({
  test: {
    projects: [
      {
        test: {
          name: "unit",
          environment: "node",
          include: ["tests/**/*.test.ts"],
          exclude: ["tests/**/*.prop.test.ts", "**/node_modules/**"],
          testTimeout: 60000,
        },
      },
      {
        test: {
          name: "prop",
          environment: "node",
          include: ["tests/**/*.prop.test.ts"],
          exclude: ["**/node_modules/**"],
          testTimeout: 30000,
        },
      },
    ],
  },
});
