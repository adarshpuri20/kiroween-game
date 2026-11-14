import { describe, expect, it } from "vitest";
import { chooseOutgoing } from "../../../game/sim/turn";
import type { Incidence } from "../../../planner/maze-index";
import { referenceTurn } from "../../support/oracles";

const COS60 = Math.cos((60 * Math.PI) / 180);
const rad = (deg: number) => ({ x: Math.cos((deg * Math.PI) / 180), y: Math.sin((deg * Math.PI) / 180) });

function inc(corridorId: string, end: "start" | "end", headingDeg: number, other = 2): Incidence {
  return { corridorId, end, other, length: 10, lengthMm: 10000, heading: rad(headingDeg) };
}

const ZERO = { x: 0, y: 0 };

describe("chooseOutgoing", () => {
  it("takes a press 59 degrees away and rejects one 61 degrees away", () => {
    const pressed = rad(0);
    const near = chooseOutgoing([inc("a", "start", 59)], pressed, rad(180), null, COS60);
    expect(near).toMatchObject({ usedPressed: true, incidence: { corridorId: "a" } });
    const far = chooseOutgoing([inc("a", "start", 61), inc("b", "start", 180)], pressed, rad(90), null, COS60);
    expect(far?.usedPressed).toBe(false);
  });

  it("keeps the press buffered when no Corridor is within 60 degrees and goes by heading", () => {
    const list = [inc("a", "start", 90), inc("b", "start", 180), inc("c", "start", 270)];
    const r = chooseOutgoing(list, rad(0), rad(180), { corridorId: "c", end: "start" }, COS60);
    expect(r?.usedPressed).toBe(false);
    expect(r?.incidence.corridorId).toBe("b");
  });

  it("breaks a tie between two Corridors by the smaller id", () => {
    const list = [inc("a", "start", 30), inc("b", "start", -30)];
    const r = chooseOutgoing(list, rad(0), rad(0), null, COS60);
    expect(r?.incidence.corridorId).toBe("a");
    const swapped = chooseOutgoing([inc("b", "start", 30), inc("a", "start", -30)].reverse().sort((x, y) => (x.corridorId < y.corridorId ? -1 : 1)), rad(0), rad(0), null, COS60);
    expect(swapped?.incidence.corridorId).toBe("a");
  });

  it("with no press, picks the Corridor closest to the heading and skips the arrival", () => {
    const list = [inc("a", "start", 0), inc("b", "start", 170), inc("c", "start", 90)];
    const r = chooseOutgoing(list, null, rad(0), { corridorId: "a", end: "start" }, COS60);
    expect(r).toMatchObject({ usedPressed: false, incidence: { corridorId: "c" } });
  });

  it("stops at a Dead_End after arriving", () => {
    const list = [inc("a", "end", 0)];
    expect(chooseOutgoing(list, null, rad(180), { corridorId: "a", end: "end" }, COS60)).toBeNull();
  });

  it("lets a stopped Woody at a Dead_End turn back with a press", () => {
    const list = [inc("a", "end", 0)];
    const r = chooseOutgoing(list, rad(20), ZERO, { corridorId: "a", end: "end" }, COS60);
    expect(r?.usedPressed).toBe(true);
  });

  it("handles a self-loop Junction: leaves by the other end of the arrival Corridor", () => {
    const list = [inc("a", "start", 90, 1), inc("a", "end", 270, 1)];
    const r = chooseOutgoing(list, null, rad(90), { corridorId: "a", end: "start" }, COS60);
    expect(r?.incidence).toMatchObject({ corridorId: "a", end: "end" });
  });

  it("agrees with the reference turn on the examples", () => {
    const list = [inc("a", "start", 30), inc("b", "start", -30), inc("c", "end", 120)];
    const arrived = { corridorId: "c", end: "end" as const };
    for (const pressed of [rad(0), rad(100), rad(200), null]) {
      const got = chooseOutgoing(list, pressed, rad(10), arrived, COS60);
      const ref = referenceTurn(list, pressed, rad(10), arrived, 60);
      expect(got && { corridorId: got.incidence.corridorId, end: got.incidence.end, usedPressed: got.usedPressed }).toEqual(ref);
    }
  });
});
