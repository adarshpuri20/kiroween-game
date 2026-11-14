import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const NOTE = "docs/spec-inputs/dev-env-followup_input_2026.11.13.2330.md";

describe("three and @types/three are pinned exactly (render-3d 1.1)", () => {
  const pkg = JSON.parse(readFileSync("package.json", "utf8")) as {
    dependencies?: Record<string, string>;
    devDependencies?: Record<string, string>;
  };
  const lock = JSON.parse(readFileSync("package-lock.json", "utf8")) as {
    packages: Record<string, { version?: string }>;
  };
  const declared = { ...pkg.dependencies, ...pkg.devDependencies };
  const exact = /^\d+\.\d+\.\d+$/;

  for (const name of ["three", "@types/three"]) {
    it(`${name} is an exact version in package.json`, () => {
      expect(declared[name]).toMatch(exact);
    });
    it(`${name} in package-lock.json matches package.json`, () => {
      expect(lock.packages[`node_modules/${name}`]?.version).toBe(declared[name]);
    });
  }

  it("declares no other package whose name starts with three", () => {
    const others = Object.keys(declared).filter(
      (n) => n !== "three" && n !== "@types/three" && /(^|\/)three/.test(n),
    );
    expect(others).toEqual([]);
  });

  it("the lock file has no other package whose name starts with three", () => {
    const others = Object.keys(lock.packages)
      .map((k) => k.slice(k.lastIndexOf("node_modules/") + "node_modules/".length))
      .filter((n) => n !== "" && n !== "three" && n !== "@types/three" && /(^|\/)three/.test(n));
    expect(others).toEqual([]);
  });
});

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
