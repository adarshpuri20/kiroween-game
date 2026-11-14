import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const NOTE = "docs/spec-inputs/dev-env-followup_input_2026.11.13.2330.md";

describe("package-lock.json keeps the cross-platform @emnapi entries", () => {
  const lock = JSON.parse(readFileSync("package-lock.json", "utf8")) as {
    packages: Record<string, unknown>;
  };

  for (const name of ["@emnapi/core", "@emnapi/runtime"]) {
    it(`has node_modules/${name}`, () => {
      expect(
        Object.keys(lock.packages),
        `package-lock.json lacks node_modules/${name}. A Windows npm install pruned it, which breaks Linux npm ci. See ${NOTE} (Finding 1).`,
      ).toContain(`node_modules/${name}`);
    });
  }
});
