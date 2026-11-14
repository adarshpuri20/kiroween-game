import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const root = join(dirname(fileURLToPath(import.meta.url)), "..", "..");

function read(name: string): string {
  return readFileSync(join(root, name), "utf8");
}

function lines(name: string): string[] {
  return read(name)
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l !== "" && !l.startsWith("#"));
}

interface Pkg {
  scripts?: Record<string, string>;
  dependencies?: Record<string, string>;
  devDependencies?: Record<string, string>;
  optionalDependencies?: Record<string, string>;
  peerDependencies?: Record<string, string>;
}

const pkg = JSON.parse(read("package.json")) as Pkg;

describe("package.json scripts", () => {
  const scripts = Object.entries(pkg.scripts ?? {});

  it("has test, test:prop and verify scripts", () => {
    for (const name of ["test", "test:prop", "verify"]) {
      expect(pkg.scripts?.[name], `missing script "${name}"`).toBeTruthy();
    }
  });

  it("uses no && chaining in any script", () => {
    for (const [name, cmd] of scripts) {
      expect(cmd.includes("&&"), `script "${name}" contains &&: ${cmd}`).toBe(false);
    }
  });

  it("uses no backslash in any script", () => {
    for (const [name, cmd] of scripts) {
      expect(cmd.includes("\\"), `script "${name}" contains a backslash: ${cmd}`).toBe(false);
    }
  });
});

describe("dependency versions", () => {
  it("are all exact (no ^ or ~)", () => {
    const groups = [
      pkg.dependencies,
      pkg.devDependencies,
      pkg.optionalDependencies,
      pkg.peerDependencies,
    ];
    for (const group of groups) {
      for (const [dep, version] of Object.entries(group ?? {})) {
        expect(
          /^\d+\.\d+\.\d+(-[0-9A-Za-z.-]+)?$/.test(version),
          `dependency "${dep}" has non-exact version "${version}"`,
        ).toBe(true);
      }
    }
  });
});

describe(".gitignore", () => {
  const entries = lines(".gitignore");

  it("ignores .env and .env.*", () => {
    expect(entries).toContain(".env");
    expect(entries).toContain(".env.*");
  });

  it("keeps .env.example, after the .env.* rule", () => {
    const keep = entries.indexOf("!.env.example");
    expect(keep).toBeGreaterThan(-1);
    expect(keep).toBeGreaterThan(entries.indexOf(".env.*"));
  });
});

describe(".dockerignore", () => {
  it("has the required entries", () => {
    const entries = lines(".dockerignore");
    for (const required of ["node_modules", ".git", "_to_delete", ".env*", "!.env.example"]) {
      expect(entries, `missing "${required}"`).toContain(required);
    }
    expect(entries.indexOf("!.env.example")).toBeGreaterThan(entries.indexOf(".env*"));
  });
});

describe("Dockerfile", () => {
  it("installs nothing globally", () => {
    const text = read("Dockerfile");
    expect(/npm\s+(install|i)\s+(.*\s)?(-g|--global)\b/.test(text)).toBe(false);
    expect(text.includes("npm install -g")).toBe(false);
    expect(text.includes("npm i -g")).toBe(false);
  });
});
