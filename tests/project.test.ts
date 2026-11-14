import { existsSync, readFileSync, statSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { NUM_RUNS, propConfig, propParams } from "./support/prop-config";

const root = resolve(__dirname, "..");
const pkg = JSON.parse(readFileSync(resolve(root, "package.json"), "utf8")) as {
  scripts: Record<string, string>;
  dependencies?: Record<string, string>;
  devDependencies?: Record<string, string>;
};

describe("project conventions", () => {
  it("has the required scripts", () => {
    expect(pkg.scripts.dev).toBeTypeOf("string");
    expect(pkg.scripts.build).toBeTypeOf("string");
    expect(pkg.scripts.test).toBe("vitest run");
    expect(pkg.scripts["test:prop"]).toBe("vitest run .prop.test.ts");
  });

  it("pins every dependency to an exact version", () => {
    const all = { ...pkg.dependencies, ...pkg.devDependencies };
    for (const [name, version] of Object.entries(all)) {
      expect(version, name).toMatch(/^\d+\.\d+\.\d+(-[0-9A-Za-z.-]+)?$/);
    }
  });

  it("commits a lock file", () => {
    expect(existsSync(resolve(root, "package-lock.json"))).toBe(true);
  });

  it("runs at least 100 property-test cases", () => {
    expect(NUM_RUNS).toBeGreaterThanOrEqual(100);
    expect(propParams.numRuns).toBeGreaterThanOrEqual(100);
    expect(propConfig("x").numRuns).toBeGreaterThanOrEqual(100);
  });

  it("README has the OpenStreetMap attribution and run commands, and no protected names", () => {
    const readme = readFileSync(resolve(root, "README.md"), "utf8");
    expect(readme).toContain("© OpenStreetMap contributors");
    expect(readme).toContain("ODbL");
    for (const cmd of ["npm run dev", "npm run build", "npm test", "npm run test:prop"]) {
      expect(readme, cmd).toContain(cmd);
    }
    // Built from pieces so this file never contains the protected names literally.
    const protectedNames = [["pac", "-?", "man"], ["bl", "in", "ky"], ["pin", "ky"], ["in", "ky"], ["cly", "de"]]
      .map((parts) => parts.join(""))
      .join("|");
    expect(readme).not.toMatch(new RegExp(protectedNames, "i"));
  });

  it.each(["game", "planner", "tests"])("has the /%s folder", (dir) => {
    const p = resolve(root, dir);
    expect(existsSync(p), `${dir} folder missing`).toBe(true);
    expect(statSync(p).isDirectory()).toBe(true);
  });
});
