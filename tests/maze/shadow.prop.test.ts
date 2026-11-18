// characters-feel-world task 7.3: Property 26, one bone row per street.
// Validates: Requirements 25.3, 25.5
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { SHADOW_MAX_GAP_M, SHADOW_MIN_SHARE, SHADOW_SAMPLE_M, shadowedCorridors } from "../../maze/shadow";
import { placeTreats } from "../../maze/treats";
import type { Corridor } from "../../maze/types";
import { propConfig } from "../support/prop-config";
import { syntheticMazeArb } from "../support/synthetic-maze";

const LABEL = "Feature: characters-feel-world, Property 26: one bone row per street";
const SPACING = 12;

type Pt = readonly [number, number];

// ---- Independent oracle (restates the rule from the constants) ----

function inOrder(a: Corridor, b: Corridor): number {
  return b.length !== a.length ? b.length - a.length : a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
}

function sharesJunction(a: Corridor, b: Corridor): boolean {
  return a.from === b.from || a.from === b.to || a.to === b.from || a.to === b.to;
}

function samples(c: Corridor): Pt[] {
  const n = Math.max(3, Math.round(c.length / SHADOW_SAMPLE_M));
  const cum = [0];
  for (let i = 1; i < c.polyline.length; i++) {
    const a = c.polyline[i - 1]!;
    const b = c.polyline[i]!;
    cum.push(cum[i - 1]! + Math.hypot(b[0] - a[0], b[1] - a[1]));
  }
  const total = cum[cum.length - 1]!;
  const out: Pt[] = [];
  for (let k = 0; k < n; k++) {
    const d = ((k + 0.5) / n) * total;
    let s = 1;
    while (s < c.polyline.length - 1 && cum[s]! < d) s++;
    const a = c.polyline[s - 1]!;
    const b = c.polyline[s]!;
    const segLen = cum[s]! - cum[s - 1]!;
    const t = segLen > 0 ? (d - cum[s - 1]!) / segLen : 0;
    out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]);
  }
  return out;
}

function distToPolyline(p: Pt, line: readonly Pt[]): number {
  let best = Infinity;
  for (let i = 1; i < line.length; i++) {
    const a = line[i - 1]!;
    const b = line[i]!;
    const dx = b[0] - a[0];
    const dy = b[1] - a[1];
    const l2 = dx * dx + dy * dy;
    const t = l2 > 0 ? Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / l2)) : 0;
    best = Math.min(best, Math.hypot(p[0] - (a[0] + t * dx), p[1] - (a[1] + t * dy)));
  }
  return best;
}

/** True when `shorter` runs within the gap of `longer` over at least the minimum share. */
function covers(longer: Corridor, shorter: Corridor): boolean {
  const s = samples(shorter);
  const near = s.filter((p) => distToPolyline(p, longer.polyline) < SHADOW_MAX_GAP_M).length;
  return near >= SHADOW_MIN_SHARE * s.length;
}

// ---- Generators ----

function straight(id: string, from: number, to: number, a: Pt, b: Pt): Corridor {
  return { id, from, to, length: Math.hypot(b[0] - a[0], b[1] - a[1]), polyline: [[a[0], a[1]], [b[0], b[1]]] };
}

/** Dense set of straight corridors in a small area; some share junctions. */
const setArb: fc.Arbitrary<Corridor[]> = fc
  .array(
    fc.record({
      x: fc.integer({ min: 0, max: 120 }),
      y: fc.integer({ min: 0, max: 60 }),
      len: fc.integer({ min: 8, max: 150 }),
      vertical: fc.boolean(),
      from: fc.integer({ min: 1, max: 12 }),
      to: fc.integer({ min: 1, max: 12 }),
    }),
    { minLength: 2, maxLength: 8 },
  )
  .map((rows) =>
    rows.map((r, i) =>
      straight(
        `c${i}`,
        r.from,
        r.to,
        [r.x, r.y],
        r.vertical ? [r.x, r.y + r.len] : [r.x + r.len, r.y],
      ),
    ),
  );

type PairCase = { pair: [Corridor, Corridor]; shortId: string };

/** Two parallel straight corridors, no shared junction, the shorter fully inside the longer. */
const containedPairArb: fc.Arbitrary<PairCase> = fc
  .record({
    la: fc.integer({ min: 30, max: 200 }),
    shrink: fc.integer({ min: 0, max: 17 }), // lb = la - shrink*, kept >= 13
    startFrac: fc.double({ min: 0, max: 1, noNaN: true }),
    d: fc.integer({ min: 1, max: 21 }),
    side: fc.boolean(),
    vertical: fc.boolean(),
    swapIds: fc.boolean(),
    x0: fc.integer({ min: -50, max: 50 }),
    y0: fc.integer({ min: -50, max: 50 }),
    tie: fc.boolean(),
  })
  .map((r) => {
    const lb = r.tie ? r.la : Math.max(13, r.la - 1 - r.shrink * 9);
    const bStart = Math.floor(r.startFrac * (r.la - lb));
    const off = r.side ? r.d : -r.d;
    const mk = (id: string, from: number, to: number, s: number, len: number, o: number): Corridor =>
      r.vertical
        ? straight(id, from, to, [r.x0 + o, r.y0 + s], [r.x0 + o, r.y0 + s + len])
        : straight(id, from, to, [r.x0 + s, r.y0 + o], [r.x0 + s + len, r.y0 + o]);
    const idA = r.swapIds ? "n" : "m";
    const idB = r.swapIds ? "m" : "n";
    const a = mk(idA, 1, 2, 0, r.la, 0);
    const b = mk(idB, 3, 4, bStart, lb, off);
    // Shorter is b; on a tie the larger ID is shadowed.
    const shortId = r.tie ? (idA > idB ? idA : idB) : idB;
    return { pair: [a, b] as [Corridor, Corridor], shortId };
  });

