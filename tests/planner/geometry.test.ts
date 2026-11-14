import { describe, expect, it } from "vitest";
import type { Corridor } from "../../maze/types";
import {
  angleDegrees,
  cosAngle,
  cumulativeLengths,
  endHeading,
  headingAt,
  interpolate,
  startHeading,
  unit,
} from "../../planner/geometry";

function corridor(polyline: [number, number][], from = 1, to = 2): Corridor {
  const cum = cumulativeLengths(polyline);
  return { id: "c", from, to, length: cum[cum.length - 1] ?? 0, polyline };
}

describe("unit and angle", () => {
  it("normalises and handles zero", () => {
    expect(unit(3, 4)).toEqual({ x: 0.6, y: 0.8 });
    expect(unit(0, 0)).toEqual({ x: 0, y: 0 });
  });
  it("computes angle by cosine", () => {
    expect(cosAngle({ x: 1, y: 0 }, { x: 0, y: 1 })).toBeCloseTo(0, 12);
    expect(angleDegrees({ x: 1, y: 0 }, { x: 0, y: 1 })).toBeCloseTo(90, 9);
    expect(angleDegrees({ x: 1, y: 0 }, { x: -1, y: 0 })).toBeCloseTo(180, 9);
    expect(angleDegrees({ x: 1, y: 0 }, { x: 1, y: 0 })).toBe(0);
  });
});

describe("Corridor_End_Heading", () => {
  const pl: [number, number][] = [
    [0, 0],
    [10, 0],
    [10, 10],
  ];
  it("uses the first segment at the start and the reversed last segment at the end", () => {
    expect(startHeading(pl)).toEqual({ x: 1, y: 0 });
    expect(endHeading(pl)).toEqual({ x: 0, y: -1 });
  });
  it("skips zero-length segments at both ends", () => {
    const rep: [number, number][] = [
      [0, 0],
      [0, 0],
      [0, 5],
      [5, 5],
      [5, 5],
    ];
    expect(startHeading(rep)).toEqual({ x: 0, y: 1 });
    expect(endHeading(rep)).toEqual({ x: -1, y: 0 });
  });
  it("gives two different headings for a self-loop at the same Junction", () => {
    const loop: [number, number][] = [
      [0, 0],
      [10, 0],
      [10, 10],
      [0, 0],
    ];
    const s = startHeading(loop);
    const e = endHeading(loop);
    expect(s).toEqual({ x: 1, y: 0 });
    expect(e.x).toBeCloseTo(Math.SQRT1_2, 12);
    expect(e.y).toBeCloseTo(Math.SQRT1_2, 12);
    expect(s).not.toEqual(e);
  });
});

describe("interpolate", () => {
  const pl: [number, number][] = [
    [0, 0],
    [10, 0],
    [10, 10],
  ];
  const cum = cumulativeLengths(pl);
  it("returns the ends at 0 and at the length", () => {
    expect(interpolate(pl, cum, 0)).toEqual({ x: 0, y: 0 });
    expect(interpolate(pl, cum, 20)).toEqual({ x: 10, y: 10 });
  });
  it("interpolates inside segments", () => {
    expect(interpolate(pl, cum, 5)).toEqual({ x: 5, y: 0 });
    expect(interpolate(pl, cum, 15)).toEqual({ x: 10, y: 5 });
  });
  it("tolerates repeated points", () => {
    const rep: [number, number][] = [
      [0, 0],
      [0, 0],
      [4, 0],
    ];
    expect(interpolate(rep, cumulativeLengths(rep), 2)).toEqual({ x: 2, y: 0 });
  });
});

describe("headingAt", () => {
  const c = corridor([
    [0, 0],
    [10, 0],
    [10, 10],
  ]);
  it("at both ends, dir +1", () => {
    expect(headingAt(c, 0, 1)).toEqual({ x: 1, y: 0 });
    expect(headingAt(c, c.length, 1)).toEqual({ x: 0, y: 1 });
  });
  it("at both ends, dir -1", () => {
    expect(headingAt(c, c.length, -1)).toEqual({ x: 0, y: -1 });
    expect(headingAt(c, 0, -1)).toEqual({ x: -1, y: 0 });
  });
  it("at a vertex, +1 takes the later segment and -1 the earlier reversed", () => {
    expect(headingAt(c, 10, 1)).toEqual({ x: 0, y: 1 });
    expect(headingAt(c, 10, -1)).toEqual({ x: -1, y: 0 });
  });
  it("skips zero-length segments", () => {
    const r = corridor([
      [0, 0],
      [0, 0],
      [6, 0],
      [6, 0],
    ]);
    expect(headingAt(r, 0, 1)).toEqual({ x: 1, y: 0 });
    expect(headingAt(r, 6, 1)).toEqual({ x: 1, y: 0 });
    expect(headingAt(r, 0, -1)).toEqual({ x: -1, y: 0 });
    expect(headingAt(r, 6, -1)).toEqual({ x: -1, y: 0 });
  });
  it("matches Corridor_End_Heading at the ends of a self-loop", () => {
    const loop = corridor(
      [
        [0, 0],
        [10, 0],
        [10, 10],
        [0, 0],
      ],
      1,
      1,
    );
    expect(headingAt(loop, 0, 1)).toEqual(startHeading(loop.polyline));
    const e = headingAt(loop, loop.length, -1);
    const exp = endHeading(loop.polyline);
    expect(e.x).toBeCloseTo(exp.x, 12);
    expect(e.y).toBeCloseTo(exp.y, 12);
  });
});
