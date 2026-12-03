// Woody's frame: headings rotated so Woody's own heading points up, then the screen compass assigns arrows.
import { describe, expect, it } from "vitest";
import { dirVector } from "../../../game/sim/events";
import { chooseInWoodyFrame, intoWoodyFrame } from "../../../game/sim/woody-frame";
import type { Incidence } from "../../../planner/maze-index";

const rad = (deg: number) => ({ x: Math.cos((deg * Math.PI) / 180), y: Math.sin((deg * Math.PI) / 180) });
const inc = (corridorId: string, end: "start" | "end", deg: number): Incidence =>
  ({ corridorId, end, other: 2, length: 10, lengthMm: 10000, heading: rad(deg) });
const near = (a: { x: number; y: number }, x: number, y: number) => {
  expect(a.x).toBeCloseTo(x, 9);
  expect(a.y).toBeCloseTo(y, 9);
};

// Woody headings: east, north, west, south, and a diagonal.
const HEADINGS = [0, 90, 180, 270, 37];

describe("intoWoodyFrame", () => {
  it("returns null for a zero reference", () => {
    expect(intoWoodyFrame({ x: 1, y: 0 }, { x: 0, y: 0 })).toBeNull();
  });

  it.each(HEADINGS)("maps the reference (%i deg) to up and a quarter turn counter-clockwise to left", (deg) => {
    const r = rad(deg);
    near(intoWoodyFrame(r, r)!, 0, 1);
    near(intoWoodyFrame(rad(deg + 90), r)!, -1, 0);
    near(intoWoodyFrame(rad(deg - 90), r)!, 1, 0);
    near(intoWoodyFrame(rad(deg + 180), r)!, 0, -1);
  });

  it("keeps vector length", () => {
    const v = intoWoodyFrame({ x: 3, y: 4 }, { x: -2, y: 1 })!;
    expect(Math.hypot(v.x, v.y)).toBeCloseTo(5, 9);
  });
});

describe("chooseInWoodyFrame", () => {
  // A T-junction approached heading `h`: back, ahead-left street, ahead-right street (left/right by Woody's sides).
  const tJunction = (h: number): Incidence[] => [
    inc("a", "start", h + 180), // the way back
    inc("b", "start", h + 90), // Woody's left
    inc("c", "start", h - 90), // Woody's right
  ];
  const arrived = { corridorId: "a", end: "start" as const };
  const choose = (h: number, press: "up" | "down" | "left" | "right") =>
    chooseInWoodyFrame(tJunction(h), dirVector(press), rad(h), arrived, 0.5, 0.6);

  it.each(HEADINGS)("heading %i deg: Left takes Woody's left street, Right the right, Down the way back", (h) => {
    expect(choose(h, "left")).toMatchObject({ usedPressed: true, incidence: { corridorId: "b" } });
    expect(choose(h, "right")).toMatchObject({ usedPressed: true, incidence: { corridorId: "c" } });
    expect(choose(h, "down")).toMatchObject({ usedPressed: true, incidence: { corridorId: "a" } });
  });

  it.each(HEADINGS)("heading %i deg: Up with no street ahead stays buffered and Woody takes a side street", (h) => {
    const r = choose(h, "up");
    expect(r?.usedPressed).toBe(false);
    expect(["b", "c"]).toContain(r!.incidence.corridorId);
  });

  it("returns the original Incidence objects, not the rotated copies", () => {
    const list = tJunction(90);
    const r = chooseInWoodyFrame(list, dirVector("left"), rad(90), arrived, 0.5, 0.6);
    expect(list).toContain(r!.incidence);
  });

  it("goes straight ahead on Up when a street continues", () => {
    const list = [inc("a", "start", 270), inc("b", "start", 90), inc("c", "start", 0)];
    const r = chooseInWoodyFrame(list, dirVector("up"), rad(90), { corridorId: "a", end: "start" }, 0.5, 0.6);
    expect(r?.incidence.corridorId).toBe("b");
  });

  it("uses the screen compass when the heading is zero (round start)", () => {
    const list = [inc("a", "start", 0), inc("b", "start", 90)];
    const r = chooseInWoodyFrame(list, dirVector("up"), { x: 0, y: 0 }, null, 0.5, 1);
    expect(r?.incidence.corridorId).toBe("b");
    const r2 = chooseInWoodyFrame(list, dirVector("right"), { x: 0, y: 0 }, null, 0.5, 1);
    expect(r2?.incidence.corridorId).toBe("a");
  });

  it("returns null at a dead end with no press", () => {
    const list = [inc("a", "start", 180)];
    expect(chooseInWoodyFrame(list, null, rad(0), { corridorId: "a", end: "start" }, 0.5, 1)).toBeNull();
  });
});
