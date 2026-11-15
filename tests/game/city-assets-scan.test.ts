// visual-city-shape task 6.2: Buildings_Files are static assets, and the game makes no Overpass call.
// **Validates: Requirements 1.11, 2.1, 2.2, 19.4**
import { readdirSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { buildingsUrlFor } from "../../game/stages";

const ROOT = resolve(__dirname, "../..");

function listTs(dir: string): string[] {
  const out: string[] = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) out.push(...listTs(full));
    else if (entry.name.endsWith(".ts")) out.push(full);
  }
  return out;
}

describe("city asset serving", () => {
  it("names no Overpass URL or host anywhere under game/", () => {
    const bad = listTs(join(ROOT, "game")).filter((file) => /overpass/i.test(readFileSync(file, "utf8")));
    expect(bad).toEqual([]);
  });

  it("globs the building files with the ?url query and never as raw text", () => {
    const text = readFileSync(join(ROOT, "game/stages.ts"), "utf8");
    const call = /import\.meta\.glob\(\s*"\.\.\/maze\/presets\/\*\.buildings\.json",\s*\{([^}]*)\}/.exec(text);
    expect(call).not.toBeNull();
    expect(call?.[1]).toContain('query: "?url"');
    expect(call?.[1]).not.toContain("?raw");
  });

  it("returns undefined for a Stage with no building file (zero glob matches is fine)", () => {
    expect(buildingsUrlFor("no-such-stage")).toBeUndefined();
  });
});
