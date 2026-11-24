import { readFileSync } from "node:fs";

/** Reads a golden Maze text from tests/maze/fixtures/preservation/. */
export function readGolden(name: string): string {
  return readFileSync(new URL(`../fixtures/preservation/${name}`, import.meta.url), "utf8").trimEnd();
}

/** Masks the one field the fix may change, so goldens stay valid after the version bump. */
export function withoutVersion(text: string): string {
  return text.replace(/"generatorVersion":"[^"]*"/, '"generatorVersion":"*"');
}

/** Masks the seed too (the seed is only copied into the Maze). */
export function withoutVersionAndSeed(text: string): string {
  return withoutVersion(text).replace(/"seed":\d+/, '"seed":0');
}
