import { describe, expect, it } from "vitest";
import { neighbourhoodId } from "../../maze/neighbourhood-id";

describe("neighbourhoodId", () => {
  it("gives the documented id for the Gaslamp Bbox", () => {
    const bbox = { south: 32.709, west: -117.1637, north: 32.7144, east: -117.1573 };
    expect(neighbourhoodId("gaslamp", bbox)).toBe("gaslamp:32.70900:-117.16370:32.71440:-117.15730");
  });

  it("writes exactly 5 decimals", () => {
    const id = neighbourhoodId("x", { south: 1, west: 2.123456789, north: 3.5, east: 4 });
    expect(id).toBe("x:1.00000:2.12346:3.50000:4.00000");
  });

  it("writes -0.00000 as 0.00000", () => {
    const id = neighbourhoodId("z", { south: -0.000001, west: -0, north: 1, east: 2 });
    expect(id).toBe("z:0.00000:0.00000:1.00000:2.00000");
  });

  it("keeps the sign of small negative values that do not round to zero", () => {
    const id = neighbourhoodId("z", { south: -0.00001, west: -1, north: 1, east: 2 });
    expect(id).toBe("z:-0.00001:-1.00000:1.00000:2.00000");
  });
});
