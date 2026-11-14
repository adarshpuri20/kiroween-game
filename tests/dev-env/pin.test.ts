import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const root = join(dirname(fileURLToPath(import.meta.url)), "..", "..");

function read(name: string): string {
  return readFileSync(join(root, name), "utf8");
}

function dockerTag(dockerfile: string): string {
  const match = /^FROM\s+node:(\S+?)-slim\s*$/m.exec(dockerfile);
  return match?.[1] ?? "<no node:<version>-slim FROM line>";
}

describe("Node and npm pin", () => {
  it("uses the same Node version in .nvmrc, engines.node and the Dockerfile", () => {
    const nvmrc = read(".nvmrc").trim();
    const pkg = JSON.parse(read("package.json")) as {
      engines?: { node?: string };
    };
    const engines = pkg.engines?.node ?? "<missing>";
    const docker = dockerTag(read("Dockerfile"));

    expect(
      nvmrc === engines && engines === docker,
      `Node pin mismatch: .nvmrc="${nvmrc}", package.json engines.node="${engines}", Dockerfile tag="${docker}"`,
    ).toBe(true);
    expect(nvmrc).toBe("24.11.1");
  });

  it("pins npm 11.6.2 through packageManager", () => {
    const pkg = JSON.parse(read("package.json")) as { packageManager?: string };
    expect(pkg.packageManager).toBe("npm@11.6.2");
  });
});
