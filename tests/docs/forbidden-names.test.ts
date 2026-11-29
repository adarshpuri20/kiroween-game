import { existsSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

// Built from pieces so this file never contains the banned names literally (same approach as tests/maze/source-scan.test.ts).
const word = (...parts: string[]): string => parts.join("");
const BANNED: RegExp[] = [
  new RegExp(word("pac", "[\\s_.-]*", "man"), "i"),
  new RegExp(`\\b(${[word("bli", "nky"), word("pin", "ky"), word("in", "ky"), word("cly", "de")].join("|")})\\b`, "i"),
];

const FILES = [
  "README.md",
  "docs/KIRO.md",
  "docs/demo-script.md",
  "LICENSE",
  ".github/workflows/pages.yml",
  ".github/workflows/mcp-keepalive.yml",
  "deploy/mcp-space/Dockerfile",
  "deploy/mcp-space/README.md",
];

describe("submission files avoid the banned names", () => {
  for (const file of FILES) {
    it(file, () => {
      expect(existsSync(file)).toBe(true);
      const text = readFileSync(file, "utf8");
      for (const pattern of BANNED) expect(text).not.toMatch(pattern);
    });
  }
});
