import fc from "fast-check";
import { describe, it } from "vitest";
import { checkBundle, exitCodeFor, FORBIDDEN_IN_ENTRY, type BundleFile } from "../../scripts/check-bundle";

// Feature: visual-gothic-tracking, bundle report.

const enc = (s: string): Uint8Array => new TextEncoder().encode(s);

// Chunk text drawn from a letter-only alphabet, so it can never contain "WebGLRenderer" by accident.
const safeText = fc.string({ unit: fc.constantFrom(..."abcdefghij;(){} 0123456789"), maxLength: 4000 });

const chunkSet = fc
  .array(fc.record({ text: safeText, entry: fc.boolean() }), { minLength: 1, maxLength: 8 })
  .map((items): BundleFile[] =>
    items.map((it, i) => ({ name: `chunk-${i}.js`, bytes: enc(it.text), entry: it.entry })),
  );

describe("bundle report properties", () => {
  // Property 1: Bundle report never fails on size
  // **Validates: Requirements 1.1, 1.2, 1.3, 1.4**
  it("Property 1: never fails on size when no entry chunk has WebGLRenderer", () => {
    fc.assert(
      fc.property(chunkSet, (files) => {
        const r = checkBundle(files);
        return (
          r.ok &&
          r.problems.length === 0 &&
          r.files.length === files.length &&
          r.files.every((f, i) => f.name === files[i]?.name && f.entry === files[i]?.entry) &&
          r.totalGzipBytes === r.files.reduce((s, f) => s + f.gzipBytes, 0) &&
          exitCodeFor(r) === 0
        );
      }),
      { numRuns: 100 },
    );
  });

  // Property 2: Entry chunk with WebGLRenderer fails
  // **Validates: Requirements 1.1, 1.2, 1.3, 1.4**
  it("Property 2: an entry chunk containing WebGLRenderer fails and is named", () => {
    fc.assert(
      fc.property(
        chunkSet,
        fc.nat(),
        fc.nat(),
        safeText,
        (files, pickSeed, posSeed, base) => {
          const target = pickSeed % files.length;
          const pos = posSeed % (base.length + 1);
          const text = base.slice(0, pos) + FORBIDDEN_IN_ENTRY + base.slice(pos);
          const mutated = files.map((f, i) => (i === target ? { ...f, bytes: enc(text), entry: true } : f));
          const r = checkBundle(mutated);
          const name = mutated[target]?.name ?? "";
          return !r.ok && r.problems.some((p) => p.includes(name)) && exitCodeFor(r) !== 0;
        },
      ),
      { numRuns: 100 },
    );
  });
});