/** Parallel pair at least the gap apart (any overlap, either orientation). */
const farPairArb: fc.Arbitrary<[Corridor, Corridor]> = fc
  .record({
    la: fc.integer({ min: 20, max: 200 }),
    lb: fc.integer({ min: 20, max: 200 }),
    bStart: fc.integer({ min: -100, max: 150 }),
    d: fc.integer({ min: SHADOW_MAX_GAP_M, max: 120 }),
    side: fc.boolean(),
    vertical: fc.boolean(),
  })
  .map((r) => {
    const o = r.side ? r.d : -r.d;
    const mk = (id: string, from: number, to: number, s: number, len: number, off: number): Corridor =>
      r.vertical
        ? straight(id, from, to, [off, s], [off, s + len])
        : straight(id, from, to, [s, off], [s + len, off]);
    return [mk("a", 1, 2, 0, r.la, 0), mk("b", 3, 4, r.bStart, r.lb, o)];
  });

/** Deterministic permutation driven by a seed (no Math.random). */
function permute<T>(items: readonly T[], seed: number): T[] {
  const out = items.slice();
  let a = seed >>> 0;
  for (let i = out.length - 1; i > 0; i--) {
    a = (Math.imul(a, 1664525) + 1013904223) >>> 0;
    const j = a % (i + 1);
    [out[i], out[j]] = [out[j]!, out[i]!];
  }
  return out;
}

const sorted = (s: ReadonlySet<string>): string[] => [...s].sort();

/** Corridor sets: dense straight sets and synthetic mazes. */
const anySetArb: fc.Arbitrary<Corridor[]> = fc.oneof(
  setArb,
  syntheticMazeArb.map((m) => m.corridors.slice()),
);

describe("Property 26: one bone row per street", () => {
  it("(1) no two junction-disjoint corridors that run within the gap both stay unshadowed", () => {
    fc.assert(
      fc.property(anySetArb, (cs) => {
        const shadowed = shadowedCorridors(cs);
        const kept = cs.filter((c) => !shadowed.has(c.id));
        for (const p of kept) {
          for (const q of kept) {
            if (p === q || sharesJunction(p, q)) continue;
            const [longer, shorter] = inOrder(p, q) < 0 ? [p, q] : [q, p];
            expect(covers(longer, shorter)).toBe(false);
          }
        }
      }),
      propConfig(LABEL),
    );
  });

  it("(2) the shadowed set is the same for any permutation of the input", () => {
    fc.assert(
      fc.property(anySetArb, fc.integer({ min: 0, max: 0xffffffff }), (cs, seed) => {
        expect(sorted(shadowedCorridors(permute(cs, seed)))).toEqual(sorted(shadowedCorridors(cs)));
      }),
      propConfig(LABEL),
    );
  });

  it("(3) the longer corridor is kept (smaller ID on a tie)", () => {
    fc.assert(
      fc.property(containedPairArb, ({ pair, shortId }) => {
        expect(sorted(shadowedCorridors(pair))).toEqual([shortId]);
      }),
      propConfig(LABEL),
    );
    // In any set, a shadowed corridor has an earlier (longer, or equal and smaller ID) owner near it.
    fc.assert(
      fc.property(anySetArb, (cs) => {
        for (const id of shadowedCorridors(cs)) {
          const s = cs.find((c) => c.id === id)!;
          const owner = cs.some((o) => o !== s && inOrder(o, s) < 0 && !sharesJunction(o, s) && covers(o, s));
          expect(owner).toBe(true);
        }
      }),
      propConfig(LABEL),
    );
  });

  it("(4) corridors at least the gap apart never shadow each other", () => {
    fc.assert(
      fc.property(farPairArb, (pair) => {
        expect(shadowedCorridors(pair).size).toBe(0);
      }),
      propConfig(LABEL),
    );
  });

  it("(5) placeTreats with the skip set: no bones on shadowed, bones on every other long corridor", () => {
    fc.assert(
      fc.property(anySetArb, (cs) => {
        const shadowed = shadowedCorridors(cs);
        const treats = placeTreats(cs, SPACING, shadowed);
        const withTreats = new Set(treats.map((t) => t.corridorId));
        for (const c of cs) {
          if (shadowed.has(c.id)) expect(withTreats.has(c.id)).toBe(false);
          else if (c.length > SPACING) expect(withTreats.has(c.id)).toBe(true);
        }
      }),
      propConfig(LABEL),
    );
  });
});
