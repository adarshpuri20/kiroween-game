// Requirement 10.5: all audio is synthesised in code. No audio asset files anywhere in the repo, and the README says so.
// **Validates: Requirements 10.5**
import { readdirSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { describe, expect, it } from "vitest";

const ROOT = resolve(process.cwd());
const AUDIO = /\.(mp3|ogg|wav|flac|m4a|aac)$/i;
const SKIP = new Set(["node_modules", ".git"]);

function walk(dir: string, out: string[] = []): string[] {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (SKIP.has(entry.name)) continue;
    const full = join(dir, entry.name);
    if (entry.isDirectory()) walk(full, out);
    else out.push(full);
  }
  return out;
}

describe("no audio asset files", () => {
  it("the repo (outside node_modules) holds no .mp3, .ogg, .wav, .flac, .m4a or .aac file", () => {
    const found = walk(ROOT).filter((f) => AUDIO.test(f));
    expect(found).toEqual([]);
  });

  it("the README notes that all audio is synthesised in code", () => {
    expect(readFileSync(join(ROOT, "README.md"), "utf8")).toMatch(/All audio is synthesised in code/);
  });
});
